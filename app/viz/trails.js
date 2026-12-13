'use strict'
// Trails (decision 0015): Fluoddity's mechanism on the CPU. Entities have
// no pair force. Each leaves a trail that is a flow field, reads the
// field at two sensors left and right of its heading, and an 80
// parameter rule turns the two readings into a steering force. The rule
// is Jesse Gelders' (Fluoddity, MIT) as its README and shaders state it:
// ten centres of four frequencies and four amplitudes, a Fourier basis,
// run on the inputs and on their mirror image so that left and right are
// treated alike. The code and the constants here are skindeep's own.
// The simulation has no DOM and exports under module.exports, so a test
// can step it. Units: a cell of the grid, and a step of 1 / STEP_HZ s.

;(function (root) {
  const GRID_W = 192
  const GRID_H = 108
  const CELLS = GRID_W * GRID_H
  const COHORTS = 6
  const CENTRES = 10
  const RULE_LEN = CENTRES * 8
  // Entities of the seventh, short lived cohort that a subagent starts.
  const SUB = COHORTS
  const SUB_N = 600

  const DEFAULTS = {
    N: 6000,
    // Whole steps a second, and the extra a busy session adds.
    STEP_HZ: 40,
    BUSY_HZ: 40,
    // The share of velocity an entity keeps a step, and the share a
    // frozen (idle) session keeps.
    DRAG: 0.85,
    DRAG_IDLE: 0.6,
    // Cells a step.
    MAX_SPEED: 1.6,
    // Sensors: the angle off the heading in radians, the distance in
    // cells, and the gain on the flow they read.
    SENSOR_ANGLE: 0.7,
    SENSOR_DIST: 4,
    SENSOR_GAIN: 10,
    // Force on the heading and across it, cells a step squared, and the
    // strafe, cells. A rule's output runs to a few units, so an axial
    // force near 0.06 holds most entities at the speed limit and the
    // trail goes even. These hold the mean speed near a third of it.
    AXIAL: 0.015,
    LATERAL: 0.08,
    STRAFE: 0.06,
    // The trail: what a step leaves, and the diffusion's K.
    PERSIST: 0.93,
    PERSIST_IDLE: 0.985,
    DIFFUSE_K: 8,
    // Resets a step per entity.
    HAZARD: 0.0004,
    // Rules: a mutant of the parent for a tool call, a prompt, a
    // selection and the start, and the seconds a rule takes to reach its
    // goal (a time constant of a third of that).
    AMOUNT_START: 0.3,
    AMOUNT_TOOL: 0.25,
    AMOUNT_PROMPT: 0.6,
    AMOUNT_SETTLE: 0.03,
    EASE_S: 2,
    // The random rule: frequencies and amplitudes up to these.
    FREQ_MAX: 3,
    AMP_MAX: 1,
    // Bounds that keep a long run of mutations in range.
    FREQ_LIM: 6,
    AMP_LIM: 2,
    // The seventh cohort lives this long, seconds.
    SUB_LIFE: 8,
    // A compaction thins the trail this much, for this long.
    COMPACT_DROP: 0.12,
    COMPACT_S: 1.5,
    // Strokes of the output event: cells a step across, the flow they
    // leave, the half width in cells.
    STROKE_SPEED: 2.5,
    STROKE_FLOW: 1.2,
    STROKE_HALF: 2,
    // The pointer's brush: the flow a cell of path leaves.
    BRUSH_FLOW: 1.5,
    BRUSH_R: 2.5
  }

  // mulberry32: the same seed gives the same sequence on every machine.
  function rng (seed) {
    let a = seed >>> 0
    return () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  // Sine and cosine from one 1024 entry table. An angle in radians to a
  // table index: the scale, and an offset of whole turns that keeps the
  // index positive.
  const TABLE = 1024
  const SIN = new Float32Array(TABLE)
  for (let i = 0; i < TABLE; i++) SIN[i] = Math.sin(2 * Math.PI * i / TABLE)
  const TO_INDEX = TABLE / (2 * Math.PI)
  const TURNS = TABLE * 1024
  const QUARTER = TABLE / 4

  // The centre's phase offsets o, one a centre, fixed.
  const OFFSET = Float64Array.from({ length: CENTRES }, (_, k) => 0.9 + 1.7 * k)
  // The four basis offsets in table steps: o, 0.7 o, 1.3 o and 0.5 o.
  const OI = OFFSET.map(o => o * TO_INDEX)
  const OA = OI
  const OB = OI.map(v => 0.7 * v + QUARTER)
  const OC = OI.map(v => 1.3 * v)
  const OD = OI.map(v => 0.5 * v + QUARTER)

  // The Fourier feature network: input (a, b, c, d), output out[0..3]
  // summed over the ten centres. For a centre, phase = dot(input, freq)
  // and the output gains amp times
  // (sin(phase + o), cos(phase + 0.7 o), sin(2 phase + 1.3 o),
  // cos(2 phase + 0.5 o)).
  function evalRule (rule, a, b, c, d, out) {
    let o0 = 0
    let o1 = 0
    let o2 = 0
    let o3 = 0
    for (let k = 0; k < CENTRES; k++) {
      const j = k * 8
      const s = (rule[j] * a + rule[j + 1] * b + rule[j + 2] * c + rule[j + 3] * d) * TO_INDEX + TURNS
      o0 += rule[j + 4] * SIN[((s + OA[k]) | 0) & 1023]
      o1 += rule[j + 5] * SIN[((s + OB[k]) | 0) & 1023]
      o2 += rule[j + 6] * SIN[((2 * s + OC[k]) | 0) & 1023]
      o3 += rule[j + 7] * SIN[((2 * s + OD[k]) | 0) & 1023]
    }
    out[0] = o0
    out[1] = o1
    out[2] = o2
    out[3] = o3
  }

  // The rule with its mirror: out = F(in) + mirror(F(mirror(in))). Inputs
  // are the left sensor's (axial, lateral) and the right's. The mirror
  // swaps the sensors and negates the lateral parts. An output is (force
  // axial, force lateral, strafe axial, strafe lateral), its mirror
  // negates the lateral parts. So steer(M in) = mirror(steer(in)) exactly.
  const SCRATCH = new Float64Array(4)
  function steer (rule, la, ll, ra, rl, out) {
    evalRule(rule, la, ll, ra, rl, SCRATCH)
    const x = SCRATCH[0]
    const y = SCRATCH[1]
    const z = SCRATCH[2]
    const w = SCRATCH[3]
    evalRule(rule, ra, -rl, la, -ll, SCRATCH)
    out[0] = x + SCRATCH[0]
    out[1] = y - SCRATCH[1]
    out[2] = z + SCRATCH[2]
    out[3] = w - SCRATCH[3]
  }

  const clampTo = (v, m) => (v < -m ? -m : v > m ? m : v)

  // The axial force a rule gives at rest, with no trail under either
  // sensor: it pushes an entity along its heading when positive.
  function bias (rule) {
    steer(rule, 0, 0, 0, 0, SPARE)
    return SPARE[0]
  }
  const SPARE = new Float64Array(4)

  // The lateral force a rule gives when flow along the heading lies under
  // the left sensor alone, over three strengths: positive turns an
  // entity toward the trail, the turn that draws a network.
  function turn (rule) {
    let s = 0
    for (const a of [0.5, 1, 2]) {
      steer(rule, a, 0, 0, 0, SPARE)
      s += SPARE[1]
    }
    return s
  }

  // A random rule, from rand. A rule that brakes an entity at rest
  // leaves it still, and one that turns from the trail spreads it
  // evenly, so their axial or lateral amplitudes change sign. The flip
  // of the lateral amplitudes negates the lateral output for every
  // input and leaves the axial one.
  function randomRule (rand, p = DEFAULTS) {
    const r = new Float32Array(RULE_LEN)
    for (let k = 0; k < CENTRES; k++) {
      for (let i = 0; i < 4; i++) {
        r[k * 8 + i] = (2 * rand() - 1) * p.FREQ_MAX
        r[k * 8 + 4 + i] = (2 * rand() - 1) * p.AMP_MAX
      }
    }
    if (bias(r) < 0) for (let k = 0; k < CENTRES; k++) r[k * 8 + 4] = -r[k * 8 + 4]
    if (turn(r) < 0) for (let k = 0; k < CENTRES; k++) r[k * 8 + 5] = -r[k * 8 + 5]
    return r
  }

  // Fluoddity's mutation of rule into out (a new rule when out is
  // missing): each amplitude gains amount times a hash in [-1, 1], each
  // frequency is multiplied by 1 + amount * 0.5 * (hash - 0.5).
  function mutate (rule, amount, rand, out, p = DEFAULTS) {
    const r = out || new Float32Array(RULE_LEN)
    for (let k = 0; k < CENTRES; k++) {
      const j = k * 8
      for (let i = 0; i < 4; i++) r[j + i] = clampTo(rule[j + i] * (1 + amount * 0.5 * (rand() - 0.5)), p.FREQ_LIM)
      for (let i = 4; i < 8; i++) r[j + i] = clampTo(rule[j + i] + amount * (2 * rand() - 1), p.AMP_LIM)
    }
    return r
  }

  // The six cohorts' colours, as 0..1 triples, then the seventh's.
  const FALLBACK = [[0.16, 0.7, 0.9], [0.4, 0.8, 0.35], [0.85, 0.65, 0.2], [0.9, 0.35, 0.3], [0.65, 0.45, 0.9], [0.9, 0.4, 0.7]]
  const Color = root.VizColor || (typeof require === 'function' ? require('./color') : null)
  const COLORS = Array.from({ length: COHORTS + 1 }, (_, c) => {
    if (c === SUB) return [0.78, 0.8, 0.84]
    const rgb = Color && Color.CLASS_RGB && Color.CLASS_RGB[c]
    return rgb ? rgb.map(v => v / 255) : FALLBACK[c]
  })

  // The world: the grid, the entities, the cohorts' rules and the
  // session's effects on them. opts: seed, params (over DEFAULTS), n.
  function world (opts = {}) {
    const P = Object.assign({}, DEFAULTS, opts.params || {})
    const rand = rng(opts.seed === undefined ? 1 : opts.seed)
    const N = opts.n || P.N
    const TOTAL = N + SUB_N
    const W = GRID_W
    const H = GRID_H
    const DT = 1 / P.STEP_HZ

    let tx = new Float32Array(CELLS)
    let ty = new Float32Array(CELLS)
    let td = new Float32Array(CELLS)
    let tr = new Float32Array(CELLS)
    let tg = new Float32Array(CELLS)
    let tb = new Float32Array(CELLS)
    let nx = new Float32Array(CELLS)
    let ny = new Float32Array(CELLS)
    let nd = new Float32Array(CELLS)
    let nr = new Float32Array(CELLS)
    let ng = new Float32Array(CELLS)
    let nb = new Float32Array(CELLS)

    const px = new Float32Array(TOTAL)
    const py = new Float32Array(TOTAL)
    const vx = new Float32Array(TOTAL)
    const vy = new Float32Array(TOTAL)
    const cohort = new Uint8Array(TOTAL)
    for (let i = 0; i < N; i++) cohort[i] = i % COHORTS
    cohort.fill(SUB, N)

    let parent = randomRule(rand, P)
    const rules = []
    const goals = []
    for (let c = 0; c <= COHORTS; c++) {
      rules.push(mutate(parent, c === SUB ? 0 : P.AMOUNT_START, rand, null, P))
      goals.push(new Float32Array(rules[c]))
    }

    const w = {
      P,
      N,
      GRID_W: W,
      GRID_H: H,
      px,
      py,
      vx,
      vy,
      cohort,
      rules,
      goals,
      get tx () { return tx },
      get ty () { return ty },
      get td () { return td },
      get tr () { return tr },
      get tg () { return tg },
      get tb () { return tb },
      get parent () { return parent },
      // The session's drive, set by the mode each frame: force factor,
      // sensor gain factor and the calm of an idle session, 0 to 1.
      force: 1,
      gain: 1,
      calm: 0,
      // Entities updated, N or half of it when frames run long.
      active: N,
      hazard: P.HAZARD,
      persistence: P.PERSIST,
      time: 0,
      steps: 0,
      newest: 0,
      subLeft: 0,
      compact: 0,
      strokes: [],
      selected: -1,
      rand
    }

    const out = new Float64Array(4)
    const ca = Math.cos(P.SENSOR_ANGLE)
    const sa = Math.sin(P.SENSOR_ANGLE)
    let hazardDebt = 0

    // Put entity i on a ring of radius r about (cx, cy), at rest, drifting
    // outward slowly, so that its colour blooms from a point.
    function ring (i, cx, cy, r) {
      const a = 2 * Math.PI * rand()
      const x = cx + r * Math.cos(a)
      const y = cy + r * Math.sin(a)
      place(i, x, y)
      vx[i] = 0.1 * Math.cos(a)
      vy[i] = 0.1 * Math.sin(a)
    }

    function place (i, x, y) {
      let fx = Math.fround(((x % W) + W) % W)
      let fy = Math.fround(((y % H) + H) % H)
      if (fx >= W) fx = 0
      if (fy >= H) fy = 0
      px[i] = fx
      py[i] = fy
    }

    function scatter (i) {
      place(i, rand() * W, rand() * H)
      const a = 2 * Math.PI * rand()
      const s = 0.1 + 0.2 * rand()
      vx[i] = s * Math.cos(a)
      vy[i] = s * Math.sin(a)
    }

    for (let i = 0; i < TOTAL; i++) scatter(i)

    // One range of entities: read the flow at both sensors, steer, move.
    // Inline the mirrored Fourier rule (bit-identical to steer/evalRule)
    // to eliminate per-entity function and scratch-array overhead.
    function move (from, to, drag, force, gain) {
      const D = P.SENSOR_DIST
      const VMAX = P.MAX_SPEED
      const fa = P.AXIAL * force
      const fl = P.LATERAL * force
      const fs = P.STRAFE * force
      const sin = SIN
      const oa = OA
      const ob = OB
      const oc = OC
      const od = OD
      for (let i = from; i < to; i++) {
        const ux = vx[i]
        const uy = vy[i]
        const sp = Math.sqrt(ux * ux + uy * uy)
        let hx = 1
        let hy = 0
        if (sp > 1e-6) {
          hx = ux / sp
          hy = uy / sp
        }
        const x = px[i]
        const y = py[i]
        // The left sensor lies along the heading turned by +A, the right
        // by -A.
        let xi = Math.floor(x + D * (hx * ca - hy * sa))
        let yi = Math.floor(y + D * (hx * sa + hy * ca))
        if (xi < 0) xi += W
        else if (xi >= W) xi -= W
        if (yi < 0) yi += H
        else if (yi >= H) yi -= H
        let at = yi * W + xi
        const lx = tx[at]
        const ly = ty[at]
        xi = Math.floor(x + D * (hx * ca + hy * sa))
        yi = Math.floor(y + D * (hy * ca - hx * sa))
        if (xi < 0) xi += W
        else if (xi >= W) xi -= W
        if (yi < 0) yi += H
        else if (yi >= H) yi -= H
        at = yi * W + xi
        const rx = tx[at]
        const ry = ty[at]
        let la = (lx * hx + ly * hy) * gain
        la = la < -3 ? -3 : la > 3 ? 3 : la
        let ll = (ly * hx - lx * hy) * gain
        ll = ll < -3 ? -3 : ll > 3 ? 3 : ll
        let ra = (rx * hx + ry * hy) * gain
        ra = ra < -3 ? -3 : ra > 3 ? 3 : ra
        let rl = (ry * hx - rx * hy) * gain
        rl = rl < -3 ? -3 : rl > 3 ? 3 : rl

        const rule = rules[cohort[i]]
        let o0 = 0
        let o1 = 0
        let o2 = 0
        let o3 = 0
        for (let k = 0; k < CENTRES; k++) {
          const j = k * 8
          const r0 = rule[j]
          const r1 = rule[j + 1]
          const r2 = rule[j + 2]
          const r3 = rule[j + 3]
          const a0 = rule[j + 4]
          const a1 = rule[j + 5]
          const a2 = rule[j + 6]
          const a3 = rule[j + 7]
          const s1 = (r0 * la + r1 * ll + r2 * ra + r3 * rl) * TO_INDEX + TURNS
          const s2 = (r0 * ra - r1 * rl + r2 * la - r3 * ll) * TO_INDEX + TURNS
          const oak = oa[k]
          const obk = ob[k]
          const ock = oc[k]
          const odk = od[k]
          o0 += a0 * (sin[((s1 + oak) | 0) & 1023] + sin[((s2 + oak) | 0) & 1023])
          o1 += a1 * (sin[((s1 + obk) | 0) & 1023] - sin[((s2 + obk) | 0) & 1023])
          o2 += a2 * (sin[((2 * s1 + ock) | 0) & 1023] + sin[((2 * s2 + ock) | 0) & 1023])
          o3 += a3 * (sin[((2 * s1 + odk) | 0) & 1023] - sin[((2 * s2 + odk) | 0) & 1023])
        }

        const ax = fa * o0
        const al = fl * o1
        let nvx = ux * drag + ax * hx - al * hy
        let nvy = uy * drag + ax * hy + al * hx
        const ns = Math.sqrt(nvx * nvx + nvy * nvy)
        if (ns > VMAX) {
          nvx *= VMAX / ns
          nvy *= VMAX / ns
        }
        const sx = fs * o2
        const sl = fs * o3
        let nxp = x + nvx + sx * hx - sl * hy
        let nyp = y + nvy + sx * hy + sl * hx
        if (nxp < 0) nxp += W
        else if (nxp >= W) nxp -= W
        if (nyp < 0) nyp += H
        else if (nyp >= H) nyp -= H
        let fx = Math.fround(nxp)
        let fy = Math.fround(nyp)
        if (fx >= W) fx = 0
        if (fy >= H) fy = 0
        vx[i] = nvx
        vy[i] = nvy
        px[i] = fx
        py[i] = fy
      }
    }

    // The deposit of a range: the velocity weighted by what the trail
    // forgets, a density of 1 and the cohort's colour, in the cell.
    function deposit (from, to, persist) {
      const k = 1 - persist
      for (let i = from; i < to; i++) {
        const at = Math.floor(py[i]) * W + Math.floor(px[i])
        tx[at] += vx[i] * k
        ty[at] += vy[i] * k
        td[at] += 1
        const c = COLORS[cohort[i]]
        tr[at] += c[0]
        tg[at] += c[1]
        tb[at] += c[2]
      }
    }

    // Fused decay and 4-neighbour diffusion across all six channels in
    // one toroidal pass.
    function blurAll (k, scale) {
      for (let y = 0; y < H; y++) {
        const row = y * W
        const up = (y === 0 ? H - 1 : y - 1) * W
        const dn = (y === H - 1 ? 0 : y + 1) * W
        for (let x = 0; x < W; x++) {
          const i = row + x
          const l = x === 0 ? row + W - 1 : i - 1
          const r = x === W - 1 ? row : i + 1
          const u = up + x
          const d = dn + x
          nx[i] = (tx[i] * k + tx[u] + tx[d] + tx[l] + tx[r]) * scale
          ny[i] = (ty[i] * k + ty[u] + ty[d] + ty[l] + ty[r]) * scale
          nd[i] = (td[i] * k + td[u] + td[d] + td[l] + td[r]) * scale
          nr[i] = (tr[i] * k + tr[u] + tr[d] + tr[l] + tr[r]) * scale
          ng[i] = (tg[i] * k + tg[u] + tg[d] + tg[l] + tg[r]) * scale
          nb[i] = (tb[i] * k + tb[u] + tb[d] + tb[l] + tb[r]) * scale
        }
      }
    }

    // A tenth of a cohort's entities onto a ring about a random point.
    function bloom (c) {
      const cx = rand() * W
      const cy = rand() * H
      const r = 4 + 3 * rand()
      for (let i = c; i < N; i += COHORTS) if (rand() < 0.1) ring(i, cx, cy, r)
    }

    // Flow added to the cells about (x, y): direction (dx, dy) times
    // amount, a density of about a tenth of it, in cohort c's colour.
    function paint (x, y, dx, dy, amount, radius, c) {
      const r = Math.ceil(radius)
      const col = COLORS[c]
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          const f = 1 - Math.sqrt(i * i + j * j) / (radius + 0.5)
          if (f <= 0) continue
          let cx = Math.floor(x) + i
          let cy = Math.floor(y) + j
          cx = ((cx % W) + W) % W
          cy = ((cy % H) + H) % H
          const at = cy * W + cx
          tx[at] += dx * amount * f
          ty[at] += dy * amount * f
          td[at] += 0.4 * f
          tr[at] += 0.4 * f * col[0]
          tg[at] += 0.4 * f * col[1]
          tb[at] += 0.4 * f * col[2]
        }
      }
    }

    // How well cohort c's entities follow the trail under them: the mean
    // cosine between velocity and flow over the entities on a cell with
    // flow.
    function alignment (c) {
      let sum = 0
      let n = 0
      const end = c === SUB ? TOTAL : N
      for (let i = c === SUB ? N : c; i < end; i += c === SUB ? 1 : COHORTS) {
        const at = Math.floor(py[i]) * W + Math.floor(px[i])
        const f = Math.sqrt(tx[at] * tx[at] + ty[at] * ty[at])
        const s = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i])
        if (f < 1e-4 || s < 1e-4) continue
        sum += (tx[at] * vx[i] + ty[at] * vy[i]) / (f * s)
        n++
      }
      return n ? sum / n : -1
    }

    // Make cohort c's rule the parent of all, the goals mutants of it at
    // the settle amount.
    function adopt (c) {
      parent = new Float32Array(rules[c])
      for (let k = 0; k < COHORTS; k++) mutate(parent, P.AMOUNT_SETTLE, rand, goals[k], P)
      w.selected = c
    }

    // The nearest entity to a cell point, by the wrapped distance, among
    // the entities updated: its index, or -1.
    function nearest (x, y) {
      let best = -1
      let bd = Infinity
      for (let i = 0; i < w.active; i++) {
        let dx = Math.abs(px[i] - x)
        let dy = Math.abs(py[i] - y)
        if (dx > W / 2) dx = W - dx
        if (dy > H / 2) dy = H - dy
        const d = dx * dx + dy * dy
        if (d < bd) {
          bd = d
          best = i
        }
      }
      return best
    }

    w.nearest = nearest
    w.paint = paint
    w.place = place
    w.ring = ring

    // The pointer's drag: flow along the segment from (x0, y0) to
    // (x1, y1) in cells, the direction of the drag.
    w.brush = function (x0, y0, x1, y1) {
      const dx = x1 - x0
      const dy = y1 - y0
      const len = Math.sqrt(dx * dx + dy * dy)
      if (len < 1e-6) return
      const n = Math.max(1, Math.ceil(len / 0.7))
      const amount = P.BRUSH_FLOW * Math.min(1, len / 2)
      for (let k = 1; k <= n; k++) paint(x0 + dx * k / n, y0 + dy * k / n, dx / len, dy / len, amount, P.BRUSH_R, w.newest)
    }

    // A click: the cohort of the nearest entity becomes the parent.
    w.pick = function (x, y) {
      const i = nearest(x, y)
      if (i < 0) return -1
      adopt(cohort[i])
      return cohort[i]
    }

    // Selection: the cohort whose entities follow the trail under them
    // best becomes the parent of all, and the settle begins.
    w.select = function () {
      let best = 0
      let score = -2
      for (let c = 0; c < COHORTS; c++) {
        const a = alignment(c)
        if (a > score) {
          score = a
          best = c
        }
      }
      adopt(best)
      w.hazard = 0
      return best
    }

    // An event of the session (synth.since): kind 1 output, 2 tool call
    // of class cls, 3 prompt, 4 stop, 5 subagent, 6 compaction.
    w.event = function (kind, cls) {
      if (kind === 1) {
        if (w.strokes.length >= 6) w.strokes.shift()
        w.strokes.push({ x: 0, y: 4 + rand() * (H - 8), dir: rand() < 0.5 ? -1 : 1, wob: 2 * Math.PI * rand() })
      } else if (kind === 2) {
        const c = cls >= 0 && cls < COHORTS ? cls | 0 : 0
        mutate(parent, P.AMOUNT_TOOL, rand, goals[c], P)
        bloom(c)
        w.newest = c
        w.hazard = Math.max(w.hazard, P.HAZARD * 0.5)
      } else if (kind === 3) {
        for (let c = 0; c < COHORTS; c++) mutate(parent, P.AMOUNT_PROMPT, rand, goals[c], P)
        w.hazard = P.HAZARD
      } else if (kind === 4) {
        w.select()
      } else if (kind === 5) {
        const r = randomRule(rand, P)
        rules[SUB].set(r)
        goals[SUB].set(r)
        const cx = rand() * W
        const cy = rand() * H
        for (let i = N; i < TOTAL; i++) ring(i, cx, cy, 3 + 2 * rand())
        w.subLeft = P.SUB_LIFE
        w.newest = SUB
      } else if (kind === 6) {
        w.compact = P.COMPACT_S
      }
    }

    // One step of DT simulated seconds. wall: the seconds of the clock
    // the step stands for (DT when missing), which the timers of the
    // session's effects run on, so a busy session's extra steps do not
    // shorten them.
    w.step = function (wall = DT) {
      const calm = w.calm
      const drag = P.DRAG + (P.DRAG_IDLE - P.DRAG) * calm
      let persist = w.persistence + (P.PERSIST_IDLE - w.persistence) * calm
      if (w.compact > 0) {
        // A rise and fall of 0.3 s each end, so no frame jumps.
        const e = Math.min(1, w.compact / 0.3, (P.COMPACT_S - w.compact) / 0.3 + 0.001)
        persist -= P.COMPACT_DROP * Math.max(0, e)
        w.compact = Math.max(0, w.compact - wall)
      }
      const force = w.force * (1 - 0.7 * calm)
      const gain = w.gain
      // The rules ease toward their goals.
      const ease = 1 - Math.exp(-wall / (P.EASE_S / 3))
      for (let c = 0; c <= COHORTS; c++) {
        const r = rules[c]
        const g = goals[c]
        for (let k = 0; k < RULE_LEN; k++) r[k] += (g[k] - r[k]) * ease
      }
      const sub = w.subLeft > 0
      move(0, w.active, drag, force, gain)
      if (sub) move(N, TOTAL, drag, force, gain)
      // Strokes, resets, then the deposit, so the order of entities does
      // not change what any of them read.
      for (let s = w.strokes.length - 1; s >= 0; s--) {
        const st = w.strokes[s]
        st.x += P.STROKE_SPEED
        st.wob += 0.15
        if (st.x >= W) {
          w.strokes.splice(s, 1)
          continue
        }
        const y = st.y + 1.5 * Math.sin(st.wob)
        paint(st.dir > 0 ? st.x : W - st.x, y, st.dir, 0.3 * Math.sin(st.wob), P.STROKE_FLOW, P.STROKE_HALF, w.newest)
      }
      hazardDebt += w.hazard * w.active
      while (hazardDebt >= 1) {
        hazardDebt -= 1
        scatter(Math.floor(rand() * w.active))
      }
      deposit(0, w.active, persist)
      if (sub) deposit(N, TOTAL, persist)
      const scale = persist / (4 + P.DIFFUSE_K)
      blurAll(P.DIFFUSE_K, scale)
      let t = tx
      tx = nx
      nx = t
      t = ty
      ty = ny
      ny = t
      t = td
      td = nd
      nd = t
      t = tr
      tr = nr
      nr = t
      t = tg
      tg = ng
      ng = t
      t = tb
      tb = nb
      nb = t
      if (sub) {
        w.subLeft -= wall
        if (w.subLeft <= 0) w.subLeft = 0
      }
      w.time += DT
      w.steps++
    }

    // Numbers that say whether the picture is alive: the share of cells
    // holding more than half the mean density, the spread of the density
    // (zero for a uniform one), the share of the density in the densest
    // hundredth of the cells (a collapse to points holds nearly all of
    // it), the mean speed, the share of entities at the speed limit and
    // the largest density.
    w.metrics = function () {
      let sum = 0
      let sq = 0
      let top = 0
      for (let i = 0; i < CELLS; i++) {
        const d = td[i]
        sum += d
        sq += d * d
        if (d > top) top = d
      }
      const mean = sum / CELLS
      let lit = 0
      for (let i = 0; i < CELLS; i++) if (td[i] > 0.5 * mean) lit++
      const sorted = Float32Array.from(td).sort()
      let head = 0
      for (let i = CELLS - Math.floor(CELLS / 100); i < CELLS; i++) head += sorted[i]
      let sp = 0
      let fast = 0
      for (let i = 0; i < w.active; i++) {
        const s = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i])
        sp += s
        if (s > 0.97 * P.MAX_SPEED) fast++
      }
      return { lit: lit / CELLS, density: sum, cv: Math.sqrt(Math.max(0, sq / CELLS - mean * mean)) / (mean || 1), head: head / (sum || 1), speed: sp / w.active, fast: fast / w.active, top }
    }

    return w
  }

  // The renderer. Steps a second at rest, the cap on steps a frame (the
  // 0.1 s bound on dt at the busy rate is 8), and the share of a core the
  // simulation and the picture may take before half the entities stop.
  const STEP_CAP = 10
  const BUDGET = 0.25
  // Pixels a press moves before it is a drag and not a click.
  const DRAG_PX = 5
  // The tone curve: brightness asinh(TONE_K len) / asinh(TONE_K TONE_REF)
  // of the colour's length len, so hue holds as a cell brightens.
  const TONE_K = 0.5
  const TONE_REF = 40
  const TONE_NORM = Math.asinh(TONE_K * TONE_REF)
  // The share of a cell's colour that its flow's direction tints, at
  // most, and the flow at which the tint is half that.
  const TINT = 0.35
  const TINT_FLOW = 0.15
  // The ground, 0..255.
  const GROUND = [3, 5, 11]

  // 64 hues of one lightness and chroma around the circle, for a flow's
  // direction, as 0..1 triples.
  const HUES = 64
  const HUE_RGB = new Float32Array(3 * HUES)
  for (let k = 0; k < HUES; k++) {
    const h = 360 * k / HUES
    const rgb = Color && Color.oklch
      ? Color.oklch(0.72, 0.11, h).map(v => v / 255)
      : [0, 1, 2].map(j => 0.5 + 0.35 * Math.cos(2 * Math.PI * (h / 360 + j / 3)))
    HUE_RGB.set(rgb, 3 * k)
  }

  // A subtle vignette baked into a table of the grid, 1 at the centre
  // and 0.72 in the corners.
  const VIGNETTE = new Float32Array(CELLS)
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const u = (x + 0.5) / GRID_W - 0.5
      const v = ((y + 0.5) / GRID_H - 0.5) * GRID_H / GRID_W
      const r2 = (u * u + v * v) / (0.25 + 0.25 * (GRID_H / GRID_W) * (GRID_H / GRID_W))
      VIGNETTE[y * GRID_W + x] = 1 - 0.28 * r2 * r2
    }
  }

  // The grid as colours into pix (0xAABBGGRR words), dimmed by dim.
  // Adds subtle velvet-floor contrast separation, vibrant chroma lift,
  // directional micro-relief, and bioluminescent vein-crest highlights.
  function paintGrid (w, pix, dim) {
    const { tx, ty, td, tr, tg, tb } = w
    for (let y = 0; y < GRID_H; y++) {
      const row = y * GRID_W
      const up = (y === 0 ? GRID_H - 1 : y - 1) * GRID_W
      const dn = (y === GRID_H - 1 ? 0 : y + 1) * GRID_W
      for (let x = 0; x < GRID_W; x++) {
        const i = row + x
        const d = td[i]
        const vg = VIGNETTE[i] * dim
        let r = GROUND[0] * vg
        let g = GROUND[1] * vg
        let b = GROUND[2] * vg
        if (d > 1e-3) {
          // Mean cohort colour, enriched by flow-direction Oklch tint.
          const invD = 1 / d
          let cr = tr[i] * invD
          let cg = tg[i] * invD
          let cb = tb[i] * invD
          const fx = tx[i]
          const fy = ty[i]
          const f = Math.sqrt(fx * fx + fy * fy)
          if (f > 1e-5) {
            const t = TINT * f / (f + TINT_FLOW)
            let k = Math.round(Math.atan2(fy, fx) * (HUES / (2 * Math.PI)))
            if (k < 0) k += HUES
            k = 3 * (k % HUES)
            cr += (HUE_RGB[k] - cr) * t
            cg += (HUE_RGB[k + 1] - cg) * t
            cb += (HUE_RGB[k + 2] - cb) * t
          }
          // Gentle saturation boost so mixed junctions stay jewel-toned.
          const mid = (cr + cg + cb) * 0.333333
          cr = mid + (cr - mid) * 1.18
          cg = mid + (cg - mid) * 1.18
          cb = mid + (cb - mid) * 1.18
          if (cr < 0) cr = 0
          if (cg < 0) cg = 0
          if (cb < 0) cb = 0
          const n = Math.sqrt(cr * cr + cg * cg + cb * cb)
          if (n > 1e-6) {
            // Gentle velvet-floor roll-off keeps inter-vein space deep dark
            // while preserving delicate connecting silk bridges.
            const dEff = (d * d) / (d + 0.16)
            const s = 264 * vg * Math.asinh(TONE_K * dEff * n) / (TONE_NORM * n)
            r += cr * s
            g += cg * s
            b += cb * s
            // Smooth directional gel-tube relief and luminous ridge crest.
            const dl = td[x === 0 ? row + GRID_W - 1 : i - 1]
            const dr = td[x === GRID_W - 1 ? row : i + 1]
            const du = td[up + x]
            const dd = td[dn + x]
            const gx = dr - dl
            const gy = dd - du
            const lap = d - 0.25 * (dl + dr + du + dd)
            const spec = (-gx * 0.65 - gy * 0.75) / (0.95 + d * 0.46)
            const ridge = lap > 0 ? lap / (0.95 + d * 0.36) : 0
            const hi = ((spec > 0 ? spec * 0.28 : 0) + ridge * 0.36) * (d < 2.2 ? d / 2.2 : 1) * vg * 102
            if (hi > 0.2) {
              r += hi * (0.7 + 0.3 * cr)
              g += hi * (0.75 + 0.25 * cg)
              b += hi * (0.85 + 0.15 * cb)
            }
          }
        }
        pix[i] = 0xff000000 | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r)
      }
    }
  }

  // Crisp bright CSS strings for full-resolution cohort micro-sparks.
  const SPARK_CSS = COLORS.map(([r, g, b]) =>
    `rgb(${Math.min(255, Math.round(r * 210 + 70))}, ${Math.min(255, Math.round(g * 210 + 70))}, ${Math.min(255, Math.round(b * 210 + 70))})`
  )

  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now())

  // The mode: (canvas, env) to { draw, pointer, probe }. The grid is
  // drawn into an ImageData on a CPU canvas, upscaled onto a full-pane
  // CPU layer with crisp living scout sparks and optical bloom, and
  // blitted once to the pane.
  function create (canvas) {
    const out = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d')
    const doc = typeof document !== 'undefined' ? document : null
    const Finish = root.VizFinish || null
    const buf = doc ? doc.createElement('canvas') : null
    const layer = doc ? doc.createElement('canvas') : null
    const lg = layer ? layer.getContext('2d', { willReadFrequently: true }) : null
    const bloom = doc && Finish ? new Finish.Bloom(5) : null
    let bg = null
    let img = null
    let pix = null
    if (buf) {
      buf.width = GRID_W
      buf.height = GRID_H
      bg = buf.getContext('2d', { willReadFrequently: true })
      img = bg.createImageData(GRID_W, GRID_H)
      pix = new Uint32Array(img.data.buffer)
    }
    const sim = world({ seed: (Math.random() * 4294967296) >>> 0 })
    const P = sim.P
    const mark = {}
    // Steps owed, the eased drive, the cost of a frame as a share of its
    // time, and the counts the probe reports.
    let owed = 0
    let force = 1
    let gain = 1
    let cost = 0
    let press = null
    let ow = 0
    let oh = 0
    let events = 0
    let presses = 0
    let strokes = 0
    let picks = 0
    let shed = 0

    // The grid's place on a pane w by h: the scale and the offsets.
    function view (w, h) {
      const s = Math.max(w / GRID_W, h / GRID_H)
      return { s, ox: (w - GRID_W * s) / 2, oy: (h - GRID_H * s) / 2 }
    }

    // A pane pixel to a grid point, or null before the pane has a size.
    function cell (x, y) {
      const w = canvas.width
      const h = canvas.height
      if (!(w >= 4 && h >= 4)) return null
      const v = view(w, h)
      const gx = (x - v.ox) / v.s
      const gy = (y - v.oy) / v.s
      return [((gx % GRID_W) + GRID_W) % GRID_W, ((gy % GRID_H) + GRID_H) % GRID_H]
    }

    return {
      draw (synth, dt) {
        const w = canvas.width
        const h = canvas.height
        if (w < 4 || h < 4) return
        const t0 = clock()
        const span = Math.min(0.1, Math.max(0, dt))
        const L = synth.level || {}
        for (const e of synth.since(mark)) {
          sim.event(e.kind, e.cls)
          events++
        }
        // The drive eases over about a third of a second.
        const k = 1 - Math.exp(-span * 3)
        force += (0.6 + 0.8 * Math.min(1.5, L.bass || 0) - force) * k
        gain += (0.7 + 0.6 * Math.min(1.5, L.treble || 0) - gain) * k
        sim.force = force
        sim.gain = gain
        sim.calm = Math.min(1, Math.max(0, L.idle || 0))
        // Whole steps at the rate the session sets, the same a second at
        // any frame rate.
        const rate = P.STEP_HZ + P.BUSY_HZ * Math.min(1, Math.max(0, L.busy || 0))
        owed += span * rate
        let n = 0
        while (owed >= 1 && n < STEP_CAP) {
          sim.step(1 / rate)
          owed -= 1
          n++
        }
        if (n === STEP_CAP) owed = 0

        if (pix && lg) {
          paintGrid(sim, pix, 1 - 0.35 * sim.calm)
          bg.putImageData(img, 0, 0)
          if (w !== ow || h !== oh) {
            ow = w
            oh = h
            layer.width = w
            layer.height = h
          }
          const v = view(w, h)
          lg.globalCompositeOperation = 'source-over'
          lg.globalAlpha = 1
          lg.imageSmoothingEnabled = true
          lg.drawImage(buf, 0, 0, GRID_W, GRID_H, v.ox, v.oy, GRID_W * v.s, GRID_H * v.s)

          // Subtle full-resolution velocity-aligned hairlines flowing along the veins.
          const sparkA = 0.24 * (1 - 0.45 * sim.calm)
          if (sparkA > 0.04) {
            const spThresh2 = (0.48 * P.MAX_SPEED) * (0.48 * P.MAX_SPEED)
            const pxA = sim.px
            const pyA = sim.py
            const vxA = sim.vx
            const vyA = sim.vy
            const active = sim.active
            const tail = v.s * 1.1
            lg.globalCompositeOperation = 'lighter'
            lg.globalAlpha = sparkA
            lg.lineWidth = Math.max(0.85, v.s * 0.22)
            lg.lineCap = 'round'
            for (let c = 0; c <= COHORTS; c++) {
              if (c === SUB && sim.subLeft <= 0) continue
              lg.strokeStyle = SPARK_CSS[c]
              lg.beginPath()
              const from = c === SUB ? sim.N : c
              const end = c === SUB ? sim.N + SUB_N : active
              const step = c === SUB ? 3 : COHORTS * 3
              for (let i = from; i < end; i += step) {
                const svx = vxA[i]
                const svy = vyA[i]
                if (svx * svx + svy * svy < spThresh2) continue
                const sx = v.ox + pxA[i] * v.s
                const sy = v.oy + pyA[i] * v.s
                if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue
                lg.moveTo(sx, sy)
                lg.lineTo(sx - svx * tail, sy - svy * tail)
              }
              lg.stroke()
            }
            lg.globalAlpha = 1
            lg.globalCompositeOperation = 'source-over'
          }

          // Subtle luminous aura under an active pointer brush drag.
          if (press && press.drag) {
            const col = COLORS[sim.newest] || COLORS[0]
            const rad = Math.max(18, P.BRUSH_R * v.s * 2.2)
            const gr = lg.createRadialGradient(press.x, press.y, 0, press.x, press.y, rad)
            gr.addColorStop(0, `rgba(${Math.round(col[0] * 255)}, ${Math.round(col[1] * 255)}, ${Math.round(col[2] * 255)}, 0.28)`)
            gr.addColorStop(1, 'rgba(0, 0, 0, 0)')
            lg.globalCompositeOperation = 'lighter'
            lg.fillStyle = gr
            lg.beginPath()
            lg.arc(press.x, press.y, rad, 0, Math.PI * 2)
            lg.fill()
            lg.globalCompositeOperation = 'source-over'
          }

          if (bloom) {
            bloom.apply(lg, layer, w, h, {
              threshold: 1,
              strength: 0.44 + 0.1 * Math.min(1, L.treble || 0),
              wide: 0.65,
              tight: 0.46
            })
          }

          out.drawImage(layer, 0, 0)
        }

        // Shed load: half the entities while a frame costs more than the
        // budget of its time, all again once it costs under half.
        if (span > 0) {
          cost += ((clock() - t0) / (1000 * span) - cost) * 0.1
          if (cost > BUDGET && sim.active === sim.N) {
            sim.active = sim.N >> 1
            shed++
          } else if (cost < 0.5 * BUDGET && sim.active < sim.N) {
            sim.active = sim.N
          }
        }
      },

      // A drag paints flow along its path, a click makes the cohort of
      // the entity nearest it the parent of all.
      pointer (kind, x, y, down) {
        if (kind === 'wheel') return
        const c = cell(x, y)
        if (!c) return
        if (kind === 'down') {
          presses++
          press = { x, y, cx: c[0], cy: c[1], drag: false }
          return
        }
        if (!press) return
        if (down && kind !== 'up') {
          if (!press.drag && Math.hypot(x - press.x, y - press.y) >= DRAG_PX) {
            press.drag = true
            strokes++
          }
          if (press.drag) {
            press.x = x
            press.y = y
            let dx = c[0] - press.cx
            let dy = c[1] - press.cy
            if (dx > GRID_W / 2) dx -= GRID_W
            else if (dx < -GRID_W / 2) dx += GRID_W
            if (dy > GRID_H / 2) dy -= GRID_H
            else if (dy < -GRID_H / 2) dy += GRID_H
            sim.brush(press.cx, press.cy, press.cx + dx, press.cy + dy)
            press.cx = c[0]
            press.cy = c[1]
          }
          return
        }
        if (!press.drag) {
          sim.pick(c[0], c[1])
          picks++
        }
        press = null
      },

      // For the tests and the live checks.
      probe () {
        return { time: sim.time, steps: sim.steps, active: sim.active, shed, events, presses, strokes, picks, selected: sim.selected, cost }
      },

      world: sim
    }
  }

  const api = { world, create, rng, mutate, randomRule, bias, steer, evalRule, paintGrid, DEFAULTS, GRID_W, GRID_H, COHORTS, CENTRES, RULE_LEN, SUB, SUB_N, COLORS, STEP_CAP, BUDGET }
  if (typeof module === 'object' && module.exports) module.exports = api
  else (root.VizCanvas = root.VizCanvas || {}).trails = create
})(typeof window !== 'undefined' ? window : this)
