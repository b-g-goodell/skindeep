'use strict'
// Trails (decision 0015): Fluoddity's mechanism on the CPU, coupled to a
// continuous five-stage closed-eye perceptual renderer grounded in visual
// neuroscience:
//   Stage 0 (rest): low-contrast behind-the-eyes eigengrau and phosphenes
//   Stage 1 (low activity): domain-warped marbled fluids and glossy surfaces
//   Stage 2 (moderate activity): flow-aligned woven fabrics, hexagonal
//     Turing planforms, and lush organic botanical fronds and blooms
//   Stage 3 (high activity): Bressloff-Cowan V1 retino-cortical log-polar
//     spirals/tunnels, conformal multi-octave hyperbolic fractals, sacred
//     filigree lace, and pareidolic ocelli
//   Stage 4 (peak activity): bilateral symmetry vault and sculptural
//     translucent dancing figures woven from silk-light ribbons and QRI
//     prismatic motion-echo tracers
//
// Entities have no pair force. Each leaves a trail that is a flow field,
// reads the field at two sensors left and right of its heading, and an 80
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
  const HI_W = 240
  const HI_H = 135
  const COHORTS = 6
  const CENTRES = 10
  const RULE_LEN = CENTRES * 8
  // Entities of the seventh, short lived cohort that a subagent starts.
  const SUB = COHORTS
  const SUB_N = 600
  const TAU = Math.PI * 2
  const GOLDEN_ANGLE = 2.399963229728653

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

  // Cortical excitability ascent/descent envelope parameters (seconds).
  // Fast wake lifts out of eigengrau into fluids; sustained work climbs
  // smoothly through fabrics, plants, fractals and dancing figures; rest
  // dissolves smoothly back to behind-the-eyes eigengrau.
  const TRIP_DEFAULTS = {
    ATTACK_S: 2.2,
    BUILD_S: 16.0,
    DECAY_S: 6.0,
    IDLE_DECAY_S: 4.0,
    BURST_DECAY_S: 4.8
  }

  // Curated symmetry orders and conformal log-polar harmonic families
  // (tunnels, logarithmic spirals, hyperbolic honeycombs and rosettes).
  const SYM_ORDERS = [6, 8, 10, 12, 6, 8]
  const FRAC_MODES = [
    { uFreq: 1.9, vFreq: 1.5, twist: 0.82 },
    { uFreq: 2.3, vFreq: 1.2, twist: 1.25 },
    { uFreq: 1.7, vFreq: 2.0, twist: 0.45 },
    { uFreq: 2.1, vFreq: 1.7, twist: 1.02 }
  ]

  // Curated rich jewel palettes (Inigo Quilez cosine-palette parameters):
  // deep ultraviolet/emerald/gold, sapphire/magenta/amber, orchid/jade/coral.
  const JEWEL_PALETTES = [
    { a: [0.46, 0.38, 0.52], b: [0.44, 0.38, 0.42], c: [1.0, 1.0, 1.0], d: [0.04, 0.28, 0.56] },
    { a: [0.48, 0.42, 0.48], b: [0.46, 0.40, 0.44], c: [1.0, 1.0, 0.85], d: [0.82, 0.16, 0.46] },
    { a: [0.44, 0.46, 0.48], b: [0.44, 0.40, 0.44], c: [1.0, 0.9, 1.0], d: [0.32, 0.58, 0.18] }
  ]

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v)
  const clampTo = (v, m) => (v < -m ? -m : v > m ? m : v)
  function smoothstep (a, b, x) {
    const t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }

  // Smooth stage weights from continuous cortical excitability trip in [0, 1].
  function stages (trip) {
    const t = clamp01(trip)
    return {
      trip: t,
      eigengrau: 1 - smoothstep(0.0, 0.26, t),
      fluid: smoothstep(0.05, 0.32, t),
      fabric: smoothstep(0.24, 0.50, t) * (1 - 0.30 * smoothstep(0.80, 1.0, t)),
      botanical: smoothstep(0.30, 0.56, t) * (1 - 0.22 * smoothstep(0.86, 1.0, t)),
      fractal: smoothstep(0.52, 0.82, t),
      bilateral: smoothstep(0.72, 0.94, t),
      figures: smoothstep(0.76, 0.95, t),
      chorus: smoothstep(0.88, 1.0, t)
    }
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
  for (let i = 0; i < TABLE; i++) SIN[i] = Math.sin(TAU * i / TABLE)
  const TO_INDEX = TABLE / TAU
  const TURNS = TABLE * 1024
  const QUARTER = TABLE / 4
  const fastSin = rad => SIN[((rad * TO_INDEX + TURNS) | 0) & 1023]
  const fastCos = rad => SIN[((rad * TO_INDEX + TURNS + QUARTER) | 0) & 1023]

  // Fast asinh lookup table for the tone curve (eliminates Math.asinh in
  // the per-pixel inner loop).
  const ASINH_N = 1024
  const ASINH_MAX = 40
  const ASINH_SCALE = (ASINH_N - 1) / ASINH_MAX
  const ASINH_LUT = new Float32Array(ASINH_N)
  for (let i = 0; i < ASINH_N; i++) ASINH_LUT[i] = Math.asinh(i / ASINH_SCALE)
  function fastAsinh (x) {
    if (x <= 0) return 0
    if (x >= ASINH_MAX) return Math.asinh(x)
    const f = x * ASINH_SCALE
    const i = f | 0
    return ASINH_LUT[i] + (ASINH_LUT[i + 1] - ASINH_LUT[i]) * (f - i)
  }

  // Fast approximation of atan2(y, x) mapped into [0, HUES - 1] (zero trig).
  const HUES = 64
  function fastHueBin (fy, fx) {
    const ax = fx < 0 ? -fx : fx
    const ay = fy < 0 ? -fy : fy
    let ang
    if (ax >= ay) {
      const r = ay / (ax + 1e-9)
      ang = r * (0.785398 + 0.273 * (1 - r))
    } else {
      const r = ax / (ay + 1e-9)
      ang = 1.570796 - r * (0.785398 + 0.273 * (1 - r))
    }
    if (fx < 0) ang = Math.PI - ang
    if (fy < 0) ang = TAU - ang
    return ((ang * (HUES / TAU)) | 0) & (HUES - 1)
  }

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
      // sensor gain factor, calm of an idle session (0 to 1), and the
      // psychedelic cortical depth trip (0 rest eigengrau to 1 peak).
      force: 1,
      gain: 1,
      calm: 0,
      trip: 0,
      // Visionary motif parameters evolved smoothly on prompts/events.
      symOrder: SYM_ORDERS[Math.floor(rand() * SYM_ORDERS.length)],
      symTarget: SYM_ORDERS[Math.floor(rand() * SYM_ORDERS.length)],
      symMix: 0,
      fracIdx: Math.floor(rand() * FRAC_MODES.length),
      palIdx: Math.floor(rand() * JEWEL_PALETTES.length),
      paletteShift: rand(),
      spiralSign: rand() < 0.5 ? 1 : -1,
      dancePhase: rand() * TAU,
      danceStyle: Math.floor(rand() * 3),
      // Recent tool bloom sites { x, y, c, age } for botanical sprouting.
      blooms: [],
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

    const ca = Math.cos(P.SENSOR_ANGLE)
    const sa = Math.sin(P.SENSOR_ANGLE)
    let hazardDebt = 0

    // Put entity i on a ring of radius r about (cx, cy), at rest, drifting
    // outward slowly, so that its colour blooms from a point.
    function ring (i, cx, cy, r) {
      const a = TAU * rand()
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
      const a = TAU * rand()
      const s = 0.1 + 0.2 * rand()
      vx[i] = s * Math.cos(a)
      vy[i] = s * Math.sin(a)
    }

    for (let i = 0; i < TOTAL; i++) scatter(i)

    // One range of entities: read the flow at both sensors, steer, move.
    // Inline the mirrored Fourier rule (bit-identical to steer/evalRule)
    // to eliminate per-entity function and scratch-array overhead.
    function move (from, to, drag, force, gain, swirl) {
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
      const halfW = W * 0.5
      const halfH = H * 0.5
      const swirlA = swirl * 0.016
      const swirlPh = w.time * 0.42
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
        if (swirlA > 1e-5) {
          const dx = (x - halfW) / halfH
          const dy = (y - halfH) / halfH
          const invR = 1 / Math.sqrt(dx * dx + dy * dy + 0.22)
          const wave = sin[(((dx * 3.0 + dy * 2.3 + swirlPh) * TO_INDEX) | 0) & 1023]
          nvx += swirlA * (-dy * invR * w.spiralSign + 0.35 * wave)
          nvy += swirlA * (dx * invR * w.spiralSign - 0.28 * wave)
        }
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
      w.blooms.push({ x: cx, y: cy, c, age: 0 })
      if (w.blooms.length > 10) w.blooms.shift()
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
        w.strokes.push({ x: 0, y: 4 + rand() * (H - 8), dir: rand() < 0.5 ? -1 : 1, wob: TAU * rand() })
      } else if (kind === 2) {
        const c = cls >= 0 && cls < COHORTS ? cls | 0 : 0
        mutate(parent, P.AMOUNT_TOOL, rand, goals[c], P)
        bloom(c)
        w.newest = c
        w.hazard = Math.max(w.hazard, P.HAZARD * 0.5)
      } else if (kind === 3) {
        for (let c = 0; c < COHORTS; c++) mutate(parent, P.AMOUNT_PROMPT, rand, goals[c], P)
        w.hazard = P.HAZARD
        w.symTarget = SYM_ORDERS[Math.floor(rand() * SYM_ORDERS.length)]
        w.fracIdx = (w.fracIdx + 1) % FRAC_MODES.length
        w.palIdx = (w.palIdx + 1) % JEWEL_PALETTES.length
        w.paletteShift = (w.paletteShift + 0.19 + 0.17 * rand()) % 1
        w.spiralSign = rand() < 0.5 ? 1 : -1
        w.danceStyle = (w.danceStyle + 1) % 3
      } else if (kind === 4) {
        w.select()
      } else if (kind === 5) {
        const r = randomRule(rand, P)
        rules[SUB].set(r)
        goals[SUB].set(r)
        const cx = rand() * W
        const cy = rand() * H
        for (let i = N; i < TOTAL; i++) ring(i, cx, cy, 3 + 2 * rand())
        w.blooms.push({ x: cx, y: cy, c: SUB, age: 0 })
        if (w.blooms.length > 10) w.blooms.shift()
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
      if (w.symOrder !== w.symTarget) {
        w.symMix += wall * 0.35
        if (w.symMix >= 1) {
          w.symOrder = w.symTarget
          w.symMix = 0
        }
      }
      const sub = w.subLeft > 0
      const swirl = w.trip > 0.42 ? smoothstep(0.42, 0.96, w.trip) : 0
      move(0, w.active, drag, force, gain, swirl)
      if (sub) move(N, TOTAL, drag, force, gain, swirl)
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
      for (let b = w.blooms.length - 1; b >= 0; b--) {
        w.blooms[b].age += wall
        if (w.blooms[b].age > 14) w.blooms.splice(b, 1)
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
      w.dancePhase += wall * (0.58 + 0.52 * w.trip)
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
  // Ground colours (0..255): deep obsidian-violet for psychedelic contrast,
  // warm scotopic eigengrau for behind-the-eyes rest.
  const GROUND_TRIP = [4, 2, 11]
  const GROUND_REST = [12, 11, 18]

  // 64 hues of one lightness and chroma around the circle, for a flow's
  // direction, as 0..1 triples.
  const HUE_RGB = new Float32Array(3 * HUES)
  for (let k = 0; k < HUES; k++) {
    const h = 360 * k / HUES
    const rgb = Color && Color.oklch
      ? Color.oklch(0.68, 0.14, h).map(v => v / 255)
      : [0, 1, 2].map(j => 0.5 + 0.38 * Math.cos(TAU * (h / 360 + j / 3)))
    HUE_RGB.set(rgb, 3 * k)
  }

  // Precomputed 256-entry jewel tables for each curated psychedelic palette
  // (rich chroma, dark-indigo valleys to emerald/magenta/amber-gold crests,
  // never washed-out pastel cyan).
  const PAL_N = 256
  const PAL_TABLES = JEWEL_PALETTES.map(spec => {
    const tbl = new Float32Array(3 * PAL_N)
    for (let k = 0; k < PAL_N; k++) {
      const u = k / PAL_N
      let r, g, b
      if (Color && Color.cosinePalette) {
        const rgb = Color.cosinePalette(u, spec.a, spec.b, spec.c, spec.d)
        r = rgb[0] / 255
        g = rgb[1] / 255
        b = rgb[2] / 255
      } else {
        r = clamp01(spec.a[0] + spec.b[0] * Math.cos(TAU * (spec.c[0] * u + spec.d[0])))
        g = clamp01(spec.a[1] + spec.b[1] * Math.cos(TAU * (spec.c[1] * u + spec.d[1])))
        b = clamp01(spec.a[2] + spec.b[2] * Math.cos(TAU * (spec.c[2] * u + spec.d[2])))
      }
      // Deepen chromatic purity slightly so blends stay jewel-toned.
      const m = (r + g + b) * 0.333333
      tbl[3 * k] = clamp01(m + (r - m) * 1.28)
      tbl[3 * k + 1] = clamp01(m + (g - m) * 1.28)
      tbl[3 * k + 2] = clamp01(m + (b - m) * 1.28)
    }
    return tbl
  })

  // Precomputed per-pixel polar, log-polar, aspect-normalized coordinates
  // and vignette tables, cached by resolution.
  const GEOM_CACHE = new Map()
  function geomFor (W, H) {
    const key = W * 4096 + H
    let g = GEOM_CACHE.get(key)
    if (g) return g
    const n = W * H
    const vig = new Float32Array(n)
    const nx = new Float32Array(n)
    const ny = new Float32Array(n)
    const rad = new Float32Array(n)
    const ang = new Float32Array(n)
    const logR = new Float32Array(n)
    const gxBase = new Float32Array(n)
    const gyBase = new Float32Array(n)
    const baseCell = new Int32Array(n)
    const aspect = W / H
    const r2Max = 0.25 + 0.25 / (aspect * aspect)
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H - 0.5
      const gy = (y + 0.5) * GRID_H / H - 0.5
      const sy0 = ((gy | 0) % GRID_H + GRID_H) % GRID_H
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const u = (x + 0.5) / W - 0.5
        const px = u * aspect * 2
        const py = v * 2
        const r = Math.sqrt(px * px + py * py)
        const r2 = (u * u + (v / aspect) * (v / aspect)) / r2Max
        vig[i] = 1 - 0.32 * r2 * r2
        nx[i] = px
        ny[i] = py
        rad[i] = r
        let a = Math.atan2(py, px)
        if (a < 0) a += TAU
        ang[i] = a
        logR[i] = Math.log(r + 0.09)
        const gx = (x + 0.5) * GRID_W / W - 0.5
        gxBase[i] = gx
        gyBase[i] = gy
        const sx0 = ((gx | 0) % GRID_W + GRID_W) % GRID_W
        baseCell[i] = sy0 * GRID_W + sx0
      }
    }
    g = { W, H, vig, nx, ny, rad, ang, logR, gxBase, gyBase, baseCell }
    GEOM_CACHE.set(key, g)
    return g
  }

  // Smooth filmic highlight compression preserving chromatic hue (never
  // clips bright regions into ugly flat cyan-white).
  function filmicRGB (r, g, b) {
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b)
    if (mx <= 178) {
      return 0xff000000 | ((b > 0 ? b | 0 : 0) << 16) | ((g > 0 ? g | 0 : 0) << 8) | (r > 0 ? r | 0 : 0)
    }
    const ex = mx - 178
    const target = 178 + (76 * ex) / (ex + 76)
    const sc = target / mx
    const rr = r > 0 ? (r * sc) | 0 : 0
    const gg = g > 0 ? (g * sc) | 0 : 0
    const bb = b > 0 ? (b * sc) | 0 : 0
    return 0xff000000 | ((bb > 255 ? 255 : bb) << 16) | ((gg > 255 ? 255 : gg) << 8) | (rr > 255 ? 255 : rr)
  }

  // Render the continuous cortical field into pix (W * H 0xAABBGGRR words).
  // Morphs seamlessly across all five perceptual stages according to trip:
  //   Stage 0: low-contrast behind-the-eyes eigengrau & drifting phosphenes
  //   Stage 1: self-advected marbled fluids, glossy surfaces & thin-film sheen
  //   Stage 2: flow-aligned embroidered silk fabric & hexagonal V1 honeycombs
  //   Stage 3: Bressloff-Cowan log-polar spirals/tunnels & multi-octave
  //     conformal hyperbolic fractals (aliasing-free, zero branch-cut seams)
  //   Stage 4: seamless Cartesian bilateral symmetry cathedral under dancers
  function paintCortical (w, pix, W, H, dim, tripOverride) {
    const trip = clamp01(tripOverride === undefined ? (w.trip || 0) : tripOverride)
    const st = stages(trip)
    const { eigengrau: wEig, fluid: wFluid, fabric: wFabric, fractal: wFractal, bilateral: wBilat } = st
    const geom = geomFor(W, H)
    const { vig, nx, ny, rad, ang, logR, gxBase, gyBase, baseCell } = geom
    const { td, tr, tg, tb, tx, ty } = w
    const t = w.time
    const pal = PAL_TABLES[(w.palIdx || 0) % PAL_TABLES.length]
    const palOff = (w.paletteShift || 0) + t * (0.012 + 0.026 * trip)

    // Smoothly transition ground from warm scotopic eigengrau at rest to
    // deep velvet obsidian-violet under psychedelic illumination.
    const gR = GROUND_TRIP[0] + (GROUND_REST[0] - GROUND_TRIP[0]) * wEig
    const gG = GROUND_TRIP[1] + (GROUND_REST[1] - GROUND_TRIP[1]) * wEig
    const gB = GROUND_TRIP[2] + (GROUND_REST[2] - GROUND_TRIP[2]) * wEig

    const chromaLift = 0.56 + 0.86 * (1 - wEig) + 0.16 * wFractal
    const restTone = 0.62 + 0.38 * (1 - wEig)
    const reliefAmp = 0.14 + 0.86 * (1 - wEig) + 0.24 * wFluid

    // Domain warp, fabric weave & conformal log-polar fractal constants.
    const warpStr = wFluid * (4.6 + 1.8 * wFabric)
    const warpPh = t * 0.38
    const wCos = fastCos(warpPh)
    const wSin = fastSin(warpPh)
    const weavePh = t * 0.95
    const symN = w.symOrder || 6
    const symSeg = TAU / symN
    const halfSeg = symSeg * 0.5
    const symRot = t * (0.085 + 0.075 * wFractal) * (w.spiralSign || 1)
    const fmSpec = FRAC_MODES[(w.fracIdx || 0) % FRAC_MODES.length]
    const tunnelDrift = t * (0.28 + 0.16 * wFractal)
    const spiralTwist = (fmSpec.twist + 0.30 * fastSin(t * 0.17)) * (w.spiralSign || 1)
    const uFreq = fmSpec.uFreq
    const vFreq = fmSpec.vFreq

    const native = W === GRID_W && H === GRID_H
    const useFluid = wFluid > 0.015
    const useFabric = wFabric > 0.015
    const useFractal = wFractal > 0.015
    const useBilat = wBilat > 0.015
    const invNorm = 1 / TONE_NORM
    const sin = SIN

    for (let y = 0; y < H; y++) {
      const row = y * W
      for (let x = 0; x < W; x++) {
        const i = row + x
        const vg = vig[i] * dim
        const bCell = baseCell[i]

        // Fast base velocity/density lookup for domain warp & relief.
        let d = td[bCell]
        let crSum = tr[bCell]
        let cgSum = tg[bCell]
        let cbSum = tb[bCell]
        let fx = tx[bCell]
        let fy = ty[bCell]

        // Stage 1: Smooth self-advected domain warp (1 bilinear sample).
        let warpMag = 0
        if (useFluid || !native) {
          let sx = gxBase[i]
          let sy = gyBase[i]
          if (useFluid) {
            warpMag = Math.sqrt(fx * fx + fy * fy)
            sx += (fx * wCos - fy * wSin) * warpStr
            sy += (fx * wSin + fy * wCos) * warpStr
          }
          // Seamless Cartesian bilateral mirror fold in Stage 4 (zero seam).
          if (useBilat) {
            const mx = GRID_W - 1 - sx
            const centerMask = 1 - smoothstep(0.28, 1.38, rad[i])
            sx += (mx - sx) * (wBilat * 0.42 * centerMask)
          }
          sx %= GRID_W
          if (sx < 0) sx += GRID_W
          sy %= GRID_H
          if (sy < 0) sy += GRID_H
          const x0 = sx | 0
          const y0 = sy | 0
          const x1 = x0 === GRID_W - 1 ? 0 : x0 + 1
          const y1 = y0 === GRID_H - 1 ? 0 : y0 + 1
          const fxx = sx - x0
          const fyy = sy - y0
          const w00 = (1 - fxx) * (1 - fyy)
          const w10 = fxx * (1 - fyy)
          const w01 = (1 - fxx) * fyy
          const w11 = fxx * fyy
          const r0 = y0 * GRID_W
          const r1 = y1 * GRID_W
          const i00 = r0 + x0
          const i10 = r0 + x1
          const i01 = r1 + x0
          const i11 = r1 + x1
          const d1 = td[i00] * w00 + td[i10] * w10 + td[i01] * w01 + td[i11] * w11
          const rS = tr[i00] * w00 + tr[i10] * w10 + tr[i01] * w01 + tr[i11] * w11
          const gS = tg[i00] * w00 + tg[i10] * w10 + tg[i01] * w01 + tg[i11] * w11
          const bS = tb[i00] * w00 + tb[i10] * w10 + tb[i01] * w01 + tb[i11] * w11
          const fx1 = tx[i00] * w00 + tx[i10] * w10 + tx[i01] * w01 + tx[i11] * w11
          const fy1 = ty[i00] * w00 + ty[i10] * w10 + ty[i01] * w01 + ty[i11] * w11
          if (native) {
            const bm = wFluid * 0.78
            d += (d1 - d) * bm
            crSum += (rS - crSum) * bm
            cgSum += (gS - cgSum) * bm
            cbSum += (bS - cbSum) * bm
            fx += (fx1 - fx) * bm
            fy += (fy1 - fy) * bm
          } else {
            d = d1
            crSum = rS
            cgSum = gS
            cbSum = bS
            fx = fx1
            fy = fy1
          }
        }

        // Stage 3 & 4: Aliasing-free Bressloff-Cowan retino-cortical
        // log-polar mapping + dihedral kaleidoscope + 3-octave conformal
        // hyperbolic fractal lattice warped organically by live flow.
        let fracLace = 0
        let fracPhase = 0
        if (useFractal) {
          // Seamless dihedral kaleidoscope fold (C0 continuous everywhere).
          const a = ang[i] + symRot
          let sec = a % symSeg
          if (sec < 0) sec += symSeg
          if (sec > halfSeg) sec = symSeg - sec

          // Log-polar conformal coordinates (u = ln(r) tunnel, v = folded angle).
          const lr = logR[i]
          const rCur = rad[i]
          const portal = rCur < 0.22 ? rCur / 0.22 : 1
          const flowWarpU = fx * 0.22 - fy * 0.14
          const flowWarpV = fy * 0.22 + fx * 0.14
          const uP = lr * uFreq - tunnelDrift + sec * spiralTwist + flowWarpU
          const vP = sec * symN * vFreq + flowWarpV

          // 3 self-similar conformal octaves in log-polar space: periodic
          // interference in (ln r, theta) projects as true scale-invariant
          // hyperbolic tunnels, logarithmic spirals, stained-glass arches
          // and Escher-like nested rosettes with smooth portal centre.
          const o1 = sin[(((uP + vP) * TO_INDEX + TURNS) | 0) & 1023] * sin[(((uP - vP) * TO_INDEX + TURNS + QUARTER) | 0) & 1023]
          const u2 = uP * 1.85 + o1 * 0.62 + t * 0.20
          const v2 = vP * 1.85 - o1 * 0.62
          const o2 = sin[(((u2 + v2 * 0.85) * TO_INDEX + TURNS) | 0) & 1023] * sin[(((u2 * 0.85 - v2) * TO_INDEX + TURNS + QUARTER) | 0) & 1023] * portal
          const u3 = u2 * 1.75 + o2 * 0.45
          const v3 = v2 * 1.75 + o2 * 0.45
          const o3 = sin[(((u3 - v3) * TO_INDEX + TURNS) | 0) & 1023] * portal * portal

          // Smooth ridge / stained-glass fretwork filigree from nodal lines.
          const comb = o1 * 0.56 + o2 * 0.30 + o3 * 0.14
          const absC = comb < 0 ? -comb : comb
          const ridgeF = 1 - absC
          fracLace = ridgeF * ridgeF
          fracPhase = lr * 0.24 + comb * 0.38 + o2 * 0.24

          // Re-sample the live Fluoddity grid smoothly through the folded
          // log-polar coordinate (bounded smooth derivative, zero aliasing).
          let kx = (uP * 0.14 + 0.5) * GRID_W
          let ky = (vP * 0.11 + o1 * 0.14 + 0.5) * GRID_H
          kx %= GRID_W
          if (kx < 0) kx += GRID_W
          ky %= GRID_H
          if (ky < 0) ky += GRID_H
          const kx0 = kx | 0
          const ky0 = ky | 0
          const kx1 = kx0 === GRID_W - 1 ? 0 : kx0 + 1
          const ky1 = ky0 === GRID_H - 1 ? 0 : ky0 + 1
          const kfx = kx - kx0
          const kfy = ky - ky0
          const kw00 = (1 - kfx) * (1 - kfy)
          const kw10 = kfx * (1 - kfy)
          const kw01 = (1 - kfx) * kfy
          const kw11 = kfx * kfy
          const kr0 = ky0 * GRID_W
          const kr1 = ky1 * GRID_W
          const ki00 = kr0 + kx0
          const ki10 = kr0 + kx1
          const ki01 = kr1 + kx0
          const ki11 = kr1 + kx1
          const dK = td[ki00] * kw00 + td[ki10] * kw10 + td[ki01] * kw01 + td[ki11] * kw11
          const rK = tr[ki00] * kw00 + tr[ki10] * kw10 + tr[ki01] * kw01 + tr[ki11] * kw11
          const gK = tg[ki00] * kw00 + tg[ki10] * kw10 + tg[ki01] * kw01 + tg[ki11] * kw11
          const bK = tb[ki00] * kw00 + tb[ki10] * kw10 + tb[ki01] * kw01 + tb[ki11] * kw11

          // Blend smoothly into kaleidoscopic log-polar structure, keeping
          // deep velvet valleys between the luminous fractal vaults.
          const fm = wFractal * 0.66
          const vault = 0.28 + 0.96 * fracLace
          d = d * (1 - fm) + dK * fm * vault
          crSum = crSum * (1 - fm) + rK * fm * vault
          cgSum = cgSum * (1 - fm) + gK * fm * vault
          cbSum = cbSum * (1 - fm) + bK * fm * vault
        }

        // Subtle living eigengrau phosphene drift behind closed eyes at rest.
        let phos = 0
        if (wEig > 0.02) {
          const pxv = nx[i]
          const pyv = ny[i]
          const w1 = sin[(((pxv * 2.3 + pyv * 1.8 + t * 0.30) * TO_INDEX + TURNS) | 0) & 1023]
          const w2 = sin[(((pxv * 1.6 - pyv * 2.5 - t * 0.22) * TO_INDEX + TURNS + QUARTER) | 0) & 1023]
          phos = (0.5 + 0.5 * w1 * w2) * wEig
        }
        let r = (gR + phos * 4.8) * vg
        let g = (gG + phos * 3.4) * vg
        let b = (gB + phos * 6.8) * vg

        if (d > 1e-3) {
          const invD = 1 / d
          let cr = crSum * invD
          let cg = cgSum * invD
          let cb = cbSum * invD
          const fMag = Math.sqrt(fx * fx + fy * fy)
          if (fMag > 1e-5) {
            const ft = (TINT + 0.14 * wFluid) * fMag / (fMag + TINT_FLOW)
            const k = 3 * fastHueBin(fy, fx)
            cr += (HUE_RGB[k] - cr) * ft
            cg += (HUE_RGB[k + 1] - cg) * ft
            cb += (HUE_RGB[k + 2] - cb) * ft
          }

          // Rich jewel cosine-palette iridescence across fluid, fabric & fractal stages.
          if (useFluid) {
            const pIdx = (((palOff + d * 0.028 + fMag * 0.28 + fracPhase * 0.52) * PAL_N) | 0) & 255
            const po = pIdx * 3
            const pMix = 0.34 * wFluid + 0.14 * wFabric + 0.30 * wFractal
            cr += (pal[po] - cr) * pMix
            cg += (pal[po + 1] - cg) * pMix
            cb += (pal[po + 2] - cb) * pMix
          }

          // Behind-the-eyes scotopic shift at rest (velvet indigo/plum/eyelid-rose).
          if (wEig > 0.02) {
            const lum = 0.28 * cr + 0.56 * cg + 0.16 * cb
            const tintR = lum * 1.07 + 0.045
            const tintG = lum * 0.87 + 0.028
            const tintB = lum * 1.13 + 0.075
            const em = wEig * 0.44
            cr += (tintR - cr) * em
            cg += (tintG - cg) * em
            cb += (tintB - cb) * em
          }

          const mid = (cr + cg + cb) * 0.333333
          cr = mid + (cr - mid) * chromaLift
          cg = mid + (cg - mid) * chromaLift
          cb = mid + (cb - mid) * chromaLift
          if (cr < 0) cr = 0
          if (cg < 0) cg = 0
          if (cb < 0) cb = 0

          const n = Math.sqrt(cr * cr + cg * cg + cb * cb)
          if (n > 1e-6) {
            // Soft misty floor at rest; crisp sculptural dark valleys when active.
            const floorK = 0.06 + 0.26 * (1 - wEig) + 0.14 * wFractal
            const dEff = (d * d) / (d + floorK)
            const gainTone = (228 * restTone + 18 * wFluid) * vg
            const s = gainTone * fastAsinh(TONE_K * dEff * n) * invNorm / n

            // Stage 1 fluid caustics + Stage 2 woven fabric brocade &
            // Bressloff-Cowan hexagonal honeycomb fretwork.
            let texMul = 1
            let weaveGlow = 0
            if (useFluid) {
              const caust = sin[(((d * 0.56 - t * 1.15 + warpMag * 4.2 + nx[i] * 2.0) * TO_INDEX + TURNS) | 0) & 1023]
              texMul += wFluid * 0.18 * caust
            }
            if (useFabric) {
              const invF = fMag > 1e-4 ? 1 / fMag : 0
              const ux = invF ? fx * invF : 1
              const uy = invF ? fy * invF : 0
              const pxv = nx[i] * 8.4 + d * 0.20
              const pyv = ny[i] * 8.4 + d * 0.20
              const uF = pxv * ux + pyv * uy
              const vF = -pxv * uy + pyv * ux
              const warp = sin[(((uF * 1.55 + weavePh) * TO_INDEX + TURNS) | 0) & 1023]
              const weft = sin[(((vF * 1.55 - weavePh * 0.62) * TO_INDEX + TURNS) | 0) & 1023]
              // Hexagonal honeycomb lattice (0, 60, 120 deg Turing planform).
              const h1 = sin[(((pxv * 0.90 + t * 0.26) * TO_INDEX + TURNS + QUARTER) | 0) & 1023]
              const h2 = sin[(((pxv * 0.45 + pyv * 0.779 - t * 0.20) * TO_INDEX + TURNS + QUARTER) | 0) & 1023]
              const h3 = sin[(((pxv * 0.45 - pyv * 0.779 + t * 0.16) * TO_INDEX + TURNS + QUARTER) | 0) & 1023]
              const hex = (h1 + h2 + h3) * 0.333333
              const hexFret = 1 - (hex < 0 ? -hex : hex)
              const brocade = warp * weft
              const dMask = d < 1.6 ? d / 1.6 : 1
              texMul += wFabric * dMask * (0.34 * brocade + 0.40 * (hexFret - 0.42))
              if (brocade > 0.12) weaveGlow = (brocade - 0.12) * wFabric * dMask * 64 * vg
            }

            r += cr * s * texMul
            g += cg * s * texMul
            b += cb * s * texMul

            if (weaveGlow > 0.2) {
              // Warm gilded brocade embroidery sheen along fabric crossings.
              r += weaveGlow * (0.98 + 0.18 * cr)
              g += weaveGlow * (0.78 + 0.20 * cg)
              b += weaveGlow * (0.42 + 0.35 * cb)
            }

            // Directional surface relief (dampened when fractal vaults lead).
            const sy0 = bCell / GRID_W | 0
            const sRow = sy0 * GRID_W
            const sx0 = bCell - sRow
            const sUp = (sy0 === 0 ? GRID_H - 1 : sy0 - 1) * GRID_W
            const sDn = (sy0 === GRID_H - 1 ? 0 : sy0 + 1) * GRID_W
            const dl = td[sx0 === 0 ? sRow + GRID_W - 1 : bCell - 1]
            const dr = td[sx0 === GRID_W - 1 ? sRow : bCell + 1]
            const du = td[sUp + sx0]
            const dd = td[sDn + sx0]
            const gxD = dr - dl
            const gyD = dd - du
            const lap = td[bCell] - 0.25 * (dl + dr + du + dd)
            const spec = (-gxD * 0.65 - gyD * 0.75) / (0.95 + d * 0.46)
            const ridge = lap > 0 ? lap / (0.95 + d * 0.36) : 0
            const hi = ((spec > 0 ? spec * 0.26 : 0) + ridge * 0.30) * (d < 2.4 ? d / 2.4 : 1) * vg * 76 * reliefAmp * (1 - 0.42 * wFractal)
            if (hi > 0.2) {
              r += hi * (0.62 + 0.38 * cr)
              g += hi * (0.58 + 0.42 * cg)
              b += hi * (0.68 + 0.32 * cb)
            }

            // Stage 3 jewel-tinted conformal fractal filigree highlights
            // (stays deeply coloured via palette, never washes to white).
            if (useFractal && fracLace > 0.42) {
              const fEdge = (fracLace - 0.42) * wFractal * (d < 2.2 ? d / 2.2 : 1)
              const fGlow = fEdge * 105 * vg
              const fIdx = (((palOff + fracPhase * 0.85 + 0.25) * PAL_N) | 0) & 255
              const fo = fIdx * 3
              r += fGlow * (0.15 + 0.95 * pal[fo])
              g += fGlow * (0.15 + 0.95 * pal[fo + 1])
              b += fGlow * (0.15 + 0.95 * pal[fo + 2])
            }
          }
        }

        pix[i] = filmicRGB(r, g, b)
      }
    }
  }

  // Compatibility entry point kept for tests and direct 192x108 callers.
  function paintGrid (w, pix, dim, tripOverride) {
    paintCortical(w, pix, GRID_W, GRID_H, dim, tripOverride)
  }

  // Crisp bright CSS strings for full-resolution cohort micro-sparks.
  const SPARK_CSS = COLORS.map(([r, g, b]) =>
    `rgb(${Math.min(255, Math.round(r * 210 + 70))}, ${Math.min(255, Math.round(g * 210 + 70))}, ${Math.min(255, Math.round(b * 210 + 70))})`
  )

  // Rich jewel palette CSS helper (no whitewash boost).
  function jewelCss (palIdx, u, alpha, lift) {
    const pal = PAL_TABLES[(palIdx || 0) % PAL_TABLES.length]
    const idx = (((u % 1 + 1) % 1) * PAL_N | 0) & 255
    const o = idx * 3
    const lf = lift || 0
    const r = Math.min(255, Math.round(pal[o] * 245 + lf))
    const g = Math.min(255, Math.round(pal[o + 1] * 245 + lf))
    const b = Math.min(255, Math.round(pal[o + 2] * 245 + lf))
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`
  }

  // ---- Full-resolution emergent organic layers (Stage 2, 3, 4) ----

  // Stage 2a: Full-resolution draped silk & hexagonal tapestry sheen over
  // active trail topography so woven fabric threads read crisply at pane res.
  function drawFabricSheen (g, sim, v, w, h, wFab, wFrac) {
    const strength = wFab * (1 - 0.62 * wFrac)
    if (strength < 0.05) return
    const palIdx = sim.palIdx || 0
    const palBase = (sim.paletteShift || 0) + sim.time * 0.02
    const cols = 22
    const rows = 13
    const dx = w / cols
    const dy = h / rows
    const t = sim.time
    g.save()
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    g.lineWidth = Math.max(0.7, Math.min(w, h) * 0.0017)

    // Two orthogonal curved weft/warp silk thread grids displaced by live
    // trail density and flow so the fabric visibly ripples like liquid silk.
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = jewelCss(palIdx, palBase + (pass === 0 ? 0.16 : 0.48), strength * 0.14, 22)
      g.beginPath()
      if (pass === 0) {
        for (let r = 1; r < rows; r++) {
          for (let c = 0; c <= cols; c++) {
            const bx = c * dx
            const by = r * dy
            const gx = (((bx - v.ox) / v.s) % GRID_W + GRID_W) % GRID_W
            const gy = (((by - v.oy) / v.s) % GRID_H + GRID_H) % GRID_H
            const ci = (gy | 0) * GRID_W + (gx | 0)
            const d = Math.min(8, sim.td[ci])
            const ox = sim.tx[ci] * 14 + Math.sin(r * 0.7 + t * 0.9) * 4
            const oy = sim.ty[ci] * 14 - d * 1.9 + Math.cos(c * 0.6 - t * 0.8) * 4
            if (c === 0) g.moveTo(bx + ox, by + oy)
            else g.lineTo(bx + ox, by + oy)
          }
        }
      } else {
        for (let c = 1; c < cols; c++) {
          for (let r = 0; r <= rows; r++) {
            const bx = c * dx
            const by = r * dy
            const gx = (((bx - v.ox) / v.s) % GRID_W + GRID_W) % GRID_W
            const gy = (((by - v.oy) / v.s) % GRID_H + GRID_H) % GRID_H
            const ci = (gy | 0) * GRID_W + (gx | 0)
            const d = Math.min(8, sim.td[ci])
            const ox = sim.tx[ci] * 14 + d * 1.4 + Math.sin(r * 0.65 - t * 0.75) * 4
            const oy = sim.ty[ci] * 14 + Math.cos(c * 0.7 + t * 0.85) * 4
            if (r === 0) g.moveTo(bx + ox, by + oy)
            else g.lineTo(bx + ox, by + oy)
          }
        }
      }
      g.stroke()
    }
    g.restore()
  }

  // Stage 2b: Lush botanical foliage: sweeping flow-guided fern fronds with
  // layered glowing translucent leaf blades and large golden-angle lotus
  // rosettes woven into the currents (framing the outer sanctuary at Stage 4).
  function createGarden () {
    const MAX_PLANTS = 8
    const plants = []
    let spawnClock = 0

    function seedFromWorld (sim, rand) {
      let gx = 0
      let gy = 0
      let picked = false
      if (sim.blooms.length && rand() < 0.6) {
        const b = sim.blooms[Math.floor(rand() * sim.blooms.length)]
        gx = b.x
        gy = b.y
        picked = true
      }
      if (!picked) {
        let bestD = -1
        for (let k = 0; k < 14; k++) {
          const rx = rand() * GRID_W
          const ry = rand() * GRID_H
          const d = sim.td[(ry | 0) * GRID_W + (rx | 0)]
          if (d > bestD) {
            bestD = d
            gx = rx
            gy = ry
          }
        }
      }
      const kind = rand() < 0.48 ? 'frond' : 'lotus'
      const ci = (gy | 0) * GRID_W + (gx | 0)
      const baseAngle = Math.atan2(sim.ty[ci] || (rand() - 0.5), sim.tx[ci] || (rand() - 0.5))
      plants.push({
        kind,
        gx,
        gy,
        angle: baseAngle,
        curl: (rand() < 0.5 ? 1 : -1) * (0.24 + 0.30 * rand()),
        scale: 0.92 + 0.58 * rand(),
        hueOff: rand() * 0.32,
        petals: 16 + Math.floor(rand() * 10),
        segs: 9 + Math.floor(rand() * 4),
        age: 0,
        life: 8.5 + 6.5 * rand()
      })
      if (plants.length > MAX_PLANTS) plants.shift()
    }

    function update (sim, dt, wBot) {
      if (wBot < 0.02) {
        for (let i = plants.length - 1; i >= 0; i--) {
          plants[i].age += dt * 2.2
          if (plants[i].age >= plants[i].life) plants.splice(i, 1)
        }
        return
      }
      const target = Math.max(3, Math.round(MAX_PLANTS * wBot))
      spawnClock += dt * (0.9 + 1.5 * wBot)
      while (plants.length < target && spawnClock >= 0.45) {
        spawnClock -= 0.45
        seedFromWorld(sim, sim.rand)
      }
      for (let i = plants.length - 1; i >= 0; i--) {
        const p = plants[i]
        p.age += dt
        if (p.age >= p.life) {
          plants.splice(i, 1)
          continue
        }
        const ci = (((p.gy | 0) % GRID_H + GRID_H) % GRID_H) * GRID_W + (((p.gx | 0) % GRID_W + GRID_W) % GRID_W)
        p.gx = (p.gx + sim.tx[ci] * dt * 1.8 + GRID_W) % GRID_W
        p.gy = (p.gy + sim.ty[ci] * dt * 1.8 + GRID_H) % GRID_H
      }
    }

    function draw (g, sim, v, w, h, wBot, wFrac, wFig, bass) {
      if (wBot < 0.02 || !plants.length) return
      const uMin = Math.min(w, h)
      const cx = w * 0.5
      const cy = h * 0.5
      const palIdx = sim.palIdx || 0
      const palBase = (sim.paletteShift || 0) + sim.time * 0.018
      g.save()
      g.lineCap = 'round'
      g.lineJoin = 'round'

      for (const p of plants) {
        const prog = p.age / p.life
        let env = smoothstep(0, 0.22, prog) * (1 - smoothstep(0.70, 1.0, prog)) * wBot
        if (env < 0.015) continue
        const x0 = v.ox + p.gx * v.s
        const y0 = v.oy + p.gy * v.s
        if (x0 < -uMin * 0.3 || x0 > w + uMin * 0.3 || y0 < -uMin * 0.3 || y0 > h + uMin * 0.3) continue
        // When dancers emerge at Stage 4, gently clear the central stage so
        // botanicals form a luminous framing sanctuary around them.
        if (wFig > 0.05) {
          const distC = Math.hypot((x0 - cx) / uMin, (y0 - cy) / uMin)
          env *= (1 - wFig * 0.78 * (1 - smoothstep(0.18, 0.44, distC)))
          if (env < 0.015) continue
        }
        const grow = smoothstep(0, 0.44, prog)
        const breathe = 1 + 0.06 * Math.sin(sim.time * 1.6 + p.hueOff * 18) + 0.05 * bass
        const hue = 0.28 + p.hueOff + 0.22 * wFrac + palBase * 0.4

        if (p.kind === 'frond') {
          const stepLen = uMin * 0.036 * p.scale * grow * breathe
          let sx = x0
          let sy = y0
          let ang = p.angle + 0.14 * Math.sin(sim.time * 0.8 + p.hueOff * 12)
          const ptsX = [sx]
          const ptsY = [sy]
          const ptsA = [ang]
          for (let k = 1; k <= p.segs; k++) {
            const gx = (((sx - v.ox) / v.s) % GRID_W + GRID_W) % GRID_W
            const gy = (((sy - v.oy) / v.s) % GRID_H + GRID_H) % GRID_H
            const ci = (gy | 0) * GRID_W + (gx | 0)
            const fx = sim.tx[ci]
            const fy = sim.ty[ci]
            if (fx * fx + fy * fy > 0.0004) {
              const fa = Math.atan2(fy, fx)
              let da = fa - ang
              while (da > Math.PI) da -= TAU
              while (da < -Math.PI) da += TAU
              ang += da * 0.22
            }
            const tipRatio = k / p.segs
            ang += p.curl * (0.22 + 1.45 * tipRatio * tipRatio)
            const seg = stepLen * (1 - 0.44 * tipRatio)
            sx += Math.cos(ang) * seg
            sy += Math.sin(ang) * seg
            ptsX.push(sx)
            ptsY.push(sy)
            ptsA.push(ang)
          }

          // Soft bioluminescent botanical wash behind the frond for organic depth.
          const midK = ptsX.length >> 1
          const auraR = uMin * 0.12 * p.scale * grow
          const aura = g.createRadialGradient(ptsX[midK], ptsY[midK], 0, ptsX[midK], ptsY[midK], auraR)
          aura.addColorStop(0, jewelCss(palIdx, hue, 0.14 * env, 0))
          aura.addColorStop(1, 'rgba(0, 0, 0, 0)')
          g.globalCompositeOperation = 'lighter'
          g.fillStyle = aura
          g.beginPath()
          g.arc(ptsX[midK], ptsY[midK], auraR, 0, TAU)
          g.fill()

          // Smoothly tapering stem (tapers gently at both root and tip so no
          // blunt stick end floats in space).
          for (let k = 1; k < ptsX.length; k++) {
            const frac = k / ptsX.length
            const taper = Math.sin(frac * Math.PI * 0.92 + 0.12)
            g.strokeStyle = jewelCss(palIdx, hue + 0.06 * frac, 0.28 * env * taper, 16)
            g.lineWidth = Math.max(0.8, uMin * 0.0056 * p.scale * taper)
            g.beginPath()
            g.moveTo(ptsX[k - 1], ptsY[k - 1])
            g.lineTo(ptsX[k], ptsY[k])
            g.stroke()
          }

          // Lush overlapping translucent veined leaf blades.
          for (let k = 1; k < ptsX.length - 1; k++) {
            const frac = k / ptsX.length
            const bell = Math.sin(frac * Math.PI * 0.92 + 0.15)
            const leafLen = uMin * 0.062 * p.scale * bell * grow * breathe
            const leafW = leafLen * 0.36
            const bx = ptsX[k]
            const by = ptsY[k]
            const ba = ptsA[k]
            for (const side of [-1, 1]) {
              const la = ba + side * (0.76 - 0.24 * frac)
              const lx = bx + Math.cos(la) * leafLen
              const ly = by + Math.sin(la) * leafLen
              const mx = (bx + lx) * 0.5
              const my = (by + ly) * 0.5
              const lnx = -Math.sin(la) * leafW
              const lny = Math.cos(la) * leafW
              const lgGrad = g.createLinearGradient(bx, by, lx, ly)
              lgGrad.addColorStop(0, jewelCss(palIdx, hue + 0.05 * frac, 0.22 * env, 4))
              lgGrad.addColorStop(0.65, jewelCss(palIdx, hue + 0.12 * frac + (side > 0 ? 0.03 : 0), 0.14 * env, 12))
              lgGrad.addColorStop(1, jewelCss(palIdx, hue + 0.22 * frac, 0.02 * env, 18))
              g.fillStyle = lgGrad
              g.beginPath()
              g.moveTo(bx, by)
              g.quadraticCurveTo(mx + lnx, my + lny, lx, ly)
              g.quadraticCurveTo(mx - lnx, my - lny, bx, by)
              g.fill()
              // Delicate glowing central leaf vein.
              g.strokeStyle = jewelCss(palIdx, hue + 0.15 * frac, 0.24 * env, 24)
              g.lineWidth = Math.max(0.65, uMin * 0.0018)
              g.beginPath()
              g.moveTo(bx, by)
              g.lineTo(bx + (lx - bx) * 0.78, by + (ly - by) * 0.78)
              g.stroke()
            }
          }
          // Glowing fiddlehead spiral bud.
          const tipX = ptsX[ptsX.length - 1]
          const tipY = ptsY[ptsY.length - 1]
          const budR = Math.max(2.4, uMin * 0.011 * p.scale * grow)
          const budG = g.createRadialGradient(tipX, tipY, 0, tipX, tipY, budR * 2.2)
          budG.addColorStop(0, jewelCss(palIdx, hue + 0.24, 0.48 * env, 35))
          budG.addColorStop(1, 'rgba(0, 0, 0, 0)')
          g.fillStyle = budG
          g.beginPath()
          g.arc(tipX, tipY, budR * 2.2, 0, TAU)
          g.fill()
        } else {
          // Lush layered golden-angle Fibonacci phyllotaxis lotus / dahlia.
          const maxR = uMin * 0.115 * p.scale * grow * breathe
          const rot = p.angle + sim.time * 0.20 * (p.curl > 0 ? 1 : -1)
          g.globalCompositeOperation = 'lighter'
          const baseG = g.createRadialGradient(x0, y0, 0, x0, y0, maxR * 1.1)
          baseG.addColorStop(0, jewelCss(palIdx, hue + 0.14, 0.18 * env, 10))
          baseG.addColorStop(0.6, jewelCss(palIdx, hue, 0.07 * env, 0))
          baseG.addColorStop(1, 'rgba(0, 0, 0, 0)')
          g.fillStyle = baseG
          g.beginPath()
          g.arc(x0, y0, maxR * 1.1, 0, TAU)
          g.fill()

          for (let k = p.petals - 1; k >= 0; k--) {
            const frac = (k + 1) / p.petals
            const theta = rot + k * GOLDEN_ANGLE
            const rOut = maxR * Math.sqrt(frac)
            const pLen = rOut * 0.78
            const pWid = rOut * 0.27
            const ca = Math.cos(theta)
            const sa = Math.sin(theta)
            const x1 = x0 + ca * (rOut - pLen * 0.62)
            const y1 = y0 + sa * (rOut - pLen * 0.62)
            const x2 = x0 + ca * rOut
            const y2 = y0 + sa * rOut
            const mx = (x1 + x2) * 0.5
            const my = (y1 + y2) * 0.5
            const px = -sa * pWid
            const py = ca * pWid
            const pHue = hue + 0.22 * frac
            const pg = g.createLinearGradient(x1, y1, x2, y2)
            pg.addColorStop(0, jewelCss(palIdx, pHue, 0.18 * env, 6))
            pg.addColorStop(0.7, jewelCss(palIdx, pHue + 0.08, 0.13 * env, 15))
            pg.addColorStop(1, jewelCss(palIdx, pHue + 0.14, 0.02 * env, 22))
            g.fillStyle = pg
            g.beginPath()
            g.moveTo(x1, y1)
            g.quadraticCurveTo(mx + px, my + py, x2, y2)
            g.quadraticCurveTo(mx - px, my - py, x1, y1)
            g.fill()
            g.strokeStyle = jewelCss(palIdx, pHue + 0.10, 0.18 * env, 22)
            g.lineWidth = Math.max(0.65, uMin * 0.0016)
            g.stroke()
          }
          // Warm golden-amber pollen heart.
          const coreR = Math.max(3, maxR * 0.18)
          const cg = g.createRadialGradient(x0, y0, 0, x0, y0, coreR)
          cg.addColorStop(0, jewelCss(palIdx, hue + 0.34, 0.52 * env, 38))
          cg.addColorStop(1, 'rgba(0, 0, 0, 0)')
          g.fillStyle = cg
          g.beginPath()
          g.arc(x0, y0, coreR, 0, TAU)
          g.fill()
        }
      }
      g.restore()
    }

    return { update, draw }
  }

  // Stage 3b: Silky full-resolution sacred fractal filigree lace, golden
  // logarithmic spiral arms, and soft iridescent peacock-eye ocelli
  // parameterized by the live 80-parameter Fluoddity rule.
  function drawSacredFiligree (g, sim, w, h, wFrac, wBilat, bass, treble) {
    if (wFrac < 0.04) return
    const cx = w * 0.5
    const cy = h * 0.5
    const R = Math.min(w, h) * 0.46
    const n = sim.symOrder || 6
    const rule = sim.rules[sim.newest] || sim.rules[0]
    const t = sim.time
    const rot = t * 0.085 * (sim.spiralSign || 1)
    const palIdx = sim.palIdx || 0
    const palBase = (sim.paletteShift || 0) + t * 0.024
    const alpha = wFrac * (0.22 + 0.08 * treble)

    g.save()
    g.translate(cx, cy)
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    g.lineJoin = 'round'

    const f1 = 2
    const f2 = 3 + Math.abs(Math.round(rule[1])) % 3
    const a1 = 0.12 + 0.05 * Math.sin(t * 0.5 + rule[4])
    const a2 = 0.045 + 0.025 * Math.cos(t * 0.65 + rule[5])
    const steps = 220

    // Two feathered double-pass harmonic rosette rings (soft wide aura +
    // fine luminous silk core, zero jagged teeth).
    for (let ring = 0; ring < 2; ring++) {
      const rBase = R * (ring === 0 ? 0.68 + 0.04 * bass : 0.36 + 0.03 * treble)
      const dir = ring === 0 ? 1 : -1
      const phase = rot * dir + ring * 0.5
      g.beginPath()
      for (let k = 0; k <= steps; k++) {
        const th = (k / steps) * TAU
        const mod = 1 + a1 * Math.cos(n * th + t * 0.55 * dir) + a2 * Math.sin(n * f1 * th - t * 0.42)
        const rr = rBase * mod
        const px = rr * Math.cos(th + phase)
        const py = rr * Math.sin(th + phase)
        if (k === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.strokeStyle = jewelCss(palIdx, palBase + ring * 0.31, alpha * 0.28, 8)
      g.lineWidth = Math.max(2.6, R * (ring === 0 ? 0.018 : 0.013))
      g.stroke()
      g.strokeStyle = jewelCss(palIdx, palBase + ring * 0.31 + 0.06, alpha * 0.68, 26)
      g.lineWidth = Math.max(0.85, R * (ring === 0 ? 0.0042 : 0.0030))
      g.stroke()
    }

    // Flowing Kluver logarithmic spiral tendrils + arched cathedral petals
    // + soft iridescent peacock-eye ocelli along the symmetry nodes.
    const eyeA = smoothstep(0.28, 0.86, wFrac) * (0.24 + 0.08 * bass)
    const archR = R * (0.86 + 0.04 * Math.sin(t * 0.6))
    const spiralDir = sim.spiralSign || 1
    for (let k = 0; k < n; k++) {
      const a = rot + (k * TAU) / n
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const pa = a + TAU / (n * 2)

      // Smooth curved Gothic/lotus petal arch connecting symmetry spokes.
      g.beginPath()
      g.moveTo(ca * R * 0.18, sa * R * 0.18)
      g.quadraticCurveTo(Math.cos(pa) * archR * 0.72, Math.sin(pa) * archR * 0.72, Math.cos(a + TAU / n) * R * 0.18, Math.sin(a + TAU / n) * R * 0.18)
      g.strokeStyle = jewelCss(palIdx, palBase + k / n * 0.42 + 0.10, alpha * 0.22, 6)
      g.lineWidth = Math.max(2.2, R * 0.012)
      g.stroke()
      g.strokeStyle = jewelCss(palIdx, palBase + k / n * 0.42 + 0.16, alpha * 0.54, 22)
      g.lineWidth = Math.max(0.75, R * 0.0028)
      g.stroke()

      // Logarithmic spiral filament curling gently from portal to outer rim.
      g.beginPath()
      for (let s = 0; s <= 18; s++) {
        const u = s / 18
        const rr = R * (0.14 + 0.88 * u * u)
        const th = a + spiralDir * u * 1.15 + 0.12 * Math.sin(u * 5 - t * 0.8)
        const px = Math.cos(th) * rr
        const py = Math.sin(th) * rr
        if (s === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.strokeStyle = jewelCss(palIdx, palBase + 0.24 + k / n * 0.35, alpha * 0.36, 16)
      g.lineWidth = Math.max(0.75, R * 0.0030)
      g.stroke()

      if (eyeA > 0.02) {
        const ex = ca * R * (0.56 + 0.05 * Math.sin(t * 0.75 + f2))
        const ey = sa * R * (0.56 + 0.05 * Math.sin(t * 0.75 + f2))
        const ew = R * (0.070 + 0.012 * bass)
        const eh = ew * (0.46 + 0.12 * Math.sin(t * 0.68 + k * 0.85))
        g.save()
        g.translate(ex, ey)
        g.rotate(a + Math.PI * 0.5)
        const og = g.createRadialGradient(0, 0, 0, 0, 0, ew)
        og.addColorStop(0, jewelCss(palIdx, palBase + 0.18 + k * 0.06, eyeA * 0.58, 22))
        og.addColorStop(0.55, jewelCss(palIdx, palBase + 0.45 + k * 0.06, eyeA * 0.24, 8))
        og.addColorStop(1, 'rgba(0, 0, 0, 0)')
        g.fillStyle = og
        g.beginPath()
        g.moveTo(-ew, 0)
        g.quadraticCurveTo(0, -eh, ew, 0)
        g.quadraticCurveTo(0, eh, -ew, 0)
        g.fill()
        g.strokeStyle = jewelCss(palIdx, palBase + 0.42 + k * 0.05, eyeA * 0.62, 22)
        g.lineWidth = Math.max(0.75, R * 0.0024)
        g.stroke()
        const ir = eh * 0.48
        g.fillStyle = jewelCss(palIdx, palBase + 0.64, eyeA * 0.74, 34)
        g.beginPath()
        g.arc(0, 0, ir * 0.44, 0, TAU)
        g.fill()
        g.restore()
      }
    }

    // Soaring bilateral luminous wing-veils framing emergent dancing figures.
    if (wBilat > 0.05) {
      const wa = wBilat * 0.18
      for (const side of [-1, 1]) {
        for (let f = 0; f < 3; f++) {
          const spread = 0.86 + f * 0.14
          g.beginPath()
          g.moveTo(0, -R * (0.08 + f * 0.04))
          g.bezierCurveTo(
            side * R * 0.42 * spread, -R * 0.58 * spread,
            side * R * 0.84 * spread, -R * 0.10,
            side * R * 0.36 * spread, R * 0.38
          )
          g.strokeStyle = jewelCss(palIdx, palBase + 0.52 + f * 0.09, wa * 0.35 * (1 - f * 0.2), 10)
          g.lineWidth = Math.max(2.6, R * (0.016 - f * 0.003))
          g.stroke()
          g.strokeStyle = jewelCss(palIdx, palBase + 0.52 + f * 0.09 + 0.05, wa * (1 - f * 0.2), 26)
          g.lineWidth = Math.max(0.85, R * (0.0038 - f * 0.0007))
          g.stroke()
        }
      }
    }
    g.restore()
  }

  // Stage 4: Ethereal, painterly dancing figures woven from volumetric
  // feathered silk-light calligraphy, soft radial energy bodies, billowing
  // aurora drapery, graceful contrapposto/arabesque dance motion, and vivid
  // QRI prismatic motion-echo tracer fans. Zero sharp triangles or flat cones.
  function createDancers () {
    const ECHO_MAX = 6
    const ECHO_DT = 0.11
    const echoes = []
    let echoClock = 0

    // Compute a fluid, anatomically lyrical arabesque/sway dance pose in
    // normalized unit coordinates about (0, 0).
    function computePose (p, style, bass, treble, mirror) {
      const m = mirror ? -1 : 1
      const sway = Math.sin(p * 0.62) * 0.11 * m
      const arch = Math.cos(p * 0.42 + style) * 0.055 * m
      const lift = 0.5 + 0.5 * Math.sin(p * 0.44 + 0.5)
      const twist = Math.sin(p * 0.28 + style * 1.2)
      const beat = 0.028 * bass
      const turnCos = 0.54 + 0.46 * Math.abs(Math.cos(twist * 0.68))

      const pelX = sway * 0.58
      const pelY = 0.11 - lift * 0.024
      const waistX = -sway * 0.18 + arch * 0.42
      const waistY = -0.015 - lift * 0.024
      const chestX = sway * 0.42 + arch * 0.68
      const chestY = -0.15 - lift * 0.028 - beat
      const neckX = chestX + sway * 0.24
      const neckY = chestY - 0.082
      const headX = neckX + sway * 0.18
      const headY = neckY - 0.068

      const shW = 0.096 * turnCos
      const hipW = 0.068 * (0.64 + 0.36 * turnCos)

      const lShX = chestX - shW
      const lShY = chestY + 0.010 + sway * 0.16
      const rShX = chestX + shW
      const rShY = chestY + 0.010 - sway * 0.16

      // Lyrical sweeping serpentine arms: graceful overhead lotus arches
      // alternating smoothly with asymmetric flowing arabesque sweeps.
      const symBlend = 0.5 + 0.5 * Math.sin(p * 0.21 + style * 1.8)
      const waveL = 0.72 + 0.68 * Math.sin(p * 0.74 + style * 0.85) + 0.14 * treble
      const waveR = 0.72 + 0.68 * Math.sin(p * 0.74 + style * 0.85 + (1 - symBlend) * 1.95) + 0.14 * treble
      const lArmA = -Math.PI * 0.5 - waveL * m
      const rArmA = -Math.PI * 0.5 + waveR * m
      const uLen = 0.17
      const fLen = 0.185
      const lElX = lShX + Math.cos(lArmA) * uLen
      const lElY = lShY + Math.sin(lArmA) * uLen
      const lWrA = lArmA + (0.48 + 0.38 * Math.sin(p * 1.02 + 0.3)) * m
      const lWrX = lElX + Math.cos(lWrA) * fLen
      const lWrY = lElY + Math.sin(lWrA) * fLen

      const rElX = rShX + Math.cos(rArmA) * uLen
      const rElY = rShY + Math.sin(rArmA) * uLen
      const rWrA = rArmA - (0.48 + 0.38 * Math.sin(p * 1.02 + 1.3)) * m
      const rWrX = rElX + Math.cos(rWrA) * fLen
      const rWrY = rElY + Math.sin(rWrA) * fLen

      // Graceful curved contrapposto / floating arabesque dance legs:
      // one leg sweeps gently beneath, the other lifts and curves at the
      // knee (never a stiff symmetric inverted-V).
      const phaseLeg = Math.sin(p * 0.54 + style * 0.9) * m
      const lHipX = pelX - hipW * 0.42
      const rHipX = pelX + hipW * 0.42
      // Supporting / sweeping leg curves gently inward then trails out.
      const lKnX = lHipX - 0.032 + phaseLeg * 0.085
      const lKnY = pelY + 0.175 - Math.max(0, phaseLeg) * 0.055
      const lFtX = lKnX + 0.025 + phaseLeg * 0.145
      const lFtY = lKnY + 0.195 - Math.max(0, phaseLeg) * 0.065

      // Expressive bent trailing leg lifted gracefully in curved attitude.
      const rKnX = rHipX + 0.065 + phaseLeg * 0.105
      const rKnY = pelY + 0.145 - Math.max(0, -phaseLeg) * 0.065
      const rFtX = rKnX - 0.055 - phaseLeg * 0.125
      const rFtY = rKnY + 0.175 - Math.max(0, -phaseLeg) * 0.045

      return {
        pelX, pelY, waistX, waistY, chestX, chestY, neckX, neckY, headX, headY,
        shW, hipW,
        lShX, lShY, lElX, lElY, lWrX, lWrY,
        rShX, rShY, rElX, rElY, rWrX, rWrY,
        lHipX, rHipX, lKnX, lKnY, lFtX, lFtY,
        rKnX, rKnY, rFtX, rFtY,
        sway, lift, ribPhase: p * 1.28
      }
    }

    // Feathered multi-pass silk calligraphy stroke along a smooth quadratic
    // curve: wide translucent aurora veil -> glowing mid-ribbon -> bright
    // luminous core filament. Produces organic liquid-light strokes with zero
    // hard paper-cutout edges.
    function silkCurve (g, x0, y0, x1, y1, x2, y2, wBase, palIdx, hue, alpha, isCore) {
      g.beginPath()
      g.moveTo(x0, y0)
      g.quadraticCurveTo(x1, y1, x2, y2)
      g.strokeStyle = jewelCss(palIdx, hue, alpha * (isCore ? 0.16 : 0.12), 4)
      g.lineWidth = Math.max(2.6, wBase * 2.7)
      g.stroke()
      g.strokeStyle = jewelCss(palIdx, hue + 0.06, alpha * (isCore ? 0.34 : 0.22), 16)
      g.lineWidth = Math.max(1.4, wBase * 1.25)
      g.stroke()
      if (isCore) {
        g.strokeStyle = jewelCss(palIdx, hue + 0.14, alpha * 0.62, 34)
        g.lineWidth = Math.max(0.85, wBase * 0.42)
        g.stroke()
      }
    }

    // Paint one ethereal liquid-light dancer (either a prismatic motion-echo
    // aurora silhouette or the luminous volumetric core dancer).
    function renderFigure (g, pose, ox, oy, S, palIdx, hue, alpha, isCore, sim, viewInfo, t) {
      if (alpha < 0.008) return
      const P = pose
      const X = u => ox + u * S
      const Y = v => oy + v * S

      // 1. Subtle dark velvet depth halo behind the core dancer so she floats
      // with serene 3D separation over the glowing fractal tunnel.
      if (isCore) {
        const bgR = S * 0.54
        const bgG = g.createRadialGradient(X(P.waistX), Y(P.waistY), S * 0.03, X(P.waistX), Y(P.waistY), bgR)
        bgG.addColorStop(0, `rgba(6, 2, 16, ${(alpha * 0.44).toFixed(3)})`)
        bgG.addColorStop(0.65, `rgba(6, 2, 16, ${(alpha * 0.18).toFixed(3)})`)
        bgG.addColorStop(1, 'rgba(6, 2, 16, 0)')
        g.globalCompositeOperation = 'source-over'
        g.fillStyle = bgG
        g.beginPath()
        g.arc(X(P.waistX), Y(P.waistY), bgR, 0, TAU)
        g.fill()
        g.globalCompositeOperation = 'lighter'
      }

      // 2. Soft diaphanous lotus-petal aura halo behind the head (core only).
      if (isCore) {
        const hcx = X(P.headX)
        const hcy = Y(P.headY)
        const hRad = S * 0.155
        const halo = g.createRadialGradient(hcx, hcy, 0, hcx, hcy, hRad * 1.45)
        halo.addColorStop(0, jewelCss(palIdx, hue + 0.10, alpha * 0.40, 26))
        halo.addColorStop(0.5, jewelCss(palIdx, hue + 0.22, alpha * 0.15, 10))
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)')
        g.fillStyle = halo
        g.beginPath()
        g.arc(hcx, hcy, hRad * 1.45, 0, TAU)
        g.fill()

        const petals = 10
        for (let k = 0; k < petals; k++) {
          const a = t * 0.28 + (k * TAU) / petals
          const ca = Math.cos(a)
          const sa = Math.sin(a)
          const r0 = hRad * 0.42
          const r1 = hRad * 1.02
          const mx = hcx + ca * (r0 + r1) * 0.5
          const my = hcy + sa * (r0 + r1) * 0.5
          const pw = hRad * 0.17
          g.fillStyle = jewelCss(palIdx, hue + 0.14 + (k % 2) * 0.08, alpha * 0.16, 18)
          g.beginPath()
          g.moveTo(hcx + ca * r0, hcy + sa * r0)
          g.quadraticCurveTo(mx - sa * pw, my + ca * pw, hcx + ca * r1, hcy + sa * r1)
          g.quadraticCurveTo(mx + sa * pw, my - ca * pw, hcx + ca * r0, hcy + sa * r0)
          g.fill()
        }
      }

      // 3. Seamless volumetric energy torso sculpted from overlapping soft
      // radial light clouds along the curved S-spine (100% organic, zero
      // notches or hard polygon corners).
      const bodyNodes = [
        [P.chestX, P.chestY + 0.01, P.shW * 1.05, 0.36, 0.06],
        [P.waistX, P.waistY, P.shW * 0.62, 0.28, 0.0],
        [P.pelX, P.pelY + 0.01, P.hipW * 1.18, 0.32, 0.12]
      ]
      for (const [bx, by, br, ba, bh] of bodyNodes) {
        const radN = S * br * 1.45
        const gr = g.createRadialGradient(X(bx), Y(by), 0, X(bx), Y(by), radN)
        gr.addColorStop(0, jewelCss(palIdx, hue + bh, alpha * ba * (isCore ? 1.0 : 0.48), isCore ? 22 : 8))
        gr.addColorStop(0.55, jewelCss(palIdx, hue + bh + 0.08, alpha * ba * (isCore ? 0.36 : 0.18), 6))
        gr.addColorStop(1, 'rgba(0, 0, 0, 0)')
        g.fillStyle = gr
        g.beginPath()
        g.arc(X(bx), Y(by), radN, 0, TAU)
        g.fill()
      }

      // 4. Flowing silk-ribbon body contours & billowing translucent dress
      // filaments cascading smoothly from shoulders through waist and hips
      // into swirling energy mist below.
      const drapeCount = isCore ? 5 : 2
      for (let d = 0; d < drapeCount; d++) {
        const u = drapeCount === 1 ? 0 : (d / (drapeCount - 1)) * 2 - 1
        const sx = P.chestX + u * P.shW * 0.88
        const sy = P.chestY + 0.015 + Math.abs(u) * 0.012
        const wx = P.waistX + u * P.shW * 0.38
        const wy = P.waistY
        const hx = P.pelX + u * P.hipW * 0.92
        const hy = P.pelY + 0.02
        const billow = 0.075 * Math.sin(P.ribPhase + d * 0.9) + P.sway * 0.45
        const tx = hx + u * 0.15 + billow
        const ty = P.pelY + 0.34 - Math.abs(u) * 0.04
        const dHue = hue + 0.04 + d * 0.055
        g.beginPath()
        g.moveTo(X(sx), Y(sy))
        g.quadraticCurveTo(X(wx), Y(wy), X(hx), Y(hy))
        g.quadraticCurveTo(X(hx + u * 0.10 + billow * 0.5), Y(hy + 0.16), X(tx), Y(ty))
        g.strokeStyle = jewelCss(palIdx, dHue, alpha * (isCore ? 0.15 : 0.09), 6)
        g.lineWidth = Math.max(2.2, S * (isCore ? 0.030 : 0.022))
        g.stroke()
        g.strokeStyle = jewelCss(palIdx, dHue + 0.08, alpha * (isCore ? 0.40 : 0.22), 24)
        g.lineWidth = Math.max(0.8, S * 0.0075)
        g.stroke()
      }

      // 5. Feathered silk-light limbs (sweeping expressive arms + graceful
      // curved contrapposto/arabesque legs dissolving into trailing light).
      const armW = S * 0.018
      const legW = S * 0.021
      silkCurve(g, X(P.lShX), Y(P.lShY), X(P.lElX), Y(P.lElY), X(P.lWrX), Y(P.lWrY), armW, palIdx, hue + 0.04, alpha, isCore)
      silkCurve(g, X(P.rShX), Y(P.rShY), X(P.rElX), Y(P.rElY), X(P.rWrX), Y(P.rWrY), armW, palIdx, hue + 0.08, alpha, isCore)
      silkCurve(g, X(P.lHipX), Y(P.pelY), X(P.lKnX), Y(P.lKnY), X(P.lFtX), Y(P.lFtY), legW, palIdx, hue + 0.14, alpha * 0.88, isCore)
      silkCurve(g, X(P.rHipX), Y(P.pelY), X(P.rKnX), Y(P.rKnY), X(P.rFtX), Y(P.rFtY), legW, palIdx, hue + 0.18, alpha * 0.88, isCore)

      // 6. Serene luminous head glow.
      const hry = S * 0.056
      const hGrad = g.createRadialGradient(X(P.headX), Y(P.headY), 0, X(P.headX), Y(P.headY), hry * 1.25)
      hGrad.addColorStop(0, jewelCss(palIdx, hue + 0.14, alpha * (isCore ? 0.72 : 0.28), 38))
      hGrad.addColorStop(0.65, jewelCss(palIdx, hue + 0.05, alpha * (isCore ? 0.34 : 0.14), 14))
      hGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      g.fillStyle = hGrad
      g.beginPath()
      g.ellipse(X(P.headX), Y(P.headY), S * 0.046, hry * 1.2, P.sway * 1.1, 0, TAU)
      g.fill()

      // 7. Double-helix inner energy spine & luminous heart center (core).
      if (isCore) {
        for (const sgn of [-1, 1]) {
          g.strokeStyle = jewelCss(palIdx, hue + (sgn > 0 ? 0.18 : 0.44), alpha * 0.56, 30)
          g.lineWidth = Math.max(0.9, S * 0.0068)
          g.beginPath()
          for (let k = 0; k <= 16; k++) {
            const u = k / 16
            const spX = P.pelX + (P.neckX - P.pelX) * u + Math.sin(u * Math.PI) * P.sway * 0.42
            const spY = P.pelY + (P.neckY - P.pelY) * u
            const amp = 0.030 * Math.sin(u * Math.PI)
            const hxOff = sgn * amp * Math.sin(u * TAU * 1.5 - t * 2.0)
            const px = X(spX + hxOff)
            const py = Y(spY)
            if (k === 0) g.moveTo(px, py)
            else g.lineTo(px, py)
          }
          g.stroke()
        }
        const heartR = S * 0.058
        const hg = g.createRadialGradient(X(P.chestX), Y(P.chestY + 0.03), 0, X(P.chestX), Y(P.chestY + 0.03), heartR)
        hg.addColorStop(0, jewelCss(palIdx, hue + 0.22, alpha * 0.68, 42))
        hg.addColorStop(1, 'rgba(0, 0, 0, 0)')
        g.fillStyle = hg
        g.beginPath()
        g.arc(X(P.chestX), Y(P.chestY + 0.03), heartR, 0, TAU)
        g.fill()
      }

      // 8. Billowing serpentine silk veils streaming from wrists & shoulders,
      // physically bent by the live Fluoddity velocity field.
      if (isCore && viewInfo) {
        const anchors = [
          [P.lWrX, P.lWrY, -1, 0.022],
          [P.rWrX, P.rWrY, 1, 0.022],
          [P.lShX, P.lShY, -1, 0.015],
          [P.rShX, P.rShY, 1, 0.015]
        ]
        for (let aIdx = 0; aIdx < anchors.length; aIdx++) {
          const [ax0, ay0, side, widthF] = anchors[aIdx]
          const rPtsX = [X(ax0)]
          const rPtsY = [Y(ay0)]
          let rx = rPtsX[0]
          let ry = rPtsY[0]
          let svx = side * 0.72
          let svy = 0.14
          for (let k = 1; k <= 10; k++) {
            const gx = (((rx - viewInfo.ox) / viewInfo.s) % GRID_W + GRID_W) % GRID_W
            const gy = (((ry - viewInfo.oy) / viewInfo.s) % GRID_H + GRID_H) % GRID_H
            const ci = (gy | 0) * GRID_W + (gx | 0)
            const fx = clampTo(sim.tx[ci], 0.85)
            const fy = clampTo(sim.ty[ci], 0.85)
            const step = S * 0.050
            const wave = P.ribPhase + k * 0.52 + aIdx * 0.9
            const tvx = side * 0.68 + Math.cos(wave) * 0.36 + fx * 0.85
            const tvy = 0.16 + Math.sin(wave) * 0.44 + fy * 0.85
            svx += (tvx - svx) * 0.42
            svy += (tvy - svy) * 0.42
            rx += svx * step
            ry += svy * step
            rPtsX.push(rx)
            rPtsY.push(ry)
          }
          const rHue = hue + 0.22 + side * 0.09 + aIdx * 0.05
          g.beginPath()
          g.moveTo(rPtsX[0], rPtsY[0])
          for (let k = 1; k < rPtsX.length - 1; k++) {
            const mx = (rPtsX[k] + rPtsX[k + 1]) * 0.5
            const my = (rPtsY[k] + rPtsY[k + 1]) * 0.5
            g.quadraticCurveTo(rPtsX[k], rPtsY[k], mx, my)
          }
          g.strokeStyle = jewelCss(palIdx, rHue, alpha * 0.16, 8)
          g.lineWidth = Math.max(2.8, S * widthF * 2.5)
          g.stroke()
          g.strokeStyle = jewelCss(palIdx, rHue + 0.08, alpha * 0.46, 28)
          g.lineWidth = Math.max(0.85, S * widthF * 0.44)
          g.stroke()
        }
      }
    }

    function updateAndDraw (g, sim, v, w, h, dt, wFig, wChorus, bass, treble) {
      if (wFig < 0.02) {
        echoes.length = 0
        echoClock = 0
        return
      }
      const p = sim.dancePhase
      const style = sim.danceStyle || 0
      const leadPose = computePose(p, style, bass, treble, false)
      echoClock += dt
      if (echoClock >= ECHO_DT || !echoes.length) {
        echoClock = 0
        echoes.push(leadPose)
        if (echoes.length > ECHO_MAX) echoes.shift()
      }

      const cx = w * 0.5
      const cy = h * 0.5
      const uMin = Math.min(w, h)
      const leadS = uMin * (0.54 + 0.04 * bass)
      const palIdx = sim.palIdx || 0
      const palBase = (sim.paletteShift || 0) + sim.time * 0.032

      g.save()
      g.globalCompositeOperation = 'lighter'
      g.lineCap = 'round'
      g.lineJoin = 'round'

      // Central sculptural lead dancer with vivid QRI prismatic motion-echo
      // tracer fan trailing in shifting jewel hues behind every movement.
      const lx = cx + Math.sin(p * 0.35) * uMin * 0.034
      const ly = cy + Math.cos(p * 0.27) * uMin * 0.022
      for (let k = 0; k < echoes.length; k++) {
        const ageIdx = echoes.length - k
        const frac = (k + 1) / (echoes.length + 1)
        const echoHue = palBase + ageIdx * 0.14
        const echoA = wFig * (0.14 + 0.28 * frac * frac)
        const fan = ageIdx * uMin * 0.013
        const ox = lx - Math.cos(p * 0.35) * fan * 1.15
        const oy = ly + Math.sin(p * 0.27) * fan * 0.65
        renderFigure(g, echoes[k], ox, oy, leadS * (0.93 + 0.07 * frac), palIdx, echoHue, echoA, false, sim, null, sim.time)
      }
      renderFigure(g, leadPose, lx, ly, leadS, palIdx, palBase, wFig * 0.84, true, sim, v, sim.time)

      // Peak harmonizing chorus: mirrored counter-dancing figures weaving
      // silk ribbons around the central sanctuary.
      if (wChorus > 0.02) {
        const count = 4
        const orbitRx = w * 0.31
        const orbitRy = h * 0.16
        const chS = uMin * 0.32
        const ringRot = Math.sin(sim.time * 0.20) * 0.22
        for (let k = 0; k < count; k++) {
          const a = ringRot + (k * TAU) / count + Math.PI * 0.25
          const dx = cx + Math.cos(a) * orbitRx
          const dy = cy + Math.sin(a) * orbitRy
          const cPose = computePose(p + k * 0.95, (style + k) % 3, bass, treble, k % 2 === 1)
          const gPose = computePose(p + k * 0.95 - 0.22, (style + k) % 3, bass, treble, k % 2 === 1)
          const cHue = palBase + 0.20 + (k / count) * 0.62
          renderFigure(g, gPose, dx - Math.cos(a) * uMin * 0.014, dy, chS * 0.96, palIdx, cHue + 0.16, wChorus * 0.28, false, sim, null, sim.time)
          renderFigure(g, cPose, dx, dy, chS, palIdx, cHue, wChorus * 0.54, true, sim, v, sim.time)
        }
      }

      g.restore()
    }

    return { updateAndDraw }
  }

  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now())

  // The mode: (canvas, env) to { draw, pointer, probe }. The cortical grid
  // is painted into an ImageData on a CPU canvas (adaptive 240x135 or
  // 192x108), upscaled onto a full-pane CPU layer with behind-the-eyes
  // grain, velocity silk strands, botanicals, sacred filigree, sculptural
  // dancing figures and optical bloom, then blitted once to the pane.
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
    let bw = 0
    let bh = 0

    function ensureBuf (tw, th) {
      if (!buf) return
      if (bw === tw && bh === th && pix) return
      bw = tw
      bh = th
      buf.width = tw
      buf.height = th
      bg = buf.getContext('2d', { willReadFrequently: true })
      img = bg.createImageData(tw, th)
      pix = new Uint32Array(img.data.buffer)
    }
    if (buf) ensureBuf(GRID_W, GRID_H)

    const sim = world({ seed: (Math.random() * 4294967296) >>> 0 })
    const P = sim.P
    const garden = createGarden()
    const dancers = createDancers()
    const mark = {}
    let owed = 0
    let force = 1
    let gain = 1
    let burst = 0
    let immersion = 0
    let trip = 0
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
        const bass = Math.min(1.5, Math.max(0, L.bass || 0))
        const treble = Math.min(1.5, Math.max(0, L.treble || 0))
        const busy = Math.min(1, Math.max(0, L.busy || 0))
        const idle = Math.min(1, Math.max(0, L.idle || 0))

        for (const e of synth.since(mark)) {
          sim.event(e.kind, e.cls)
          events++
          if (e.kind === 1) burst = Math.min(0.75, burst + 0.05)
          else if (e.kind === 2) burst = Math.min(0.88, burst + 0.11)
          else if (e.kind === 3) {
            burst = Math.min(0.92, burst + 0.18)
            immersion = Math.max(immersion, 0.22)
          } else if (e.kind === 4) {
            burst *= 0.35
          } else if (e.kind === 5) {
            burst = Math.min(1.0, burst + 0.28)
            immersion = Math.min(1.0, immersion + 0.14)
          } else if (e.kind === 6) {
            burst *= 0.5
          }
        }

        // Update cortical excitability / psychedelic depth envelope.
        // Fast wake moves cleanly out of eigengrau into fluids; sustained
        // real-session activity (typical busy=1 with 0.2..0.5 bass/treble, or
        // energetic sound-only audio) climbs progressively across fabrics ->
        // plants -> fractals -> emergent dancing figures; rest melts back to
        // behind-the-eyes eigengrau.
        burst *= Math.exp(-span / TRIP_DEFAULTS.BURST_DECAY_S)
        const rawAct = 0.44 * busy + 0.72 * Math.min(1, bass) + 0.62 * Math.min(1, treble) + 0.48 * burst
        const instant = clamp01(rawAct * (1 - idle))
        const immTarget = idle > 0.05 ? 0 : (instant > 0.15 ? clamp01((instant - 0.12) / 0.58) : 0)
        const immTau = immTarget > immersion ? TRIP_DEFAULTS.BUILD_S : (idle > 0.25 ? TRIP_DEFAULTS.IDLE_DECAY_S : TRIP_DEFAULTS.DECAY_S)
        immersion += (immTarget - immersion) * (1 - Math.exp(-span / immTau))
        const tripGoal = clamp01((0.30 * instant + 0.78 * immersion) * (1 - 0.92 * idle))
        const tripTau = tripGoal > trip ? TRIP_DEFAULTS.ATTACK_S : (idle > 0.25 ? TRIP_DEFAULTS.IDLE_DECAY_S : TRIP_DEFAULTS.DECAY_S)
        trip += (tripGoal - trip) * (1 - Math.exp(-span / tripTau))
        if (idle > 0.95 && trip < 0.005) trip = 0

        // The drive eases over about a third of a second.
        const k = 1 - Math.exp(-span * 3)
        force += (0.6 + 0.8 * bass - force) * k
        gain += (0.7 + 0.6 * treble - gain) * k
        sim.force = force
        sim.gain = gain
        sim.calm = idle
        sim.trip = trip

        // Whole steps at the rate the session sets, the same a second at
        // any frame rate.
        const rate = P.STEP_HZ + P.BUSY_HZ * busy
        owed += span * rate
        let n = 0
        while (owed >= 1 && n < STEP_CAP) {
          sim.step(1 / rate)
          owed -= 1
          n++
        }
        if (n === STEP_CAP) owed = 0

        const st = stages(trip)
        garden.update(sim, span, st.botanical)

        if (buf && lg) {
          // Adaptive cortical resolution: crisp 240x135 on larger panes
          // while under budget, native 192x108 on compact panes or under load.
          const wantHi = w >= 420 && h >= 260 && sim.active === sim.N && cost < 0.72 * BUDGET && trip > 0.14
          ensureBuf(wantHi ? HI_W : GRID_W, wantHi ? HI_H : GRID_H)

          const dim = 1 - 0.22 * sim.calm
          paintCortical(sim, pix, bw, bh, dim, trip)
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
          lg.drawImage(buf, 0, 0, bw, bh, v.ox, v.oy, GRID_W * v.s, GRID_H * v.s)

          // Subtle animated retinal grain behind closed eyes at rest.
          if (Finish && st.eigengrau > 0.08) {
            lg.globalAlpha = st.eigengrau * 0.85
            const gxOff = Math.floor(sim.time * 17) & 127
            const gyOff = Math.floor(sim.time * 13) & 127
            Finish.applyGrain(lg, w, h, 0.042, false, gxOff, gyOff)
            lg.globalAlpha = 1
          }

          // Velocity-aligned silk hairlines (dim retinal motes at rest,
          // luminous flowing strands during fluid & tapestry stages).
          const sparkA = 0.07 + 0.19 * (1 - st.eigengrau) * (1 - 0.4 * sim.calm) * (1 - 0.35 * st.fractal)
          if (sparkA > 0.04) {
            const spThresh2 = (0.44 * P.MAX_SPEED) * (0.44 * P.MAX_SPEED)
            const pxA = sim.px
            const pyA = sim.py
            const vxA = sim.vx
            const vyA = sim.vy
            const active = sim.active
            const tail = v.s * (0.75 + 0.85 * st.fluid)
            lg.globalCompositeOperation = 'lighter'
            lg.globalAlpha = sparkA
            lg.lineWidth = Math.max(0.8, v.s * (0.17 + 0.07 * st.fluid))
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

          // Stage 2a: Full-resolution silk warp/weft tapestry sheen over fluid hills.
          drawFabricSheen(lg, sim, v, w, h, st.fabric, st.fractal)

          // Stage 2b: Lush botanical fronds, veined leaves & phyllotaxis blooms.
          garden.draw(lg, sim, v, w, h, st.botanical, st.fractal, st.figures, bass)

          // Stage 3b: Sacred kaleidoscopic filigree & soft iridescent ocelli.
          drawSacredFiligree(lg, sim, w, h, st.fractal, st.bilateral, bass, treble)

          // Stage 4: Sculptural luminous dancing figures & chromatic tracers.
          dancers.updateAndDraw(lg, sim, v, w, h, span, st.figures, st.chorus, bass, treble)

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
            lg.arc(press.x, press.y, rad, 0, TAU)
            lg.fill()
            lg.globalCompositeOperation = 'source-over'
          }

          // Restrained jewel-preserving pyramid bloom (threshold: 2 squares
          // highlights twice so deep velvet valleys stay dark and rich).
          if (bloom) {
            bloom.apply(lg, layer, w, h, {
              threshold: 2,
              strength: 0.14 + 0.24 * (1 - st.eigengrau) + 0.06 * Math.min(1, treble),
              wide: 0.56 + 0.12 * st.fractal,
              tight: 0.40 + 0.08 * st.fluid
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
            burst = Math.min(0.92, burst + 0.03)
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
        return {
          time: sim.time,
          steps: sim.steps,
          active: sim.active,
          shed,
          events,
          presses,
          strokes,
          picks,
          selected: sim.selected,
          cost,
          trip,
          immersion
        }
      },

      world: sim
    }
  }

  const api = {
    world,
    create,
    rng,
    mutate,
    randomRule,
    bias,
    steer,
    evalRule,
    paintGrid,
    paintCortical,
    stages,
    DEFAULTS,
    TRIP_DEFAULTS,
    GRID_W,
    GRID_H,
    HI_W,
    HI_H,
    COHORTS,
    CENTRES,
    RULE_LEN,
    SUB,
    SUB_N,
    COLORS,
    STEP_CAP,
    BUDGET
  }
  if (typeof module === 'object' && module.exports) module.exports = api
  else (root.VizCanvas = root.VizCanvas || {}).trails = create
})(typeof window !== 'undefined' ? window : this)
