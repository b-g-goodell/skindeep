'use strict'
// Trails (decision 0015): Fluoddity's sensorimotor flow-trail simulation on
// the CPU, bidirectionally coupled to a V1 retinocortical Turing-Hopf neural
// field and a multi-scale self-warping emergent renderer:
//   Rest (trip ~ 0): low-contrast behind-the-eyes eigengrau and sub-threshold
//     drifting phosphenes
//   Low activity: domain-warped marbled fluids and travelling excitable waves
//   Moderate activity: spontaneous isotropic Turing-Hopf morphogenesis
//     (curved labyrinths, alveolar pores, dendritic ridges and vortex ocelli)
//   High activity: torus-seamless nested live-field folding, per-pixel 3D
//     thin-film relief and HDR chromatic palinopsia echoes
//   Peak activity: constructive interhemispheric callosal synchronization
//     across the cortical meridian forming dynamic bilateral vaults and
//     pareidolic forms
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
  // Fast wake lifts out of eigengrau into fluids. Sustained work climbs
  // smoothly through Turing-Hopf morphogenesis, multi-scale folding and
  // callosal synchronization. Rest dissolves back to eigengrau.
  const TRIP_DEFAULTS = {
    ATTACK_S: 2.2,
    BUILD_S: 16.0,
    DECAY_S: 6.0,
    IDLE_DECAY_S: 4.0,
    BURST_DECAY_S: 4.8
  }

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

  // Smooth dynamical regime weights from continuous cortical excitability
  // trip in [0, 1]. Every weight drives field physics or multi-scale optical
  // feedback, never top-down overlays.
  function stages (trip) {
    const t = clamp01(trip)
    return {
      trip: t,
      eigengrau: 1 - smoothstep(0.0, 0.24, t),
      fluid: smoothstep(0.05, 0.34, t),
      turing: smoothstep(0.24, 0.60, t),
      multiscale: smoothstep(0.46, 0.82, t),
      callosal: smoothstep(0.64, 0.94, t),
      palinopsia: smoothstep(0.34, 0.92, t)
    }
  }

  // Smooth toroidal interhemispheric callosal coupling envelope: strongest
  // across the central visual field, C-infinity everywhere on the torus.
  const CALLOSAL_ENV = new Float32Array(CELLS)
  for (let y = 0; y < GRID_H; y++) {
    const sy = Math.sin(Math.PI * (y + 0.5) / GRID_H)
    const ey = 0.25 + 0.75 * sy * sy
    const row = y * GRID_W
    for (let x = 0; x < GRID_W; x++) {
      const sx = Math.sin(Math.PI * (x + 0.5) / GRID_W)
      const sx2 = sx * sx
      CALLOSAL_ENV[row + x] = 0.12 + 0.88 * sx2 * sx2 * ey
    }
  }

  // Fast O(1)-per-cell separable toroidal sliding-box blurs over GRID_W x GRID_H.
  // Iterated box passes converge to an isotropic Gaussian without Cartesian
  // axis-locking or Nyquist checkerboard artifacts.
  function blurBoxH (src, dst, R) {
    const W = GRID_W
    const H = GRID_H
    const inv = 1 / (2 * R + 1)
    for (let y = 0; y < H; y++) {
      const row = y * W
      let sum = src[row]
      for (let k = 1; k <= R; k++) sum += src[row + k] + src[row + W - k]
      dst[row] = sum * inv
      for (let x = 1; x < W; x++) {
        let xr = x + R
        if (xr >= W) xr -= W
        let xl = x - R - 1
        if (xl < 0) xl += W
        sum += src[row + xr] - src[row + xl]
        dst[row + x] = sum * inv
      }
    }
  }

  function blurBoxV (src, dst, R) {
    const W = GRID_W
    const H = GRID_H
    const inv = 1 / (2 * R + 1)
    for (let x = 0; x < W; x++) {
      let sum = src[x]
      for (let k = 1; k <= R; k++) sum += src[k * W + x] + src[(H - k) * W + x]
      dst[x] = sum * inv
      for (let y = 1; y < H; y++) {
        let yr = y + R
        if (yr >= H) yr -= H
        let yl = y - R - 1
        if (yl < 0) yl += H
        sum += src[yr * W + x] - src[yl * W + x]
        dst[y * W + x] = sum * inv
      }
    }
  }

  function blurBox2D (src, dst, tmp, R, passes) {
    blurBoxH(src, tmp, R)
    blurBoxV(tmp, dst, R)
    for (let p = 1; p < passes; p++) {
      blurBoxH(dst, tmp, R)
      blurBoxV(tmp, dst, R)
    }
  }

  // A seeded generator in [0, 1), and canvas shorthands (finish.js).
  const { mulberry32: rng, disc } = typeof module === 'object' && module.exports ? require('./finish') : root.VizFinish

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

  // The world: the grid, the entities, the cohorts' rules, the coupled V1
  // cortical neural field and the session's effects on them.
  // opts: seed, params (over DEFAULTS), n.
  function world (opts = {}) {
    const P = Object.assign({}, DEFAULTS, opts.params || {})
    const seed = opts.seed === undefined ? 1 : opts.seed
    const rand = rng(seed)
    const cortRand = rng((seed ^ 0x9e3779b9) >>> 0)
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

    // Coupled V1 retinocortical excitation-recovery field (cu, cv) and
    // isotropic separable Gaussian lateral inhibition surround (cw).
    const cu = new Float32Array(CELLS)
    const cv = new Float32Array(CELLS)
    const ncu = new Float32Array(CELLS)
    const ncv = new Float32Array(CELLS)
    const uNear = new Float32Array(CELLS)
    const vNear = new Float32Array(CELLS)
    const cw = new Float32Array(CELLS)
    const boxTmp = new Float32Array(CELLS)
    for (let i = 0; i < CELLS; i++) {
      cu[i] = 0.04 * (2 * cortRand() - 1)
      cv[i] = 0.04 * (2 * cortRand() - 1)
    }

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

    const morphInit = (2 * cortRand() - 1) * 0.22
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
      get cu () { return cu },
      get cv () { return cv },
      get cw () { return cw },
      get parent () { return parent },
      // The session's drive, set by the mode each frame: force factor,
      // sensor gain factor, calm of an idle session (0 to 1), and the
      // cortical excitability depth trip (0 rest eigengrau to 1 peak).
      force: 1,
      gain: 1,
      calm: 0,
      trip: 0,
      // Emergent field parameters evolved smoothly on prompts and tool calls.
      palIdx: Math.floor(cortRand() * JEWEL_PALETTES.length),
      paletteShift: cortRand(),
      spiralSign: cortRand() < 0.5 ? 1 : -1,
      morphBias: morphInit,
      morphTarget: morphInit,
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

    // One range of entities: read the flow at both sensors, steer, and at
    // elevated trip surf along local cortical ridges and contour rims.
    // Inline the mirrored Fourier rule (bit-identical to steer/evalRule)
    // to eliminate per-entity function and scratch-array overhead.
    function move (from, to, drag, force, gain, cortDrive) {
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
      const hasCort = cortDrive > 1e-5
      const sgn = w.spiralSign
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
        if (hasCort) {
          const xi0 = x | 0
          const yi0 = y | 0
          const row = yi0 * W
          const xl = xi0 === 0 ? W - 1 : xi0 - 1
          const xr = xi0 === W - 1 ? 0 : xi0 + 1
          const yu = yi0 === 0 ? H - 1 : yi0 - 1
          const yd = yi0 === H - 1 ? 0 : yi0 + 1
          const gux = cu[row + xr] - cu[row + xl]
          const guy = cu[yd * W + xi0] - cu[yu * W + xi0]
          nvx += cortDrive * (0.55 * gux - 0.85 * guy * sgn)
          nvy += cortDrive * (0.55 * guy + 0.85 * gux * sgn)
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

    // Advance the coupled V1 retinocortical excitation-recovery field (cu, cv)
    // on even simulation steps:
    // 1. Pure semi-Lagrangian advection along live Fluoddity flow (tx, ty)
    // 2. Separable toroidal sliding-box Gaussian DoG (R1=2 x2 minus R2=5 x3,
    //    isotropic single-peaked band-pass around lambda = 17 grid cells)
    // 3. Smooth Turing-Hopf reaction, flow-curl vorticity injection, quadratic
    //    morphology bias and constructive interhemispheric callosal coupling.
    function stepCortical (wall) {
      const st = stages(w.trip)
      const calm = w.calm
      const adv = (1.15 + 1.45 * st.fluid) * (1 - 0.55 * calm)

      // Pass 1: semi-Lagrangian advection along live flow + mean trail signal.
      let sumS = 0
      for (let y = 0; y < H; y++) {
        const row = y * W
        for (let x = 0; x < W; x++) {
          const i = row + x
          const d = td[i]
          sumS += d / (1 + 0.35 * d)
          let sx = x - adv * tx[i]
          let sy = y - adv * ty[i]
          sx %= W
          if (sx < 0) sx += W
          sy %= H
          if (sy < 0) sy += H
          const x0 = sx | 0
          const y0 = sy | 0
          const x1 = x0 === W - 1 ? 0 : x0 + 1
          const y1 = y0 === H - 1 ? 0 : y0 + 1
          const fx = sx - x0
          const fy = sy - y0
          const w00 = (1 - fx) * (1 - fy)
          const w10 = fx * (1 - fy)
          const w01 = (1 - fx) * fy
          const w11 = fx * fy
          const r0 = y0 * W
          const r1 = y1 * W
          const i00 = r0 + x0
          const i10 = r0 + x1
          const i01 = r1 + x0
          const i11 = r1 + x1
          ncu[i] = cu[i00] * w00 + cu[i10] * w10 + cu[i01] * w01 + cu[i11] * w11
          ncv[i] = cv[i00] * w00 + cv[i10] * w10 + cv[i01] * w01 + cv[i11] * w11
        }
      }
      const meanS = sumS / CELLS

      // Pass 2 & 3: separable isotropic Gaussian Difference-of-Gaussians
      // (R1=2 twice for uNear, R1=2 once for vNear, R2=5 thrice for cw).
      blurBox2D(ncu, uNear, boxTmp, 2, 2)
      blurBox2D(ncv, vNear, boxTmp, 2, 1)
      blurBox2D(uNear, cw, boxTmp, 5, 3)

      // Pass 4: smooth Turing-Hopf reaction, fluid vorticity, quadratic
      // morphology and constructive callosal synchronization.
      const gBand = 0.38 + 1.35 * st.turing + 0.35 * st.multiscale
      const baseOmega = 0.06 + 0.12 * st.fluid + 0.15 * st.turing
      const driveGain = 0.22 + 0.62 * st.fluid
      const curlGain = 0.36 * st.fluid
      const usePhos = st.eigengrau > 0.01
      const phosGain = 0.042 * st.eigengrau
      const useCal = st.callosal > 0.01
      const calBase = 0.26 * st.callosal
      const calRes = 0.10 * st.callosal
      const calSens = 0.38 * st.callosal
      const morph = w.morphBias
      const sgn = w.spiralSign
      const tPhos1 = w.time * 0.31
      const tPhos2 = w.time * 0.23
      const stepK = 0.32 * (1 - 0.35 * calm)
      const sin = SIN

      for (let y = 0; y < H; y++) {
        const row = y * W
        const up = (y === 0 ? H - 1 : y - 1) * W
        const dn = (y === H - 1 ? 0 : y + 1) * W
        const phosY = usePhos ? sin[(((y * 0.11 - tPhos2) * TO_INDEX + TURNS + QUARTER) | 0) & 1023] : 0
        for (let x = 0; x < W; x++) {
          const i = row + x
          const xl = x === 0 ? row + W - 1 : i - 1
          const xr = x === W - 1 ? row : i + 1
          const d = td[i]
          const s = d / (1 + 0.35 * d)
          let curl = 0.5 * ((ty[xr] - ty[xl]) - (tx[dn + x] - tx[up + x]))
          if (curl < -1.2) curl = -1.2
          else if (curl > 1.2) curl = 1.2

          const u = 0.72 * ncu[i] + 0.28 * uNear[i]
          const v = 0.78 * ncv[i] + 0.22 * vNear[i]
          const r2 = u * u + v * v
          const bandU = uNear[i] - cw[i]
          const bandV = vNear[i] - ncv[i]
          const mu = morph + 0.24 * (s - 0.38)
          const omega = baseOmega + 0.60 * curl * sgn

          let sPresence = s
          let sDrive = s - meanS
          let calU = 0
          let calV = 0
          if (useCal) {
            const mi = row + (W - 1 - x)
            const env = CALLOSAL_ENV[i]
            const dm = td[mi]
            const sMir = dm / (1 + 0.35 * dm)
            const symDelta = calSens * env * (sMir - s)
            sPresence += symDelta
            sDrive += symDelta
            const kCal = calBase * env
            const um = uNear[mi]
            const vm = vNear[mi]
            const agree = u * um + v * vm
            calU = kCal * (um - u) + calRes * env * agree * u
            calV = kCal * (vm - v) + calRes * env * agree * v
          }

          const sGate = clamp01(sPresence * 1.65)
          const epsLocal = -0.20 + (0.12 + 0.68 * sGate) * st.turing + (0.06 + 0.24 * sGate) * st.multiscale

          let driveU = driveGain * sDrive
          if (usePhos) {
            driveU += phosGain * sin[(((x * 0.09 + tPhos1) * TO_INDEX + TURNS) | 0) & 1023] * phosY
          }

          const du = (epsLocal - 1.05 * r2) * u + gBand * bandU + mu * (u * u - v * v) - omega * v + driveU + calU
          const dv = (epsLocal - 1.05 * r2) * v + 0.30 * bandV + 2 * mu * u * v + omega * u - 0.05 * v + curlGain * curl + calV

          const uNext = u + stepK * du
          const vNext = v + stepK * dv
          cu[i] = uNext / Math.sqrt(1 + 0.48 * uNext * uNext)
          cv[i] = vNext / Math.sqrt(1 + 0.48 * vNext * vNext)
        }
      }

      w.morphBias += (w.morphTarget - w.morphBias) * (1 - Math.exp(-wall * 0.45))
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
        w.strokes.push({ x: 0, y: 4 + rand() * (H - 8), dir: rand() < 0.5 ? -1 : 1, wob: TAU * rand() })
      } else if (kind === 2) {
        const c = cls >= 0 && cls < COHORTS ? cls | 0 : 0
        mutate(parent, P.AMOUNT_TOOL, rand, goals[c], P)
        bloom(c)
        w.newest = c
        w.hazard = Math.max(w.hazard, P.HAZARD * 0.5)
        w.morphTarget = clampTo(w.morphTarget + (cortRand() - 0.5) * 0.14, 0.28)
      } else if (kind === 3) {
        for (let c = 0; c < COHORTS; c++) mutate(parent, P.AMOUNT_PROMPT, rand, goals[c], P)
        w.hazard = P.HAZARD
        w.palIdx = (w.palIdx + 1) % JEWEL_PALETTES.length
        w.paletteShift = (w.paletteShift + 0.19 + 0.17 * cortRand()) % 1
        w.spiralSign = cortRand() < 0.5 ? 1 : -1
        w.morphTarget = (2 * cortRand() - 1) * 0.28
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
      const cortDrive = w.trip > 0.22 ? smoothstep(0.22, 0.90, w.trip) * 0.052 * force : 0
      move(0, w.active, drag, force, gain, cortDrive)
      if (sub) move(N, TOTAL, drag, force, gain, cortDrive)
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
      if ((w.steps & 1) === 0) stepCortical(wall * 2)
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
      const m = (r + g + b) * 0.333333
      tbl[3 * k] = clamp01(m + (r - m) * 1.28)
      tbl[3 * k + 1] = clamp01(m + (g - m) * 1.28)
      tbl[3 * k + 2] = clamp01(m + (b - m) * 1.28)
    }
    return tbl
  })

  // Precomputed per-pixel coordinates, vignette and reusable Pass-1/Pass-2
  // scratch buffers cached by resolution (zero per-frame allocations).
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
    const gxBase = new Float32Array(n)
    const gyBase = new Float32Array(n)
    const baseCell = new Int32Array(n)
    const hBuf = new Float32Array(n)
    const rBuf = new Float32Array(n)
    const gBuf = new Float32Array(n)
    const bBuf = new Float32Array(n)
    const fxBuf = new Float32Array(n)
    const fyBuf = new Float32Array(n)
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
        vig[i] = 1 - 0.30 * r2 * r2
        nx[i] = px
        ny[i] = py
        rad[i] = r
        const gx = (x + 0.5) * GRID_W / W - 0.5
        gxBase[i] = gx
        gyBase[i] = gy
        const sx0 = ((gx | 0) % GRID_W + GRID_W) % GRID_W
        baseCell[i] = sy0 * GRID_W + sx0
      }
    }
    g = { W, H, vig, nx, ny, rad, gxBase, gyBase, baseCell, hBuf, rBuf, gBuf, bBuf, fxBuf, fyBuf }
    GEOM_CACHE.set(key, g)
    return g
  }

  // Smooth filmic highlight compression preserving chromatic hue (never
  // clips bright regions into flat cyan-white).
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

  // Render the continuous multi-scale emergent cortical field into pix
  // (W * H 0xAABBGGRR words). Zero top-down shapes or kaleidoscope creases.
  // Pass 1: composed flow + cortical advection, torus-seamless 2x live-field
  //   octave, trig-free Chebyshev phase harmonics, vortex ocelli and rich
  //   cohort + full-wheel jewel pigment.
  // Pass 2: per-pixel 3D heightfield normal shading, thin-film structural
  //   iridescence, crevice ambient occlusion and streamlined HDR palinopsia.
  function paintCortical (w, pix, W, H, dim, tripOverride, fb) {
    const trip = clamp01(tripOverride === undefined ? (w.trip || 0) : tripOverride)
    const st = stages(trip)
    const { eigengrau: wEig, fluid: wFluid, turing: wTur, multiscale: wMulti, callosal: wCal, palinopsia: wPal } = st
    const geom = geomFor(W, H)
    const { vig, nx, gxBase, gyBase, baseCell, hBuf, rBuf, gBuf, bBuf, fxBuf, fyBuf } = geom
    const { td, tr, tg, tb, tx, ty, cu, cv } = w
    const t = w.time
    const pal = PAL_TABLES[(w.palIdx || 0) % PAL_TABLES.length]
    const palOff = (w.paletteShift || 0) + t * (0.012 + 0.024 * trip)
    const sgn = w.spiralSign || 1

    const gR = GROUND_TRIP[0] + (GROUND_REST[0] - GROUND_TRIP[0]) * wEig
    const gG = GROUND_TRIP[1] + (GROUND_REST[1] - GROUND_TRIP[1]) * wEig
    const gB = GROUND_TRIP[2] + (GROUND_REST[2] - GROUND_TRIP[2]) * wEig

    const chromaLift = 0.56 + 0.84 * (1 - wEig) + 0.16 * wMulti
    const restTone = 0.62 + 0.38 * (1 - wEig)
    const reliefAmp = 0.16 + 0.84 * (1 - wEig) + 0.36 * wTur + 0.22 * wMulti

    const warp1 = wFluid * (4.2 + 2.2 * wTur)
    const warp2 = wTur * (2.2 + 1.8 * wMulti)
    const warpPh = t * 0.34
    const wCos = fastCos(warpPh)
    const wSin = fastSin(warpPh)

    const native = W === GRID_W && H === GRID_H
    const useFluid = wFluid > 0.015
    const useTur = wTur > 0.015
    const useMulti = wMulti > 0.015
    const wOct2 = 0.48 * wMulti
    const dOctMix = 0.22 * wMulti
    const invNorm = 1 / TONE_NORM
    const sin = SIN
    const nCells = W * H
    const floorK = 0.05 + 0.14 * (1 - wEig) + 0.10 * wTur
    const pMix = 0.32 * wFluid + 0.20 * wTur + 0.14 * wMulti

    // ---- Pass 1: composed advection, seamless 2x octave and pigment ----
    for (let i = 0; i < nCells; i++) {
      const vg = vig[i] * dim
      const bCell = baseCell[i]

      let d = td[bCell]
      let crSum = tr[bCell]
      let cgSum = tg[bCell]
      let cbSum = tb[bCell]
      let fx = tx[bCell]
      let fy = ty[bCell]
      let u = cu[bCell]
      let v = cv[bCell]

      let gx1 = gxBase[i]
      let gy1 = gyBase[i]
      if (useFluid || !native) {
        // Lookup 1: smooth base velocity & cortical vector for composed fold.
        let bx = gx1
        let by = gy1
        if (bx < 0) bx += GRID_W
        if (by < 0) by += GRID_H
        let x0 = bx | 0
        let y0 = by | 0
        let x1 = x0 === GRID_W - 1 ? 0 : x0 + 1
        let y1 = y0 === GRID_H - 1 ? 0 : y0 + 1
        let fxx = bx - x0
        let fyy = by - y0
        let w00 = (1 - fxx) * (1 - fyy)
        let w10 = fxx * (1 - fyy)
        let w01 = (1 - fxx) * fyy
        let w11 = fxx * fyy
        let r0 = y0 * GRID_W
        let r1 = y1 * GRID_W
        let i00 = r0 + x0
        let i10 = r0 + x1
        let i01 = r1 + x0
        let i11 = r1 + x1
        const fx0 = tx[i00] * w00 + tx[i10] * w10 + tx[i01] * w01 + tx[i11] * w11
        const fy0 = ty[i00] * w00 + ty[i10] * w10 + ty[i01] * w01 + ty[i11] * w11
        const u0 = cu[i00] * w00 + cu[i10] * w10 + cu[i01] * w01 + cu[i11] * w11
        const v0 = cv[i00] * w00 + cv[i10] * w10 + cv[i01] * w01 + cv[i11] * w11

        if (useFluid) {
          gx1 += (fx0 * wCos - fy0 * wSin) * warp1 + (u0 * 1.35 - v0 * 0.95) * warp2
          gy1 += (fx0 * wSin + fy0 * wCos) * warp1 + (v0 * 1.35 + u0 * 0.95) * warp2
        }
        gx1 %= GRID_W
        if (gx1 < 0) gx1 += GRID_W
        gy1 %= GRID_H
        if (gy1 < 0) gy1 += GRID_H

        // Lookup 2: primary warped trail, dye and cortical wave.
        x0 = gx1 | 0
        y0 = gy1 | 0
        x1 = x0 === GRID_W - 1 ? 0 : x0 + 1
        y1 = y0 === GRID_H - 1 ? 0 : y0 + 1
        fxx = gx1 - x0
        fyy = gy1 - y0
        w00 = (1 - fxx) * (1 - fyy)
        w10 = fxx * (1 - fyy)
        w01 = (1 - fxx) * fyy
        w11 = fxx * fyy
        r0 = y0 * GRID_W
        r1 = y1 * GRID_W
        i00 = r0 + x0
        i10 = r0 + x1
        i01 = r1 + x0
        i11 = r1 + x1
        const d1 = td[i00] * w00 + td[i10] * w10 + td[i01] * w01 + td[i11] * w11
        const rS = tr[i00] * w00 + tr[i10] * w10 + tr[i01] * w01 + tr[i11] * w11
        const gS = tg[i00] * w00 + tg[i10] * w10 + tg[i01] * w01 + tg[i11] * w11
        const bS = tb[i00] * w00 + tb[i10] * w10 + tb[i01] * w01 + tb[i11] * w11
        const fx1 = tx[i00] * w00 + tx[i10] * w10 + tx[i01] * w01 + tx[i11] * w11
        const fy1 = ty[i00] * w00 + ty[i10] * w10 + ty[i01] * w01 + ty[i11] * w11
        const u1 = cu[i00] * w00 + cu[i10] * w10 + cu[i01] * w01 + cu[i11] * w11
        const v1 = cv[i00] * w00 + cv[i10] * w10 + cv[i01] * w01 + cv[i11] * w11
        if (native && wFluid < 1) {
          const bm = wFluid * 0.84
          d += (d1 - d) * bm
          crSum += (rS - crSum) * bm
          cgSum += (gS - cgSum) * bm
          cbSum += (bS - cbSum) * bm
          fx += (fx1 - fx) * bm
          fy += (fy1 - fy) * bm
          u += (u1 - u) * bm
          v += (v1 - v) * bm
        } else {
          d = d1
          crSum = rS
          cgSum = gS
          cbSum = bS
          fx = fx1
          fy = fy1
          u = u1
          v = v1
        }
      }

      // Lookup 3: torus-seamless exact integer 2x live-field octave
      // (2 * GRID_W, 2 * GRID_H are exact periods -> zero wrap seams).
      let U = u
      let V = v
      if (useMulti) {
        let ox2 = (gx1 * 2 + u * 3.4 - fy * 2.6) % GRID_W
        if (ox2 < 0) ox2 += GRID_W
        let oy2 = (gy1 * 2 + v * 3.4 + fx * 2.6) % GRID_H
        if (oy2 < 0) oy2 += GRID_H
        const x0 = ox2 | 0
        const y0 = oy2 | 0
        const x1 = x0 === GRID_W - 1 ? 0 : x0 + 1
        const y1 = y0 === GRID_H - 1 ? 0 : y0 + 1
        const fxx = ox2 - x0
        const fyy = oy2 - y0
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
        U += wOct2 * (cu[i00] * w00 + cu[i10] * w10 + cu[i01] * w01 + cu[i11] * w11)
        V += wOct2 * (cv[i00] * w00 + cv[i10] * w10 + cv[i01] * w01 + cv[i11] * w11)
        const dO2 = td[i00] * w00 + td[i10] * w10 + td[i01] * w01 + td[i11] * w11
        d += (dO2 - d) * dOctMix
      }

      fxBuf[i] = fx
      fyBuf[i] = fy

      // Trig-free Chebyshev rational phase harmonics of complex wave (U, V):
      // smooth multi-scale nodal filigree (lace), concentric interference
      // rings (ring) and dark-pupiled spiral vortex cores (ocelli).
      const amp2 = U * U + V * V
      const invR = 1 / Math.sqrt(amp2 + 0.028)
      const amp = amp2 * invR
      const c1 = U * invR
      const s1 = V * invR
      const c2 = c1 * c1 - s1 * s1
      const c3 = c1 * (4 * c1 * c1 - 3)
      const absC1 = c1 < 0 ? -c1 : c1
      const absC2 = c2 < 0 ? -c2 : c2
      const l1 = 1 - absC1
      const l2 = 1 - absC2
      const l1p = l1 * l1 * (1 - 0.35 * wMulti + 0.35 * wMulti * l1)
      const l2p = l2 * l2 * l2
      const ampGate = amp * 2.1 < 1 ? amp * 2.1 : 1
      const lace = (0.64 * l1p + 0.36 * l2p * wMulti) * ampGate
      const ring = 0.5 + 0.5 * sin[(((amp * 1.6 + d * 0.12 - t * 0.28) * TABLE + TURNS) | 0) & 1023]
      const pupil = 1 - 0.72 * wTur * Math.exp(-amp2 * 12.0)

      // Behind-the-eyes scotopic phosphene cloud driven by sub-threshold cu.
      const phos = wEig > 0.015 ? clamp01(0.5 + 2.4 * u + 1.4 * v) * wEig : 0
      let r = (gR + phos * 7.5) * vg
      let g = (gG + phos * 5.4) * vg
      let b = (gB + phos * 10.8) * vg

      let hVal = 0
      if (d > 1e-5 || (useTur && amp > 0.04)) {
        // Preserve diffused cohort pigment even across low-density cortical
        // troughs, blending smoothly from deep indigo rather than grey.
        let cr = 0.34
        let cg = 0.26
        let cb = 0.52
        if (d > 1e-5) {
          const invD = 1 / (d + 1e-4)
          const dm = d / (d + 0.04)
          cr += (crSum * invD - cr) * dm
          cg += (cgSum * invD - cg) * dm
          cb += (cbSum * invD - cb) * dm
        }
        const fMag = Math.sqrt(fx * fx + fy * fy)
        if (fMag > 1e-5) {
          const ft = (TINT + 0.14 * wFluid) * fMag / (fMag + TINT_FLOW)
          const k = 3 * fastHueBin(fy, fx)
          cr += (HUE_RGB[k] - cr) * ft
          cg += (HUE_RGB[k + 1] - cg) * ft
          cb += (HUE_RGB[k + 2] - cb) * ft
        }

        // Full-wheel jewel cosine-palette iridescence keyed to smooth
        // branch-cut-free phase harmonics, density and amplitude.
        if (useFluid) {
          const phaseSweep = 0.34 * c1 + 0.28 * s1 + 0.18 * c2 + 0.12 * c3
          const pIdx = (((palOff + phaseSweep + d * 0.032 + amp * 0.30) * PAL_N) | 0) & 255
          const po = pIdx * 3
          cr += (pal[po] - cr) * pMix
          cg += (pal[po + 1] - cg) * pMix
          cb += (pal[po + 2] - cb) * pMix
        }

        // Behind-the-eyes scotopic shift at rest (velvet indigo/plum/rose).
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
          const trailMask = 0.16 + 0.84 * (d / (d + 0.38))
          const dCort = d + (useTur ? (amp * 1.70 + lace * 1.25) * wTur * trailMask : 0)
          const dEff = (dCort * dCort) / (dCort + floorK)
          const gainTone = (236 * restTone + 26 * wFluid + 16 * wCal) * vg
          const s = gainTone * fastAsinh(TONE_K * dEff * n) * invNorm / n

          // Fluid caustics and emergent wave-valley contrast sculpting.
          let texMul = 1
          if (useFluid) {
            const caust = sin[(((d * 0.52 - t * 1.05 + fMag * 3.8 + nx[i] * 1.8) * TO_INDEX + TURNS) | 0) & 1023]
            texMul += wFluid * (1 - 0.55 * wTur) * 0.16 * caust
          }
          if (useTur) {
            const valley = clamp01(0.42 + 0.56 * U + 0.44 * lace + 0.24 * (ring - 0.5) * amp)
            texMul *= (1 - 0.72 * wTur) + (0.72 * wTur) * (0.18 + 1.22 * valley) * pupil
          }

          r += cr * s * texMul
          g += cg * s * texMul
          b += cb * s * texMul

          // Bioluminescent nodal filigree membranes & concentric iris rims.
          if (useTur && lace > 0.20) {
            const lEdge = (lace - 0.20) * wTur * (0.45 + 0.55 * ring) * pupil
            const lGlow = lEdge * (96 + 42 * wMulti) * vg
            const lIdx = (((palOff + 0.32 * s1 + 0.20 * c2 + amp * 0.42 + 0.18) * PAL_N) | 0) & 255
            const lo = lIdx * 3
            r += lGlow * (0.14 + 0.96 * pal[lo])
            g += lGlow * (0.14 + 0.96 * pal[lo + 1])
            b += lGlow * (0.14 + 0.96 * pal[lo + 2])
          }

          hVal = fastAsinh(TONE_K * dEff) * 0.55 + (U * 0.72 + lace * 0.62 + ring * 0.26 * amp) * wTur * 1.80
        }
      }

      hBuf[i] = hVal
      rBuf[i] = r
      gBuf[i] = g
      bBuf[i] = b
    }

    // ---- Pass 2: per-pixel 3D relief, thin-film iridescence & palinopsia ----
    const hasFb = !!(fb && fb.w === W && fb.h === H && fb.r && fb.nr)
    const usePal = hasFb && wPal > 0.01
    const kFb = usePal ? 1 - Math.exp(-fb.dt / (0.14 + 0.20 * wPal)) : 1
    const keepFb = 1 - kFb
    const echoMix = usePal ? 0.32 * wPal : 0
    const fbStep = usePal ? Math.min(2.4, fb.dt * 24) : 0
    const fbSwirl = (0.012 + 0.014 * wMulti) * sgn
    const halfW = W * 0.5
    const halfH = H * 0.5
    const maxX = W - 1.001
    const maxY = H - 1.001
    const maxXInt = W - 2

    for (let y = 0; y < H; y++) {
      const row = y * W
      const up = (y === 0 ? 0 : y - 1) * W
      const dn = (y === H - 1 ? H - 1 : y + 1) * W
      const dyC = y - halfH
      for (let x = 0; x < W; x++) {
        const i = row + x
        const il = x === 0 ? i : i - 1
        const ir = x === W - 1 ? i : i + 1
        const iup = up + x
        const idn = dn + x

        const hc = hBuf[i]
        const hl = hBuf[il]
        const hr = hBuf[ir]
        const hu = hBuf[iup]
        const hd = hBuf[idn]
        const hx = hr - hl
        const hy = hd - hu
        const curv = hc - 0.25 * (hl + hr + hu + hd)

        let r = rBuf[i]
        let g = gBuf[i]
        let b = bBuf[i]

        // Crevice ambient occlusion deepens dark velvet troughs at high trip.
        if (curv < 0 && useTur) {
          const ao = 1 / (1 - curv * 0.52 * wTur)
          r *= ao
          g *= ao
          b *= ao
        }

        const vg = vig[i] * dim
        const spec = -hx * 0.62 - hy * 0.78
        const ridge = curv > 0 ? curv : 0
        const rawHi = ((spec > 0 ? spec * 0.30 : 0) + ridge * 0.44) * vg * 58 * reliefAmp
        const hi = rawHi / (1 + rawHi * 0.012)
        if (hi > 0.2) {
          r += hi * 0.88
          g += hi * 0.84
          b += hi * 0.96
        }

        // Grazing-angle thin-film structural iridescence on steep folded walls.
        if (useFluid) {
          const slope = Math.sqrt(hx * hx + hy * hy)
          if (slope > 0.04) {
            const fres = (slope / (slope + 0.55)) * (0.28 * wFluid + 0.55 * wTur + 0.32 * wMulti)
            const sheen = fres * 68 * vg
            const fIdx = (((palOff + slope * 0.44 + hc * 0.16 + 0.35) * PAL_N) | 0) & 255
            const fo = fIdx * 3
            r += sheen * pal[fo]
            g += sheen * pal[fo + 1]
            b += sheen * pal[fo + 2]
          }
        }

        // Fast single-coord + tangent-dispersed HDR float palinopsia feedback.
        if (usePal) {
          const dxC = x - halfW
          const vxF = (fxBuf[i] * 1.15 - dyC * fbSwirl) * fbStep
          const vyF = (fyBuf[i] * 1.15 + dxC * fbSwirl) * fbStep
          let sx = x - vxF
          let sy = y - vyF
          if (sx < 0) sx = 0
          else if (sx > maxX) sx = maxX
          if (sy < 0) sy = 0
          else if (sy > maxY) sy = maxY
          const x0 = sx | 0
          const y0 = sy | 0
          const fx0 = sx - x0
          const fy0 = sy - y0
          const w00 = (1 - fx0) * (1 - fy0)
          const w10 = fx0 * (1 - fy0)
          const w01 = (1 - fx0) * fy0
          const w11 = fx0 * fy0
          const r0 = y0 * W
          const r1 = r0 + W
          const dirX = vxF >= 0 ? 1 : -1
          let xR = x0 - dirX
          if (xR < 0) xR = 0
          else if (xR > maxXInt) xR = maxXInt
          let xB = x0 + dirX
          if (xB < 0) xB = 0
          else if (xB > maxXInt) xB = maxXInt

          const er = fb.r[r0 + xR] * w00 + fb.r[r0 + xR + 1] * w10 + fb.r[r1 + xR] * w01 + fb.r[r1 + xR + 1] * w11
          const eg = fb.g[r0 + x0] * w00 + fb.g[r0 + x0 + 1] * w10 + fb.g[r1 + x0] * w01 + fb.g[r1 + x0 + 1] * w11
          const eb = fb.b[r0 + xB] * w00 + fb.b[r0 + xB + 1] * w10 + fb.b[r1 + xB] * w01 + fb.b[r1 + xB + 1] * w11

          fb.nr[i] = er * keepFb + r * kFb
          fb.ng[i] = eg * keepFb + g * kFb
          fb.nb[i] = eb * keepFb + b * kFb

          r += (er - r) * echoMix + Math.max(0, er - r) * (0.22 * wPal)
          g += (eg - g) * echoMix + Math.max(0, eg - g) * (0.22 * wPal)
          b += (eb - b) * echoMix + Math.max(0, eb - b) * (0.22 * wPal)
        } else if (hasFb) {
          fb.nr[i] = r
          fb.ng[i] = g
          fb.nb[i] = b
        }

        pix[i] = filmicRGB(r, g, b)
      }
    }

    if (hasFb) {
      let tmp = fb.r
      fb.r = fb.nr
      fb.nr = tmp
      tmp = fb.g
      fb.g = fb.ng
      fb.ng = tmp
      tmp = fb.b
      fb.b = fb.nb
      fb.nb = tmp
    }
  }

  // Compatibility entry point kept for tests and direct 192x108 callers.
  function paintGrid (w, pix, dim, tripOverride) {
    paintCortical(w, pix, GRID_W, GRID_H, dim, tripOverride)
  }

  // Crisp bright CSS strings for full-resolution cohort silk filaments.
  const SPARK_CSS = COLORS.map(([r, g, b]) =>
    `rgb(${Math.min(255, Math.round(r * 210 + 70))}, ${Math.min(255, Math.round(g * 210 + 70))}, ${Math.min(255, Math.round(b * 210 + 70))})`
  )

  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now())

  // The mode: (canvas, env) to { draw, pointer, probe }. The cortical field
  // is painted into an ImageData on a CPU canvas (adaptive 240x135 or
  // 192x108), upscaled onto a full-pane CPU layer with behind-the-eyes
  // grain, cortical-gated entity silk fiber bundles and restrained highlight
  // bloom, then blitted once to the pane.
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
    const fb = { w: 0, h: 0, r: null, g: null, b: null, nr: null, ng: null, nb: null, dt: 1 / 30 }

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
      const n = tw * th
      fb.w = tw
      fb.h = th
      fb.r = new Float32Array(n)
      fb.g = new Float32Array(n)
      fb.b = new Float32Array(n)
      fb.nr = new Float32Array(n)
      fb.ng = new Float32Array(n)
      fb.nb = new Float32Array(n)
    }
    if (buf) ensureBuf(GRID_W, GRID_H)

    const sim = world({ seed: (Math.random() * 4294967296) >>> 0 })
    const P = sim.P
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

        // Update cortical excitability envelope: fast wake lifts out of
        // eigengrau into fluids, sustained activity climbs across Turing
        // morphogenesis, multi-scale folding and callosal synchronization,
        // and rest dissolves smoothly back to eigengrau.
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

        if (buf && lg) {
          // Adaptive cortical resolution: crisp 240x135 on larger panes
          // while under budget, native 192x108 on compact panes or under load.
          const wantHi = w >= 420 && h >= 250 && sim.active === sim.N && cost < 0.72 * BUDGET && trip > 0.12
          ensureBuf(wantHi ? HI_W : GRID_W, wantHi ? HI_H : GRID_H)

          const dim = 1 - 0.22 * sim.calm
          fb.dt = span > 1e-4 ? span : 1 / 30
          paintCortical(sim, pix, bw, bh, dim, trip, fb)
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

          // Silky continuous entity fiber bundles at native pane resolution:
          // all active cohorts weave fine flowing strands along rivers and
          // positive cortical ridges while leaving dark valleys velvety.
          const sparkA = 0.06 + 0.15 * (1 - st.eigengrau) * (1 - 0.4 * sim.calm)
          if (sparkA > 0.03) {
            const spThresh2 = (0.36 * P.MAX_SPEED) * (0.36 * P.MAX_SPEED)
            const pxA = sim.px
            const pyA = sim.py
            const vxA = sim.vx
            const vyA = sim.vy
            const cuA = sim.cu
            const active = sim.active
            const tail = v.s * (1.1 + 1.3 * st.fluid + 0.5 * st.turing)
            const ridgeGate = st.turing > 0.10
            const cuMin = -0.05 * (1 - st.turing)
            const stride = active === sim.N ? 1 : 2
            lg.globalCompositeOperation = 'lighter'
            lg.globalAlpha = sparkA
            lg.lineWidth = Math.max(0.75, v.s * (0.14 + 0.05 * st.fluid) * (1 - 0.22 * st.multiscale))
            lg.lineCap = 'round'
            for (let c = 0; c <= COHORTS; c++) {
              if (c === SUB && sim.subLeft <= 0) continue
              lg.strokeStyle = SPARK_CSS[c]
              lg.beginPath()
              const from = c === SUB ? sim.N : c
              const end = c === SUB ? sim.N + SUB_N : active
              const step = c === SUB ? stride : COHORTS * stride
              for (let i = from; i < end; i += step) {
                const svx = vxA[i]
                const svy = vyA[i]
                if (svx * svx + svy * svy < spThresh2) continue
                const gx = pxA[i]
                const gy = pyA[i]
                if (ridgeGate && cuA[(gy | 0) * GRID_W + (gx | 0)] < cuMin) continue
                const sx = v.ox + gx * v.s
                const sy = v.oy + gy * v.s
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
            disc(lg, press.x, press.y, rad, gr)
            lg.globalCompositeOperation = 'source-over'
          }

          // Restrained jewel-preserving pyramid bloom (threshold: 2 squares
          // highlights twice so deep velvet valleys stay dark and rich).
          if (bloom) {
            bloom.apply(lg, layer, w, h, {
              threshold: 2,
              strength: 0.14 + 0.24 * (1 - st.eigengrau) + 0.06 * Math.min(1, treble),
              wide: 0.56 + 0.12 * st.multiscale,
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
