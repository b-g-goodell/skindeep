'use strict'
// Trails (decision 0015): Fluoddity's sensorimotor flow-trail simulation on
// the CPU, unified with a multi-dimensional overdrive closed-eye psychedelic
// synthesizer:
//   Rest (trip ~ 0): low-contrast behind-the-eyes eigengrau and sub-threshold
//     drifting phosphenes
//   Low activity: domain-warped marbled fluids and travelling excitable waves
//   Moderate activity: isotropic Turing-Hopf morphogenesis coupled optically
//     to a 4D T^2 x T^2 hyper-flock level set and SO(4) Clifford Moire slab
//   High activity: NDSU Virtual Morphogenesis hormone lobes and resorption
//     voids, 3-octave Double-Drift and Rec.709-isoluminant V4 DKL Gabor
//     refractive warps, foveated saccade-collapse metamers, bilateral callosal
//     vaults with fleeting pareidolic contrast dipoles, and dual 3D/4D
//     invisible-body Bragg specular shimmers with wake shockwaves
//   Overdrive (trip 1.00..2.40): 3rd torus-seamless 4x cortical octave,
//     higher-harmonic SO(4) Clifford vortex lattices, conformal log-polar
//     tunnel advection, billowing shot-silk canopy with Whitney fold caustics,
//     Airy thin-film sheen, live anamorphic fold reflections, and wide
//     prismatic HDR palinopsia echoes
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
  const HALF_W = GRID_W * 0.5
  const HALF_H = GRID_H * 0.5
  const CLOTH_W = 96
  const CLOTH_H = 54
  const CLOTH_CELLS = CLOTH_W * CLOTH_H
  const HI_W = 240
  const HI_H = 135
  const COHORTS = 6
  const CENTRES = 10
  const RULE_LEN = CENTRES * 8
  // Entities of the seventh, short lived cohort that a subagent starts.
  const SUB = COHORTS
  const SUB_N = 600
  const TAU = Math.PI * 2
  const PI = Math.PI
  const MAX_TRIP = 2.4

  // Exact Rec.709-isoluminant DKL opponent axes (0.2126*r + 0.7152*g + 0.0722*b ~ 0)
  // for V4 chromatic flutter wavepackets that detach from luminance motion.
  const DKL_LM = [1.0, -0.3270, 0.2939]
  const DKL_S = [0.2200, -0.1664, 1.0000]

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

  // Cortical excitability ascent, overdrive reservoir, and descent envelope
  // parameters (seconds). Fast wake lifts out of eigengrau into fluids.
  // Sustained work climbs across Turing-Hopf morphogenesis, Clifford Moire,
  // multi-scale folding, callosal synchronization, and overdrive.
  const TRIP_DEFAULTS = {
    ATTACK_S: 2.2,
    BUILD_S: 14.0,
    DECAY_S: 6.0,
    IDLE_DECAY_S: 4.0,
    BURST_DECAY_S: 4.8,
    OVER_BUILD_S: 11.0,
    OVER_DECAY_S: 4.0
  }

  // Curated rich jewel palettes (Inigo Quilez cosine-palette parameters):
  // deep ultraviolet/emerald/gold, sapphire/magenta/amber, orchid/jade/coral,
  // obsidian-crimson/turquoise/saffron.
  const JEWEL_PALETTES = [
    { a: [0.46, 0.38, 0.52], b: [0.44, 0.38, 0.42], c: [1.0, 1.0, 1.0], d: [0.04, 0.28, 0.56] },
    { a: [0.48, 0.40, 0.48], b: [0.46, 0.40, 0.44], c: [1.0, 1.0, 0.85], d: [0.82, 0.16, 0.46] },
    { a: [0.44, 0.46, 0.48], b: [0.44, 0.40, 0.44], c: [1.0, 0.90, 1.0], d: [0.32, 0.58, 0.18] },
    { a: [0.47, 0.35, 0.44], b: [0.45, 0.40, 0.44], c: [1.0, 0.95, 0.90], d: [0.92, 0.22, 0.54] }
  ]

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const clampTo = (v, m) => (v < -m ? -m : v > m ? m : v)
  const clampTrip = v => (v < 0 ? 0 : v > MAX_TRIP ? MAX_TRIP : v)
  function smoothstep (a, b, x) {
    const t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
  function wrapAngle (a) {
    let d = a
    if (d > PI) d -= TAU
    else if (d < -PI) d += TAU
    return d
  }

  // Smooth dynamical regime weights from continuous cortical excitability
  // trip in [0, MAX_TRIP]. Values in [0, 1] drive core regimes identically,
  // while trip > 1.0 ramps overdrive into 4x cortical folding, higher-harmonic
  // SO(4) Clifford lattices, and conformal log-polar tunnel breathing.
  function stages (trip) {
    const raw = clampTrip(trip)
    const t = clamp01(raw)
    return {
      trip: raw,
      eigengrau: 1 - smoothstep(0.0, 0.24, t),
      fluid: smoothstep(0.05, 0.34, t),
      turing: smoothstep(0.24, 0.60, t),
      multiscale: smoothstep(0.46, 0.82, t),
      callosal: smoothstep(0.64, 0.94, t),
      palinopsia: smoothstep(0.34, 0.92, t),
      overdrive: smoothstep(1.0, MAX_TRIP, raw)
    }
  }

  // Smooth toroidal interhemispheric callosal coupling envelope: strongest
  // across the central visual field, C-infinity everywhere on the torus.
  const CALLOSAL_ENV = new Float32Array(CELLS)
  for (let y = 0; y < GRID_H; y++) {
    const sy = Math.sin(PI * (y + 0.5) / GRID_H)
    const ey = 0.25 + 0.75 * sy * sy
    const row = y * GRID_W
    for (let x = 0; x < GRID_W; x++) {
      const sx = Math.sin(PI * (x + 0.5) / GRID_W)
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

  // Guarded toroidal bilinear sample over GRID_W x GRID_H.
  function sampleGrid (field, fx, fy) {
    let sx = fx % GRID_W
    if (sx < 0) sx += GRID_W
    if (sx >= GRID_W) sx -= GRID_W
    let sy = fy % GRID_H
    if (sy < 0) sy += GRID_H
    if (sy >= GRID_H) sy -= GRID_H
    let x0 = sx | 0
    let y0 = sy | 0
    if (x0 >= GRID_W) x0 = 0
    if (y0 >= GRID_H) y0 = 0
    const x1 = x0 + 1 < GRID_W ? x0 + 1 : 0
    const y1 = y0 + 1 < GRID_H ? y0 + 1 : 0
    const tx = sx - x0
    const ty = sy - y0
    const r0 = y0 * GRID_W
    const r1 = y1 * GRID_W
    const a = field[r0 + x0] + (field[r0 + x1] - field[r0 + x0]) * tx
    const b = field[r1 + x0] + (field[r1 + x1] - field[r1 + x0]) * tx
    return a + (b - a) * ty
  }

  // Guarded bilinear sample over arbitrary W x H buffer (clamped at border).
  function sampleBuf (field, W, H, fx, fy) {
    let sx = fx
    let sy = fy
    if (sx < 0) sx = 0
    else if (sx > W - 1.001) sx = W - 1.001
    if (sy < 0) sy = 0
    else if (sy > H - 1.001) sy = H - 1.001
    const x0 = sx | 0
    const y0 = sy | 0
    const tx = sx - x0
    const ty = sy - y0
    const r0 = y0 * W
    const r1 = r0 + W
    const a = field[r0 + x0] + (field[r0 + x0 + 1] - field[r0 + x0]) * tx
    const b = field[r1 + x0] + (field[r1 + x0 + 1] - field[r1 + x0]) * tx
    return a + (b - a) * ty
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
    if (fx < 0) ang = PI - ang
    if (fy < 0) ang = TAU - ang
    return ((ang * (HUES / TAU)) | 0) & (HUES - 1)
  }

  // Resolve the 2D+1D medium drives (Cortical, Clifford Moire, Morphogen)
  // from w.trip or explicit per-axis overrides on w. At trip = 0 with no
  // overrides, every axis returns 0 so rest remains pure scotopic eigengrau.
  function resolveAxes (w, tripOverride) {
    const hasOverride = tripOverride !== undefined
    const t = clampTrip(hasOverride ? tripOverride : (w.trip || 0))
    const time = w.time || 0
    const lissC = 1 + 0.18 * fastSin(time * 0.17 + 0.4) * smoothstep(0.45, 1.2, t)
    const lissB = 0.88 + 0.34 * fastCos(time * 0.13 + 1.1) * smoothstep(0.35, 1.2, t)
    const explicitC = !hasOverride && w.tripCortical !== null && w.tripCortical !== undefined
    const explicitB = !hasOverride && w.tripClifford !== null && w.tripClifford !== undefined
    const explicitF = !hasOverride && w.tripMorphogen !== null && w.tripMorphogen !== undefined
    const tripCortical = explicitC ? clampTrip(w.tripCortical) : clampTrip(t * lissC)
    const tripClifford = explicitB ? clampTrip(w.tripClifford) : clampTrip(smoothstep(0.16, 0.55, t) * t * lissB)
    const tripMorphogen = explicitF ? clampTrip(w.tripMorphogen) : clampTrip(smoothstep(0.34, 1.15, t) * t * (0.58 + 0.42 * fastSin(time * 0.09 + 1.9)))
    const maxTrip = Math.max(t, tripCortical, tripClifford, tripMorphogen)
    return { trip: t, tripCortical, tripClifford, tripMorphogen, maxTrip }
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

  // 4D T^2 x T^2 Hyper-Flock level-set engine (N4 = 2400).
  // Drives the sweeping 4D level-set manifolds, SO(4) Clifford Moire phasors,
  // 56 Double-Drift / Equiluminant V4 DKL Gabor wavepacket leaders, and the
  // zero-body 4D Ghost Hyper-Swarm Bragg specular glints.
  function createHyperFlock4D (seed) {
    const rand = rng((seed ^ 0x517cc1b7) >>> 0)
    const N = 2400
    const px = new Float32Array(N)
    const py = new Float32Array(N)
    const pz = new Float32Array(N)
    const pw = new Float32Array(N)
    const vx = new Float32Array(N)
    const vy = new Float32Array(N)
    const vz = new Float32Array(N)
    const vw = new Float32Array(N)
    const nx4 = new Float32Array(N)
    const ny4 = new Float32Array(N)
    const nz4 = new Float32Array(N)
    const nw4 = new Float32Array(N)
    const bank = new Float32Array(N)
    const fear = new Float32Array(N)
    const cohort = new Uint8Array(N)

    const POD_N = 5
    const pods = Array.from({ length: POD_N }, (_, k) => {
      const a = TAU * rand()
      return {
        x: ((k + 0.5) / POD_N + (rand() - 0.5) * 0.14) * GRID_W,
        y: (0.20 + 0.60 * ((k * 0.618 + rand() * 0.25) % 1)) * GRID_H,
        z: (k * TAU / POD_N + rand() * 0.5) % TAU,
        w: (k * 1.9 + rand() * 0.7) % TAU,
        vx: 9.5 * Math.cos(a),
        vy: 7.8 * Math.sin(a),
        vz: k % 2 ? 0.30 : -0.26,
        vw: k % 2 ? -0.22 : 0.28,
        rxy: 15 + 16 * rand(),
        rzw: 0.65 + 0.55 * rand(),
        dirXY: k % 2 ? -1 : 1,
        dirZW: k % 2 ? 1 : -1,
        ph: TAU * rand()
      }
    })

    for (let i = 0; i < N; i++) {
      if (i % 3 === 0) {
        const p = pods[i % POD_N]
        const a1 = TAU * rand()
        const a2 = TAU * rand()
        const r1 = p.rxy * (0.35 + 1.45 * Math.sqrt(rand()))
        const r2 = p.rzw * (0.35 + 1.15 * rand())
        px[i] = ((p.x + r1 * Math.cos(a1)) % GRID_W + GRID_W) % GRID_W
        py[i] = ((p.y + r1 * Math.sin(a1)) % GRID_H + GRID_H) % GRID_H
        pz[i] = ((p.z + r2 * Math.cos(a2)) % TAU + TAU) % TAU
        pw[i] = ((p.w + r2 * Math.sin(a2)) % TAU + TAU) % TAU
      } else {
        px[i] = rand() * GRID_W
        py[i] = rand() * GRID_H
        pz[i] = rand() * TAU
        pw[i] = rand() * TAU
      }
      const a0 = TAU * rand()
      const b0 = TAU * rand()
      vx[i] = 18 * Math.cos(a0)
      vy[i] = 18 * Math.sin(a0)
      vz[i] = 1.05 * Math.cos(b0)
      vw[i] = 1.05 * Math.sin(b0)
      nx4[i] = -Math.sin(a0) * 0.7
      ny4[i] = Math.cos(a0) * 0.7
      nz4[i] = Math.cos(b0) * 0.5
      nw4[i] = Math.sin(b0) * 0.5
      cohort[i] = i % COHORTS
    }

    // 56 multi-octave Double-Drift Gabor wavepackets locked onto 4D leaders.
    // Every 3rd packet is tagged gIso = 1 for pure Rec.709-isoluminant V4
    // chromatic flutter at 3.6..4.8 Hz.
    const N_GABOR = 56
    const gPhi = new Float32Array(N_GABOR)
    const gOmega = new Float32Array(N_GABOR)
    const gPsi = new Float32Array(N_GABOR)
    const gOct = new Uint8Array(N_GABOR)
    const gTilt = new Float32Array(N_GABOR)
    const gIso = new Uint8Array(N_GABOR)
    for (let k = 0; k < N_GABOR; k++) {
      gOct[k] = k < 14 ? 0 : (k < 36 ? 1 : 2)
      gPhi[k] = rand() * TAU
      gIso[k] = (k % 3 === 0) ? 1 : 0
      gOmega[k] = gIso[k]
        ? (3.6 + 1.2 * rand()) * TAU * (rand() < 0.5 ? 1 : -1)
        : (gOct[k] === 0 ? 2.1 : (gOct[k] === 1 ? 3.5 : 5.2)) * (0.75 + 0.5 * rand()) * (rand() < 0.5 ? 1 : -1)
      gPsi[k] = rand() * TAU
      gTilt[k] = (0.45 + 0.75 * rand()) * (rand() < 0.5 ? 1 : -1)
    }

    const waves = []
    const repulsors = []

    const h4 = {
      N,
      N_GABOR,
      px,
      py,
      pz,
      pw,
      vx,
      vy,
      vz,
      vw,
      nx4,
      ny4,
      nz4,
      nw4,
      bank,
      fear,
      cohort,
      gPhi,
      gOmega,
      gPsi,
      gOct,
      gTilt,
      gIso,
      pods,
      waves,
      repulsors,
      time: 0,
      z0: pods[0].z,
      w0: pods[0].w,
      tiltX: 0,
      tiltY: 0,
      pack: 0.5,
      packUntil: 0,
      rand
    }

    h4.triggerWave = function (ox, oy, offSlice) {
      if (waves.length >= 4) waves.shift()
      const p = pods[Math.floor(rand() * POD_N)]
      const x = ox !== undefined ? ((ox % GRID_W) + GRID_W) % GRID_W : p.x
      const y = oy !== undefined ? ((oy % GRID_H) + GRID_H) % GRID_H : p.y
      const dz = offSlice ? (rand() < 0.5 ? 0.52 : -0.52) : 0
      const dw = offSlice ? (rand() - 0.5) * 0.42 : 0
      waves.push({
        x,
        y,
        z: ((h4.z0 + dz) % TAU + TAU) % TAU,
        w: ((h4.w0 + dw) % TAU + TAU) % TAU,
        t0: h4.time,
        band: 15,
        strength: 1.65,
        reach: 135,
        sign: rand() < 0.5 ? 1 : -1
      })
    }

    h4.triggerRepulsor = function (tx, ty) {
      if (repulsors.length >= 4) repulsors.shift()
      const p = pods[Math.floor(rand() * POD_N)]
      const gx = tx !== undefined ? ((tx % GRID_W) + GRID_W) % GRID_W : p.x
      const gy = ty !== undefined ? ((ty % GRID_H) + GRID_H) % GRID_H : p.y
      const a = TAU * rand()
      const dist = 28
      repulsors.push({
        x: ((gx - Math.cos(a) * dist) % GRID_W + GRID_W) % GRID_W,
        y: ((gy - Math.sin(a) * dist) % GRID_H + GRID_H) % GRID_H,
        z: ((h4.z0 - 0.6) % TAU + TAU) % TAU,
        w: ((h4.w0 + (rand() - 0.5) * 0.5) % TAU + TAU) % TAU,
        vx: Math.cos(a) * 46,
        vy: Math.sin(a) * 46,
        vz: 1.05,
        vw: (rand() - 0.5) * 0.5,
        ux: Math.cos(a),
        uy: Math.sin(a),
        age: 0,
        life: 2.2
      })
      h4.packUntil = Math.max(h4.packUntil, h4.time + 5.2)
    }

    h4.triggerPack = function () {
      h4.packUntil = h4.time + 7.0
      h4.triggerWave(pods[0].x, pods[0].y, false)
    }

    h4.step = function (dt, tripDrive, txField, tyField, cuField) {
      const h = Math.min(0.05, Math.max(0.002, dt))
      h4.time += h
      const tNorm = clampTrip(tripDrive)
      const act = smoothstep(0.02, 0.45, tNorm)
      const over = smoothstep(1.0, MAX_TRIP, tNorm)
      const packGoal = (h4.time < h4.packUntil ? 0.96 : 0.24 + 0.58 * Math.min(1.2, tNorm) + 0.16 * repulsors.length) * act
      h4.pack += (clamp01(packGoal) - h4.pack) * (1 - Math.exp(-h / 0.9))

      h4.z0 = ((h4.z0 + h * (0.14 + 0.22 * Math.min(1.2, tNorm) + 0.24 * over)) % TAU + TAU) % TAU
      h4.w0 = ((h4.w0 + h * (0.09 + 0.15 * Math.min(1.2, tNorm) + 0.18 * over)) % TAU + TAU) % TAU
      const tiltEase = Math.exp(-h * 0.9)
      h4.tiltX *= tiltEase
      h4.tiltY *= tiltEase

      for (let k = 0; k < POD_N; k++) {
        const p = pods[k]
        p.ph += h * (0.45 + 0.42 * Math.min(1.8, tNorm))
        p.vx += fastCos(p.ph) * 3.8 * h
        p.vy += fastSin(p.ph * 0.83) * 3.8 * h
        for (let m = 0; m < POD_N; m++) {
          if (m === k) continue
          let dx = p.x - pods[m].x
          let dy = p.y - pods[m].y
          if (dx > HALF_W) dx -= GRID_W
          else if (dx < -HALF_W) dx += GRID_W
          if (dy > HALF_H) dy -= GRID_H
          else if (dy < -HALF_H) dy += GRID_H
          const d = Math.sqrt(dx * dx + dy * dy) || 1
          if (d < 52) {
            const push = (52 - d) / 52 * 14 * h
            p.vx += (dx / d) * push
            p.vy += (dy / d) * push
          }
        }
        const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy)
        const pMax = 12 + 6 * over
        if (sp > pMax) {
          p.vx *= pMax / sp
          p.vy *= pMax / sp
        }
        p.x = (p.x + p.vx * h * (0.3 + 0.7 * act) + GRID_W) % GRID_W
        p.y = (p.y + p.vy * h * (0.3 + 0.7 * act) + GRID_H) % GRID_H
        p.z = ((p.z + p.vz * h * (0.3 + 0.7 * act)) % TAU + TAU) % TAU
        p.w = ((p.w + p.vw * h * (0.3 + 0.7 * act)) % TAU + TAU) % TAU
      }

      const WAVE_SPD = 62 + 16 * over
      for (let k = waves.length - 1; k >= 0; k--) {
        if (WAVE_SPD * (h4.time - waves[k].t0) - waves[k].band > waves[k].reach) waves.splice(k, 1)
      }
      for (let k = repulsors.length - 1; k >= 0; k--) {
        const q = repulsors[k]
        q.age += h
        if (q.age >= q.life) {
          repulsors.splice(k, 1)
          continue
        }
        q.x = (q.x + q.vx * h + GRID_W) % GRID_W
        q.y = (q.y + q.vy * h + GRID_H) % GRID_H
        q.z = ((q.z + q.vz * h) % TAU + TAU) % TAU
        q.w = ((q.w + q.vw * h) % TAU + TAU) % TAU
      }

      const dragXY = Math.exp(-h * (2.5 - 1.15 * act))
      const dragZW = Math.exp(-h * (2.2 - 0.9 * act))
      const millXY = 22 + 18 * Math.min(1.2, tNorm) + 14 * over
      const millZW = 1.4 + 1.3 * Math.min(1.2, tNorm) + 1.0 * over
      const packW = h4.pack
      const nWaves = waves.length
      const nReps = repulsors.length
      const hasCort = !!cuField && tNorm > 0.20
      const zBase = h4.z0
      const wBase = h4.w0
      const tX = h4.tiltX
      const tY = h4.tiltY
      const vmaxXY = 56 + 12 * over
      const vmaxZW = 3.4 + 0.8 * over
      const nEase = Math.min(1, h * 7.0)

      for (let i = 0; i < N; i++) {
        let x = px[i]
        let y = py[i]
        let z = pz[i]
        let wv = pw[i]
        const prevVx = vx[i]
        const prevVy = vy[i]
        const prevVz = vz[i]
        const prevVw = vw[i]
        let ux = prevVx * dragXY
        let uy = prevVy * dragXY
        let uz = prevVz * dragZW
        let uw = prevVw * dragZW

        let xi0 = x | 0
        let yi0 = y | 0
        if (xi0 >= GRID_W) xi0 = 0
        if (yi0 >= GRID_H) yi0 = 0
        const ci = yi0 * GRID_W + xi0
        ux += txField[ci] * 24 * h
        uy += tyField[ci] * 24 * h

        const sx1 = x * (TAU / GRID_W)
        const sy1 = y * (TAU / GRID_H)
        const tC = h4.time * (0.42 + 0.24 * over)
        const curlX = fastCos(sy1 * 2 + z + tC) * 15 + fastSin(sy1 * 3 - wv - tC * 0.7) * 10
        const curlY = -fastSin(sx1 * 2 - wv + tC * 0.8) * 15 + fastCos(sx1 * 3 + z - tC * 0.6) * 10
        const curlZ = fastSin(sx1 * 2 + sy1 - tC * 0.5) * 0.85
        const curlW = fastCos(sx1 - sy1 * 2 + tC * 0.6) * 0.85
        const streamW = (i % 3 === 0 ? 0.55 : 1.15) * (0.4 + 0.6 * act)
        ux += (curlX - ux) * 1.05 * streamW * h
        uy += (curlY - uy) * 1.05 * streamW * h
        uz += (curlZ - uz) * 0.85 * streamW * h
        uw += (curlW - uw) * 0.85 * streamW * h

        let bestK = 0
        let bestD4 = 1e9
        let bDx = 0
        let bDy = 0
        let bDz = 0
        let bDw = 0
        for (let k = 0; k < POD_N; k++) {
          const p = pods[k]
          let dx = x - p.x
          let dy = y - p.y
          if (dx > HALF_W) dx -= GRID_W
          else if (dx < -HALF_W) dx += GRID_W
          if (dy > HALF_H) dy -= GRID_H
          else if (dy < -HALF_H) dy += GRID_H
          const dz = wrapAngle(z - p.z)
          const dw = wrapAngle(wv - p.w)
          const d4 = dx * dx + dy * dy + 160 * (dz * dz + dw * dw)
          if (d4 < bestD4) {
            bestD4 = d4
            bestK = k
            bDx = dx
            bDy = dy
            bDz = dz
            bDw = dw
          }
        }
        const pod = pods[bestK]
        const rxy = Math.sqrt(bDx * bDx + bDy * bDy) || 1e-4
        const rzw = Math.sqrt(bDz * bDz + bDw * bDw) || 1e-4
        const env = Math.exp(-rxy / (pod.rxy * 1.85))
        const podShare = i % 3 === 0 ? 1.0 : 0.45
        const pullXY = (pod.rxy - rxy) * 0.72 * packW * env * podShare
        const pullZW = (pod.rzw - rzw) * 1.15 * packW * env * podShare
        const txXY = -bDy / rxy * pod.dirXY * millXY
        const tyXY = bDx / rxy * pod.dirXY * millXY
        const tzZW = -bDw / rzw * pod.dirZW * millZW
        const twZW = bDz / rzw * pod.dirZW * millZW
        const kMill = (1.1 + 1.8 * packW) * env * podShare * h
        ux += ((bDx / rxy) * pullXY + (txXY - ux) * 0.55) * kMill
        uy += ((bDy / rxy) * pullXY + (tyXY - uy) * 0.55) * kMill
        uz += ((bDz / rzw) * pullZW + (tzZW - uz) * 0.60) * kMill
        uw += ((bDw / rzw) * pullZW + (twZW - uw) * 0.60) * kMill

        if (hasCort) {
          const uC = cuField[ci]
          if (uC > 0.05) {
            const zS = zBase + tX * (x / GRID_W - 0.5)
            const wS = wBase + tY * (y / GRID_H - 0.5)
            uz -= wrapAngle(z - zS) * uC * 2.5 * h
            uw -= wrapAngle(wv - wS) * uC * 1.9 * h
          }
        }

        let fr = fear[i] * Math.exp(-h * 1.5)
        let bkSpike = 0

        for (let k = 0; k < nWaves; k++) {
          const wObj = waves[k]
          const R = WAVE_SPD * (h4.time - wObj.t0)
          const Rmin = R - wObj.band
          let dx = x - wObj.x
          let dy = y - wObj.y
          if (dx > HALF_W) dx -= GRID_W
          else if (dx < -HALF_W) dx += GRID_W
          if (dy > HALF_H) dy -= GRID_H
          else if (dy < -HALF_H) dy += GRID_H
          const dz = wrapAngle(z - wObj.z) * 16
          const dw = wrapAngle(wv - wObj.w) * 16
          const d4 = Math.sqrt(dx * dx + dy * dy + dz * dz + dw * dw)
          if (d4 > R || d4 < Rmin) continue
          const u = (R - d4) / wObj.band
          const wEnv = 4 * u * (1 - u)
          const th = wObj.sign * wObj.strength * wEnv * h * 8.8
          const cs = fastCos(th)
          const sn = fastSin(th)
          const uzS = uz * 16
          const uwS = uw * 16
          const nvx = ux * cs - uzS * sn
          const nuz = (ux * sn + uzS * cs) / 16
          const nvy = uy * cs - uwS * sn
          const nuw = (uy * sn + uwS * cs) / 16
          ux = nvx
          uy = nvy
          uz = nuz
          uw = nuw
          bkSpike += 1.55 * wEnv
          if (0.88 * wEnv > fr) fr = 0.88 * wEnv
        }

        for (let k = 0; k < nReps; k++) {
          const q = repulsors[k]
          let dx = x - q.x
          let dy = y - q.y
          if (dx > HALF_W) dx -= GRID_W
          else if (dx < -HALF_W) dx += GRID_W
          if (dy > HALF_H) dy -= GRID_H
          else if (dy < -HALF_H) dy += GRID_H
          const dz = wrapAngle(z - q.z) * 15
          const dw = wrapAngle(wv - q.w) * 15
          const d2 = dx * dx + dy * dy + dz * dz + dw * dw
          const sg = 23
          if (d2 >= sg * sg) continue
          const d = Math.sqrt(d2) || 1e-4
          const tF = 1 - d / sg
          let rx0 = dx / d
          let ry0 = dy / d
          const rz0 = dz / d
          const rw0 = dw / d
          const along = rx0 * q.ux + ry0 * q.uy
          const lx0 = rx0 - along * q.ux
          const ly0 = ry0 - along * q.uy
          const ll = Math.sqrt(lx0 * lx0 + ly0 * ly0)
          if (ll > 1e-4) {
            rx0 += 0.95 * lx0 / ll
            ry0 += 0.95 * ly0 / ll
          }
          const push = (40 + 82 * tF) * h
          ux += rx0 * push
          uy += ry0 * push
          uz += rz0 * push * 0.045
          uw += rw0 * push * 0.045
          bkSpike += 1.35 * tF
          if (0.65 + 0.35 * tF > fr) fr = 0.65 + 0.35 * tF
        }

        const spXY = Math.sqrt(ux * ux + uy * uy)
        if (spXY > vmaxXY) {
          ux *= vmaxXY / spXY
          uy *= vmaxXY / spXY
        }
        const spZW = Math.sqrt(uz * uz + uw * uw)
        if (spZW > vmaxZW) {
          uz *= vmaxZW / spZW
          uw *= vmaxZW / spZW
        }

        const turnMag = (Math.abs(prevVx * uy - prevVy * ux) / (spXY * spXY + 50)) * 2.2 + spZW * 0.22 + bkSpike
        bank[i] = clamp01(bank[i] + (clamp01(turnMag) - bank[i]) * Math.min(1, h * 9))
        fear[i] = fr

        // Smoothed 4D Bragg flank normal in S^3 rolled by 4D acceleration.
        const ax4 = (ux - prevVx) * 0.08
        const ay4 = (uy - prevVy) * 0.08
        const az4 = (uz - prevVz) * 1.4
        const aw4 = (uw - prevVw) * 1.4
        const tnx = -uy * 0.03 + ax4
        const tny = ux * 0.03 + ay4
        const tnz = -uw * 0.55 + az4 + 0.28 * fastSin(z + i * 0.07)
        const tnw = uz * 0.55 + aw4 + 0.28 * fastCos(wv + i * 0.11)
        const nnx = nx4[i] + (tnx - nx4[i]) * nEase
        const nny = ny4[i] + (tny - ny4[i]) * nEase
        const nnz = nz4[i] + (tnz - nz4[i]) * nEase
        const nnw = nw4[i] + (tnw - nw4[i]) * nEase
        const nl = Math.sqrt(nnx * nnx + nny * nny + nnz * nnz + nnw * nnw) || 1
        nx4[i] = nnx / nl
        ny4[i] = nny / nl
        nz4[i] = nnz / nl
        nw4[i] = nnw / nl

        x = (x + ux * h + GRID_W) % GRID_W
        y = (y + uy * h + GRID_H) % GRID_H
        if (x < 0 || x >= GRID_W) x = 0
        if (y < 0 || y >= GRID_H) y = 0
        z = ((z + uz * h) % TAU + TAU) % TAU
        wv = ((wv + uw * h) % TAU + TAU) % TAU
        px[i] = x
        py[i] = y
        pz[i] = z
        pw[i] = wv
        vx[i] = ux
        vy[i] = uy
        vz[i] = uz
        vw[i] = uw
      }

      const stride = (N / N_GABOR) | 0
      for (let k = 0; k < N_GABOR; k++) {
        const idx = k * stride
        const rateMul = gIso[k] ? 1.0 : (0.5 + 0.9 * Math.min(2.0, tNorm))
        gPhi[k] = (gPhi[k] + h * (gOmega[k] * rateMul + 2.6 * vz[idx] + 4.4 * bank[idx]) + TAU * 8) % TAU
        gPsi[k] = (gPsi[k] + h * (0.30 + 0.45 * Math.min(2.0, tNorm) + 1.4 * bank[idx]) + TAU) % TAU
      }
    }

    return h4
  }

  // 3D Pelagic Ghost Bait-Ball engine (N3 = 720 invisible glass fish + invisible
  // predator). Zero ambient or diffuse body is ever drawn: fish appear strictly
  // as thin-film Bragg specular flashes when their rolled flank hits the light
  // bisector cone.
  function createGhostBaitBall3D (seed) {
    const rand = rng((seed ^ 0x27d4eb2d) >>> 0)
    const N = 720
    const HOME_X = 0
    const HOME_Y = 13.2
    const HOME_Z = -6.0
    const EYE_Z = -13.5

    const px = new Float32Array(N)
    const py = new Float32Array(N)
    const pz = new Float32Array(N)
    const vx = new Float32Array(N)
    const vy = new Float32Array(N)
    const vz = new Float32Array(N)
    const bx = new Float32Array(N)
    const by = new Float32Array(N)
    const bz = new Float32Array(N)
    const fear = new Float32Array(N)
    const waveFl = new Float32Array(N)

    for (let i = 0; i < N; i++) {
      const a = rand() * TAU
      const b = Math.asin(2 * rand() - 1)
      const r = 6.8 * Math.cbrt(rand())
      px[i] = HOME_X + r * Math.cos(a) * Math.cos(b)
      py[i] = HOME_Y + r * Math.sin(a) * Math.cos(b)
      pz[i] = HOME_Z + 0.78 * r * Math.sin(b)
      vx[i] = -Math.sin(a) * 1.6
      vy[i] = Math.cos(a) * 1.6
      vz[i] = (rand() - 0.5) * 0.4
      bx[i] = 0
      by[i] = 0
      bz[i] = 1
    }

    const pred = {
      x: 9,
      y: HOME_Y,
      z: HOME_Z,
      vx: 0,
      vy: 0,
      vz: 0,
      dashT: 0,
      ang: 0,
      dir: 1
    }
    const waves = []
    let clock = 0
    let millDir = 1
    let pack = 0.45
    let packUntil = 0

    function triggerWave () {
      if (waves.length >= 3) waves.shift()
      const idx = Math.floor(rand() * N)
      const ax = (rand() - 0.5) * 0.8
      const ay = (rand() - 0.5) * 0.8
      const az = 1.0
      const al = Math.hypot(ax, ay, az) || 1
      waves.push({
        ox: px[idx],
        oy: py[idx],
        oz: pz[idx],
        ax: ax / al,
        ay: ay / al,
        az: az / al,
        sign: rand() < 0.5 ? 1 : -1,
        t0: clock,
        band: 2.8,
        reach: 15
      })
    }

    function triggerAttack () {
      pred.dashT = 2.6
      pred.dir = rand() < 0.5 ? 1 : -1
      const a = rand() * TAU
      pred.x = HOME_X + Math.cos(a) * 11
      pred.y = HOME_Y + Math.sin(a) * 11
      pred.z = HOME_Z + (rand() - 0.5) * 4
      const dx = HOME_X - pred.x
      const dy = HOME_Y - pred.y
      const dz = HOME_Z - pred.z
      const l = Math.hypot(dx, dy, dz) || 1
      pred.vx = (dx / l) * 9.5
      pred.vy = (dy / l) * 9.5
      pred.vz = (dz / l) * 9.5
      packUntil = Math.max(packUntil, clock + 6.0)
      millDir = -millDir
      triggerWave()
    }

    function step (dt) {
      const h = Math.min(0.05, Math.max(0.002, dt))
      clock += h
      const packGoal = clock < packUntil ? 0.95 : 0.35 + 0.25 * fastSin(clock * 0.4)
      pack += (packGoal - pack) * (1 - Math.exp(-h * 0.8))

      if (pred.dashT > 0) {
        pred.dashT -= h
        pred.x += pred.vx * h
        pred.y += pred.vy * h
        pred.z += pred.vz * h
      } else {
        pred.ang += h * 0.45 * pred.dir
        const gx = HOME_X + Math.cos(pred.ang) * 9.2
        const gy = HOME_Y + Math.sin(pred.ang) * 9.2
        const gz = HOME_Z + Math.sin(pred.ang * 1.7) * 2.5
        pred.x += (gx - pred.x) * Math.min(1, h * 2.0)
        pred.y += (gy - pred.y) * Math.min(1, h * 2.0)
        pred.z += (gz - pred.z) * Math.min(1, h * 2.0)
      }

      const WAVE_SPD = 9.5
      for (let k = waves.length - 1; k >= 0; k--) {
        if (WAVE_SPD * (clock - waves[k].t0) - waves[k].band > waves[k].reach) waves.splice(k, 1)
      }

      let cx = 0
      let cy = 0
      let cz = 0
      for (let i = 0; i < N; i++) {
        cx += px[i]
        cy += py[i]
        cz += pz[i]
      }
      cx /= N
      cy /= N
      cz /= N

      const nW = waves.length
      const rollEase = 1 - Math.exp(-h * 6.5)

      for (let i = 0; i < N; i++) {
        const x = px[i]
        const y = py[i]
        const z = pz[i]
        const ovx = vx[i]
        const ovy = vy[i]
        const ovz = vz[i]
        let ax = (HOME_X - x) * 0.16 + (cx - x) * (0.28 + 0.85 * pack)
        let ay = (HOME_Y - y) * 0.16 + (cy - y) * (0.28 + 0.85 * pack)
        let az = (HOME_Z - z) * 0.22 + (cz - z) * (0.28 + 0.85 * pack)

        const rx = x - cx
        const ry = y - cy
        const rz = z - cz
        const rxy = Math.hypot(rx, ry) + 0.35
        const targetR = 5.8 - 1.8 * pack
        const rPush = (targetR - rxy) * 0.45
        ax += (rx / rxy) * rPush + (-ry / rxy) * millDir * (2.6 + 1.4 * pack)
        ay += (ry / rxy) * rPush + (rx / rxy) * millDir * (2.6 + 1.4 * pack)
        az += Math.sin(clock * 0.9 + Math.atan2(ry, rx) * 2) * 0.85 - rz * 0.25

        let alX = 0
        let alY = 0
        let alZ = 0
        let spX = 0
        let spY = 0
        let spZ = 0
        let cnt = 0
        for (let k = 1; k <= 6; k++) {
          const j = (i + k * 29) % N
          const dx = px[j] - x
          const dy = py[j] - y
          const dz = pz[j] - z
          const d2 = dx * dx + dy * dy + dz * dz
          if (d2 < 12 && d2 > 1e-4) {
            alX += vx[j]
            alY += vy[j]
            alZ += vz[j]
            if (d2 < 1.35) {
              const invD = 1 / Math.sqrt(d2)
              spX -= dx * invD
              spY -= dy * invD
              spZ -= dz * invD
            }
            cnt++
          }
        }
        if (cnt > 0) {
          ax += (alX / cnt - ovx) * 1.6 + spX * 3.8
          ay += (alY / cnt - ovy) * 1.6 + spY * 3.8
          az += (alZ / cnt - ovz) * 1.6 + spZ * 3.8
        }

        let fr = fear[i] * Math.exp(-h * 1.3)
        const pdx = x - pred.x
        const pdy = y - pred.y
        const pdz = z - pred.z
        const pd2 = pdx * pdx + pdy * pdy + pdz * pdz
        const sight = pred.dashT > 0 ? 5.8 : 3.8
        if (pd2 < sight * sight && pd2 > 1e-4) {
          const pd = Math.sqrt(pd2)
          const f = 1 - pd / sight
          const boost = (pred.dashT > 0 ? 22 : 9) * f
          ax += (pdx / pd) * boost
          ay += (pdy / pd) * boost
          az += (pdz / pd) * boost
          if (f > fr) fr = f
        }

        let wF = waveFl[i] * Math.exp(-h * 2.2)
        for (let k = 0; k < nW; k++) {
          const wv = waves[k]
          const R = WAVE_SPD * (clock - wv.t0)
          const d = Math.hypot(x - wv.ox, y - wv.oy, z - wv.oz)
          if (d > R || d < R - wv.band) continue
          const u = (R - d) / wv.band
          const env = 4 * u * (1 - u)
          const tx = wv.ay * ovz - wv.az * ovy
          const ty = wv.az * ovx - wv.ax * ovz
          const tz = wv.ax * ovy - wv.ay * ovx
          const fT = wv.sign * 7.5 * env
          ax += tx * fT
          ay += ty * fT
          az += tz * fT
          if (env > wF) wF = env
        }

        let nvx = ovx + ax * h
        let nvy = ovy + ay * h
        let nvz = ovz + az * h
        const sp = Math.hypot(nvx, nvy, nvz) || 1
        const minSp = 1.1
        const maxSp = 2.4 + 2.8 * fr + 1.8 * wF
        const tgt = clamp(sp, minSp, maxSp)
        nvx *= tgt / sp
        nvy *= tgt / sp
        nvz *= tgt / sp

        const dvx = (nvx - ovx) / h
        const dvy = (nvy - ovy) / h
        const dvz = (nvz - ovz) / h
        const ux = nvx / tgt
        const uy = nvy / tgt
        const uz = nvz / tgt
        const along = dvx * ux + dvy * uy + dvz * uz
        const lx = (dvx - along * ux) * 0.42
        const ly = (dvy - along * uy) * 0.42
        const lz = (dvz - along * uz) * 0.42 + 1.0
        const tbx = bx[i] + (lx - bx[i]) * rollEase
        const tby = by[i] + (ly - by[i]) * rollEase
        const tbz = bz[i] + (lz - bz[i]) * rollEase
        const dotB = tbx * ux + tby * uy + tbz * uz
        const obx = tbx - dotB * ux
        const oby = tby - dotB * uy
        const obz = tbz - dotB * uz
        const bl = Math.hypot(obx, oby, obz) || 1
        bx[i] = obx / bl
        by[i] = oby / bl
        bz[i] = obz / bl

        px[i] = x + nvx * h
        py[i] = y + nvy * h
        pz[i] = Math.min(-0.6, z + nvz * h)
        vx[i] = nvx
        vy[i] = nvy
        vz[i] = nvz
        fear[i] = fr
        waveFl[i] = wF
      }
    }

    for (let k = 0; k < 30; k++) step(1 / 30)

    return {
      N,
      EYE_Z,
      px,
      py,
      pz,
      vx,
      vy,
      vz,
      bx,
      by,
      bz,
      fear,
      waveFl,
      get clock () { return clock },
      step,
      triggerWave,
      triggerAttack,
      triggerPack () {
        packUntil = clock + 7.2
        triggerWave()
      }
    }
  }

  // The world: the grid, the entities, the cohorts' rules, the coupled V1
  // cortical neural field, the 4D hyper-flock + Clifford Moire phasor slab,
  // NDSU morphogen embryo fields, 3D ghost bait ball, and session effects.
  // opts: seed, params (over DEFAULTS), n.
  function world (opts = {}) {
    const P = Object.assign({}, DEFAULTS, opts.params || {})
    const seed = opts.seed === undefined ? 1 : opts.seed
    const rand = rng(seed)
    const cortRand = rng((seed ^ 0x9e3779b9) >>> 0)
    const clothRand = rng((seed ^ 0xa5a5f00d) >>> 0)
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

    // 4D hyper-flock slice density + SO(4) Clifford Moire complex phasors.
    const rho4 = new Float32Array(CELLS)
    const rho4S = new Float32Array(CELLS)
    const fl4 = new Float32Array(CELLS)
    const fl4S = new Float32Array(CELLS)
    const psiRe = new Float32Array(CELLS)
    const psiIm = new Float32Array(CELLS)
    const rhoTot = new Float32Array(CELLS)
    const reNear = new Float32Array(CELLS)
    const imNear = new Float32Array(CELLS)
    const reWide = new Float32Array(CELLS)
    const imWide = new Float32Array(CELLS)
    const rhoClif = new Float32Array(CELLS)

    // NDSU Virtual Morphogenesis activator, apoptosis, and alien lobe fields.
    const morphA = new Float32Array(CELLS)
    const morphD = new Float32Array(CELLS)
    const embryoM = new Float32Array(CELLS)
    const embryoM2 = new Float32Array(CELLS)

    // Pre-allocated 4D Double-Drift & Equiluminant V4 DKL Gabor warp buffers.
    const warpX = new Float32Array(CELLS)
    const warpY = new Float32Array(CELLS)
    const gainC = new Float32Array(CELLS)
    const gLum = new Float32Array(CELLS)
    const gLM = new Float32Array(CELLS)
    const gS = new Float32Array(CELLS)

    // Quarter-grid anisotropic billowing cloth membrane (96x54) and smooth
    // full-grid (192x108) height, parallax drape, reflection, coat, shadow, and specular RGB.
    const clothZ = new Float32Array(CLOTH_CELLS)
    const clothVz = new Float32Array(CLOTH_CELLS)
    const clothTmp = new Float32Array(CLOTH_CELLS)
    const clothH = new Float32Array(CELLS)
    const clothS = new Float32Array(CELLS)
    const clothDrapeX = new Float32Array(CELLS)
    const clothDrapeY = new Float32Array(CELLS)
    const clothReflX = new Float32Array(CELLS)
    const clothReflY = new Float32Array(CELLS)
    const clothCoat = new Float32Array(CELLS)
    const clothShadow = new Float32Array(CELLS)
    clothShadow.fill(1)
    const clothSpecR = new Float32Array(CELLS)
    const clothSpecG = new Float32Array(CELLS)
    const clothSpecB = new Float32Array(CELLS)
    for (let i = 0; i < CLOTH_CELLS; i++) {
      clothZ[i] = 0.04 * (2 * clothRand() - 1)
    }

    for (let i = 0; i < CELLS; i++) {
      cu[i] = 0.04 * (2 * cortRand() - 1)
      cv[i] = 0.04 * (2 * cortRand() - 1)
      embryoM[i] = 0.32 * (2 * cortRand() - 1)
    }
    blurBox2D(embryoM, embryoM2, boxTmp, 4, 2)
    embryoM.set(embryoM2)

    const hyper = createHyperFlock4D(seed)
    const bait3d = createGhostBaitBall3D(seed)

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
      get rho4S () { return rho4S },
      get fl4S () { return fl4S },
      get psiRe () { return psiRe },
      get psiIm () { return psiIm },
      get reNear () { return reNear },
      get imNear () { return imNear },
      get reWide () { return reWide },
      get imWide () { return imWide },
      get rhoClif () { return rhoClif },
      get embryoM () { return embryoM },
      get morphD () { return morphD },
      get warpX () { return warpX },
      get warpY () { return warpY },
      get gainC () { return gainC },
      get gLum () { return gLum },
      get gLM () { return gLM },
      get gS () { return gS },
      get clothZ () { return clothZ },
      get clothS () { return clothS },
      get clothDrapeX () { return clothDrapeX },
      get clothDrapeY () { return clothDrapeY },
      get clothReflX () { return clothReflX },
      get clothReflY () { return clothReflY },
      get clothCoat () { return clothCoat },
      get clothShadow () { return clothShadow },
      get clothSpecR () { return clothSpecR },
      get clothSpecG () { return clothSpecG },
      get clothSpecB () { return clothSpecB },
      get boxTmp () { return boxTmp },
      get ncu () { return ncu },
      get hyper () { return hyper },
      get bait3d () { return bait3d },
      get parent () { return parent },
      // Session drive: force, sensor gain, idle calm (0..1), scalar trip
      // (0..MAX_TRIP), and optional independent 2D+1D medium overrides.
      force: 1,
      gain: 1,
      calm: 0,
      trip: 0,
      tripCortical: null,
      tripClifford: null,
      tripMorphogen: null,
      // Emergent field parameters evolved smoothly on prompts and tool calls.
      palIdx: Math.floor(cortRand() * JEWEL_PALETTES.length),
      paletteShift: cortRand(),
      spiralSign: cortRand() < 0.5 ? 1 : -1,
      morphBias: morphInit,
      morphTarget: morphInit,
      // Retinotopic foveal gaze (grid coordinates) and saccade collapse state.
      gazeX: HALF_W,
      gazeY: HALF_H,
      gazeManual: 0,
      saccadePulse: 0,
      shocks: 0,
      clothAngle: clothRand() * TAU,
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
    let autoWaveTimer = 2.4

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

    // Seed programmed cell-death (apoptosis) cavity for NDSU Morphogen lobes.
    function seedApoptosis (gx, gy, amp) {
      const cx0 = ((gx | 0) % W + W) % W
      const cy0 = ((gy | 0) % H + H) % H
      const r = 14
      for (let dy = -r; dy <= r; dy++) {
        let yy = (cy0 + dy) % H
        if (yy < 0) yy += H
        const row = yy * W
        for (let dx = -r; dx <= r; dx++) {
          const q = (dx * dx + dy * dy) / (r * r)
          if (q >= 1) continue
          const e = (1 - q) * (1 - q) * (1 - q)
          let xx = (cx0 + dx) % W
          if (xx < 0) xx += W
          morphD[row + xx] = Math.min(2.4, morphD[row + xx] + e * amp)
        }
      }
    }

    // Update foveal gaze from live pointer hover and fire saccade collapse on
    // large gaze jumps.
    w.setGaze = function (gx, gy) {
      const nxG = ((gx % W) + W) % W
      const nyG = ((gy % H) + H) % H
      let dx = nxG - w.gazeX
      let dy = nyG - w.gazeY
      if (dx > HALF_W) dx -= W
      else if (dx < -HALF_W) dx += W
      if (dy > HALF_H) dy -= H
      else if (dy < -HALF_H) dy += H
      if (dx * dx + dy * dy > 26 * 26) {
        w.saccadePulse = 1
        hyper.triggerWave(nxG, nyG, false)
      }
      w.gazeX = nxG
      w.gazeY = nyG
      w.gazeManual = 3.5
    }

    // Stamp a localized wind-billow impulse into the quarter-grid cloth membrane.
    w.gustCloth = function (gx, gy, impulse) {
      const imp = clampTo(impulse || 0.85, 2.4)
      const cx0 = ((((gx * 0.5) | 0) % CLOTH_W) + CLOTH_W) % CLOTH_W
      const cy0 = ((((gy * 0.5) | 0) % CLOTH_H) + CLOTH_H) % CLOTH_H
      const r = 9
      for (let dy = -r; dy <= r; dy++) {
        let yy = (cy0 + dy) % CLOTH_H
        if (yy < 0) yy += CLOTH_H
        const row = yy * CLOTH_W
        for (let dx = -r; dx <= r; dx++) {
          const q = (dx * dx + dy * dy) / (r * r)
          if (q >= 1) continue
          const env = (1 - q) * (1 - q)
          let xx = (cx0 + dx) % CLOTH_W
          if (xx < 0) xx += CLOTH_W
          clothVz[row + xx] = clampTo(clothVz[row + xx] + imp * env * 3.4, 7.5)
        }
      }
    }

    // Advance the quarter-grid anisotropic developable cloth wave PDE and
    // upsample trochoidal billowing sails smoothly onto GRID_W x GRID_H.
    function stepCloth (hStep, axes, calm) {
      const activeSilk = smoothstep(0.06, 0.46, axes.maxTrip) * (1 - 0.65 * calm)
      const over = smoothstep(1.0, MAX_TRIP, axes.maxTrip)
      if (activeSilk <= 0.005) {
        const decay = Math.exp(-hStep * 2.4)
        for (let i = 0; i < CLOTH_CELLS; i++) {
          clothZ[i] *= decay
          clothVz[i] *= decay
        }
        for (let i = 0; i < CELLS; i++) clothS[i] *= decay
        return
      }
      const t = w.time
      const thetaW = w.clothAngle + t * 0.065 + 0.32 * fastSin(t * 0.11)
      const cW = fastCos(thetaW)
      const sW = fastSin(thetaW)
      const cPar2 = 16.0
      const cPerp2 = 104.0
      const Axx = cPar2 * cW * cW + cPerp2 * sW * sW
      const Ayy = cPar2 * sW * sW + cPerp2 * cW * cW
      const Axy = (cPar2 - cPerp2) * cW * sW
      const subH = hStep * 0.5
      const damp = Math.exp(-subH * (1.18 + 0.55 * calm))
      const kRest = 1.40
      const bassLift = clamp(0.80 + 0.30 * w.force, 0.80, 1.48)
      const swellGain = (6.2 + 3.6 * over) * activeSilk * bassLift
      const flowScale = activeSilk * 0.85
      const pods = hyper.pods

      for (let sub = 0; sub < 2; sub++) {
        for (let y = 0; y < CLOTH_H; y++) {
          const row = y * CLOTH_W
          const up = (y === 0 ? CLOTH_H - 1 : y - 1) * CLOTH_W
          const dn = (y === CLOTH_H - 1 ? 0 : y + 1) * CLOTH_W
          const fullRow = (y * 2) * W
          for (let x = 0; x < CLOTH_W; x++) {
            const i = row + x
            const xl = x === 0 ? CLOTH_W - 1 : x - 1
            const xr = x === CLOTH_W - 1 ? 0 : x + 1
            const zc = clothZ[i]
            const zxx = clothZ[row + xr] + clothZ[row + xl] - 2 * zc
            const zyy = clothZ[dn + x] + clothZ[up + x] - 2 * zc
            const zxy = 0.25 * (clothZ[dn + xr] - clothZ[dn + xl] - clothZ[up + xr] + clothZ[up + xl])
            const anisoLap = Axx * zxx + 2 * Axy * zxy + Ayy * zyy

            const uPar = x * cW + y * sW
            const uPerp = -x * sW + y * cW
            // Phase-locked Stokes curtain harmonics: continuous sweeping silk
            // sheets spanning the canvas without breaking into egg-carton pits.
            const bend = 0.88 * fastSin(uPerp * 0.044 + t * 0.22) + 0.30 * fastCos(uPerp * 0.088 - t * 0.14)
            const ph = uPar * 0.148 - t * 1.32 + bend
            const sail = fastSin(ph) + 0.36 * fastSin(ph * 2.0 + 0.55) + 0.15 * fastSin(ph * 3.0 - 0.35)

            const ci = fullRow + (x * 2)
            const flowLift = ((tx[ci] * cW + ty[ci] * sW) * 1.15 + cu[ci] * 0.45) * flowScale
            const acc = anisoLap - kRest * zc + swellGain * sail + flowLift
            clothVz[i] = clampTo((clothVz[i] + acc * subH) * damp, 6.8)
            clothTmp[i] = clampTo(zc + clothVz[i] * subH, 2.4)
          }
        }
        clothZ.set(clothTmp)
      }

      // Gentle aerodynamic wind-lift under active 4D pods crossing the slice.
      for (let k = 0; k < pods.length; k++) {
        const p = pods[k]
        const dz = wrapAngle(p.z - hyper.z0)
        const dw = wrapAngle(p.w - hyper.w0)
        const prox = Math.exp(-(dz * dz + dw * dw) * 0.9) * activeSilk
        if (prox < 0.12) continue
        const px0 = ((p.x * 0.5) | 0) % CLOTH_W
        const py0 = ((p.y * 0.5) | 0) % CLOTH_H
        const sign = k % 2 ? 1 : -1
        for (let dy = -6; dy <= 6; dy++) {
          let yy = (py0 + dy) % CLOTH_H
          if (yy < 0) yy += CLOTH_H
          const row = yy * CLOTH_W
          for (let dx = -6; dx <= 6; dx++) {
            const q = (dx * dx + dy * dy) / 38
            if (q >= 1) continue
            let xx = (px0 + dx) % CLOTH_W
            if (xx < 0) xx += CLOTH_W
            clothVz[row + xx] = clampTo(clothVz[row + xx] + sign * (1 - q) * (1 - q) * prox * 0.36, 6.8)
          }
        }
      }

      // Smooth trochoidal wind-inflation shaping (broad taut convex sails,
      // graceful tucked pleats) and bilinear upsample 96x54 -> 192x108 + C^2 blur.
      let sumZ2 = 0
      for (let i = 0; i < CLOTH_CELLS; i++) sumZ2 += clothZ[i] * clothZ[i]
      const meanZ2 = sumZ2 / CLOTH_CELLS
      for (let i = 0; i < CLOTH_CELLS; i++) {
        const z = clothZ[i]
        const sh = z - 0.24 * (z * z - meanZ2) / Math.sqrt(0.65 + z * z)
        clothTmp[i] = (1.22 * sh) / Math.sqrt(1 + 0.22 * sh * sh)
      }
      for (let y = 0; y < H; y++) {
        const fy = (y + 0.5) * 0.5 - 0.5
        const sy = fy < 0 ? fy + CLOTH_H : fy
        const y0 = sy | 0
        const y1 = y0 + 1 < CLOTH_H ? y0 + 1 : 0
        const ty0 = sy - y0
        const r0 = y0 * CLOTH_W
        const r1 = y1 * CLOTH_W
        const outRow = y * W
        for (let x = 0; x < W; x++) {
          const fx = (x + 0.5) * 0.5 - 0.5
          const sx = fx < 0 ? fx + CLOTH_W : fx
          const x0 = sx | 0
          const x1 = x0 + 1 < CLOTH_W ? x0 + 1 : 0
          const tx0 = sx - x0
          const a = clothTmp[r0 + x0] + (clothTmp[r0 + x1] - clothTmp[r0 + x0]) * tx0
          const b = clothTmp[r1 + x0] + (clothTmp[r1 + x1] - clothTmp[r1 + x0]) * tx0
          clothH[outRow + x] = a + (b - a) * ty0
        }
      }
      blurBox2D(clothH, clothS, boxTmp, 3, 2)
    }

    // Inject a localized quadrature Gabor/vortex wake shockwave directly into
    // the Cortical (cu, cv) and Clifford (psiRe, psiIm) media when an
    // invisible 3D or 4D glass entity flashes at its critical Bragg angle.
    w.injectShock = function (gx, gy, strength, phase) {
      const st = clamp(strength || 0.4, 0.05, 1.2)
      const ph = phase || 0
      const cPh = fastCos(ph)
      const sPh = fastSin(ph)
      const cx0 = ((gx | 0) % W + W) % W
      const cy0 = ((gy | 0) % H + H) % H
      const r = 3
      for (let dy = -r; dy <= r; dy++) {
        let yy = (cy0 + dy) % H
        if (yy < 0) yy += H
        const row = yy * W
        for (let dx = -r; dx <= r; dx++) {
          const d2 = dx * dx + dy * dy
          if (d2 > r * r) continue
          const env = (1 - d2 / (r * r + 0.5)) * st
          const ringW = fastCos(Math.sqrt(d2) * 1.45)
          let xx = (cx0 + dx) % W
          if (xx < 0) xx += W
          const at = row + xx
          cu[at] = clampTo(cu[at] + env * 0.24 * cPh * ringW, 1.35)
          cv[at] = clampTo(cv[at] + env * 0.24 * sPh * ringW, 1.35)
          psiRe[at] = clampTo(psiRe[at] + env * 0.45 * cPh, 12)
          psiIm[at] = clampTo(psiIm[at] + env * 0.45 * sPh, 12)
          fl4[at] = Math.min(8, fl4[at] + env * 0.65)
        }
      }
      w.gustCloth(gx, gy, st * 0.55)
      w.shocks++
    }

    w.triggerWave = function (gx, gy, offSlice) {
      hyper.triggerWave(gx, gy, offSlice)
      bait3d.triggerWave()
      w.gustCloth(gx === undefined ? HALF_W : gx, gy === undefined ? HALF_H : gy, 0.95)
    }

    w.triggerRepulsor = function (gx, gy) {
      hyper.triggerRepulsor(gx, gy)
      bait3d.triggerAttack()
      const tx0 = gx === undefined ? HALF_W : gx
      const ty0 = gy === undefined ? HALF_H : gy
      seedApoptosis(tx0, ty0, 1.35)
      w.gustCloth(tx0, ty0, -1.4)
    }

    w.triggerPack = function () {
      hyper.triggerPack()
      bait3d.triggerPack()
    }

    // One range of entities: read the flow at both sensors, steer, and at
    // elevated trip surf along local cortical ridges and contour rims.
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

    // Advance the coupled V1 retinocortical field (cu, cv), the 4D hyper-flock
    // level set + SO(4) Clifford Moire slab, NDSU Morphogen alien lobes, and
    // 3D pelagic ghost bait ball on even simulation steps.
    function stepCortical (wall) {
      const axes = resolveAxes(w)
      const st = stages(axes.tripCortical)
      const calm = w.calm
      const hStep = Math.min(0.05, Math.max(0.004, wall))

      // Update saccade collapse decay and smooth wandering virtual gaze when
      // the pointer has not hovered recently.
      w.saccadePulse *= Math.exp(-hStep * 2.8)
      if (w.gazeManual > 0) {
        w.gazeManual = Math.max(0, w.gazeManual - hStep)
      } else {
        const gt = w.time
        w.gazeX = W * (0.5 + 0.30 * fastSin(gt * 0.21) * fastCos(gt * 0.07))
        w.gazeY = H * (0.5 + 0.28 * fastCos(gt * 0.17 + 0.5))
      }

      // Autonomous gentle turning waves and predator lunges during active
      // immersion so 3D and 4D Bragg shimmer waves stay alive even between
      // discrete session events.
      if (axes.maxTrip > 0.28 && calm < 0.7) {
        autoWaveTimer -= hStep
        if (autoWaveTimer <= 0) {
          autoWaveTimer = 2.8 + cortRand() * 2.4
          const pick = cortRand()
          if (pick < 0.52) w.triggerWave(undefined, undefined, true)
          else if (pick < 0.84) w.triggerRepulsor()
          else w.triggerPack()
        }
      }

      // 1. Step 4D Hyper-Flock & deposit slice density + SO(4) Clifford phasors.
      const needHyper = axes.maxTrip > 0.03
      const needClif = axes.tripClifford > 0.02
      if (needHyper) {
        hyper.step(hStep * (1 - 0.45 * calm), axes.maxTrip, tx, ty, cu)
        const keep = Math.exp(-hStep * 4.2)
        const bOver = smoothstep(1.0, MAX_TRIP, axes.tripClifford)
        for (let i = 0; i < CELLS; i++) {
          rho4[i] *= keep
          fl4[i] *= keep * 0.90
          if (needClif) {
            psiRe[i] *= keep
            psiIm[i] *= keep
            rhoTot[i] *= keep
          }
        }
        const { N: N4, px: x4, py: y4, pz: z4, pw: w4, bank: b4, fear: f4, cohort: c4, z0, w0, tiltX, tiltY } = hyper
        const inv2Sig2 = 1 / (2 * 0.95 * 0.95)
        for (let i = 0; i < N4; i++) {
          const x = x4[i]
          const y = y4[i]
          const dz = wrapAngle(z4[i] - (z0 + tiltX * (x / W - 0.5)))
          const dw = wrapAngle(w4[i] - (w0 + tiltY * (y / H - 0.5)))
          let xi = x | 0
          let yi = y | 0
          if (xi >= W) xi = 0
          if (yi >= H) yi = 0
          const at = yi * W + xi
          const d2 = dz * dz + dw * dw
          if (d2 <= 5.4) {
            const wSl = Math.exp(-d2 * inv2Sig2)
            rho4[at] += wSl * 1.25
            fl4[at] += wSl * (b4[i] * 1.10 + f4[i] * 0.95)
          }
          if (needClif) {
            const ph1 = 2.0 * dz + 3.0 * dw + c4[i] * 0.35
            const amp = 0.78 + 0.58 * b4[i]
            let re = fastCos(ph1)
            let im = fastSin(ph1)
            if (bOver > 0.02) {
              // Overdrive higher-harmonic SO(4) winding spawns nested vortex lattices.
              const ph2 = 5.0 * dz - 4.0 * dw
              re += 0.58 * bOver * fastCos(ph2)
              im += 0.58 * bOver * fastSin(ph2)
            }
            psiRe[at] += re * amp
            psiIm[at] += im * amp
            rhoTot[at] += amp
          }
        }

        // Carve 4D repulsor voids in slice density and Clifford phasors.
        for (let k = 0; k < hyper.repulsors.length; k++) {
          const q = hyper.repulsors[k]
          const dz = wrapAngle(q.z - z0)
          const dw = wrapAngle(q.w - w0)
          const zProx = Math.exp(-(dz * dz + dw * dw) * 1.5)
          if (zProx < 0.08) continue
          const rad = 14 * zProx
          const rI = Math.ceil(rad)
          const cx0 = q.x | 0
          const cy0 = q.y | 0
          for (let j = -rI; j <= rI; j++) {
            const cy = ((cy0 + j) % H + H) % H
            const row = cy * W
            for (let ii = -rI; ii <= rI; ii++) {
              const d = Math.sqrt(ii * ii + j * j)
              if (d >= rad) continue
              const u = 1 - d / rad
              const cx = ((cx0 + ii) % W + W) % W
              const at = row + cx
              rho4[at] *= 1 - 0.58 * u * u * zProx
              if (needClif) {
                const att = 1 - 0.58 * u * u
                psiRe[at] *= att
                psiIm[at] *= att
                rhoTot[at] *= att
              }
              fl4[at] += 0.45 * (1 - Math.abs(u - 0.25) * 3) * zProx
            }
          }
        }

        blurBox2D(rho4, rho4S, boxTmp, 2, 1)
        blurBox2D(fl4, fl4S, boxTmp, 2, 1)
        if (needClif) {
          blurBox2D(psiRe, reNear, boxTmp, 2, 2)
          blurBox2D(psiIm, imNear, boxTmp, 2, 2)
          blurBox2D(reNear, reWide, boxTmp, 4, 1)
          blurBox2D(imNear, imWide, boxTmp, 4, 1)
          blurBox2D(rhoTot, rhoClif, boxTmp, 3, 1)
        }
      }

      // 2. Step 3D Pelagic Ghost Bait-Ball & billowing cloth membrane when above rest.
      if (axes.maxTrip > 0.08) {
        bait3d.step(hStep * (1 - 0.5 * calm))
      }
      stepCloth(hStep, axes, calm)

      // 3. Step NDSU Virtual Morphogenesis hormone-grown alien lobes (F).
      if (axes.tripMorphogen > 0.02) {
        let sumA = 0
        for (let i = 0; i < CELLS; i++) {
          const dT = td[i] / (1 + 0.4 * td[i])
          morphA[i] = morphA[i] * 0.90 + (rho4S[i] * 0.18 + dT * 0.14)
          morphD[i] *= 0.93
          sumA += morphA[i]
        }
        const meanA = sumA / CELLS
        blurBox2D(morphA, embryoM2, boxTmp, 4, 1)
        morphA.set(embryoM2)
        blurBox2D(morphD, embryoM2, boxTmp, 3, 1)
        morphD.set(embryoM2)
        blurBox2D(embryoM, embryoM2, boxTmp, 3, 1)
        const fOver = smoothstep(1.0, MAX_TRIP, axes.tripMorphogen)
        const gStep = hStep * (0.95 + 0.72 * Math.min(1.5, axes.tripMorphogen) + 0.52 * fOver)
        for (let i = 0; i < CELLS; i++) {
          const m = embryoM[i]
          const lapM = embryoM2[i] - m
          const hGrow = clampTo((morphA[i] - meanA * 0.90) * (1.8 + 0.75 * fOver), 1.4)
          const hDie = clampTo(morphD[i] * 2.0, 2.2)
          const dm = 1.45 * lapM + 0.58 * (m - m * m * m) + 0.90 * hGrow - 0.34 * m - hDie * (m + 0.85)
          embryoM[i] = clampTo(m + dm * gStep, 1.25)
        }
      }

      // 4. Advance V1 retinocortical excitation-recovery field (cu, cv).
      const overC = st.overdrive
      const adv = (1.15 + 1.45 * st.fluid + 0.75 * overC) * (1 - 0.55 * calm)
      const h4Mix = 0.18 * smoothstep(0.18, 0.70, axes.maxTrip)

      let sumS = 0
      for (let y = 0; y < H; y++) {
        const row = y * W
        for (let x = 0; x < W; x++) {
          const i = row + x
          const d = td[i]
          const r4 = rho4S[i]
          sumS += d / (1 + 0.35 * d) + h4Mix * (r4 / (1 + 0.40 * r4))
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

      blurBox2D(ncu, uNear, boxTmp, 2, 2)
      blurBox2D(ncv, vNear, boxTmp, 2, 1)
      blurBox2D(uNear, cw, boxTmp, 5, 3)

      const gBand = 0.38 + 1.35 * st.turing + 0.35 * st.multiscale + 0.38 * overC
      const baseOmega = 0.06 + 0.12 * st.fluid + 0.15 * st.turing + 0.26 * overC
      const driveGain = 0.22 + 0.62 * st.fluid + 0.20 * overC
      const curlGain = 0.36 * st.fluid
      const usePhos = st.eigengrau > 0.01
      const phosGain = 0.042 * st.eigengrau
      const useCal = st.callosal > 0.01
      const calBase = 0.26 * st.callosal + 0.14 * overC
      const calRes = 0.10 * st.callosal + 0.08 * overC
      const calSens = 0.38 * st.callosal + 0.12 * overC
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
          const r4 = rho4S[i]
          const s = d / (1 + 0.35 * d) + h4Mix * (r4 / (1 + 0.40 * r4))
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
            const r4m = rho4S[mi]
            const sMir = dm / (1 + 0.35 * dm) + h4Mix * (r4m / (1 + 0.40 * r4m))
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
          const epsLocal = -0.20 + (0.12 + 0.68 * sGate) * st.turing + (0.06 + 0.24 * sGate) * st.multiscale + 0.10 * overC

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

    function bloom (c) {
      const cx = rand() * W
      const cy = rand() * H
      const r = 4 + 3 * rand()
      for (let i = c; i < N; i += COHORTS) if (rand() < 0.1) ring(i, cx, cy, r)
    }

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

    function adopt (c) {
      parent = new Float32Array(rules[c])
      for (let k = 0; k < COHORTS; k++) mutate(parent, P.AMOUNT_SETTLE, rand, goals[k], P)
      w.selected = c
    }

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

    w.brush = function (x0, y0, x1, y1) {
      const dx = x1 - x0
      const dy = y1 - y0
      const len = Math.sqrt(dx * dx + dy * dy)
      if (len < 1e-6) return
      const n = Math.max(1, Math.ceil(len / 0.7))
      const amount = P.BRUSH_FLOW * Math.min(1, len / 2)
      for (let k = 1; k <= n; k++) paint(x0 + dx * k / n, y0 + dy * k / n, dx / len, dy / len, amount, P.BRUSH_R, w.newest)
      hyper.tiltX = clampTo(hyper.tiltX + (dx / len) * 0.14, 1.4)
      hyper.tiltY = clampTo(hyper.tiltY + (dy / len) * 0.14, 1.4)
      w.clothAngle += (dx * 0.004 - dy * 0.004)
      w.gustCloth(x1, y1, 1.35)
    }

    w.pick = function (x, y) {
      const i = nearest(x, y)
      if (i < 0) return -1
      adopt(cohort[i])
      return cohort[i]
    }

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

    w.event = function (kind, cls) {
      if (kind === 1) {
        if (w.strokes.length >= 6) w.strokes.shift()
        w.strokes.push({ x: 0, y: 4 + rand() * (H - 8), dir: rand() < 0.5 ? -1 : 1, wob: TAU * rand() })
        if (hyper.waves.length === 0) hyper.triggerWave(undefined, undefined, true)
      } else if (kind === 2) {
        const c = cls >= 0 && cls < COHORTS ? cls | 0 : 0
        mutate(parent, P.AMOUNT_TOOL, rand, goals[c], P)
        bloom(c)
        w.newest = c
        w.hazard = Math.max(w.hazard, P.HAZARD * 0.5)
        w.morphTarget = clampTo(w.morphTarget + (cortRand() - 0.5) * 0.14, 0.28)
        w.triggerWave(undefined, undefined, true)
      } else if (kind === 3) {
        for (let c = 0; c < COHORTS; c++) mutate(parent, P.AMOUNT_PROMPT, rand, goals[c], P)
        w.hazard = P.HAZARD
        w.palIdx = (w.palIdx + 1) % JEWEL_PALETTES.length
        w.paletteShift = (w.paletteShift + 0.19 + 0.17 * cortRand()) % 1
        w.spiralSign = cortRand() < 0.5 ? 1 : -1
        w.morphTarget = (2 * cortRand() - 1) * 0.28
        w.triggerRepulsor(cortRand() * W, cortRand() * H)
      } else if (kind === 4) {
        w.select()
        w.triggerPack()
        seedApoptosis(HALF_W, HALF_H, 0.9)
      } else if (kind === 5) {
        const r = randomRule(rand, P)
        rules[SUB].set(r)
        goals[SUB].set(r)
        const cx = rand() * W
        const cy = rand() * H
        for (let i = N; i < TOTAL; i++) ring(i, cx, cy, 3 + 2 * rand())
        w.subLeft = P.SUB_LIFE
        w.newest = SUB
        w.triggerRepulsor(cx, cy)
      } else if (kind === 6) {
        w.compact = P.COMPACT_S
        seedApoptosis(cortRand() * W, cortRand() * H, 1.8)
      }
    }

    w.step = function (wall = DT) {
      const calm = w.calm
      const drag = P.DRAG + (P.DRAG_IDLE - P.DRAG) * calm
      let persist = w.persistence + (P.PERSIST_IDLE - w.persistence) * calm
      if (w.compact > 0) {
        const e = Math.min(1, w.compact / 0.3, (P.COMPACT_S - w.compact) / 0.3 + 0.001)
        persist -= P.COMPACT_DROP * Math.max(0, e)
        w.compact = Math.max(0, w.compact - wall)
      }
      const force = w.force * (1 - 0.7 * calm)
      const gain = w.gain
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

  // The renderer constants.
  const STEP_CAP = 10
  const BUDGET = 0.25
  const DRAG_PX = 5
  const TONE_K = 0.5
  const TONE_REF = 40
  const TONE_NORM = Math.asinh(TONE_K * TONE_REF)
  const TINT = 0.35
  const TINT_FLOW = 0.15
  const GROUND_TRIP = [4, 2, 11]
  const GROUND_REST = [12, 11, 18]

  const HUE_RGB = new Float32Array(3 * HUES)
  for (let k = 0; k < HUES; k++) {
    const h = 360 * k / HUES
    const rgb = Color && Color.oklch
      ? Color.oklch(0.68, 0.14, h).map(v => v / 255)
      : [0, 1, 2].map(j => 0.5 + 0.38 * Math.cos(TAU * (h / 360 + j / 3)))
    HUE_RGB.set(rgb, 3 * k)
  }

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
      tbl[3 * k] = clamp01(m + (r - m) * 1.30)
      tbl[3 * k + 1] = clamp01(m + (g - m) * 1.30)
      tbl[3 * k + 2] = clamp01(m + (b - m) * 1.30)
    }
    return tbl
  })

  // Lazily pre-baked 12-stop Gaussian-Gabor thin-film iridescent Bragg sprites
  // (32x32). Grazing angle -> violet/cyan, mid -> aquamarine/gold, dead-on ->
  // champagne-silver-white. Zero hard polygon edges, zero DOM cost in Node.
  let BRAGG_SPRITES = null
  function getBraggSprites (doc) {
    if (BRAGG_SPRITES || !doc) return BRAGG_SPRITES
    const SZ = 32
    const stops = [
      [136, 86, 255],
      [96, 152, 255],
      [78, 224, 255],
      [88, 252, 220],
      [148, 255, 192],
      [212, 255, 174],
      [255, 240, 172],
      [255, 218, 186],
      [255, 232, 224],
      [235, 248, 255],
      [248, 252, 255],
      [255, 255, 255]
    ]
    BRAGG_SPRITES = stops.map((col, s) => {
      const c = doc.createElement('canvas')
      c.width = SZ
      c.height = SZ
      const g = c.getContext('2d')
      const im = g.createImageData(SZ, SZ)
      const d = im.data
      const [cr, cg, cb] = col
      const half = (SZ - 1) * 0.5
      for (let y = 0; y < SZ; y++) {
        const ny = (y - half) / half
        for (let x = 0; x < SZ; x++) {
          const nx = (x - half) / half
          const r2 = nx * nx * 1.15 + ny * ny * 3.4
          const env = Math.exp(-r2 * 2.8)
          const core = Math.exp(-(nx * nx * 4.2 + ny * ny * 9.5))
          const fringe = 0.78 + 0.22 * Math.cos(ny * 7.5 + s * 0.45)
          const a = clamp01(env * fringe * 0.85 + core * 0.65)
          const idx = (y * SZ + x) * 4
          d[idx] = Math.min(255, (cr * (1 - core * 0.55) + 255 * core * 0.55) | 0)
          d[idx + 1] = Math.min(255, (cg * (1 - core * 0.55) + 255 * core * 0.55) | 0)
          d[idx + 2] = Math.min(255, (cb * (1 - core * 0.55) + 255 * core * 0.55) | 0)
          d[idx + 3] = (a * 255) | 0
        }
      }
      g.putImageData(im, 0, 0)
      return c
    })
    return BRAGG_SPRITES
  }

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

  // Smooth chroma-preserving filmic highlight compression.
  function filmicRGB (r, g, b) {
    if (r < 0) r = 0
    if (g < 0) g = 0
    if (b < 0) b = 0
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b)
    if (mx <= 182) {
      return 0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)
    }
    const ex = mx - 182
    const target = 182 + (73 * ex) / (ex + 73)
    const sc = target / mx
    const rr = (r * sc) | 0
    const gg = (g * sc) | 0
    const bb = (b * sc) | 0
    return 0xff000000 | ((bb > 255 ? 255 : bb) << 16) | ((gg > 255 ? 255 : gg) << 8) | (rr > 255 ? 255 : rr)
  }

  // Accumulate 56 wide C^2-enveloped 3-octave Double-Drift & Equiluminant V4
  // DKL Gabor wavepackets locked onto on-slice 4D hyper-flock leaders.
  function accumGabors (w, gaborGain) {
    const { warpX, warpY, gainC, gLum, gLM, gS, boxTmp, ncu, hyper } = w
    warpX.fill(0)
    warpY.fill(0)
    gainC.fill(0)
    gLum.fill(0)
    gLM.fill(0)
    gS.fill(0)
    const { N, N_GABOR, px, py, pz, pw, vx, vy, bank, gPhi, gPsi, gOct, gTilt, gIso, z0, w0, tiltX, tiltY, time } = hyper
    const stride = (N / N_GABOR) | 0
    for (let k = 0; k < N_GABOR; k++) {
      const id = k * stride
      const dz = wrapAngle(pz[id] - (z0 + tiltX * (px[id] / GRID_W - 0.5)))
      const dw = wrapAngle(pw[id] - (w0 + tiltY * (py[id] / GRID_H - 0.5)))
      const d4 = (dz * dz + dw * dw) * 0.52
      if (d4 > 3.4) continue
      const sw = Math.exp(-d4) * gaborGain
      if (sw < 0.04) continue

      const o = gOct[k]
      const iso = gIso[k]
      const breath = 0.88 + 0.24 * fastSin(pw[id] + time * 0.6)
      const rPar = Math.min(21, (o === 0 ? 21 : (o === 1 ? 15 : 10)) * breath)
      const rPerp = Math.min(18, (o === 0 ? 16 : (o === 1 ? 12 : 8.5)) * breath)
      const lambda = (o === 0 ? 17 : (o === 1 ? 9.5 : 5.4)) * breath
      const th = Math.atan2(vy[id], vx[id]) + gTilt[k]
      const cosT = fastCos(th)
      const sinT = fastSin(th)
      const kW = TAU / lambda
      const ph = gPhi[k]
      const cLM = fastCos(gPsi[k])
      const cS = fastSin(gPsi[k])
      const dispA = (o === 0 ? 7.2 : (o === 1 ? 4.4 : 2.5)) * sw * (1 + 0.65 * bank[id])
      const octA = (o === 0 ? 0.92 : (o === 1 ? 0.76 : 0.62)) * sw * (1 + 0.60 * bank[id])

      const bound = Math.ceil(Math.max(rPar, rPerp))
      const cx = px[id]
      const cy = py[id]
      const ix0 = Math.floor(cx) - bound
      const ix1 = Math.floor(cx) + bound
      const iy0 = Math.floor(cy) - bound
      const iy1 = Math.floor(cy) + bound
      const invPar2 = 1 / (rPar * rPar)
      const invPerp2 = 1 / (rPerp * rPerp)

      for (let iy = iy0; iy <= iy1; iy++) {
        let yy = iy % GRID_H
        if (yy < 0) yy += GRID_H
        const dy = iy - cy
        const row = yy * GRID_W
        for (let ix = ix0; ix <= ix1; ix++) {
          const dx = ix - cx
          const uPar = dx * cosT + dy * sinT
          const uPerp = -dx * sinT + dy * cosT
          const q = uPar * uPar * invPar2 + uPerp * uPerp * invPerp2
          if (q >= 1) continue
          const omq = 1 - q
          const env = omq * omq * omq
          const arg = kW * uPerp + ph
          const gEv = env * fastCos(arg)
          const gOd = env * fastSin(arg)
          let xx = ix % GRID_W
          if (xx < 0) xx += GRID_W
          const at = row + xx
          warpX[at] += -sinT * gOd * dispA
          warpY[at] += cosT * gOd * dispA
          gainC[at] += env * sw * 0.34
          if (iso) {
            // Pure Rec.709-isoluminant V4 chromatic flutter (Delta Y = 0).
            gLM[at] += gEv * cLM * octA * 54
            gS[at] += gOd * cS * octA * 54
          } else {
            gLum[at] += gOd * octA * 22
            gLM[at] += gEv * cLM * octA * 34
            gS[at] += gOd * cS * octA * 34
          }
        }
      }
    }
    blurBox2D(warpX, ncu, boxTmp, 1, 1)
    warpX.set(ncu)
    blurBox2D(warpY, ncu, boxTmp, 1, 1)
    warpY.set(ncu)
    blurBox2D(gainC, ncu, boxTmp, 2, 1)
    gainC.set(ncu)
  }

  // Precompute smooth 192x108 billowing shot-silk canopy fields from clothS:
  //   1. Soft-clamped foreshortened parallax draping (clothDrapeX, clothDrapeY)
  //   2. High-angle 3D cloth normal (up to ~76 deg), full 2x2 Hessian ->
  //      Koenderink parabolic-line specular flow (K -> 0) and dual-branch
  //      Whitney fold caustics (detCrease, detRidge -> 0)
  //   3. Anamorphic reflection vector (clothReflX, clothReflY) and energy-
  //      conserving Fresnel coat (clothCoat) for Pass-2 live tapestry reflection
  //   4. Physical 3-wavelength Airy thin-film iridescence (n = 1.45), Phantom-
  //      Cathedral skylight mullions + silk-rib grating, Kajiya-Kay opponent
  //      warp/weft microcylinder sheen, Whitney organza rims, and backlit glow.
  function evalSilkSpecular (w, tripOverride, dimIn) {
    const axes = typeof tripOverride === 'object' && tripOverride !== null ? tripOverride : resolveAxes(w, tripOverride)
    const dim = dimIn === undefined ? 1 : dimIn
    const wSilk = smoothstep(0.10, 0.54, axes.maxTrip)
    const {
      clothS, clothDrapeX, clothDrapeY, clothReflX, clothReflY, clothCoat,
      clothShadow, clothSpecR, clothSpecG, clothSpecB, tx, ty, reNear, imNear
    } = w
    if (wSilk <= 0.01) {
      clothDrapeX.fill(0)
      clothDrapeY.fill(0)
      clothReflX.fill(0)
      clothReflY.fill(0)
      clothCoat.fill(0)
      clothShadow.fill(1)
      clothSpecR.fill(0)
      clothSpecG.fill(0)
      clothSpecB.fill(0)
      return wSilk
    }
    const overMax = smoothstep(1.0, MAX_TRIP, axes.maxTrip)
    const t = w.time || 0
    const pal = PAL_TABLES[(w.palIdx || 0) % PAL_TABLES.length]
    const palOff = (w.paletteShift || 0) + t * (0.014 + 0.024 * Math.min(2.0, axes.maxTrip))
    const thetaW = (w.clothAngle || 0) + t * 0.065 + 0.32 * fastSin(t * 0.11)
    const cosW = fastCos(thetaW)
    const sinW = fastSin(thetaW)

    // Orbiting 3D key-light direction and half-vector for sculptural drapery chiaroscuro.
    const lx0 = 0.66 * fastCos(t * 0.17) + 0.24
    const ly0 = -0.56 + 0.28 * fastSin(t * 0.13)
    const lz0 = 0.72
    const lLen = Math.sqrt(lx0 * lx0 + ly0 * ly0 + lz0 * lz0)
    const Lx = lx0 / lLen
    const Ly = ly0 / lLen
    const Lz = lz0 / lLen
    const hlx0 = Lx
    const hly0 = Ly
    const hlz0 = Lz + 1.0
    const hlLen = Math.sqrt(hlx0 * hlx0 + hly0 * hly0 + hlz0 * hlz0)
    const HLx = hlx0 / hlLen
    const HLy = hly0 / hlLen
    const HLz = hlz0 / hlLen

    const kS = 15.0 + 5.5 * overMax
    const aF = 24.0 + 12.0 * overMax
    const drapeScale = (24.0 + 12.0 * overMax) * wSilk
    const invDrapeLim2 = 1 / (14 * 14)
    const reflSpan = (12.0 + 7.0 * overMax) * wSilk
    const specScale = wSilk * dim * (1.12 + 0.18 * overMax)
    const hasClif = axes.tripClifford > 0.05

    // Opponent warp and weft shot-silk jewel tints.
    const wIdx = (((palOff + 0.06) * PAL_N) | 0) & 255
    const eIdx = (((palOff + 0.54) * PAL_N) | 0) & 255
    const wr0 = pal[wIdx * 3]
    const wg0 = pal[wIdx * 3 + 1]
    const wb0 = pal[wIdx * 3 + 2]
    const er0 = pal[eIdx * 3]
    const eg0 = pal[eIdx * 3 + 1]
    const eb0 = pal[eIdx * 3 + 2]

    for (let y = 0; y < GRID_H; y++) {
      const row = y * GRID_W
      const yU1 = (y === 0 ? GRID_H - 1 : y - 1) * GRID_W
      const yD1 = (y === GRID_H - 1 ? 0 : y + 1) * GRID_W
      const yU2 = ((y - 2 + GRID_H) % GRID_H) * GRID_W
      const yD2 = ((y + 2) % GRID_H) * GRID_W
      for (let x = 0; x < GRID_W; x++) {
        const i = row + x
        const xL1 = x === 0 ? GRID_W - 1 : x - 1
        const xR1 = x === GRID_W - 1 ? 0 : x + 1
        const xL2 = (x - 2 + GRID_W) % GRID_W
        const xR2 = (x + 2) % GRID_W

        const Z = clothS[i]
        const Zx = 0.25 * (clothS[row + xR2] - clothS[row + xL2])
        const Zy = 0.25 * (clothS[yD2 + x] - clothS[yU2 + x])
        const Zxx = clothS[row + xR1] + clothS[row + xL1] - 2 * Z
        const Zyy = clothS[yD1 + x] + clothS[yU1 + x] - 2 * Z
        const Zxy = 0.25 * (clothS[yD1 + xR1] - clothS[yD1 + xL1] - clothS[yU1 + xR1] + clothS[yU1 + xL1])

        // 1. Soft-clamped foreshortened parallax draping onto the 3D silk sheet.
        const rawDx = -Zx * drapeScale * (1 + 0.28 * Z)
        const rawDy = -Zy * drapeScale * (1 + 0.28 * Z)
        const invClamp = 1 / Math.sqrt(1 + (rawDx * rawDx + rawDy * rawDy) * invDrapeLim2)
        clothDrapeX[i] = rawDx * invClamp
        clothDrapeY[i] = rawDy * invClamp

        // 2. High-angle 3D cloth normal & anamorphic reflection ray R = V - 2(V.N)N.
        const nxS = -kS * Zx
        const nyS = -kS * Zy
        const Nz = 1 / Math.sqrt(1 + nxS * nxS + nyS * nyS)
        const Nx = nxS * Nz
        const Ny = nyS * Nz
        const Rx = 2 * Nz * Nx
        const Ry = 2 * Nz * Ny
        const graz = 1 - Nz
        const graz2 = graz * graz

        // 3. Koenderink parabolic-line catastrophe factor (K -> 0 on curved folds).
        const K = Zxx * Zyy - Zxy * Zxy
        const F2 = Zxx * Zxx + 2 * Zxy * Zxy + Zyy * Zyy
        const parabolic = (F2 / (F2 + 0.000024)) * Math.exp(-Math.abs(K) / (0.13 * F2 + 1e-6))

        // 4. Dual-branch Whitney fold Jacobian (pinched pleats + overhanging crests)
        // and deep chiaroscuro drapery occlusion.
        const detCrease = (1 - aF * Zxx) * (1 - aF * Zyy) - (aF * Zxy) * (aF * Zxy)
        const aFR = 0.72 * aF
        const detRidge = (1 + aFR * Zxx) * (1 + aFR * Zyy) - (aFR * Zxy) * (aFR * Zxy)
        const minDet = Math.min(Math.abs(detCrease), Math.abs(detRidge))
        const rawVeil = 1 / Math.sqrt(Math.max(0.06, minDet)) - 0.90
        const veilFold = rawVeil > 0 ? (rawVeil < 3.0 ? rawVeil : 3.0) : 0

        const nDotL = Nx * Lx + Ny * Ly + Nz * Lz
        const slopeShade = clamp01((0.72 - nDotL) * 1.18)
        const backSlope = slopeShade * slopeShade
        const valleyDip = clamp01(-Z * 0.52) * 0.32
        const creasePinch = clamp01(0.38 - detCrease) * 0.14
        const foldOccl = clamp01(0.76 * backSlope + valleyDip + creasePinch)
        const puffLift = clamp01(Z * 0.55) * clamp01((nDotL - 0.36) * 1.40)
        clothShadow[i] = Math.max(0.16, 1 - wSilk * (0.82 * foldOccl - 0.06 * puffLift))

        // Smoothly gate specular out of shadowed back-slopes while sweeping across lit ridges.
        const litGate = smoothstep(0.08, 0.72, nDotL)

        // 5. Energy-conserving Fresnel coat & anamorphic reflection displacement for Pass 2.
        const fres = 0.10 + 0.90 * graz2
        const coat = clamp01(wSilk * (0.12 + 0.58 * graz2 + 0.14 * Math.min(1, veilFold * 0.42)) * (0.26 + 0.74 * litGate))
        clothCoat[i] = coat
        clothReflX[i] = Rx * reflSpan
        clothReflY[i] = Ry * reflSpan

        // 6. Physical 3-wavelength Airy thin-film interference (n_film = 1.45)
        // blended 62/38 with the active jewel palette for multi-order morpho fringes.
        const cosThetaT = Math.sqrt(1 - 0.476 * (1 - Nz * Nz))
        const opd = (1.88 + 0.46 * Z + 0.24 * overMax) * cosThetaT + palOff * 1.25
        const tfR = 0.5 + 0.5 * fastCos(TAU * opd)
        const tfG = 0.5 + 0.5 * fastCos(TAU * opd * 1.18)
        const tfB = 0.5 + 0.5 * fastCos(TAU * opd * 1.38)
        const fIdx = (((palOff + 0.24 + 0.85 * graz) * PAL_N) | 0) & 255
        const fo = fIdx * 3
        const irR = 0.62 * tfR + 0.38 * pal[fo]
        const irG = 0.62 * tfG + 0.38 * pal[fo + 1]
        const irB = 0.62 * tfB + 0.38 * pal[fo + 2]

        // 7. Smooth liquid-silk Phantom-Cathedral skylight ribbons + reflected
        // Clifford Moire fringes flowing along curved fold rulings (zero grid chatter).
        const b1 = 0.5 + 0.5 * fastCos(Rx * 4.5 + Ry * 2.6 - t * 0.38)
        const b1_2 = b1 * b1
        const b1_4 = b1_2 * b1_2
        const band1 = b1_4 * b1_4 * b1_4
        const b2 = 0.5 + 0.5 * fastCos(Ry * 5.4 - Rx * 2.2 + t * 0.27)
        const b2_2 = b2 * b2
        const b2_4 = b2_2 * b2_2
        const band2 = b2_4 * b2_4 * b2_4 * b2_2
        let clifEnv = 0
        if (hasClif) {
          const cr = sampleGrid(reNear, x + 28 * Rx, y + 28 * Ry)
          const ci = sampleGrid(imNear, x + 28 * Rx, y + 28 * Ry)
          const ca = Math.sqrt(cr * cr + ci * ci)
          const cf = 0.5 + 0.5 * fastCos(ca * 4.6 - t * 0.68)
          clifEnv = (ca / (ca + 0.72)) * cf * cf * cf * cf
        }
        const cathedral = (band1 * 1.12 + band2 * 0.88 + clifEnv * 0.48) * fres * (0.14 + 1.62 * parabolic) * (0.18 + 0.82 * litGate)

        // 8. Luminous Kajiya-Kay shot-silk warp/weft opponent microcylinder sheen.
        const twX = tx[i] + 0.32 * cosW
        const twY = ty[i] + 0.32 * sinW
        const twZ = -(twX * Nx + twY * Ny) / (Nz > 0.18 ? Nz : 0.18)
        const twL = Math.sqrt(twX * twX + twY * twY + twZ * twZ) || 1
        const t1x = twX / twL
        const t1y = twY / twL
        const t1z = twZ / twL
        const t2x = Ny * t1z - Nz * t1y
        const t2y = Nz * t1x - Nx * t1z
        const t2z = Nx * t1y - Ny * t1x
        const nDotH = Math.max(0, Nx * HLx + Ny * HLy + Nz * HLz)
        const nh2 = nDotH * nDotH
        const nh3 = nh2 * nDotH
        const d1 = t1x * HLx + t1y * HLy + t1z * HLz
        const s1 = Math.max(0, 1 - d1 * d1)
        const s1_2 = s1 * s1
        const s1_4 = s1_2 * s1_2
        const warpSheen = s1_4 * s1_4 * s1_4 * s1_2 * nh3 * litGate
        const d2 = t2x * HLx + t2y * HLy + t2z * HLz
        const s2 = Math.max(0, 1 - d2 * d2)
        const s2_2 = s2 * s2
        const s2_4 = s2_2 * s2_2
        const weftSheen = s2_4 * s2_4 * s2_4 * s2_4 * s2_4 * nh3 * litGate

        // 9. Whitney gossamer organza fold rim + backlit subsurface silk translucency.
        const rimEnergy = graz2 * (0.28 + 0.92 * veilFold) * (0.42 + 1.10 * parabolic) * (0.34 + 0.66 * litGate)
        const backDot = clamp01(-0.72 * (Nx * Lx + Ny * Ly) + 0.28 * Nz)
        const transGlow = backDot * backDot * clamp01(Z * 0.72 + 0.24) * graz * (0.50 + 0.50 * Math.min(1.5, veilFold))

        const cAmp = cathedral * 156
        const wAmp = warpSheen * 96
        const eAmp = weftSheen * 110
        const rAmp = rimEnergy * 74
        const tAmp = transGlow * 46

        clothSpecR[i] = (cAmp * (0.16 + 0.94 * irR) + wAmp * (0.08 + 0.96 * wr0) + eAmp * (0.10 + 0.96 * er0) + rAmp * (0.14 + 0.92 * irR) + tAmp * (0.10 + 0.92 * er0)) * specScale
        clothSpecG[i] = (cAmp * (0.17 + 0.92 * irG) + wAmp * (0.08 + 0.96 * wg0) + eAmp * (0.10 + 0.96 * eg0) + rAmp * (0.14 + 0.92 * irG) + tAmp * (0.10 + 0.92 * eg0)) * specScale
        clothSpecB[i] = (cAmp * (0.20 + 0.88 * irB) + wAmp * (0.08 + 0.96 * wb0) + eAmp * (0.10 + 0.96 * eb0) + rAmp * (0.14 + 0.92 * irB) + tAmp * (0.10 + 0.92 * eb0)) * specScale
      }
    }
    return wSilk
  }

  // Render the unified hypercortical emergent field into pix (W * H 0xAABBGGRR).
  // Pass 1: nonlinear optical coupling of Cortical (C) + Clifford Moire (B) +
  //   NDSU Morphogen lobes (F) with 2x and 4x Overdrive octaves, foveated
  //   peripheral metamers, pareidolic dipole pulses, and log-polar overdrive pull.
  // Pass 2: 4D Double-Drift Gabor prismatic dispersion, ODOG contrast breathing,
  //   Rec.709-isoluminant V4 DKL chromatic flutter, 3D heightfield relief, thin-
  //   film iridescence, and log-polar prismatic HDR palinopsia -> filmicRGB.
  function paintCortical (w, pix, W, H, dim, tripOverride, fb) {
    const axes = resolveAxes(w, tripOverride)
    const { tripCortical: tripC, tripClifford: tripB, tripMorphogen: tripF, maxTrip } = axes
    const stC = stages(tripC)
    const stMax = stages(maxTrip)
    const { fluid: wFluid, turing: wTur, multiscale: wMulti, callosal: wCal, palinopsia: wPal, overdrive: overC } = stC
    const wEig = stMax.eigengrau
    const wC = smoothstep(0.02, 0.30, tripC)
    const wB = smoothstep(0.02, 0.30, tripB)
    const overB = smoothstep(1.0, MAX_TRIP, tripB)
    const wF = smoothstep(0.02, 0.35, tripF)
    const overF = smoothstep(1.0, MAX_TRIP, tripF)
    const overMax = Math.max(overC, overB, overF)

    const geom = geomFor(W, H)
    const { vig, nx, gxBase, gyBase, baseCell, hBuf, rBuf, gBuf, bBuf, fxBuf, fyBuf } = geom
    const { td, tr, tg, tb, tx, ty, cu, cv, fl4S, reNear, imNear, reWide, imWide, rhoClif, embryoM, morphD } = w
    const t = w.time
    const pal = PAL_TABLES[(w.palIdx || 0) % PAL_TABLES.length]
    const palOff = (w.paletteShift || 0) + t * (0.014 + 0.024 * Math.min(2.0, maxTrip))
    const sgn = w.spiralSign || 1

    const gaborGain = smoothstep(0.16, 0.85, maxTrip) * (0.85 + 0.55 * overMax)
    const useGabor = gaborGain > 0.02
    if (useGabor) accumGabors(w, gaborGain)
    const {
      warpX, warpY, gainC, gLum, gLM, gS,
      clothDrapeX, clothDrapeY, clothReflX, clothReflY, clothCoat,
      clothShadow, clothSpecR, clothSpecG, clothSpecB
    } = w
    const wSilk = evalSilkSpecular(w, axes, dim)
    const useSilk = wSilk > 0.015
    const sxGrid = W / GRID_W
    const syGrid = H / GRID_H

    const gR = GROUND_TRIP[0] + (GROUND_REST[0] - GROUND_TRIP[0]) * wEig
    const gG = GROUND_TRIP[1] + (GROUND_REST[1] - GROUND_TRIP[1]) * wEig
    const gB = GROUND_TRIP[2] + (GROUND_REST[2] - GROUND_TRIP[2]) * wEig

    const chromaLift = 0.56 + 0.84 * (1 - wEig) + 0.16 * wMulti + 0.14 * overMax
    const restTone = 0.62 + 0.38 * (1 - wEig)
    const reliefAmp = 0.16 + 0.84 * (1 - wEig) + 0.36 * wTur + 0.22 * wMulti + 0.18 * overC

    const warp1 = wFluid * (4.2 + 2.2 * wTur + 1.4 * overC)
    const warp2 = wTur * (2.2 + 1.8 * wMulti + 1.2 * overC)
    const warpPh = t * 0.34
    const wCos = fastCos(warpPh)
    const wSin = fastSin(warpPh)

    const native = W === GRID_W && H === GRID_H
    const useFluid = wFluid > 0.015
    const useTur = wTur > 0.015
    const useMulti = wMulti > 0.015
    const useOverC = overC > 0.02
    const useB = wB > 0.015
    const useF = wF > 0.015
    const useTunnel = overMax > 0.04
    const wOct2 = 0.48 * wMulti
    const wOct4 = 0.34 * overC
    const dOctMix = 0.22 * wMulti
    const invNorm = 1 / TONE_NORM
    const sin = SIN
    const nCells = W * H
    const floorK = 0.05 + 0.14 * (1 - wEig) + 0.10 * wTur
    const pMix = 0.32 * wFluid + 0.20 * wTur + 0.14 * wMulti + 0.10 * overC
    const bFreq = 1.25 + 1.30 * Math.min(1.0, tripB) + 1.65 * overB
    const bgEnergyNorm = (1 + 0.14 * (overC + overB + overF)) / (1 + 0.44 * Math.max(0, wC + wB + wF - 0.85) + 0.16 * (overC + overB + overF))

    const gazeX = w.gazeX
    const gazeY = w.gazeY
    const sacc = w.saccadePulse || 0
    const pareidPulse = wCal > 0.25 ? Math.max(0, fastSin(t * 1.15) - 0.32) * 1.45 * wCal : 0
    const tunnelZoom = overMax * 4.4
    const tunnelSpin = overMax * 3.0 * sgn

    // ---- Pass 1: nonlinearly coupled Cortical + Clifford + Morphogen ----
    for (let i = 0; i < nCells; i++) {
      const vg = vig[i] * dim
      const bCell = baseCell[i]
      const gxb = gxBase[i]
      const gyb = gyBase[i]

      // Retinotopic foveal distance for peripheral metamer scrambling & log-polar tunnel.
      let dxG = gxb - gazeX
      let dyG = gyb - gazeY
      if (dxG > HALF_W) dxG -= GRID_W
      else if (dxG < -HALF_W) dxG += GRID_W
      if (dyG > HALF_H) dyG -= GRID_H
      else if (dyG < -HALF_H) dyG += GRID_H
      const rG = Math.sqrt(dxG * dxG + dyG * dyG)
      const ecc = smoothstep(22, 82, rG)
      const metaTwist = ecc * (0.75 * wMulti + 0.55 * overC + 0.50 * sacc)

      // Smooth bilinear base indices on GRID_W x GRID_H for silky Clifford & Morphogen reads.
      let sxB = gxb
      let syB = gyb
      if (sxB < 0) sxB += GRID_W
      if (syB < 0) syB += GRID_H
      const bx0 = sxB | 0
      const by0 = syB | 0
      const bx1 = bx0 === GRID_W - 1 ? 0 : bx0 + 1
      const by1 = by0 === GRID_H - 1 ? 0 : by0 + 1
      const bfx = sxB - bx0
      const bfy = syB - by0
      const bw00 = (1 - bfx) * (1 - bfy)
      const bw10 = bfx * (1 - bfy)
      const bw01 = (1 - bfx) * bfy
      const bw11 = bfx * bfy
      const br0 = by0 * GRID_W
      const br1 = by1 * GRID_W
      const bi00 = br0 + bx0
      const bi10 = br0 + bx1
      const bi01 = br1 + bx0
      const bi11 = br1 + bx1

      // Clifford Moire complex phasor & Poynting phase-current refractive warp (bilinear).
      let clifWarpX = 0
      let clifWarpY = 0
      let re = 0
      let im = 0
      let cAmp = 0
      let cAmp2 = 0
      let reN = 0
      let imN = 0
      if (useB) {
        reN = reNear[bi00] * bw00 + reNear[bi10] * bw10 + reNear[bi01] * bw01 + reNear[bi11] * bw11
        imN = imNear[bi00] * bw00 + imNear[bi10] * bw10 + imNear[bi01] * bw01 + imNear[bi11] * bw11
        const reW = reWide[bi00] * bw00 + reWide[bi10] * bw10 + reWide[bi01] * bw01 + reWide[bi11] * bw11
        const imW = imWide[bi00] * bw00 + imWide[bi10] * bw10 + imWide[bi01] * bw01 + imWide[bi11] * bw11
        re = reN + 0.55 * reW
        im = imN + 0.55 * imW
        cAmp2 = re * re + im * im
        cAmp = Math.sqrt(cAmp2)
        if (cAmp > 0.04) {
          const il0 = bx0 === 0 ? br0 + GRID_W - 1 : bi00 - 1
          const ir0 = br0 + bx1
          const iu0 = (by0 === 0 ? GRID_H - 1 : by0 - 1) * GRID_W + bx0
          const id0 = br1 + bx0
          const jx = reN * (imNear[ir0] - imNear[il0]) - imN * (reNear[ir0] - reNear[il0])
          const jy = reN * (imNear[id0] - imNear[iu0]) - imN * (reNear[id0] - reNear[iu0])
          const wScale = (2.4 + 3.4 * overB) * wB
          clifWarpX = clampTo(jx * wScale, 7.5)
          clifWarpY = clampTo(jy * wScale, 7.5)
        }
      }

      let d = td[bCell]
      let crSum = tr[bCell]
      let cgSum = tg[bCell]
      let cbSum = tb[bCell]
      let fx = tx[bCell]
      let fy = ty[bCell]
      let u = cu[bCell]
      let v = cv[bCell]

      let gx1 = gxb + clifWarpX
      let gy1 = gyb + clifWarpY
      if (useSilk) {
        gx1 += clothDrapeX[bi00] * bw00 + clothDrapeX[bi10] * bw10 + clothDrapeX[bi01] * bw01 + clothDrapeX[bi11] * bw11
        gy1 += clothDrapeY[bi00] * bw00 + clothDrapeY[bi10] * bw10 + clothDrapeY[bi01] * bw01 + clothDrapeY[bi11] * bw11
      }
      if (useTunnel && rG > 0.5) {
        const invRG = 1 / (rG + 22)
        const dirX = dxG * invRG
        const dirY = dyG * invRG
        const breathe = fastSin(t * 0.55 + Math.log(rG + 6) * 2.2)
        gx1 += (dirX * tunnelZoom * breathe - dirY * tunnelSpin) * (0.4 + 0.6 * ecc)
        gy1 += (dirY * tunnelZoom * breathe + dirX * tunnelSpin) * (0.4 + 0.6 * ecc)
      }

      if (useFluid || useB || useSilk || useTunnel || !native) {
        let bx = gx1 % GRID_W
        if (bx < 0) bx += GRID_W
        let by = gy1 % GRID_H
        if (by < 0) by += GRID_H
        let x0 = bx | 0
        let y0 = by | 0
        if (x0 >= GRID_W) x0 = 0
        if (y0 >= GRID_H) y0 = 0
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

        x0 = gx1 | 0
        y0 = gy1 | 0
        if (x0 >= GRID_W) x0 = 0
        if (y0 >= GRID_H) y0 = 0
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
        const gS0 = tg[i00] * w00 + tg[i10] * w10 + tg[i01] * w01 + tg[i11] * w11
        const bS0 = tb[i00] * w00 + tb[i10] * w10 + tb[i01] * w01 + tb[i11] * w11
        const fx1 = tx[i00] * w00 + tx[i10] * w10 + tx[i01] * w01 + tx[i11] * w11
        const fy1 = ty[i00] * w00 + ty[i10] * w10 + ty[i01] * w01 + ty[i11] * w11
        const u1 = cu[i00] * w00 + cu[i10] * w10 + cu[i01] * w01 + cu[i11] * w11
        const v1 = cv[i00] * w00 + cv[i10] * w10 + cv[i01] * w01 + cv[i11] * w11
        if (native && wFluid < 1 && !useB) {
          const bm = wFluid * 0.84
          d += (d1 - d) * bm
          crSum += (rS - crSum) * bm
          cgSum += (gS0 - cgSum) * bm
          cbSum += (bS0 - cbSum) * bm
          fx += (fx1 - fx) * bm
          fy += (fy1 - fy) * bm
          u += (u1 - u) * bm
          v += (v1 - v) * bm
        } else {
          d = d1
          crSum = rS
          cgSum = gS0
          cbSum = bS0
          fx = fx1
          fy = fy1
          u = u1
          v = v1
        }
      }

      // Torus-seamless 2x live-field octave with peripheral metamer phase twist.
      let U = u
      let V = v
      if (useMulti) {
        let ox2 = (gx1 * 2 + u * 3.4 - fy * 2.6 + metaTwist * (v * 5.2 - u * 2.1)) % GRID_W
        if (ox2 < 0) ox2 += GRID_W
        let oy2 = (gy1 * 2 + v * 3.4 + fx * 2.6 + metaTwist * (u * 5.2 + v * 2.1)) % GRID_H
        if (oy2 < 0) oy2 += GRID_H
        let x0 = ox2 | 0
        let y0 = oy2 | 0
        if (x0 >= GRID_W) x0 = 0
        if (y0 >= GRID_H) y0 = 0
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

      // Overdrive 3rd torus-seamless 4x live-field fractal octave (bilinear).
      if (useOverC) {
        const ox4 = gx1 * 4 + U * 5.4 + metaTwist * 5.6 * fastSin(V * 3)
        const oy4 = gy1 * 4 + V * 5.4 + metaTwist * 5.6 * fastCos(U * 3)
        U += wOct4 * sampleGrid(cu, ox4, oy4)
        V += wOct4 * sampleGrid(cv, ox4, oy4)
      }

      fxBuf[i] = fx
      fyBuf[i] = fy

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
      const lace = (0.64 * l1p + 0.36 * l2p * (wMulti + 0.35 * overC)) * ampGate
      const ring = 0.5 + 0.5 * sin[(((amp * (1.6 + 0.9 * overC) + d * 0.12 - t * (0.28 + 0.24 * overC)) * TABLE + TURNS) | 0) & 1023]
      const pupil = 1 - (0.80 * wTur + 0.14 * overC) * Math.exp(-amp2 * 10.5)

      const phos = wEig > 0.015 ? clamp01(0.5 + 2.4 * u + 1.4 * v) * wEig : 0
      let r = (gR + phos * 7.5) * vg
      let g = (gG + phos * 5.4) * vg
      let b = (gB + phos * 10.8) * vg

      let hVal = 0
      if (d > 1e-5 || (useTur && amp > 0.04)) {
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

        if (useFluid) {
          const phaseSweep = 0.34 * c1 + 0.28 * s1 + 0.18 * c2 + 0.12 * c3
          const pIdx = (((palOff + phaseSweep + d * 0.032 + amp * 0.30) * PAL_N) | 0) & 255
          const po = pIdx * 3
          cr += (pal[po] - cr) * pMix
          cg += (pal[po + 1] - cg) * pMix
          cb += (pal[po + 2] - cb) * pMix
        }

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
          const gainTone = (236 * restTone + 26 * wFluid + 16 * wCal + 18 * overC) * vg * bgEnergyNorm
          const s = gainTone * fastAsinh(TONE_K * dEff * n) * invNorm / n

          let texMul = 1
          if (useFluid) {
            const caust = sin[(((d * 0.52 - t * 1.05 + fMag * 3.8 + nx[i] * 1.8) * TO_INDEX + TURNS) | 0) & 1023]
            texMul += wFluid * (1 - 0.55 * wTur) * 0.16 * caust
          }
          if (useTur) {
            const valley = clamp01(0.34 + 0.62 * U + 0.44 * lace + 0.24 * (ring - 0.5) * amp)
            const vSculpt = valley * Math.sqrt(valley)
            texMul *= (1 - 0.80 * wTur) + (0.80 * wTur) * (0.08 + 1.34 * vSculpt) * pupil
          }

          r += cr * s * texMul
          g += cg * s * texMul
          b += cb * s * texMul

          if (useTur && lace > 0.20) {
            const lEdge = (lace - 0.20) * (wTur + 0.32 * overC) * (0.45 + 0.55 * ring) * pupil
            const lGlow = lEdge * (96 + 42 * wMulti) * vg * bgEnergyNorm
            const lIdx = (((palOff + 0.32 * s1 + 0.20 * c2 + amp * 0.42 + 0.18) * PAL_N) | 0) & 255
            const lo = lIdx * 3
            r += lGlow * (0.14 + 0.96 * pal[lo])
            g += lGlow * (0.14 + 0.96 * pal[lo + 1])
            b += lGlow * (0.14 + 0.96 * pal[lo + 2])
          }

          const fl = fl4S[bCell]
          if (fl > 0.05 && useFluid) {
            const flGlow = (fl / (fl + 0.72)) * wFluid * 72 * vg * bgEnergyNorm
            const lIdx = (((palOff + 0.32 * s1 + 0.24) * PAL_N) | 0) & 255
            const lo = lIdx * 3
            r += flGlow * (0.48 + 0.52 * pal[lo])
            g += flGlow * (0.52 + 0.48 * pal[lo + 1])
            b += flGlow * (0.60 + 0.44 * pal[lo + 2])
          }

          hVal = fastAsinh(TONE_K * dEff) * 0.55 + (U * 0.72 + lace * 0.62 + ring * 0.26 * amp) * wTur * 1.80
        }
      }

      // Layer B: SO(4) Clifford Moire holographic interference + dark optical-vortex portals.
      if (useB) {
        const rhoB = rhoClif[bi00] * bw00 + rhoClif[bi10] * bw10 + rhoClif[bi01] * bw01 + rhoClif[bi11] * bw11
        if (rhoB > 0.01 || cAmp > 0.01) {
          const invA = 1 / (cAmp + 0.02)
          const bc1 = re * invA
          const bs1 = im * invA
          const coh = cAmp / (rhoB * 0.72 + 0.08)
          const moirePh = 3.8 * Math.log(1 + 2.4 * cAmp) + 2.2 * (bc1 * 1.4 - bs1 * 1.4) + 2.1 * U * wC - t * (0.85 + 0.75 * overB)
          const zebra = 0.5 + 0.5 * sin[(((moirePh * bFreq) * TO_INDEX + TURNS) | 0) & 1023]
          const causticFold = Math.pow(clamp01(coh), 1.85) * (0.08 + 0.92 * Math.pow(zebra, 1.8))

          const sheetMask = clamp01(rhoB * 1.45)
          const vortexPupil = 1 - 0.95 * Math.exp(-cAmp2 * 4.4) * sheetMask
          const il0 = bx0 === 0 ? br0 + GRID_W - 1 : bi00 - 1
          const ir0 = br0 + bx1
          const iu0 = (by0 === 0 ? GRID_H - 1 : by0 - 1) * GRID_W + bx0
          const id0 = br1 + bx0
          const dreX = reNear[ir0] - reNear[il0]
          const dreY = reNear[id0] - reNear[iu0]
          const dimX = imNear[ir0] - imNear[il0]
          const dimY = imNear[id0] - imNear[iu0]
          const grad2 = dreX * dreX + dreY * dreY + dimX * dimX + dimY * dimY
          const vortexHalo = Math.exp(-cAmp2 * 2.2) * Math.min(1, Math.sqrt(grad2) * 2.4) * sheetMask * wB

          const angU = (Math.atan2(im, re) / TAU + 1) % 1
          const pIdx = (((palOff + angU + 0.16 * Math.log(1 + cAmp) + 0.37 * wC) * PAL_N) | 0) & 255
          const po = pIdx * 3
          const energy = Math.log(1 + 2.2 * (cAmp + 0.32 * rhoB)) * wB * vg * bgEnergyNorm
          const base = (18 + 148 * causticFold) * energy * vortexPupil
          const crest = Math.pow(zebra, 4) * causticFold * energy * (128 + 46 * overB)
          const cIdx = (((palOff + angU + 0.34 + 0.37 * wC) * PAL_N) | 0) & 255
          const co = cIdx * 3

          // Carve deep obsidian optical-vortex portals through Cortical ridges.
          const portal = 1 - 0.74 * (1 - vortexPupil) * wB
          r = r * portal + pal[po] * base + crest * (0.38 + 0.68 * pal[co]) + vortexHalo * 108 * (0.2 + 0.9 * pal[po]) * vg * bgEnergyNorm
          g = g * portal + pal[po + 1] * base + crest * (0.42 + 0.64 * pal[co + 1]) + vortexHalo * 108 * (0.2 + 0.9 * pal[po + 1]) * vg * bgEnergyNorm
          b = b * portal + pal[po + 2] * base + crest * (0.50 + 0.60 * pal[co + 2]) + vortexHalo * 108 * (0.2 + 0.9 * pal[po + 2]) * vg * bgEnergyNorm
          hVal += (causticFold * 1.15 * vortexPupil + vortexHalo * 0.85) * wB
        }
      }

      // Layer F: NDSU Virtual Morphogenesis hormone-grown alien lobes +
      // contour-camouflaged Gabor stripes + apoptosis cavities + fleeting
      // bilateral pareidolic horizontal-contrast dipoles (Balas 2025).
      if (useF) {
        const m = embryoM[bi00] * bw00 + embryoM[bi10] * bw10 + embryoM[bi01] * bw01 + embryoM[bi11] * bw11
        const mD = morphD[bi00] * bw00 + morphD[bi10] * bw10 + morphD[bi01] * bw01 + morphD[bi11] * bw11
        const il0 = bx0 === 0 ? br0 + GRID_W - 1 : bi00 - 1
        const ir0 = br0 + bx1
        const iu0 = (by0 === 0 ? GRID_H - 1 : by0 - 1) * GRID_W + bx0
        const id0 = br1 + bx0
        const gxM = embryoM[ir0] - embryoM[il0]
        const gyM = embryoM[id0] - embryoM[iu0]
        const gMag = Math.sqrt(gxM * gxM + gyM * gyM) + 1e-5
        const lobe = smoothstep(-0.04, 0.56, m)
        const rim = smoothstep(0.04, 0.25, gMag) * Math.exp(-m * m * 5.0)
        const apop = smoothstep(0.08, 0.72, mD)
        const vProj = gxb * (gxM / gMag) + gyb * (gyM / gMag)
        let camo = fastCos(vProj * (0.34 + 0.36 * lobe + 0.16 * overF) + m * 5.2 - t * 2.5)

        // Fleeting horizontal dark-light-dark pareidolic dipole modulation on
        // peaking bilateral central lobes (dissolves cleanly in ~0.6 s).
        if (pareidPulse > 0.05 && m > 0.30 && CALLOSAL_ENV[bCell] > 0.45) {
          const sxM = (gxb - HALF_W) * 0.18
          const syM = (gyb - HALF_H) * 0.22
          const dipole = fastCos(syM * 3.1) * (1 - 2 * fastSin(sxM * 1.7) * fastSin(sxM * 1.7))
          camo += dipole * 0.58 * pareidPulse * (1 - 0.5 * ecc)
        }

        const mIdx = (((palOff + 0.55 + 0.22 * lobe + 0.12 * camo) * PAL_N) | 0) & 255
        const mo = mIdx * 3
        const mGlow = (38 * lobe + 106 * rim) * (0.55 + 0.45 * camo) * wF * vg * bgEnergyNorm
        const hollow = 1 - 0.78 * apop * wF
        r = r * hollow + pal[mo] * mGlow
        g = g * hollow + pal[mo + 1] * mGlow
        b = b * hollow + pal[mo + 2] * mGlow
        hVal += (lobe * 0.75 + rim * 0.95 - apop * 0.75) * wF
      }

      hBuf[i] = hVal
      rBuf[i] = r
      gBuf[i] = g
      bBuf[i] = b
    }

    // ---- Pass 2: 4D Gabor prismatic refraction + V4 DKL + 3D relief + palinopsia ----
    const hasFb = !!(fb && fb.w === W && fb.h === H && fb.r && fb.nr)
    const usePal = hasFb && wPal > 0.01
    const kFb = usePal ? 1 - Math.exp(-fb.dt / (0.14 + 0.20 * wPal)) : 1
    const keepFb = Math.min(0.88, 1 - kFb)
    const echoMix = usePal ? Math.min(0.46, 0.32 * wPal + 0.12 * overC) : 0
    const fbStep = usePal ? Math.min(2.4, fb.dt * 24) : 0
    const fbSwirl = (0.012 + 0.014 * wMulti + 0.014 * overMax) * sgn
    const halfW = W * 0.5
    const halfH = H * 0.5
    const maxX = W - 1.001
    const maxY = H - 1.001
    const prismPx = Math.round(1 + 2 * overMax)
    const maxXInt = W - 1 - prismPx
    const dispSc = (0.72 + 0.36 * Math.min(2.0, gaborGain)) * (W / GRID_W)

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

        let r = rBuf[i]
        let g = gBuf[i]
        let b = bBuf[i]

        // 4D Double-Drift Gabor refractive distortion with opposite-sign RGB
        // chromatic dispersion, ODOG contrast breathing, and exact Rec.709-
        // isoluminant V4 DKL opponent flutter (bilinear over GRID_W x GRID_H).
        if (useGabor) {
          const gxb2 = gxBase[i]
          const gyb2 = gyBase[i]
          const wx = clampTo(sampleGrid(warpX, gxb2, gyb2) * dispSc, 18)
          const wy = clampTo(sampleGrid(warpY, gxb2, gyb2) * dispSc, 18)
          const gc = sampleGrid(gainC, gxb2, gyb2)
          const lm = sampleGrid(gLM, gxb2, gyb2) * dim
          const sCh = sampleGrid(gS, gxb2, gyb2) * dim
          const lum = sampleGrid(gLum, gxb2, gyb2) * dim
          if (wx * wx + wy * wy > 0.02 || gc > 0.02 || lm !== 0 || sCh !== 0) {
            const r0 = sampleBuf(rBuf, W, H, x + wx * 1.45, y + wy * 1.45)
            const g0 = sampleBuf(gBuf, W, H, x + wx, y + wy)
            const b0 = sampleBuf(bBuf, W, H, x - wx * 1.45, y - wy * 1.45)
            // Contrast pivot preserves abyssal obsidian troughs while letting crests pop.
            const cGain = 0.78 + Math.min(1.25, gc * 1.05)
            r = Math.max(0, 4 + (r0 - 28) * cGain + 24 + lum + DKL_LM[0] * lm + DKL_S[0] * sCh)
            g = Math.max(0, 2 + (g0 - 24) * cGain + 22 + lum + DKL_LM[1] * lm + DKL_S[1] * sCh)
            b = Math.max(0, 10 + (b0 - 30) * cGain + 20 + lum + DKL_LM[2] * lm + DKL_S[2] * sCh)
          }
        }

        const hc = hBuf[i]
        const hl = hBuf[il]
        const hr = hBuf[ir]
        const hu = hBuf[iup]
        const hd = hBuf[idn]
        const hx = hr - hl
        const hy = hd - hu
        const curv = hc - 0.25 * (hl + hr + hu + hd)

        if (curv < 0 && useTur) {
          const ao = 1 / (1 - curv * (0.52 * wTur + 0.16 * overC))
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

        if (useFluid) {
          const slope = Math.sqrt(hx * hx + hy * hy)
          if (slope > 0.04) {
            const fres = (slope / (slope + 0.55)) * (0.28 * wFluid + 0.55 * wTur + 0.32 * wMulti + 0.22 * overMax)
            const sheen = fres * 66 * vg
            const fIdx = (((palOff + slope * 0.44 + hc * 0.16 + 0.35) * PAL_N) | 0) & 255
            const fo = fIdx * 3
            r += sheen * pal[fo]
            g += sheen * pal[fo + 1]
            b += sheen * pal[fo + 2]
          }
        }

        // Billowing shot-silk canopy: deep chiaroscuro fold shadows, energy-
        // conserving Fresnel live-tapestry anamorphic reflections, Airy thin-film
        // Phantom-Cathedral catenaries, Kajiya-Kay shot-silk sheen, and Whitney rims.
        if (useSilk) {
          const gxbS = gxBase[i]
          const gybS = gyBase[i]
          const shS = sampleGrid(clothShadow, gxbS, gybS)
          const coat = sampleGrid(clothCoat, gxbS, gybS)
          const baseAtt = shS * (1 - 0.50 * coat) * (1 - 0.16 * wSilk)
          r *= baseAtt
          g *= baseAtt
          b *= baseAtt
          if (coat > 0.025) {
            const rxS = sampleGrid(clothReflX, gxbS, gybS) * sxGrid
            const ryS = sampleGrid(clothReflY, gxbS, gybS) * syGrid
            const rr = sampleBuf(rBuf, W, H, x + rxS * 1.12, y + ryS * 1.12)
            const rg = sampleBuf(gBuf, W, H, x + rxS, y + ryS)
            const rb = sampleBuf(bBuf, W, H, x + rxS * 0.88, y + ryS * 0.88)
            const refW = coat * 0.58
            r += rr * refW
            g += rg * refW
            b += rb * refW
          }
          const vgS = vig[i]
          r += sampleGrid(clothSpecR, gxbS, gybS) * vgS
          g += sampleGrid(clothSpecG, gxbS, gybS) * vgS
          b += sampleGrid(clothSpecB, gxbS, gybS) * vgS
        }

        if (usePal) {
          const dxC = x - halfW
          const tunnelRad = useTunnel ? (0.010 * overMax) : 0
          const vxF = (fxBuf[i] * 1.15 - dyC * fbSwirl - dxC * tunnelRad) * fbStep
          const vyF = (fyBuf[i] * 1.15 + dxC * fbSwirl - dyC * tunnelRad) * fbStep
          let sx = x - vxF
          let sy = y - vyF
          if (sx < prismPx) sx = prismPx
          else if (sx > maxX - prismPx) sx = maxX - prismPx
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
          const dirX = vxF >= 0 ? prismPx : -prismPx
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

  // Zero-body 4D Ghost Hyper-Swarm Bragg glint collector.
  // Agents are strictly invisible (0 opacity) unless on-slice AND their rolled
  // S^3 flank normal hits the narrow critical reflection cone |N_4 . H_4| > cosCrit4.
  function collectGlints4D (w, cw, ch, strength, cosCritOverride) {
    const out = []
    if (!w || !w.hyper || strength <= 0.02) return out
    const cosCrit4 = cosCritOverride !== undefined ? cosCritOverride : (0.875 - 0.032 * Math.min(1.5, strength))
    if (cosCrit4 >= 1.0) return out
    const invSpan4 = 1 / (1 - cosCrit4)
    const t = w.time || 0
    const hx = fastCos(t * 0.37) * 0.45
    const hy = fastSin(t * 0.29) * 0.45
    const hz = fastCos(t * 0.23 + 1.1) * 0.65
    const hw = fastSin(t * 0.19 + 2.3) * 0.65
    const hl = Math.sqrt(hx * hx + hy * hy + hz * hz + hw * hw) || 1
    const Hx = hx / hl
    const Hy = hy / hl
    const Hz = hz / hl
    const Hw = hw / hl
    const s = Math.max(cw / GRID_W, ch / GRID_H)
    const ox = (cw - GRID_W * s) * 0.5
    const oy = (ch - GRID_H * s) * 0.5
    const { N, px, py, pz, pw, vx, vy, nx4, ny4, nz4, nw4, bank, z0, w0, tiltX, tiltY } = w.hyper
    const cS = w.clothS
    const cDx = w.clothDrapeX
    const cDy = w.clothDrapeY
    const surfCloth = !!(cS && cDx && cDy && strength > 0.10)

    for (let i = 0; i < N; i++) {
      const gx = px[i]
      const gy = py[i]
      const dz = wrapAngle(pz[i] - (z0 + tiltX * (gx / GRID_W - 0.5)))
      const dw = wrapAngle(pw[i] - (w0 + tiltY * (gy / GRID_H - 0.5)))
      const d2 = dz * dz + dw * dw
      if (d2 > 1.65) continue
      const dot4 = Math.abs(nx4[i] * Hx + ny4[i] * Hy + nz4[i] * Hz + nw4[i] * Hw)
      if (dot4 <= cosCrit4) continue
      const u = (dot4 - cosCrit4) * invSpan4
      const prox = Math.exp(-d2 * 0.95)
      let gxDraw = gx
      let gyDraw = gy
      let crestBoost = 1
      if (surfCloth) {
        let cx0 = gx | 0
        let cy0 = gy | 0
        if (cx0 >= GRID_W) cx0 = 0
        if (cy0 >= GRID_H) cy0 = 0
        const cAt = cy0 * GRID_W + cx0
        gxDraw = gx - 0.45 * cDx[cAt]
        gyDraw = gy - 0.45 * cDy[cAt]
        crestBoost = 0.76 + 0.52 * clamp01(cS[cAt] + 0.35)
      }
      const inten = u * u * (3 - 2 * u) * prox * (0.55 + 0.95 * bank[i]) * Math.min(1.6, strength) * crestBoost
      if (inten < 0.05) continue
      const sx = ox + gxDraw * s
      const sy = oy + gyDraw * s
      if (sx < -28 || sx > cw + 28 || sy < -28 || sy > ch + 28) continue
      const len = (9 + 19 * u + 10 * bank[i]) * (s / 6.6)
      out.push({
        x: sx,
        y: sy,
        gx,
        gy,
        ang: Math.atan2(vy[i], vx[i]),
        len,
        wid: len * 0.40,
        alpha: Math.min(0.94, inten * 0.92),
        sprIdx: Math.min(11, Math.floor(u * 11.99)),
        u
      })
      if (out.length >= 220) break
    }
    return out
  }

  // Zero-body 3D Pelagic Ghost Bait-Ball Bragg glint collector.
  // All 720 3D glass fish and their circling predator have 0 diffuse body:
  // only fish whose rolled flank normal hits |flank . bisector| > cosCrit3 flash.
  function collectGlints3D (w, cw, ch, strength, cosCritOverride) {
    const out = []
    if (!w || !w.bait3d || strength <= 0.02) return out
    const cosCrit3 = cosCritOverride !== undefined ? cosCritOverride : (0.922 - 0.022 * Math.min(1.6, strength))
    if (cosCrit3 >= 1.0) return out
    const invSpan3 = 1 / (1 - cosCrit3)
    const t = w.time || 0
    const fo = 0.68 * Math.max(cw, ch)
    const sim3 = w.bait3d
    const ez = sim3.EYE_Z
    const sunX = 0.25 * fastSin(t * 0.22) + 0.14
    const sunY = 0.22 * fastCos(t * 0.18) + 0.18
    const sunZ = 1.0
    const sunL = Math.hypot(sunX, sunY, sunZ)
    const sx0 = sunX / sunL
    const sy0 = sunY / sunL
    const sz0 = sunZ / sunL
    const pitch = 0.44
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const { N, px, py, pz, vx, vy, vz, bx, by, bz, waveFl, fear } = sim3

    for (let i = 0; i < N; i++) {
      const x = px[i]
      const y = py[i]
      const z = pz[i]
      const dz = z - ez
      const pd = y * cp + dz * sp
      if (pd < 2.0) continue
      const spV = Math.hypot(vx[i], vy[i], vz[i]) || 1
      const ux = vx[i] / spV
      const uy = vy[i] / spV
      const uz = vz[i] / spV
      const fx = uy * bz[i] - uz * by[i]
      const fy = uz * bx[i] - ux * bz[i]
      const fz = ux * by[i] - uy * bx[i]
      const fl = Math.hypot(fx, fy, fz) || 1
      const vl = Math.hypot(x, y, dz) || 1
      const ex = -x / vl
      const ey = -y / vl
      const ezv = -dz / vl
      let hx = ex + sx0
      let hy = ey + sy0
      let hz = ezv + sz0
      const hl = Math.hypot(hx, hy, hz) || 1
      hx /= hl
      hy /= hl
      hz /= hl
      const dot3 = Math.abs((fx * hx + fy * hy + fz * hz) / fl)
      if (dot3 <= cosCrit3) continue

      const sx = cw * 0.5 + fo * x / pd
      const sy = ch * 0.5 - fo * (-y * sp + dz * cp) / pd
      if (sx < -30 || sx > cw + 30 || sy < -30 || sy > ch + 30) continue
      const u = (dot3 - cosCrit3) * invSpan3
      const depthFade = clamp01(1.15 - pd / 28)
      const boost = 0.55 + 0.95 * waveFl[i] + 0.65 * fear[i]
      const inten = u * u * (3 - 2 * u) * depthFade * boost * Math.min(1.6, strength)
      if (inten < 0.05) continue

      const sx2 = cw * 0.5 + fo * (x + ux * 0.5) / pd
      const sy2 = ch * 0.5 - fo * (-(y + uy * 0.5) * sp + (dz + uz * 0.5) * cp) / pd
      const persp = (14.5 / pd) * (cw / 1280)
      const len = (8 + 18 * u + 8 * waveFl[i]) * persp
      out.push({
        x: sx,
        y: sy,
        ang: Math.atan2(sy2 - sy, sx2 - sx),
        len,
        wid: len * 0.36,
        alpha: Math.min(0.84, inten * 0.78),
        sprIdx: Math.min(11, Math.floor(u * 11.99)),
        u
      })
      if (out.length >= 64) break
    }
    return out
  }

  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now())

  // The mode: (canvas, env) to { draw, pointer, probe, world }.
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
    let overRes = 0
    let trip = 0
    let wheelBoost = 0
    let wheelTiltC = 0
    let wheelTiltB = 0
    let lastRises = 0
    let lastGlints4D = 0
    let lastGlints3D = 0
    let cost = 0
    let press = null
    let ow = 0
    let oh = 0
    let events = 0
    let presses = 0
    let strokes = 0
    let picks = 0
    let shed = 0

    function view (w, h) {
      const s = Math.max(w / GRID_W, h / GRID_H)
      return { s, ox: (w - GRID_W * s) / 2, oy: (h - GRID_H * s) / 2 }
    }

    function cell (x, y) {
      const w = canvas.width
      const h = canvas.height
      if (!(w >= 4 && h >= 4)) return null
      const v = view(w, h)
      const gx = (x - v.ox) / v.s
      const gy = (y - v.oy) / v.s
      return [((gx % GRID_W) + GRID_W) % GRID_W, ((gy % GRID_H) + GRID_H) % GRID_H]
    }

    function drawGlintList (ctx, sprites, list, maxShocks) {
      let shocksLeft = maxShocks
      for (let i = 0; i < list.length; i++) {
        const gl = list[i]
        const spr = sprites[gl.sprIdx]
        ctx.save()
        ctx.translate(gl.x, gl.y)
        ctx.rotate(gl.ang)
        ctx.globalAlpha = gl.alpha
        ctx.drawImage(spr, -gl.len, -gl.wid, gl.len * 2, gl.wid * 2)
        ctx.restore()
        if (shocksLeft > 0 && gl.u > 0.56) {
          const gx = gl.gx !== undefined ? gl.gx : (cell(gl.x, gl.y) || [HALF_W, HALF_H])[0]
          const gy = gl.gy !== undefined ? gl.gy : (cell(gl.x, gl.y) || [HALF_W, HALF_H])[1]
          sim.injectShock(gx, gy, gl.u * 0.45, gl.u * TAU + sim.time)
          shocksLeft--
        }
      }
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

        // Sound swells / musical rises fire synchronized 3D & 4D turning waves.
        const rises = synth.rises || 0
        if (rises > lastRises) {
          lastRises = rises
          sim.triggerWave(undefined, undefined, true)
          burst = Math.min(1.0, burst + 0.16)
        }

        for (const e of synth.since(mark)) {
          sim.event(e.kind, e.cls)
          events++
          if (e.kind === 1) burst = Math.min(0.75, burst + 0.05)
          else if (e.kind === 2) burst = Math.min(0.90, burst + 0.12)
          else if (e.kind === 3) {
            burst = Math.min(0.95, burst + 0.18)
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

        // Update cortical excitability + autonomous overdrive reservoir.
        burst *= Math.exp(-span / TRIP_DEFAULTS.BURST_DECAY_S)
        const rawAct = 0.44 * busy + 0.72 * Math.min(1, bass) + 0.62 * Math.min(1, treble) + 0.48 * burst
        const instant = clamp01(rawAct * (1 - idle))
        const immTarget = idle > 0.05 ? 0 : (instant > 0.15 ? clamp01((instant - 0.12) / 0.58) : 0)
        const immTau = immTarget > immersion ? TRIP_DEFAULTS.BUILD_S : (idle > 0.25 ? TRIP_DEFAULTS.IDLE_DECAY_S : TRIP_DEFAULTS.DECAY_S)
        immersion += (immTarget - immersion) * (1 - Math.exp(-span / immTau))

        const overTarget = (idle <= 0.05 && immersion > 0.52 && instant > 0.72) ? 0.85 : 0
        const overTau = overTarget > overRes ? TRIP_DEFAULTS.OVER_BUILD_S : TRIP_DEFAULTS.OVER_DECAY_S
        overRes += (overTarget - overRes) * (1 - Math.exp(-span / overTau))

        if (idle > 0.85 && Math.abs(wheelBoost) > 1e-4) {
          wheelBoost *= Math.exp(-span / TRIP_DEFAULTS.IDLE_DECAY_S)
          if (Math.abs(wheelBoost) < 0.004) wheelBoost = 0
        }

        const baseGoal = (0.30 * instant + 0.78 * immersion + overRes) * (1 - 0.92 * idle)
        const tripGoal = clampTrip(baseGoal + wheelBoost * (1 - 0.85 * idle))
        const tripTau = tripGoal > trip ? TRIP_DEFAULTS.ATTACK_S : (idle > 0.25 ? TRIP_DEFAULTS.IDLE_DECAY_S : TRIP_DEFAULTS.DECAY_S)
        trip += (tripGoal - trip) * (1 - Math.exp(-span / tripTau))
        if (idle > 0.95 && trip < 0.005) trip = 0

        const k = 1 - Math.exp(-span * 3)
        force += (0.6 + 0.8 * bass - force) * k
        gain += (0.7 + 0.6 * treble - gain) * k
        sim.force = force
        sim.gain = gain
        sim.calm = idle
        sim.trip = trip

        // Apply optional 2D wheel tilt + audio spectral bias when active.
        if (Math.abs(wheelTiltC) > 0.01 || Math.abs(wheelTiltB) > 0.01) {
          const autoAxes = resolveAxes(sim, trip)
          sim.tripCortical = clampTrip(autoAxes.tripCortical + wheelTiltC * (1 - 0.85 * idle) + 0.14 * (bass - treble) * smoothstep(0.3, 1.0, trip))
          sim.tripClifford = clampTrip(autoAxes.tripClifford + wheelTiltB * (1 - 0.85 * idle) + 0.16 * (treble - bass) * smoothstep(0.3, 1.0, trip))
        } else {
          sim.tripCortical = null
          sim.tripClifford = null
        }

        const rate = P.STEP_HZ + P.BUSY_HZ * busy
        owed += span * rate
        let n = 0
        while (owed >= 1 && n < STEP_CAP) {
          sim.step(1 / rate)
          owed -= 1
          n++
        }
        if (n === STEP_CAP) owed = 0

        const axes = resolveAxes(sim)
        const st = stages(axes.maxTrip)

        if (buf && lg) {
          const wantHi = w >= 420 && h >= 250 && sim.active === sim.N && cost < 0.72 * BUDGET && axes.maxTrip > 0.12
          ensureBuf(wantHi ? HI_W : GRID_W, wantHi ? HI_H : GRID_H)

          const dim = 1 - 0.22 * sim.calm
          fb.dt = span > 1e-4 ? span : 1 / 30
          paintCortical(sim, pix, bw, bh, dim, undefined, fb)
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

          // Zero-body 4D Hyper-Swarm & 3D Pelagic Ghost Bait-Ball Bragg
          // specular shimmers (100% transparent except at critical angles).
          const overMax = st.overdrive
          const sh4 = smoothstep(0.18, 0.85, axes.maxTrip) * (0.95 + 0.48 * overMax) * (1 - 0.5 * sim.calm)
          const sh3 = smoothstep(0.24, 0.95, axes.maxTrip) * (1.05 + 0.48 * overMax) * (1 - 0.5 * sim.calm)
          const sprites = getBraggSprites(doc)
          if (sprites && (sh4 > 0.02 || sh3 > 0.02)) {
            const g4 = collectGlints4D(sim, w, h, sh4)
            const g3 = collectGlints3D(sim, w, h, sh3)
            lastGlints4D = g4.length
            lastGlints3D = g3.length
            if (g4.length || g3.length) {
              lg.save()
              lg.globalCompositeOperation = 'lighter'
              drawGlintList(lg, sprites, g4, 7)
              drawGlintList(lg, sprites, g3, 7)
              lg.restore()
            }
          } else {
            lastGlints4D = 0
            lastGlints3D = 0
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

          // Restrained jewel-preserving pyramid bloom.
          if (bloom) {
            bloom.apply(lg, layer, w, h, {
              threshold: 2,
              strength: 0.14 + 0.26 * (1 - st.eigengrau) + 0.08 * overMax + 0.06 * Math.min(1, treble),
              wide: 0.56 + 0.14 * st.multiscale + 0.08 * overMax,
              tight: 0.40 + 0.08 * st.fluid
            })
          }

          out.drawImage(layer, 0, 0)
        }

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

      // Hover updates foveal gaze & saccade collapse, wheel/pinch steers 2D
      // Overdrive, drag paints flow and tilts 4D slice, click picks cohort and
      // launches a Bragg wake shockwave.
      pointer (kind, x, y, down, delta) {
        const c = cell(x, y)
        if (!c) return
        if (kind === 'wheel') {
          const step = typeof delta === 'number' && Number.isFinite(delta) ? delta : 1
          wheelBoost = clamp(wheelBoost - step * 0.16, -0.75, 1.45)
          const uX = canvas.width > 0 ? (x / canvas.width - 0.5) : 0
          const uY = canvas.height > 0 ? (0.5 - y / canvas.height) : 0
          wheelTiltC = clamp(wheelTiltC + (-step) * 0.18 * (0.35 + uX), -0.55, 0.55)
          wheelTiltB = clamp(wheelTiltB + (-step) * 0.18 * (0.35 + uY), -0.55, 0.55)
          return
        }
        if (kind === 'move' && !down && !press) {
          sim.setGaze(c[0], c[1])
          return
        }
        if (kind === 'down') {
          presses++
          sim.setGaze(c[0], c[1])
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
            sim.setGaze(c[0], c[1])
            burst = Math.min(0.95, burst + 0.03)
            press.cx = c[0]
            press.cy = c[1]
          }
          return
        }
        if (!press.drag) {
          sim.pick(c[0], c[1])
          sim.triggerWave(c[0], c[1], false)
          sim.injectShock(c[0], c[1], 0.75, sim.time)
          picks++
        }
        press = null
      },

      probe () {
        const axes = resolveAxes(sim)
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
          immersion,
          tripCortical: axes.tripCortical,
          tripClifford: axes.tripClifford,
          tripMorphogen: axes.tripMorphogen,
          overdrive: stages(axes.maxTrip).overdrive,
          wheelBoost,
          glints4D: lastGlints4D,
          glints3D: lastGlints3D,
          shocks: sim.shocks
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
    evalSilkSpecular,
    stages,
    resolveAxes,
    collectGlints4D,
    collectGlints3D,
    DKL_LM,
    DKL_S,
    MAX_TRIP,
    DEFAULTS,
    TRIP_DEFAULTS,
    GRID_W,
    GRID_H,
    CLOTH_W,
    CLOTH_H,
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
})(typeof window !== 'undefined' ? window : globalThis)
