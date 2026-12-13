'use strict'
// Murmuration mode (decision 0015, issue #187): a murmuration of
// starlings over a clearing in a forest, seen from the forest floor at
// the clearing's edge, looking up, the trunks and the canopy framing the
// sky. Falcons dive at it: a peregrine stoops from above, a sparrowhawk
// dashes in low from the trees, a pair of peregrines hunts together.
// The flock answers with a hole around the falcon, a flash expansion
// and a wave of turning that runs across the whole shape.
//
// The birds move by the flocking core (flock.js) in three dimensions,
// each following its nearest seven by rank (Ballerini et al., PNAS 105,
// 2008). Some 600 birds are simulated and each is drawn as ten
// starlings, so the flock is some 6000 specks. Each speck's darkness is
// its wings' area seen from the ground, fogged by distance into the sky
// and backed by a soft smoke-like density layer, with swept gull wings
// on the nearest starlings and sunlit rim glints as the sheet banks.
// The sky holds Oklab-graded dusk light, crepuscular rays, drifting
// underlit clouds, a sun halo or crescent moon and stars, framed by a
// three-rank treeline and rim-lit swaying canopies.

;(function (root) {
  const F = typeof module === 'object' && module.exports ? require('./flock') : root.VizFlock
  const TAU = Math.PI * 2
  const CLASS_HUE = [200, 120, 40, 0, 280, 320]
  // Fallback RGB palette matching CLASS_HUE when color.js is absent.
  const CLASS_FALLBACK = [
    [72, 168, 224],
    [88, 198, 118],
    [228, 174, 72],
    [228, 96, 86],
    [180, 122, 228],
    [228, 112, 184]
  ]
  // The flock: its size at rest and its most, and the starlings drawn
  // for each bird simulated.
  const FLOCK = 600
  const CAP = 680
  const SPECKS = 10
  // Where the flock wheels: over the clearing, 78 m ahead and 46 m up.
  const HOME = { x: 0, y: 78, z: 46 }
  // The flock's rule (flock.js), metres and seconds. A simulated bird
  // stands for ten, so it keeps 1.8 m where a starling keeps about 1.
  // Starlings fly at about 10 m/s, and a falcon in sight drives them to
  // 17. The sight of a falcon at 12 m and fear passed on at 0.3 open a
  // hole about it without alarming the whole flock, which the wave of
  // turning reaches instead.
  const RULE = {
    neighbours: { by: 'rank', k: 7, r: 12 },
    sep: 1.8,
    bunch: 0.4,
    cruise: 10,
    flight: 17,
    minSpeed: 8,
    accel: 18,
    accelFlight: 45,
    alignW: 0.6,
    cohW: 0.35,
    alignFear: 2,
    cohFear: 1,
    sight: 12,
    flee: 2.5,
    fountain: 0.7,
    fearDecay: 1,
    fearSpread: 4,
    fearPass: 0.3,
    follow: 0,
    wander: 0.15,
    driftW: 0,
    gather: 0.4,
    gatherR: 24,
    level: 0.6,
    bounds: { x: HOME.x, y: HOME.y, z: HOME.z, r: 45, w: 0.6 },
    substep: 1 / 20,
    relist: 3
  }
  // The falcons: speed at rest, in the dive and in the chase within
  // the flock, the steering limit at rest and in the dive, the reach of
  // the talons, the share of the flock's sight at which a diving falcon
  // is seen, the wingspan, metres, and the passes it makes.
  const KIND = {
    peregrine: { cruise: 14, speed: 38, chase: 21, accel: 25, accelDive: 70, reach: 0.8, seen: 1.6, span: 1.0, passes: 3 },
    hawk: { cruise: 15, speed: 17, chase: 17, accel: 30, accelDive: 30, reach: 0.8, seen: 1.2, span: 0.65, passes: 2 }
  }
  const ATTACKS = ['peregrine', 'hawk', 'pair']
  // A wave of turning: its front's speed, m/s. The flock turns home by
  // one when its centre strays past TURN metres from home across the
  // ground, and holds its height by a gentle steer of every bird alike.
  const WAVE = 20
  const TURN = 12
  // The camera: the eye's height, the gaze's elevation, radians.
  const EYE = 1.7
  const ELEV = 36 * Math.PI / 180
  const CE = Math.cos(ELEV)
  const SE = Math.sin(ELEV)
  // A starling's wingspan, metres.
  const WING = 0.38
  // The sky through the day, by the local hour: [hour, zenith, horizon,
  // glow]. The night is held at a deep twilight, so the birds still
  // show against it.
  const SKY = [
    [0, [24, 32, 64], [48, 56, 94], 0],
    [5, [30, 40, 82], [106, 90, 122], 0.18],
    [7, [76, 114, 168], [238, 180, 136], 0.65],
    [10, [58, 114, 188], [168, 204, 230], 0.12],
    [15, [54, 110, 186], [178, 210, 232], 0.12],
    [17.5, [70, 98, 162], [242, 192, 134], 0.52],
    [19, [52, 66, 128], [240, 134, 86], 0.85],
    [20.5, [36, 46, 96], [174, 102, 112], 0.52],
    [22, [27, 37, 76], [72, 74, 114], 0.1],
    [24, [24, 32, 64], [48, 56, 94], 0]
  ]
  const DUSK = [[20, 26, 54], [90, 58, 76]]

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  const rgb = c => `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`
  const rgba = (c, a) => `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a})`
  // The glow's colour, the darkening of the sky's corners by the
  // vignette, and the even steps of the sky's ramp.
  const GLOW = [255, 198, 136]
  const VIG = 0.14
  const RAMP = 32

  // A colour a share t of the way from p to q: mixed in Oklab where
  // color.js is loaded, in RGB where it is not.
  function lerpC (p, q, t) {
    const V = typeof window !== 'undefined' && window.VizColor
    return V ? V.oklabLerp(p, q, t) : mix(p, q, t)
  }

  function classRgb (cls) {
    const V = typeof window !== 'undefined' && window.VizColor
    if (V && V.rgbOf) return V.rgbOf(cls)
    return CLASS_FALLBACK[cls] || CLASS_FALLBACK[0]
  }

  // The sky's stops, zenith to horizon: the zenith, a mix of the two at
  // 0.62, the horizon.
  const stops = s => [[0, s.zen], [0.62, lerpC(s.zen, s.hor, 0.52)], [1, s.hor]]

  // The sky's ramp: RAMP + 1 even steps from zenith to horizon, each
  // mixed in Oklab between its stops, as RGB triples.
  function skyRamp (s) {
    const st = stops(s)
    const out = new Float32Array(3 * (RAMP + 1))
    for (let i = 0; i <= RAMP; i++) {
      const t = i / RAMP
      const k = t < st[1][0] ? 0 : 1
      const [t0, c0] = st[k]
      const [t1, c1] = st[k + 1]
      out.set(lerpC(c0, c1, (t - t0) / (t1 - t0)), 3 * i)
    }
    return out
  }

  // The sky drawn straight into g by gradients, with no dither or
  // vignette: where no canvas or no ImageData is to be had.
  function skyDirect (g, s, w, h) {
    const gr = g.createLinearGradient(0, 0, 0, h)
    for (const [t, c] of stops(s)) gr.addColorStop(t, rgb(c))
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    if (s.glow > 0.02) {
      const gx = s.morning ? w * 1.05 : -w * 0.05
      const gl = g.createRadialGradient(gx, h, 0, gx, h, 0.9 * Math.max(w, h))
      gl.addColorStop(0, rgba(GLOW, 0.55 * s.glow))
      gl.addColorStop(1, rgba(GLOW, 0))
      g.fillStyle = gl
      g.fillRect(0, 0, w, h)
    }
  }

  // The dither's scale for a value c, per unit of a hash byte's
  // difference: held down within a level of black and white, so the
  // clamp does not shift the mean.
  const tri = c => Math.max(0, Math.min(1, c, 255 - c)) / 255

  // The sky painted pixel by pixel into g: the ramp, the glow from the
  // low corner the sun is near, a slight vignette, and a triangular
  // dither of two LSB from a hash of the pixel, so a repaint of the same
  // sky gives the same bytes. False where g gives no ImageData.
  function skyPixels (g, s, w, h) {
    const img = g.createImageData(w, h)
    if (!img || !img.data) return false
    const d = img.data
    const ramp = skyRamp(s)
    const ga = s.glow > 0.02 ? 0.55 * s.glow : 0
    const gx = s.morning ? w * 1.05 : -w * 0.05
    const iR = 1 / (0.9 * Math.max(w, h))
    const hx = w / 2
    const hy = h / 2
    const iD = VIG / (hx * hx + hy * hy)
    for (let y = 0; y < h; y++) {
      const u = (y + 0.5) / h * RAMP
      const i = Math.min(RAMP - 1, Math.floor(u))
      const f = u - i
      const j = 3 * i
      const r0 = ramp[j] + (ramp[j + 3] - ramp[j]) * f
      const g0 = ramp[j + 1] + (ramp[j + 4] - ramp[j + 1]) * f
      const b0 = ramp[j + 2] + (ramp[j + 5] - ramp[j + 2]) * f
      const dy = h - y
      const vy = (y - hy) * (y - hy)
      for (let x = 0; x < w; x++) {
        let r = r0
        let gg = g0
        let b = b0
        if (ga > 0) {
          const a = ga * Math.max(0, 1 - Math.sqrt((x - gx) * (x - gx) + dy * dy) * iR)
          r += (GLOW[0] - r) * a
          gg += (GLOW[1] - gg) * a
          b += (GLOW[2] - b) * a
        }
        const v = 1 - ((x - hx) * (x - hx) + vy) * iD
        let q = Math.imul(x, 73856093) ^ Math.imul(y, 19349663)
        q = Math.imul(q ^ (q >>> 15), 0x85ebca6b)
        q ^= q >>> 13
        const p = Math.imul(q ^ (q >>> 16), 0x27d4eb2d)
        const o = 4 * (y * w + x)
        r *= v
        gg *= v
        b *= v
        d[o] = r + tri(r) * ((q & 255) - ((q >>> 8) & 255))
        d[o + 1] = gg + tri(gg) * (((q >>> 16) & 255) - (q >>> 24))
        d[o + 2] = b + tri(b) * ((p & 255) - ((p >>> 8) & 255))
        d[o + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
    return true
  }

  // The sky's colours at hour h, the session's idle level darkening it.
  function skyAt (h, idle) {
    const hn = ((h % 24) + 24) % 24
    let k = 0
    while (k < SKY.length - 2 && SKY[k + 1][0] <= hn) k++
    const [h0, z0, o0, g0] = SKY[k]
    const [h1, z1, o1, g1] = SKY[k + 1]
    const t = clamp((hn - h0) / (h1 - h0), 0, 1)
    const d = 0.45 * idle
    let darkHour = 0
    if (hn <= 4.8 || hn >= 21.6) darkHour = 1
    else if (hn < 6.5) darkHour = 1 - (hn - 4.8) / 1.7
    else if (hn > 19.3) darkHour = (hn - 19.3) / 2.3
    const night = clamp(darkHour + 0.45 * idle * (1 - darkHour), 0, 1)
    return {
      zen: mix(mix(z0, z1, t), DUSK[0], d),
      hor: mix(mix(o0, o1, t), DUSK[1], d),
      glow: (g0 + (g1 - g0) * t) * (1 - 0.5 * idle),
      night,
      morning: hn < 12
    }
  }

  // A small hash of an integer to [0, 1).
  const hash = id => (Math.imul(id ^ 0x5bd1e995, 0x27d4eb2d) >>> 0) / 4294967296

  // Each speck's place about its bird, in the bird's frame: along its
  // heading, to its side and up, a share of sep. A triangular distribution
  // wider than half sep lets neighbouring birds' clouds interleave into
  // one continuous stream of starlings rather than separate ten-bird tufts.
  const OFFS = new Float32Array(1021 * 3)
  for (let k = 0; k < 1021; k++) {
    OFFS[3 * k] = (hash(6 * k + 1) + hash(6 * k + 2) - 1) * 1.15
    OFFS[3 * k + 1] = (hash(6 * k + 3) + hash(6 * k + 4) - 1) * 1.15
    OFFS[3 * k + 2] = (hash(6 * k + 5) + hash(6 * k + 6) - 1) * 0.42
  }

  // The simulation of the sky: the flock, its waves of turning, the
  // attacks, catch feathers and the clock, with no canvas, so the tests
  // run it too.
  function world (rnd) {
    const flock = new F.Flock({ dim: 3, cap: CAP, params: Object.assign({}, RULE, { bounds: Object.assign({}, RULE.bounds) }), rnd })
    // Each bird's velocity a substep ago and its lift, the way its body
    // faces, smoothed: up at rest, tilted into a turn.
    const prev = new Float32Array(3 * CAP)
    const lift = new Float32Array(3 * CAP)
    const remove = flock.remove.bind(flock)
    flock.remove = i => {
      const j = flock.n - 1
      for (let c = 0; c < 3; c++) {
        prev[3 * i + c] = prev[3 * j + c]
        lift[3 * i + c] = lift[3 * j + c]
      }
      remove(i)
    }
    let clock = 0
    // Attacks, waves, marks, feathers from a catch, the lure on the
    // pointer, counts for the probe.
    const attacks = []
    const waves = []
    const marks = []
    const carried = []
    const feathers = []
    let lure = null
    let held = null
    let started = 0
    let kills = 0
    let rippled = 0
    let turned = 0
    let next = 12
    let refill = 0
    let home = 0
    let nextFigure = 5.5
    let figureKind = 0
    let figureSign = 1

    for (let i = 0; i < FLOCK; i++) {
      const a = rnd() * TAU
      const r = 30 * Math.sqrt(rnd())
      flock.add(HOME.x + r * Math.cos(a), HOME.y + r * Math.sin(a), HOME.z + (rnd() - 0.5) * 6, 10, 0, 0)
      lift[3 * i + 2] = 1
    }
    flock.step(8)
    for (let i = 0; i < 3 * flock.n; i++) prev[i] = flock.vel[i]

    const centre = () => flock.centre()

    // The flock's mean heading, a unit vector.
    function heading () {
      let x = 0
      let y = 0
      let z = 0
      const V = flock.vel
      for (let i = 0; i < flock.n; i++) {
        const s = Math.hypot(V[3 * i], V[3 * i + 1], V[3 * i + 2]) || 1
        x += V[3 * i] / s
        y += V[3 * i + 1] / s
        z += V[3 * i + 2] / s
      }
      const l = Math.hypot(x, y, z) || 1
      return [x / l, y / l, z / l]
    }

    // A wave of turning from (x, y, z): birds the front passes turn about
    // axis, by sign, each for band seconds, out to reach metres. The
    // front reaches each bird when it has run as far as the bird stood
    // from its start, so every bird turns for as long, and as far,
    // wherever it flies meanwhile. hue/cls: the tool class's colour for
    // atmospheric feather tinting, or null.
    function wave (o, axis, sign, band, w, reach, origin, hue, cls = null) {
      if (waves.length >= 3) waves.shift()
      const l = Math.hypot(axis[0], axis[1], axis[2]) || 1
      const from = new Map()
      const P = flock.pos
      for (let i = 0; i < flock.n; i++) {
        const d = Math.hypot(P[3 * i] - o[0], P[3 * i + 1] - o[1], P[3 * i + 2] - o[2])
        if (d <= reach) from.set(flock.id[i], d)
      }
      const tint = hue !== null ? classRgb(cls !== null ? cls : 0) : null
      waves.push({ o, axis: axis.map(v => v / l), sign, band, w, reach, t0: clock, from, rgb: tint })
      if (hue !== null && origin >= 0) {
        marks.push({ id: flock.id[origin], t: clock, hue, rgb: tint })
        if (marks.length > 12) marks.shift()
      }
    }

    // A bird at random, or -1.
    const any = () => flock.n ? Math.floor(rnd() * flock.n) : -1
    const at = i => [flock.pos[3 * i], flock.pos[3 * i + 1], flock.pos[3 * i + 2]]
    // The farthest any bird is from o.
    function extent (o) {
      let m = 0
      const P = flock.pos
      for (let i = 0; i < flock.n; i++) m = Math.max(m, Math.hypot(P[3 * i] - o[0], P[3 * i + 1] - o[1], P[3 * i + 2] - o[2]))
      return m
    }
    // An axis near the vertical, tilted a little at random, so a turn
    // rolls and pitches the flock as it wheels.
    const tilt = s => [(rnd() - 0.5) * s, (rnd() - 0.5) * s, 1]

    // The extreme bird along direction (dx, dy).
    function edgeBird (dx, dy) {
      let best = -1
      let s = -Infinity
      const P = flock.pos
      for (let i = 0; i < flock.n; i++) {
        const v = P[3 * i] * dx + P[3 * i + 1] * dy
        if (v > s) [best, s] = [i, v]
      }
      return best
    }

    // The whole flock turns, from bird i, by about a quarter turn, or a
    // half turn when wide.
    function turn (i, hue, wide, cls = null) {
      if (i < 0) return
      const o = at(i)
      turned++
      wave(o, tilt(0.8), rnd() < 0.5 ? -1 : 1, wide ? 1.7 : 0.8, 1.6, extent(o), i, hue, cls)
    }

    // A falcon of kind k at (x, y, z) in attack a.
    function falcon (k, x, y, z, a, o) {
      const K = KIND[k]
      const q = flock.hunter(Object.assign({ x, y, z, speed: K.cruise, accel: K.accel, reach: K.reach, seen: 1, kind: k, attack: a, phase: 'wait', t0: clock, passes: 0, best: Infinity, waved: false, wait: 2 + 3 * rnd(), ring: rnd() * TAU, trail: [] }, o))
      a.members.push(q)
      return q
    }

    function phase (q, p) {
      const K = KIND[q.kind]
      q.phase = p
      q.t0 = clock
      if (p !== 'dive' && q.trail) q.trail.length = 0
      if (p === 'dive') {
        q.speed = K.speed
        q.accel = K.accelDive
        q.seen = K.seen
        q.goal = null
        q.best = Infinity
        q.waved = false
      } else if (p === 'climb') {
        q.target = -1
        q.speed = 20
        q.accel = K.accel
        q.seen = 1
        q.passes++
        const s = Math.hypot(q.vx, q.vy) || 1
        q.goal = { x: q.x + q.vx / s * 40, y: q.y + q.vy / s * 40, z: centre().z + 50 }
      } else if (p === 'wait') {
        q.target = -1
        q.speed = K.cruise
        q.accel = K.accel
        q.seen = 1
        q.wait = 1.5 + 2 * rnd()
      } else if (p === 'leave') {
        q.target = -1
        q.speed = 22
        q.accel = K.accel
        q.seen = 1
        const a = Math.atan2(q.y - HOME.y, q.x - HOME.x)
        q.goal = { x: HOME.x + Math.cos(a) * 600, y: HOME.y + Math.sin(a) * 600, z: q.z + 60 }
      }
    }

    // An attack of kind k: a peregrine circling high above the flock, a
    // sparrowhawk low from the trees across the clearing, or a pair of
    // peregrines. at: a bird a falcon stoops on at once, from above it.
    function attack (k, atIdx) {
      if (!flock.n || flock.predators.length - (lure ? 1 : 0) > 8) return null
      const on = attacks.filter(a => a.members.some(hunting))
      if (on.length >= 2) for (const q of on[0].members) if (hunting(q)) phase(q, 'leave')
      const c = centre()
      const a = { kind: k, members: [], t0: clock }
      attacks.push(a)
      started++
      const r = rnd() * TAU
      if (atIdx !== undefined) {
        const P = flock.pos
        const q = falcon('peregrine', P[3 * atIdx] + 20 * Math.cos(r), P[3 * atIdx + 1] + 20 * Math.sin(r), P[3 * atIdx + 2] + 60, a)
        phase(q, 'dive')
        q.target = atIdx
      } else if (k === 'hawk') {
        const x = (rnd() - 0.5) * 120
        const q = falcon('hawk', x, HOME.y + 90, 18, a)
        flock.pick(q, 'straggler')
        phase(q, 'dive')
      } else {
        const n = k === 'pair' ? 2 : 1
        for (let j = 0; j < n; j++) falcon('peregrine', c.x + 70 * Math.cos(r + j * 2), c.y + 70 * Math.sin(r + j * 2), c.z + 75 + 10 * j, a, { wait: 2.5 + 2.5 * rnd() + 1.2 * j })
      }
      next = clock + 24 + 22 * rnd()
      return a
    }

    const hunting = q => q.phase !== 'leave' && q.phase !== 'carry'

    // One more falcon for the newest attack still on, of its kind, or a
    // lone peregrine's attack when none is.
    function join () {
      const a = [...attacks].reverse().find(a => a.members.some(hunting))
      if (!a) return attack('peregrine')
      const c = centre()
      const r = rnd() * TAU
      if (a.kind === 'hawk') {
        const q = falcon('hawk', (rnd() - 0.5) * 120, HOME.y + 90, 18, a)
        flock.pick(q, 'straggler')
        phase(q, 'dive')
      } else falcon('peregrine', c.x + 70 * Math.cos(r), c.y + 70 * Math.sin(r), c.z + 80, a)
      return a
    }

    // Every falcon still circling stoops now.
    function stoop () {
      for (const a of attacks) {
        a.members.filter(q => q.phase === 'wait' || q.phase === 'climb').forEach((q, j) => {
          flock.pick(q, j % 2 ? 'middle' : 'edge')
          phase(q, 'dive')
        })
      }
    }

    // The session's events (decision 0015's table).
    function react (e) {
      if (!flock.n) return
      if (e.kind === 3) attack(ATTACKS[started % 3])
      else if (e.kind === 2) turn(any(), CLASS_HUE[e.cls] ?? 200, false, e.cls)
      else if (e.kind === 4) stoop()
      else if (e.kind === 5) join()
      else if (e.kind === 6) {
        // The flock turns about, from its leading edge.
        const h = heading()
        const best = edgeBird(h[0], h[1])
        turn(best, null, true)
      } else {
        // A ripple: a short turn among a bird's neighbours.
        const i = any()
        rippled++
        wave(at(i), tilt(1.2), rnd() < 0.5 ? -1 : 1, 0.45, 1.2, 14, i, null)
      }
    }

    // Natural murmuration figures between boundary turns: rolling 3D
    // ribbon folds and alternating S-curves initiated from the leading
    // edge so the wave sweeps smoothly backward without splitting the flock.
    function figure (L) {
      if (clock < nextFigure || clock < home || L.idle >= 0.45 || waves.length > 0 || !flock.n) return
      const c = centre()
      if (Math.hypot(c.x - HOME.x, c.y - HOME.y) > TURN) return
      const hd = heading()
      const i = edgeBird(hd[0], hd[1])
      if (i < 0) return
      const o = at(i)
      const kind = figureKind++ % 3
      figureSign = -figureSign
      turned++
      if (kind === 0) {
        // Rolling ribbon fold: tilted axis banks the whole sheet.
        wave(o, tilt(0.65), figureSign, 0.72, 1.35, extent(o), i, null)
      } else if (kind === 1) {
        // Alternating figure-eight S-turn across the clearing.
        wave(o, tilt(0.35), figureSign, 0.85, 1.4, extent(o), i, null)
      } else {
        // Gentle oblique wave lifting and twisting the ribbon.
        const hl = Math.hypot(hd[0], hd[1]) || 1
        const ax = [-hd[1] / hl * 0.28, hd[0] / hl * 0.28, 1]
        wave(o, ax, figureSign, 0.65, 1.25, extent(o), i, null)
      }
      nextFigure = clock + 8.5 + 4.5 * rnd()
    }

    // The attacks' plans, each substep.
    function plan (h, L) {
      const c = centre()
      const P = flock.pos
      for (const q of [...flock.predators]) {
        if (q === lure) continue
        const K = KIND[q.kind]
        const age = clock - q.t0
        if (q.phase === 'wait') {
          // Circling high over the flock, then the stoop.
          q.ring += h * 0.35
          q.goal = { x: c.x + 60 * Math.cos(q.ring), y: c.y + 60 * Math.sin(q.ring), z: c.z + 70 }
          if (age > q.wait) {
            const a = q.attack.members
            flock.pick(q, a.length > 1 && a.indexOf(q) % 2 ? 'middle' : 'edge')
            phase(q, 'dive')
          }
        } else if (q.phase === 'dive') {
          if (q.target < 0) flock.pick(q, q.kind === 'hawk' ? 'straggler' : 'edge')
          const i = q.target
          const d = i >= 0 ? Math.hypot(P[3 * i] - q.x, P[3 * i + 1] - q.y, P[3 * i + 2] - q.z) : Infinity
          // Near, the flock turns away from it, a wave from its target.
          if (!q.waved && d < 22 && i >= 0) {
            q.waved = true
            const hd = heading()
            const side = hd[0] * (q.y - c.y) - hd[1] * (q.x - c.x)
            const o = at(i)
            turned++
            wave(o, tilt(0.6), side > 0 ? -1 : 1, 0.9, 1.8, extent(o), i, null)
          }
          // At the flock it slows to chase through it, the hole open
          // about it.
          if (d < 25) q.speed = K.chase
          q.best = Math.min(q.best, d)
          // Past its target or too long at it: up again for another pass.
          if (d > q.best + 4 || age > (q.kind === 'hawk' ? 7 : 5)) {
            if (q.passes + 1 >= K.passes) {
              q.passes++
              phase(q, 'leave')
            } else if (q.kind === 'hawk') {
              q.passes++
              flock.pick(q, 'straggler')
              phase(q, 'dive')
            } else phase(q, 'climb')
          }
        } else if (q.phase === 'climb') {
          if (q.z > c.z + 35 || age > 8) phase(q, 'wait')
        } else if (q.phase === 'leave' || q.phase === 'carry') {
          if (Math.hypot(q.x - HOME.x, q.y - HOME.y) > 320) drop(q)
        }
        // The session idle, the falcons leave.
        if (L.idle > 0.6 && hunting(q)) phase(q, 'leave')
      }
      for (let k = attacks.length - 1; k >= 0; k--) if (!attacks[k].members.length) attacks.splice(k, 1)
    }

    function drop (q) {
      flock.predators.splice(flock.predators.indexOf(q), 1)
      const m = q.attack.members
      m.splice(m.indexOf(q), 1)
      const k = carried.indexOf(q)
      if (k >= 0) carried.splice(k, 1)
    }

    // The waves' turns, and the hold on the flock's height, as each
    // bird's push in the core.
    function steer () {
      const V = flock.vel
      const U = flock.push
      U.fill(0, 0, 3 * flock.n)
      const rise = clamp((flock.p.bounds.z - centre().z) / 20, -1, 1) * 0.5
      for (let i = 0; i < flock.n; i++) U[3 * i + 2] = rise
      for (let k = waves.length - 1; k >= 0; k--) {
        const w = waves[k]
        const R = WAVE * (clock - w.t0)
        // Coloured waves linger briefly after turning so the tint fades smoothly.
        const tail = w.rgb ? 0.6 : 0
        if (R - WAVE * (w.band + tail) > w.reach) {
          waves.splice(k, 1)
          continue
        }
        const [ax, ay, az] = w.axis
        for (let i = 0; i < flock.n; i++) {
          const j = 3 * i
          const d = w.from.get(flock.id[i])
          if (d === undefined || d > R || d < R - WAVE * w.band) continue
          const s = Math.hypot(V[j], V[j + 1], V[j + 2]) || 1
          const ux = V[j] / s
          const uy = V[j + 1] / s
          const uz = V[j + 2] / s
          // axis x heading: the heading's turn about the axis.
          const tx = ay * uz - az * uy
          const ty = az * ux - ax * uz
          const tz = ax * uy - ay * ux
          const tl = Math.hypot(tx, ty, tz)
          if (tl < 0.1) continue
          const m = w.sign * w.w / tl
          U[j] += tx * m
          U[j + 1] += ty * m
          U[j + 2] += tz * m
        }
      }
    }

    // Far from home and flying away, the flock turns back: a wave of
    // turning from its leading edge, toward home.
    function homeward () {
      if (clock < home) return
      const c = centre()
      const ox = c.x - HOME.x
      const oy = c.y - HOME.y
      const od = Math.hypot(ox, oy)
      if (od < TURN) return
      const hd = heading()
      if ((hd[0] * ox + hd[1] * oy) / od < 0.2) return
      const best = edgeBird(hd[0], hd[1])
      if (best < 0) return
      const o = at(best)
      turned++
      wave(o, tilt(0.3), hd[0] * oy - hd[1] * ox > 0 ? -1 : 1, 1.3, 1.8, extent(o), best, null)
      home = clock + 4
    }

    // The world's clock advanced by h.
    function advance (h, L) {
      plan(h, L)
      // At idle the flock settles lower toward the roost; while active it
      // breathes gently up and down over the clearing.
      const active = Math.max(0, 1 - 2 * L.idle)
      flock.p.bounds.z = HOME.z - 18 * L.idle + active * 4.5 * Math.sin(clock * 0.14)
      homeward()
      figure(L)
      steer()
      for (const k of flock.step(h)) {
        kills++
        const q = k.q
        q.phase = 'carry'
        q.t0 = clock
        q.target = -1
        q.speed = 16
        if (q.trail) q.trail.length = 0
        const a = Math.atan2(q.y - HOME.y, q.x - HOME.x)
        q.goal = { x: HOME.x + Math.cos(a) * 600, y: HOME.y + Math.sin(a) * 600, z: q.z - 30 }
        carried.push(q)
        for (let f = 0; f < 4; f++) {
          feathers.push({
            x: k.x + (rnd() - 0.5) * 1.2,
            y: k.y + (rnd() - 0.5) * 1.2,
            z: k.z + (rnd() - 0.5) * 1.2,
            vx: (rnd() - 0.5) * 1.8,
            vy: (rnd() - 0.5) * 1.8,
            vz: -0.7 - 0.5 * rnd(),
            t0: clock,
            ph: rnd() * TAU
          })
          if (feathers.length > 20) feathers.shift()
        }
      }
      // Record short stoop trails behind diving falcons.
      for (const q of flock.predators) {
        if (q.phase === 'dive' && q.trail) {
          q.trail.push([q.x, q.y, q.z])
          if (q.trail.length > 6) q.trail.shift()
        }
      }
      // Advance drifting catch feathers.
      for (let k = feathers.length - 1; k >= 0; k--) {
        const ft = feathers[k]
        const age = clock - ft.t0
        if (age > 4.5) {
          feathers.splice(k, 1)
          continue
        }
        ft.x += (ft.vx + 0.6 * Math.sin(clock * 2.5 + ft.ph)) * h
        ft.y += ft.vy * h
        ft.z += ft.vz * h
      }
      // The lure stays where the pointer holds it, and its velocity, which
      // the birds read, falls away over some 0.2 s as the pointer rests.
      if (lure) {
        const e = Math.min(1, h / 0.2)
        lure.x = held[0]
        lure.y = held[1]
        lure.z = held[2]
        lure.vx -= lure.vx * e
        lure.vy -= lure.vy * e
        lure.vz -= lure.vz * e
      }
      // Each bird's lift: up, tilted by its acceleration across its
      // heading, smoothed over 0.15 s.
      const V = flock.vel
      const Lf = lift
      const e = Math.min(1, h / 0.15)
      for (let i = 0; i < flock.n; i++) {
        const j = 3 * i
        const s = Math.hypot(V[j], V[j + 1], V[j + 2]) || 1
        const ux = V[j] / s
        const uy = V[j + 1] / s
        const uz = V[j + 2] / s
        let ax = (V[j] - prev[j]) / h
        let ay = (V[j + 1] - prev[j + 1]) / h
        let az = (V[j + 2] - prev[j + 2]) / h + 9.8
        const al = ax * ux + ay * uy + az * uz
        ax -= al * ux
        ay -= al * uy
        az -= al * uz
        const l = Math.hypot(ax, ay, az) || 1
        Lf[j] += (ax / l - Lf[j]) * e
        Lf[j + 1] += (ay / l - Lf[j + 1]) * e
        Lf[j + 2] += (az / l - Lf[j + 2]) * e
        prev[j] = V[j]
        prev[j + 1] = V[j + 1]
        prev[j + 2] = V[j + 2]
      }
      // Starlings fly in from the trees to a thinned flock while no
      // falcon dives.
      if (flock.n < FLOCK && clock > refill && !flock.predators.some(q => q.phase === 'dive')) {
        const c = centre()
        const x = (rnd() - 0.5) * 140
        const k = 3 + Math.floor(rnd() * 4)
        for (let j = 0; j < k && flock.n < FLOCK; j++) {
          const i = flock.add(x + 2 * j, HOME.y + 85 + 2 * rnd(), 20 + 2 * rnd(), (c.x - x) * 0.08, -6, 5)
          if (i < 0) break
          prev[3 * i] = flock.vel[3 * i]
          prev[3 * i + 1] = flock.vel[3 * i + 1]
          prev[3 * i + 2] = flock.vel[3 * i + 2]
          lift[3 * i] = 0
          lift[3 * i + 1] = 0
          lift[3 * i + 2] = 1
        }
        refill = clock + 2 + 2 * rnd()
      }
      // An attack now and then of its own, while the session works.
      if (clock > next && L.idle < 0.3) attack(ATTACKS[started % 3])
      clock += h
    }

    // The lure on the pointer: a hawk's shape the birds shy from, held
    // at (x, y, z) and moving at (vx, vy, vz) as the pointer moves, until
    // released.
    function hold (x, y, z, vx, vy, vz) {
      if (!lure) lure = flock.hunter({ speed: 0, accel: 0, reach: 0, seen: 1.3, kind: 'hawk', phase: 'lure' })
      held = [x, y, z]
      Object.assign(lure, { x, y, z, vx, vy, vz })
    }

    function release () {
      if (!lure) return
      flock.predators.splice(flock.predators.indexOf(lure), 1)
      lure = null
      held = null
    }

    return {
      flock,
      lift,
      marks,
      waves,
      feathers,
      react,
      advance,
      attack,
      centre,
      hold,
      release,
      get clock () { return clock },
      get lure () { return lure },
      // The flock simulated, the falcons, the attacks begun, the kills
      // and the waves of turning.
      count () {
        return { birds: flock.n, falcons: flock.predators.length - (lure ? 1 : 0), attacks: started, kills, waves: turned, ripples: rippled, clock }
      }
    }
  }

  function create (canvas, env) {
    const out = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d')
    const layer = document.createElement('canvas')
    const g = layer.getContext('2d', { willReadFrequently: true })
    const dens = document.createElement('canvas')
    const dg = dens.getContext('2d', { willReadFrequently: true })
    const seed = (Math.random() * 4294967296) >>> 0
    const rnd = F.rng(seed)
    const W = world(rnd)
    const flock = W.flock
    const lift = W.lift
    const marks = W.marks
    const centre = W.centre

    // Deterministic stars for twilight and night skies, weighted toward
    // the zenith so they stay clear of the horizon glow.
    const starRnd = F.rng(seed ^ 0x517cc1b7)
    const STAR_TINTS = [[240, 244, 255], [255, 246, 224], [216, 232, 255], [255, 232, 206]]
    const stars = Array.from({ length: 56 }, () => ({
      u: 0.08 + 0.84 * starRnd(),
      v: Math.pow(starRnd(), 1.35) * 0.62,
      r: 0.55 + 1.05 * Math.pow(starRnd(), 2.2),
      tint: STAR_TINTS[Math.floor(starRnd() * STAR_TINTS.length)],
      ph: starRnd() * TAU
    }))
    const brightStars = stars.filter(st => st.r > 0.95).slice(0, 14)

    // Subtle atmospheric dusk motes drifting near the clearing edges.
    const moteRnd = F.rng(seed ^ 0x2c1b3c6d)
    const motes = Array.from({ length: 16 }, () => ({
      u: moteRnd(),
      v: 0.25 + 0.72 * moteRnd(),
      r: 0.8 + 1.2 * moteRnd(),
      ph: moteRnd() * TAU,
      sp: 0.3 + 0.6 * moteRnd()
    }))

    // Cached small radial glow sprites keyed by RGB string, for the soft
    // origin wisp of a tool-call wave.
    const glowSprites = new Map()
    function glowSprite (c) {
      const key = `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`
      if (glowSprites.has(key)) return glowSprites.get(key)
      const sc = document.createElement('canvas')
      sc.width = sc.height = 48
      const sg = sc.getContext('2d', { willReadFrequently: true })
      const gr = sg.createRadialGradient(24, 24, 0, 24, 24, 24)
      gr.addColorStop(0, rgba(c, 0.75))
      gr.addColorStop(0.4, rgba(c, 0.22))
      gr.addColorStop(1, rgba(c, 0))
      sg.fillStyle = gr
      sg.fillRect(0, 0, 48, 48)
      glowSprites.set(key, sc)
      return sc
    }

    // Soft elliptical puff canvas for painting cached clouds.
    function makePuff (c) {
      const pc = document.createElement('canvas')
      pc.width = 64
      pc.height = 32
      const pg = pc.getContext('2d', { willReadFrequently: true })
      pg.save()
      pg.scale(1, 0.5)
      const gr = pg.createRadialGradient(32, 32, 0, 32, 32, 32)
      gr.addColorStop(0, rgba(c, 1))
      gr.addColorStop(0.55, rgba(c, 0.45))
      gr.addColorStop(1, rgba(c, 0))
      pg.fillStyle = gr
      pg.fillRect(0, 0, 64, 64)
      pg.restore()
      return pc
    }

    // The forest: each pane size and lighting band's layers, painted once.
    let forest = null
    let forestKey = { w: 0, h: 0, glow: -1, night: -1, morning: null }
    let cw = 0
    let ch = 0
    let dw = 0
    let dh = 0
    let fo = 1
    let calm = 0
    let wind = 0
    const mark = {}
    let press = null
    // The sky and drifting high cloud caches.
    const cache = {
      c: typeof document !== 'undefined' ? document.createElement('canvas') : null,
      cloud: typeof document !== 'undefined' ? document.createElement('canvas') : null,
      w: 0,
      h: 0,
      cwCloud: 0,
      chCloud: 0,
      zen: null,
      hor: null,
      glow: -1,
      night: -1,
      morning: null
    }
    const moved = (p, q) => !q || p.some((v, k) => Math.abs(v - q[k]) >= 1)

    // Paint crepuscular rays, low sun halo, crescent moon and static stars
    // into the cached sky canvas.
    function paintSkyDetails (cg, s, w, h) {
      const m = Math.min(w, h)
      const gx = s.morning ? w * 1.04 : -w * 0.04
      // Soft crepuscular shafts fanning upward from the horizon glow.
      if (s.glow > 0.14) {
        const R = 0.85 * Math.max(w, h)
        const dir = s.morning ? -1 : 1
        const shafts = [
          [0.24, 0.12, 0.055],
          [0.44, 0.15, 0.068],
          [0.68, 0.14, 0.052],
          [0.92, 0.13, 0.040],
          [1.14, 0.11, 0.030]
        ]
        for (const [ang, spread, baseA] of shafts) {
          const a0 = dir > 0 ? -ang - spread * 0.5 : Math.PI + ang - spread * 0.5
          const a1 = a0 + spread
          const mid = 0.5 * (a0 + a1)
          const gr = cg.createLinearGradient(gx, h, gx + Math.cos(mid) * R, h + Math.sin(mid) * R)
          gr.addColorStop(0, rgba(GLOW, baseA * s.glow))
          gr.addColorStop(0.55, rgba(GLOW, baseA * 0.35 * s.glow))
          gr.addColorStop(1, rgba(GLOW, 0))
          cg.fillStyle = gr
          cg.beginPath()
          cg.moveTo(gx, h)
          cg.lineTo(gx + Math.cos(a0) * R, h + Math.sin(a0) * R)
          cg.lineTo(gx + Math.cos(a1) * R, h + Math.sin(a1) * R)
          cg.closePath()
          cg.fill()
        }
      }
      // Warm low solar halo peeking above the distant treeline.
      if (s.glow > 0.22) {
        const sx = s.morning ? w * 0.90 : w * 0.10
        const sy = h * 0.89
        const sr = 0.38 * m
        const gr = cg.createRadialGradient(sx, sy, 0, sx, sy, sr)
        gr.addColorStop(0, rgba([255, 232, 186], 0.42 * s.glow))
        gr.addColorStop(0.35, rgba(GLOW, 0.20 * s.glow))
        gr.addColorStop(1, rgba(GLOW, 0))
        cg.fillStyle = gr
        cg.fillRect(0, 0, w, h)
      }
      // First stars in the upper clearing sky at dusk and night.
      if (s.night > 0.10) {
        for (const st of stars) {
          const fade = clamp(1 - st.v / 0.66, 0, 1)
          const a = s.night * fade * (0.28 + 0.52 * Math.min(1, st.r / 1.4))
          if (a < 0.03) continue
          cg.fillStyle = rgba(st.tint, a)
          cg.beginPath()
          cg.arc(st.u * w, st.v * h, st.r * Math.max(0.85, m / 540), 0, TAU)
          cg.fill()
        }
      }
      // Delicate crescent moon high in the open clearing sky, carved on
      // an offscreen buffer with destination-out so the dark limb is clean.
      if (s.night > 0.18) {
        const vis = clamp((s.night - 0.18) / 0.55, 0, 1)
        const mx = s.morning ? w * 0.43 : w * 0.57
        const my = h * 0.16
        const mr = Math.max(5.5, m * 0.021)
        const halo = cg.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4.4)
        halo.addColorStop(0, rgba([214, 228, 250], 0.18 * vis))
        halo.addColorStop(0.5, rgba([188, 206, 240], 0.05 * vis))
        halo.addColorStop(1, rgba([188, 206, 240], 0))
        cg.fillStyle = halo
        cg.fillRect(mx - mr * 4.5, my - mr * 4.5, mr * 9, mr * 9)
        const sz = Math.max(16, Math.ceil(mr * 3))
        const mc = document.createElement('canvas')
        mc.width = mc.height = sz
        const mg = mc.getContext('2d', { willReadFrequently: true })
        const cx = sz * 0.5
        mg.fillStyle = rgba([240, 246, 255], 0.90 * vis)
        mg.beginPath()
        mg.arc(cx, cx, mr, 0, TAU)
        mg.fill()
        mg.globalCompositeOperation = 'destination-out'
        const off = s.morning ? -0.44 : 0.44
        mg.fillStyle = 'rgba(0, 0, 0, 1)'
        mg.beginPath()
        mg.arc(cx + off * mr, cx - 0.18 * mr, mr * 0.92, 0, TAU)
        mg.fill()
        cg.drawImage(mc, mx - cx, my - cx)
      }
    }

    // Paint organic, broken high cirrus and lenticular cloud wisps into
    // cache.cloud with wide sky gaps and gentle natural slant.
    function paintClouds (s, w, h) {
      const C = cache.cloud
      if (!C) return
      const cwCloud = Math.max(16, Math.ceil(w * 1.5))
      const chCloud = Math.max(16, Math.ceil(h * 0.65))
      C.width = cwCloud
      C.height = chCloud
      cache.cwCloud = cwCloud
      cache.chCloud = chCloud
      const cg = C.getContext('2d', { willReadFrequently: true })
      cg.clearRect(0, 0, cwCloud, chCloud)
      const cr = F.rng(seed ^ 0x7f4a7c15)
      const shadeCol = lerpC(s.zen, [46, 40, 72], 0.36)
      const litCol = s.glow > 0.18
        ? lerpC(s.hor, GLOW, 0.55)
        : lerpC(s.hor, [238, 244, 250], 0.45 * (1 - s.night))
      const shadePuff = makePuff(shadeCol)
      const litPuff = makePuff(litCol)
      const litAlpha = (0.09 + 0.24 * s.glow) * (1 - 0.62 * s.night)
      const shadeAlpha = 0.10 + 0.10 * (1 - s.night)
      const stamp = (img, x, y, rw, rh, a) => {
        if (a <= 0.008) return
        cg.globalAlpha = a
        const drawAt = ox => cg.drawImage(img, ox - rw * 0.5, y - rh * 0.5, rw, rh)
        drawAt(x)
        if (x - rw * 0.5 < 0) drawAt(x + cwCloud)
        if (x + rw * 0.5 > cwCloud) drawAt(x - cwCloud)
      }
      // Scattered lenticular and cirrus clusters at varied heights and gentle tilt.
      const clusters = 9
      for (let t = 0; t < clusters; t++) {
        const cx = ((t + 0.15 + 0.7 * cr()) / clusters) * cwCloud
        const cy = (0.14 + 0.64 * cr()) * chCloud
        const span = (0.12 + 0.16 * cr()) * cwCloud
        const thick = (0.035 + 0.042 * cr()) * chCloud
        const tiltY = (cr() - 0.5) * thick * 1.4
        const puffs = 5 + Math.floor(cr() * 4)
        for (let p = 0; p < puffs; p++) {
          const f = (p / (puffs - 1)) - 0.5
          const bell = Math.max(0.15, 1 - 2.2 * f * f)
          const px = cx + f * span + (cr() - 0.5) * span * 0.14
          const py = cy + f * tiltY + (cr() - 0.5) * thick * 0.7
          const rw = span * (0.24 + 0.26 * bell) * (0.85 + 0.3 * cr())
          const rh = thick * (0.55 + 0.8 * bell) * (0.8 + 0.4 * cr())
          stamp(shadePuff, px, py - rh * 0.12, rw, rh, shadeAlpha * (0.4 + 0.6 * bell))
          const glowShift = (s.morning ? 0.07 : -0.07) * rw
          stamp(litPuff, px + glowShift, py + rh * 0.20, rw * 0.82, rh * 0.56, litAlpha * (0.35 + 0.65 * bell))
        }
      }
      cg.globalAlpha = 1
    }

    // The sky into g: the cached canvas blitted, painted again first when
    // a stop or the glow or night depth has moved or the pane has resized.
    function drawSky (s, w, h) {
      const C = cache.c
      if (!C) return skyDirect(g, s, w, h)
      const glow = s.glow > 0.02 ? 0.55 * 255 * s.glow : 0
      if (cache.w !== w || cache.h !== h || moved(s.zen, cache.zen) || moved(s.hor, cache.hor) || Math.abs(glow - cache.glow) >= 1 || Math.abs(s.night - cache.night) >= 0.03 || s.morning !== cache.morning) {
        C.width = w
        C.height = h
        const cg = C.getContext('2d', { willReadFrequently: true })
        if (!skyPixels(cg, s, w, h)) skyDirect(cg, s, w, h)
        paintSkyDetails(cg, s, w, h)
        paintClouds(s, w, h)
        Object.assign(cache, { w, h, zen: s.zen.slice(), hor: s.hor.slice(), glow, night: s.night, morning: s.morning })
      }
      g.drawImage(C, 0, 0)
      // Gently twinkle the brightest stars at dusk and night.
      if (s.night > 0.12) {
        const m = Math.min(w, h)
        const scale = Math.max(0.85, m / 540)
        for (const st of brightStars) {
          const fade = clamp(1 - st.v / 0.66, 0, 1)
          const pulse = 0.5 + 0.5 * Math.sin(wind * 1.15 + st.ph)
          const a = s.night * fade * 0.55 * pulse
          if (a < 0.04) continue
          const sx = st.u * w
          const sy = st.v * h
          const r = st.r * scale * (1.1 + 0.45 * pulse)
          g.fillStyle = rgba(st.tint, a)
          g.beginPath()
          g.arc(sx, sy, r, 0, TAU)
          g.fill()
        }
      }
      // Seamless drifting high cloud layer.
      if (cache.cloud && cache.cwCloud > 0) {
        const cwCloud = cache.cwCloud
        const ox = ((wind * 2.4) % cwCloud + cwCloud) % cwCloud
        g.drawImage(cache.cloud, -ox, 0)
        if (cwCloud - ox < w) g.drawImage(cache.cloud, cwCloud - ox, 0)
      }
    }

    // Zero-allocation scalar camera projection for the hot speck loop,
    // plus tuple wrapper for low-frequency callers.
    let PX = 0
    let PY = 0
    let PD = 0
    function proj (x, y, z) {
      const dz = z - EYE
      const d = y * CE + dz * SE
      PD = d
      if (d < 0.3) return false
      const up = -y * SE + dz * CE
      PX = cw * 0.5 + fo * x / d
      PY = ch * 0.5 - fo * up / d
      return true
    }
    function project (x, y, z) {
      return proj(x, y, z) ? [PX, PY, PD] : [0, 0, PD]
    }
    // Reused flat arrays for zero per-frame bucket GC churn.
    const smoke = [[], [], []]
    const far = [[], [], []]
    const mid = [[], [], []]
    const near = [[], [], []]
    const glints = []
    // Screen to the world: the point at distance d along the ray.
    function ray (sx, sy, d) {
      const rx = (sx - cw / 2) / fo
      const ry = (ch / 2 - sy) / fo
      // forward (0, CE, SE), right (1, 0, 0), up (0, -SE, CE)
      const x = rx
      const y = CE - ry * SE
      const z = SE + ry * CE
      const l = Math.hypot(x, y, z)
      return [x / l * d, y / l * d, EYE + z / l * d]
    }

    // The forest about the clearing, painted for the pane's size and sky
    // lighting band: a three-rank atmospheric treeline, rim-lit trunks
    // and two canopy sway layers per side.
    function paintForest (sky) {
      const fr = F.rng(seed ^ 0x9e3779b9)
      const mk = () => {
        const c = document.createElement('canvas')
        c.width = cw
        c.height = ch
        return c
      }
      const still = mk()
      const sg = still.getContext('2d', { willReadFrequently: true })
      const sunSide = sky.morning ? 1 : -1
      const treeDark = rgb(lerpC([10, 15, 12], sky.zen, 0.06))
      const treeMid = rgb(lerpC([18, 26, 21], sky.hor, 0.16 + 0.14 * sky.glow))
      const rimTone = rgb(lerpC([30, 38, 32], sky.hor, 0.32 + 0.38 * sky.glow))

      // Three treeline ranks across the clearing, farthest most hazed
      // into the horizon sky, mixing conifer spires and rounded crowns.
      const ranks = [
        { d0: 155, col: lerpC([36, 48, 54], sky.hor, 0.56), hLo: 14, hHi: 24, step: 2.0 },
        { d0: 110, col: lerpC([24, 34, 32], sky.hor, 0.30), hLo: 13, hHi: 23, step: 1.8 },
        { d0: 78, col: lerpC([14, 21, 18], sky.hor, 0.09), hLo: 12, hHi: 22, step: 1.6 }
      ]
      for (const rk of ranks) {
        sg.fillStyle = rgb(rk.col)
        // Continuous undulating undergrowth silhouette so no blocky sky slits show.
        const [, yb] = project(0, rk.d0 + 8, rk.hLo * 0.72)
        sg.beginPath()
        sg.moveTo(-4, ch + 4)
        for (let sx = -4; sx <= cw + 24; sx += Math.max(12, cw / 40)) {
          const wave = Math.sin(sx * 0.018 + rk.d0) * (ch * 0.012) + Math.cos(sx * 0.043 + rk.d0 * 0.3) * (ch * 0.008)
          sg.lineTo(sx, yb + wave)
        }
        sg.lineTo(cw + 4, ch + 4)
        sg.closePath()
        sg.fill()
        for (let a = -82; a <= 82; a += rk.step + rk.step * fr()) {
          const az = a * Math.PI / 180
          const D = rk.d0 + 26 * fr()
          const x = Math.sin(az) * D
          const y = Math.cos(az) * D
          const top = rk.hLo + (rk.hHi - rk.hLo) * fr()
          const [bx, , bd] = project(x, y, 0)
          if (bd <= 0.3) continue
          const r = (2.4 + 2.4 * fr()) * fo / bd
          if (bx < -3 * r || bx > cw + 3 * r) continue
          const [, ty] = project(x, y, top - 6)
          const [, pyTop] = project(x, y, top + 1.5)
          if (fr() < 0.42) {
            // Tapered conifer spire down into the treeline ridge.
            sg.beginPath()
            sg.moveTo(bx, pyTop)
            sg.lineTo(bx + r * 0.95, Math.max(ty + r * 0.6, yb + 4))
            sg.lineTo(bx - r * 0.95, Math.max(ty + r * 0.6, yb + 4))
            sg.closePath()
            sg.fill()
            for (let t = 0; t < 3; t++) {
              const fy = pyTop + (ty - pyTop) * (0.35 + 0.25 * t)
              const fw = r * (0.55 + 0.35 * t)
              sg.beginPath()
              sg.moveTo(bx, fy - r * 0.35)
              sg.lineTo(bx + fw, fy + r * 0.35)
              sg.lineTo(bx - fw, fy + r * 0.35)
              sg.closePath()
              sg.fill()
            }
          } else {
            // Deciduous crown cluster with a tapered lower bough silhouette.
            sg.beginPath()
            sg.moveTo(bx - r * 0.28, ch + 2)
            sg.lineTo(bx - r * 0.55, ty)
            sg.lineTo(bx + r * 0.55, ty)
            sg.lineTo(bx + r * 0.28, ch + 2)
            sg.closePath()
            sg.fill()
            sg.beginPath()
            for (let k = 0; k < 12; k++) {
              const [cx, cy] = project(x + (fr() - 0.5) * 5, y + (fr() - 0.5) * 5, top - 1 - 5 * fr())
              const rr = r * (0.28 + 0.34 * fr())
              sg.moveTo(cx + rr, cy)
              sg.arc(cx, cy, rr, 0, TAU)
            }
            sg.fill()
          }
        }
      }

      // Subtle atmospheric mist hugging the far clearing floor.
      const [, yMistTop] = project(0, 120, 14)
      const [, yMistBot] = project(0, 75, 4)
      const mist = sg.createLinearGradient(0, yMistTop, 0, Math.max(yMistTop + 8, yMistBot))
      mist.addColorStop(0, rgba(sky.hor, 0))
      mist.addColorStop(0.6, rgba(sky.hor, 0.14 + 0.10 * sky.glow))
      mist.addColorStop(1, rgba(sky.hor, 0))
      sg.fillStyle = mist
      sg.fillRect(0, yMistTop, cw, Math.max(8, yMistBot - yMistTop))

      const sides = []
      const cropLayer = (lc, box, side, amp, ph) => {
        const x0 = Math.max(0, Math.floor(box[0]) - 2)
        const y0 = Math.max(0, Math.floor(box[1]) - 2)
        const x1 = Math.min(cw, Math.ceil(box[2]) + 2)
        const y1 = Math.min(ch, Math.ceil(box[3]) + 2)
        if (x1 <= x0 || y1 <= y0) return
        const crop = document.createElement('canvas')
        crop.width = x1 - x0
        crop.height = y1 - y0
        crop.getContext('2d', { willReadFrequently: true }).drawImage(lc, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0)
        sides.push({ c: crop, x: x0, y: y0, side, amp, ph })
      }

      for (const side of [-1, 1]) {
        const innerC = mk()
        const innerG = innerC.getContext('2d', { willReadFrequently: true })
        const outerC = mk()
        const outerG = outerC.getContext('2d', { willReadFrequently: true })
        const boxIn = [cw, ch, 0, 0]
        const boxOut = [cw, ch, 0, 0]
        const grow = (box, x, y, r) => {
          box[0] = Math.min(box[0], x - r)
          box[1] = Math.min(box[1], y - r)
          box[2] = Math.max(box[2], x + r)
          box[3] = Math.max(box[3], y + r)
        }
        // Two trees at the clearing's edge on each side, 10 to 30 m away.
        for (let t = 0; t < 2; t++) {
          const u = -0.24 + 0.2 * t + 0.05 * fr()
          const sx = side < 0 ? u * cw : (1 - u) * cw
          const [x, y] = ray(sx, ch, 9 + 5 * t + 6 * fr())
          const r = 0.25 + 0.2 * fr()
          const top = 22 + 6 * fr()
          const p = [project(x - r, y, 0), project(x + r, y, 0), project(x + r * 0.45, y, top - 2), project(x - r * 0.45, y, top - 2)]
          if (p.some(v => v[2] <= 0.3)) continue
          sg.fillStyle = treeDark
          sg.beginPath()
          sg.moveTo(p[0][0], p[0][1])
          for (const v of p.slice(1)) sg.lineTo(v[0], v[1])
          sg.closePath()
          sg.fill()
          // Rim highlight on the sunward edge of the trunk.
          if (sky.glow > 0.08 || sky.night < 0.7) {
            const rimIdx = sunSide > 0 ? [1, 2] : [0, 3]
            sg.strokeStyle = rimTone
            sg.lineWidth = Math.max(1.2, 0.045 * fo / Math.max(4, p[rimIdx[0]][2]))
            sg.beginPath()
            sg.moveTo(p[rimIdx[0]][0], p[rimIdx[0]][1])
            sg.lineTo(p[rimIdx[1]][0], p[rimIdx[1]][1])
            sg.stroke()
          }
          // Curved, gently bowed primary boughs with forks and mid-bough foliage.
          for (let b = 0; b < 10; b++) {
            const z0 = top * (0.55 + 0.35 * fr())
            const reach = 1.2 + 3.8 * fr()
            const cx = x - side * reach
            const cy = y + (fr() - 0.4) * 5
            const cz = z0 + 1.2 + 2.6 * fr()
            const [ax, ay, ad] = project(x, y, z0)
            const [ex, ey, ed] = project(cx, cy, cz)
            if (ad <= 0.3 || ed <= 0.3) continue
            const lg = b % 2 === 0 ? innerG : outerG
            const box = b % 2 === 0 ? boxIn : boxOut
            const bw = Math.max(1.2, 0.11 * fo / ed)
            const bendX = 0.5 * (ax + ex)
            const bendY = 0.5 * (ay + ey) + (0.06 + 0.08 * fr()) * Math.hypot(ex - ax, ey - ay)
            lg.strokeStyle = treeDark
            lg.lineCap = 'round'
            lg.lineWidth = bw
            lg.beginPath()
            lg.moveTo(ax, ay)
            lg.quadraticCurveTo(bendX, bendY, ex, ey)
            lg.stroke()
            if (sky.glow > 0.12) {
              lg.strokeStyle = rimTone
              lg.lineWidth = Math.max(0.7, bw * 0.38)
              lg.beginPath()
              lg.moveTo(ax + sunSide * 0.7, ay - 0.5)
              lg.quadraticCurveTo(bendX + sunSide * 0.7, bendY - 0.5, ex + sunSide * 0.7, ey - 0.5)
              lg.stroke()
            }
            grow(box, ax, ay, 3)
            grow(box, bendX, bendY, 3)
            // Secondary curved fork twig for botanical delicacy.
            const mx = 0.52 * (x + cx)
            const my = 0.52 * (y + cy)
            const mz = 0.52 * (z0 + cz)
            const fx = mx - side * (0.7 + 1.4 * fr())
            const fy = my + (fr() - 0.5) * 2
            const fz = mz + 0.7 + 1.3 * fr()
            const [smx, smy, smd] = project(mx, my, mz)
            const [sfx, sfy, sfd] = project(fx, fy, fz)
            if (smd > 0.3 && sfd > 0.3) {
              const fbX = 0.5 * (smx + sfx)
              const fbY = 0.5 * (smy + sfy) - 0.05 * Math.hypot(sfx - smx, sfy - smy)
              lg.strokeStyle = treeDark
              lg.lineWidth = Math.max(0.8, bw * 0.52)
              lg.beginPath()
              lg.moveTo(smx, smy)
              lg.quadraticCurveTo(fbX, fbY, sfx, sfy)
              lg.stroke()
              grow(box, sfx, sfy, 2)
            }
            // Foliage at both mid-bough fork and crown tip so leaves anchor naturally.
            clump(lg, mx, my, mz + 0.3, 0.85 + 0.85 * fr(), fr, (px, py, lr) => grow(box, px, py, lr), treeDark, treeMid, rimTone, sunSide, sky.glow)
            clump(lg, cx, cy, cz, 1.2 + 1.45 * fr(), fr, (px, py, lr) => grow(box, px, py, lr), treeDark, treeMid, rimTone, sunSide, sky.glow)
          }
        }
        // Boughs of the trees overhead, split across inner and outer sway.
        for (let k = 0; k < 6; k++) {
          const sx = side < 0 ? fr() * fr() * 0.26 * cw : cw - fr() * fr() * 0.26 * cw
          const sy = fr() * fr() * 0.18 * ch
          const [x, y, z] = ray(sx, sy, 9 + 8 * fr())
          const lg = k < 3 ? innerG : outerG
          const box = k < 3 ? boxIn : boxOut
          clump(lg, x, y, z, 1.35 + 1.5 * fr(), fr, (px, py, lr) => grow(box, px, py, lr), treeDark, treeMid, rimTone, sunSide, sky.glow)
        }
        const ph = fr() * TAU
        cropLayer(innerC, boxIn, side, 0.0018, ph)
        cropLayer(outerC, boxOut, side, 0.0033, ph + 1.4)
      }
      return { still, sides }
    }

    // A clump of botanical leaf sprigs about (x, y, z) of radius r: dark
    // inner shadow core with lighter sky-filtered outer sprigs and a
    // delicate rim highlight on the side facing the horizon glow.
    function clump (lg, x, y, z, r, fr, grow, darkCol, midCol, rimCol, sunSide, glowAmt) {
      const [, , d] = project(x, y, z)
      if (d <= 0.5) return
      const corePts = []
      const outerPts = []
      const rimPts = []
      for (let k = 0; k < 120; k++) {
        const u = fr() * TAU
        const v = Math.acos(2 * fr() - 1)
        const rf = Math.pow(fr(), 0.62)
        const s = r * rf
        const ox = s * Math.sin(v) * Math.cos(u)
        const oy = s * Math.sin(v) * Math.sin(u)
        const oz = s * Math.cos(v) * 0.58
        const [px, py, pd] = project(x + ox, y + oy, z + oz)
        if (pd <= 0.3) continue
        const lr = Math.max(0.7, (0.065 + 0.075 * fr()) * fo / pd)
        const ang = fr() * Math.PI
        grow(px, py, lr)
        if (rf > 0.72 && ox * sunSide > 0 && glowAmt > 0.15 && fr() < 0.45) rimPts.push(px, py, lr * 0.9, ang)
        else if (rf > 0.62) outerPts.push(px, py, lr, ang)
        else corePts.push(px, py, lr, ang)
      }
      const fillLeaves = (col, pts) => {
        if (!pts.length) return
        lg.fillStyle = col
        lg.beginPath()
        for (let i = 0; i < pts.length; i += 4) {
          const px = pts[i]
          const py = pts[i + 1]
          const lr = pts[i + 2]
          const ang = pts[i + 3]
          lg.moveTo(px + lr, py)
          lg.ellipse(px, py, lr, lr * 0.48, ang, 0, TAU)
        }
        lg.fill()
      }
      fillLeaves(midCol, outerPts)
      fillLeaves(darkCol, corePts)
      fillLeaves(rimCol, rimPts)
    }

    function draw (synth, dt) {
      const w = canvas.width
      const h = canvas.height
      if (w < 4 || h < 4) return
      if (w !== cw || h !== ch) {
        cw = w
        ch = h
        dw = Math.max(4, Math.ceil(w / 3))
        dh = Math.max(4, Math.ceil(h / 3))
        fo = 0.6 * Math.max(w, h)
        layer.width = w
        layer.height = h
        dens.width = dw
        dens.height = dh
        forest = null
      }
      for (const e of synth.since(mark)) W.react(e)
      const L = synth.level
      // The clock: a little faster while busy, slowed nearly to a stop
      // as the session idles.
      const speed = (0.8 + 0.2 * Math.min(1, L.bass) + 0.2 * L.busy) * (1 - 0.8 * L.idle)
      let left = Math.min(0.25, speed * dt)
      while (left > 1e-9) {
        const hh = Math.min(RULE.substep, left)
        W.advance(hh, L)
        left -= hh
      }
      calm = L.idle
      wind += dt * (0.6 + 1.6 * Math.min(1, L.treble))

      // The sky by the local hour, darker as the session idles.
      const hour = env && typeof env.hour === 'function'
        ? env.hour()
        : (() => { const now = new Date(); return now.getHours() + now.getMinutes() / 60 })()
      const sky = skyAt(hour, calm)
      if (!forest || forestKey.w !== w || forestKey.h !== h || Math.abs(sky.glow - forestKey.glow) >= 0.12 || Math.abs(sky.night - forestKey.night) >= 0.15 || sky.morning !== forestKey.morning) {
        forest = paintForest(sky)
        forestKey = { w, h, glow: sky.glow, night: sky.night, morning: sky.morning }
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
      drawSky(sky, w, h)

      // The starlings: projected once into a 1/3-scale smoky density layer,
      // three atmospheric depth tiers (far hazed, mid plum-charcoal, near
      // crisp swept gull wings), golden-hour sunlit glints and active
      // tool-call shimmer waves.
      const P = flock.pos
      const V = flock.vel
      const Lf = lift
      const c0 = centre()
      const dc = c0.y * CE + (c0.z - EYE) * SE
      const dr = Math.max(12, c0.r)
      const invSpan = 1 / (2 * dr)
      const pc = WING * fo / Math.max(1, Math.hypot(c0.x, c0.y, c0.z - EYE))
      const dots = pc < 1.5
      const midSky = lerpC(sky.zen, sky.hor, 0.58)
      const sunSx = sky.morning ? 1 : -1
      const sunDirX = sunSx * 0.84
      const sunDirY = 0.42
      const sunDirZ = 0.34
      // Keep subtle moonlight/twilight silver sheen active even at night
      const wantGlint = sky.glow > 0.14 || sky.night > 0.2

      // Active coloured tool-call waves to tint passing starlings.
      const activeTint = []
      for (const wv of W.waves) {
        if (!wv.rgb) continue
        const R = WAVE * (W.clock - wv.t0)
        activeTint.push({ wv, R, minD: R - WAVE * (wv.band + 0.55), span: WAVE * (wv.band + 0.55), pts: [] })
      }

      for (let b = 0; b < 3; b++) {
        smoke[b].length = 0
        far[b].length = 0
        mid[b].length = 0
        near[b].length = 0
      }
      glints.length = 0
      const flap = W.clock * TAU * 11
      const sxDens = dw / w
      const syDens = dh / h

      for (let i = 0; i < flock.n; i++) {
        const j = 3 * i
        const px0 = P[j]
        const py0 = P[j + 1]
        const pz0 = P[j + 2]
        const s = Math.hypot(V[j], V[j + 1], V[j + 2]) || 1
        const ux = V[j] / s
        const uy = V[j + 1] / s
        const uz = V[j + 2] / s
        const sl = Math.hypot(uy, ux) || 1
        const qx = uy / sl
        const qy = -ux / sl
        const ex = -px0
        const ey = -py0
        const ez = EYE - pz0
        const el = Math.hypot(ex, ey, ez) || 1
        const face = Math.abs(Lf[j] * ex + Lf[j + 1] * ey + Lf[j + 2] * ez) / el
        const sunDot = wantGlint ? Math.abs(Lf[j] * sunDirX + Lf[j + 1] * sunDirY + Lf[j + 2] * sunDirZ) : 0
        const bx = uy * Lf[j + 2] - uz * Lf[j + 1]
        const by = uz * Lf[j] - ux * Lf[j + 2]
        const bz = ux * Lf[j + 1] - uy * Lf[j]
        if (!proj(px0, py0, pz0)) continue
        const x0 = PX
        const y0 = PY
        proj(px0 + bx, py0 + by, pz0 + bz)
        const wl = Math.hypot(PX - x0, PY - y0) || 1
        const wx = (PX - x0) / wl
        const wy = (PY - y0) / wl
        proj(px0 + ux, py0 + uy, pz0 + uz)
        const hl = Math.hypot(PX - x0, PY - y0) || 1
        const hx = (PX - x0) / hl
        const hy = (PY - y0) / hl
        const id = flock.id[i]
        // One coarse smoky density dab per simulated bird (10x fewer rect ops).
        smoke[i % 3].push(x0 * sxDens, y0 * syDens)

        let hitWave = null
        for (let tw = 0; tw < activeTint.length; tw++) {
          const entry = activeTint[tw]
          const dW = entry.wv.from.get(id)
          if (dW !== undefined && dW <= entry.R && dW >= entry.minD) {
            hitWave = entry
            break
          }
        }

        for (let k = 0; k < SPECKS; k++) {
          const sid = id * SPECKS + k
          const o = 3 * (sid % 1021)
          const a = OFFS[o] * RULE.sep
          const b = OFFS[o + 1] * RULE.sep
          const c = OFFS[o + 2] * RULE.sep
          if (!proj(px0 + a * ux + b * qx, py0 + a * uy + b * qy, pz0 + a * uz + c)) continue
          const x = PX
          const y = PY
          const d = PD
          if (x < -4 || x > w + 4 || y < -4 || y > h + 4) continue
          const pix = WING * fo / d
          const flapPhase = Math.sin(flap + 7 * hash(sid))
          const vis = (0.3 + 0.7 * face) * (0.8 + 0.2 * flapPhase)
          const al = dots ? Math.min(1, vis * pix * 0.9) : 0.15 + 0.85 * vis
          const half = dots ? 0 : pix * (0.14 + 0.46 * vis)
          const ab = al + (hash(Math.imul(sid, 0x9e3779b1) ^ 0x68e31da4) - 0.5) * 0.18
          const zNorm = (d - (dc - dr)) * invSpan + (hash(Math.imul(sid, 0x85ebca6b) ^ 0x27d4eb2d) - 0.5) * 0.24
          const fb = ab < 0.42 ? 0 : ab < 0.72 ? 1 : 2
          if (!dots && (zNorm < 0.26 || pix > 1.35 * pc)) {
            const sw = (0.28 + 0.18 * flapPhase) * half
            const mx = x + hx * sw * 0.45
            const my = y + hy * sw * 0.45
            const lx = x - wx * half - hx * sw
            const ly = y - wy * half - hy * sw
            const rx = x + wx * half - hx * sw
            const ry = y + wy * half - hy * sw
            near[fb].push(lx, ly, mx, my, rx, ry)
          } else if (zNorm > 0.64) {
            far[fb].push(x - wx * half, y - wy * half, x + wx * half, y + wy * half)
          } else {
            mid[fb].push(x - wx * half, y - wy * half, x + wx * half, y + wy * half)
          }
          if (wantGlint && sunDot > 0.50 && vis > 0.54 && zNorm < 0.68 && (k & 1) === 0) {
            const gxOff = sunSx * 0.6
            const gyOff = 0.4
            glints.push(x - wx * half + gxOff, y - wy * half + gyOff, x + wx * half + gxOff, y + wy * half + gyOff)
          }
          if (hitWave) {
            hitWave.pts.push(x - wx * half, y - wy * half, x + wx * half, y + wy * half)
          }
        }
      }

      // 1. Smoky optical-density underlay so overlapping folds mass like ink.
      dg.clearRect(0, 0, dw, dh)
      dg.fillStyle = rgb(lerpC([18, 14, 24], midSky, 0.24))
      dg.globalAlpha = 0.24
      const dab = Math.max(2.6, 1.35 * pc)
      const hDab = dab * 0.5
      for (let p = 0; p < 3; p++) {
        const l = smoke[p]
        if (!l.length) continue
        dg.beginPath()
        for (let m = 0; m < l.length; m += 2) dg.rect(l[m] - hDab, l[m + 1] - hDab, dab, dab)
        dg.fill()
      }
      dg.globalAlpha = 1
      g.save()
      g.imageSmoothingEnabled = true
      g.globalAlpha = 0.72
      g.drawImage(dens, 0, 0, w, h)
      g.restore()

      // Helper to stroke or fill a 3-bucket tier.
      const drawTier = (buckets, col, width, alphas) => {
        g.fillStyle = g.strokeStyle = col
        g.lineCap = 'butt'
        g.lineWidth = width
        for (let k = 0; k < 3; k++) {
          const l = buckets[k]
          if (!l.length) continue
          g.globalAlpha = alphas[k]
          g.beginPath()
          if (dots) {
            for (let m = 0; m < l.length; m += 4) g.rect(l[m] - 0.6, l[m + 1] - 0.6, 1.2, 1.2)
            g.fill()
          } else {
            for (let m = 0; m < l.length; m += 4) {
              g.moveTo(l[m], l[m + 1])
              g.lineTo(l[m + 2], l[m + 3])
            }
            g.stroke()
          }
        }
      }

      // 2. Far tier: mixed strongly toward horizon/mid sky for depth fog.
      drawTier(far, rgb(lerpC([24, 20, 32], midSky, 0.48)), Math.max(0.85, 0.56 * pc), [0.36, 0.58, 0.80])
      // 3. Mid tier: deep twilight plum-charcoal.
      drawTier(mid, rgb(lerpC([16, 13, 22], midSky, 0.18)), Math.max(1.0, 0.74 * pc), [0.46, 0.72, 0.94])

      // 4. Near tier: crisp dark silhouette, swept gull wings.
      g.strokeStyle = 'rgb(13, 10, 16)'
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.lineWidth = Math.max(1.35, 1.02 * pc)
      const NEAR_AL = [0.56, 0.82, 1]
      for (let k = 0; k < 3; k++) {
        const l = near[k]
        if (!l.length) continue
        g.globalAlpha = NEAR_AL[k]
        g.beginPath()
        for (let m = 0; m < l.length; m += 6) {
          g.moveTo(l[m], l[m + 1])
          g.lineTo(l[m + 2], l[m + 3])
          g.lineTo(l[m + 4], l[m + 5])
        }
        g.stroke()
      }

      // 5. Golden-hour / moonlit silver wing glints on banking birds.
      if (glints.length) {
        const glintCol = sky.glow > 0.14 ? lerpC(sky.hor, GLOW, 0.65) : [188, 206, 240]
        g.strokeStyle = rgb(glintCol)
        g.lineCap = 'butt'
        g.lineWidth = Math.max(0.85, 0.55 * pc)
        g.globalAlpha = sky.glow > 0.14 ? 0.40 * sky.glow : 0.24 * sky.night
        g.beginPath()
        for (let m = 0; m < glints.length; m += 4) {
          g.moveTo(glints[m], glints[m + 1])
          g.lineTo(glints[m + 2], glints[m + 3])
        }
        g.stroke()
      }

      // 6. Iridescent tool-call wave shimmer blended deeply into the dark
      // starling plumage rather than opaque pastel highlights.
      for (const entry of activeTint) {
        if (!entry.pts.length) continue
        const tintCol = lerpC([22, 18, 28], entry.wv.rgb, 0.58)
        g.strokeStyle = rgb(tintCol)
        g.lineCap = 'round'
        g.lineWidth = Math.max(0.95, 0.72 * pc)
        g.globalAlpha = 0.38
        g.beginPath()
        for (let m = 0; m < entry.pts.length; m += 4) {
          g.moveTo(entry.pts[m], entry.pts[m + 1])
          g.lineTo(entry.pts[m + 2], entry.pts[m + 3])
        }
        g.stroke()
      }
      g.lineCap = 'butt'
      g.globalAlpha = 1

      // Soft local atmospheric glow wisp at the origin bird of a fresh
      // tool-call wave, replacing the old neon ring glyph.
      for (let k = marks.length - 1; k >= 0; k--) {
        const mk = marks[k]
        const age = W.clock - mk.t
        if (age > 0.75) {
          marks.splice(k, 1)
          continue
        }
        let idx = -1
        for (let n = 0; n < flock.n; n++) if (flock.id[n] === mk.id) { idx = n; break }
        if (idx < 0) continue
        const [x, y, d] = project(P[3 * idx], P[3 * idx + 1], P[3 * idx + 2])
        if (d <= 0.3) continue
        const f = 1 - age / 0.75
        const rad = Math.max(12, Math.min(w, h) * 0.032) * (0.7 + 0.8 * (age / 0.75))
        const sp = glowSprite(mk.rgb || CLASS_FALLBACK[0])
        g.globalAlpha = 0.55 * f * f
        g.drawImage(sp, x - rad, y - rad, rad * 2, rad * 2)
      }
      g.globalAlpha = 1

      // Drifting feathers from a catch.
      if (W.feathers.length) {
        g.strokeStyle = rgb(lerpC([24, 20, 26], midSky, 0.2))
        g.lineWidth = Math.max(1, 0.5 * pc)
        for (const ft of W.feathers) {
          const [fx, fy, fd] = project(ft.x, ft.y, ft.z)
          if (fd <= 0.3) continue
          const age = W.clock - ft.t0
          const a = clamp(1 - age / 4.5, 0, 1) * 0.75
          const len = Math.max(2, 0.25 * fo / fd)
          const ang = Math.sin(W.clock * 4 + ft.ph) * 0.9
          g.globalAlpha = a
          g.beginPath()
          g.moveTo(fx - Math.cos(ang) * len, fy - Math.sin(ang) * len)
          g.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len)
          g.stroke()
        }
        g.globalAlpha = 1
      }

      // The falcons, at least 16 px across so they can be followed, and
      // the lure on the pointer.
      for (const q of flock.predators) falconAt(q, q === W.lure ? 0.85 : 1, sky, midSky)

      // The forest: the still treeline and trunks, and two swaying canopy
      // layers per side.
      g.drawImage(forest.still, 0, 0)
      const gust = 0.6 + 1.4 * Math.min(1, L.treble)
      const spanDim = Math.max(w, h)
      for (const s of forest.sides) {
        const A = s.amp * spanDim * gust
        const dx = A * (Math.sin(wind * 0.9 + s.ph) + 0.38 * Math.sin(wind * 2.2 + 2 * s.ph))
        const dy = 0.35 * A * Math.sin(wind * 1.25 + s.ph)
        g.drawImage(s.c, s.x + dx, s.y + dy)
      }

      // Subtle atmospheric motes catching the dusk light near the clearing.
      const moteCol = lerpC(sky.hor, GLOW, 0.5 * sky.glow)
      const moteBaseA = 0.14 + 0.18 * sky.glow + 0.06 * sky.night
      g.fillStyle = rgb(moteCol)
      for (const mt of motes) {
        const mx = ((mt.u + wind * 0.004 * mt.sp + 0.02 * Math.sin(wind * 0.4 + mt.ph)) % 1 + 1) % 1
        const my = mt.v + 0.015 * Math.cos(wind * 0.55 * mt.sp + mt.ph)
        const pulse = 0.45 + 0.55 * Math.sin(wind * 0.9 + mt.ph * 2)
        g.globalAlpha = moteBaseA * pulse
        g.beginPath()
        g.arc(mx * w, my * h, mt.r * Math.max(0.8, Math.min(w, h) / 600), 0, TAU)
        g.fill()
      }
      g.globalAlpha = 1
      out.drawImage(layer, 0, 0)
    }

    // A falcon's silhouette: distinct peregrine scythe vs sparrowhawk
    // wings, countershaded belly/back, subtle stoop slipstream and
    // carried prey.
    function falconAt (q, alpha, sky, midSky) {
      const [x, y, d] = project(q.x, q.y, q.z)
      if (d <= 0.3) return
      const K = KIND[q.kind] || KIND.hawk
      const span = Math.max(16, K.span * fo / d)
      const s = Math.hypot(q.vx, q.vy, q.vz) || 1
      const [hx, hy, hd] = project(q.x + q.vx / s, q.y + q.vy / s, q.z + q.vz / s)
      let ax = hd > 0.3 ? hx - x : 0
      let ay = hd > 0.3 ? hy - y : -1
      const al = Math.hypot(ax, ay) || 1
      ax /= al
      ay /= al
      const px = -ay
      const py = ax
      const dive = q.phase === 'dive'
      const isHawk = q.kind === 'hawk'

      // Faint aerodynamic slipstream streak during a high-speed stoop.
      if (dive && q.trail && q.trail.length > 1) {
        g.strokeStyle = rgb(lerpC(sky.hor, [255, 250, 240], 0.35))
        g.lineCap = 'round'
        for (let k = 1; k < q.trail.length; k++) {
          const [tx0, ty0, td0] = project(q.trail[k - 1][0], q.trail[k - 1][1], q.trail[k - 1][2])
          const [tx1, ty1, td1] = project(q.trail[k][0], q.trail[k][1], q.trail[k][2])
          if (td0 <= 0.3 || td1 <= 0.3) continue
          const f = k / q.trail.length
          g.globalAlpha = alpha * 0.16 * f * f
          g.lineWidth = Math.max(1, span * 0.08 * f)
          g.beginPath()
          g.moveTo(tx0, ty0)
          g.lineTo(tx1, ty1)
          g.stroke()
        }
      }

      const beat = dive ? 0 : 0.08 * Math.sin(W.clock * 12 + (q.ring || 0))
      const wx = (dive ? 0.21 : isHawk ? 0.48 : 0.54) * (1 - Math.abs(beat))
      const wb = dive ? 0.34 : isHawk ? 0.08 : 0.14
      const pt = (f, l) => [x + ax * f * span + px * l * span, y + ay * f * span + py * l * span]
      let shape
      if (isHawk) {
        // Sparrowhawk: broader rounded wings and longer squared tail.
        shape = [
          pt(0.30, 0),
          pt(0.14, 0.18),
          pt(-0.02, wx),
          pt(-0.14, wx * 0.92),
          pt(-0.18, 0.14),
          pt(-0.14, 0.07),
          pt(-0.48, 0.07),
          pt(-0.48, -0.07),
          pt(-0.14, -0.07),
          pt(-0.18, -0.14),
          pt(-0.14, -wx * 0.92),
          pt(-0.02, -wx),
          pt(0.14, -0.18)
        ]
      } else {
        // Peregrine: pointed scythe-like swept wings and tapered tail.
        shape = [
          pt(0.34, 0),
          pt(0.15, wx * 0.44),
          pt(-wb, wx),
          pt(-0.08, wx * 0.36),
          pt(-0.12, 0.065),
          pt(-0.42, 0.05),
          pt(-0.42, -0.05),
          pt(-0.12, -0.065),
          pt(-0.08, -wx * 0.36),
          pt(-wb, -wx),
          pt(0.15, -wx * 0.44)
        ]
      }
      // Countershading: paler cream underside when gliding/circling overhead,
      // darker slate back in a steep stoop, subtly hazed by distance.
      const bellyMix = dive ? 0.18 : 0.46
      const baseCol = mix([24, 21, 28], [88, 80, 74], bellyMix)
      const fog = clamp((d - 45) / 170, 0, 0.42)
      const bodyCol = lerpC(baseCol, midSky, fog)

      g.globalAlpha = alpha
      g.fillStyle = rgb(bodyCol)
      g.beginPath()
      g.moveTo(shape[0][0], shape[0][1])
      for (let i = 1; i < shape.length; i++) g.lineTo(shape[i][0], shape[i][1])
      g.closePath()
      g.fill()

      // Subtle warm rim light along the leading wing edges.
      if (sky.glow > 0.14) {
        g.strokeStyle = rgba(lerpC(sky.hor, GLOW, 0.55), 0.38 * sky.glow * alpha)
        g.lineWidth = Math.max(0.8, span * 0.035)
        g.beginPath()
        g.moveTo(shape[2][0], shape[2][1])
        g.lineTo(shape[1][0], shape[1][1])
        g.lineTo(shape[0][0], shape[0][1])
        g.lineTo(shape[shape.length - 1][0], shape[shape.length - 1][1])
        g.lineTo(shape[shape.length - 2][0], shape[shape.length - 2][1])
        g.stroke()
      }

      // Carried starling silhouette clutched beneath talons after a kill.
      if (q.phase === 'carry') {
        const [cx, cy] = pt(-0.08, 0)
        g.fillStyle = 'rgb(16, 12, 16)'
        g.beginPath()
        g.ellipse(cx, cy + span * 0.08, Math.max(2, span * 0.11), Math.max(1.3, span * 0.065), Math.atan2(ay, ax), 0, TAU)
        g.fill()
      }
      g.globalAlpha = 1
    }

    return {
      draw,

      // A drag holds a hawk's lure under the pointer, at the flock's
      // distance, and the starlings shy from it. A click: a peregrine
      // stoops on the bird nearest the click.
      pointer (kind, x, y, down) {
        if (!cw) return
        if (kind === 'down') press = { x0: x, y0: y, drag: false, t: W.clock, at: null }
        else if (press && down && Math.hypot(x - press.x0, y - press.y0) > 6) press.drag = true
        if (press && press.drag && down) {
          const c = centre()
          const D = Math.hypot(c.x, c.y, c.z - EYE)
          const [px, py, pz] = ray(x, y, D)
          const k = Math.max(RULE.substep, W.clock - press.t)
          const o = press.at || [px, py, pz]
          W.hold(px, py, pz, (px - o[0]) / k, (py - o[1]) / k, (pz - o[2]) / k)
          press.at = [px, py, pz]
          press.t = W.clock
        }
        if (kind !== 'up' || !press) return
        const p = press
        press = null
        W.release()
        if (p.drag || !flock.n) return
        let best = -1
        let bd = Infinity
        for (let i = 0; i < flock.n; i++) {
          const [sx, sy, d] = project(flock.pos[3 * i], flock.pos[3 * i + 1], flock.pos[3 * i + 2])
          if (d <= 0.3) continue
          const e = Math.hypot(sx - p.x0, sy - p.y0)
          if (e < bd) [best, bd] = [i, e]
        }
        if (best >= 0) W.attack('peregrine', best)
      },

      // For the live checks: the counts of the sky, the specks drawn and
      // the flock's centre on the pane.
      probe () {
        const c = centre()
        const [x, y] = cw ? project(c.x, c.y, c.z) : [0, 0]
        return Object.assign(W.count(), { specks: flock.n * SPECKS, at: [Math.round(x), Math.round(y)] })
      }
    }
  }

  if (typeof module === 'object' && module.exports) module.exports = { RULE, KIND, HOME, FLOCK, SPECKS, skyAt, world, create }
  else (root.VizCanvas = root.VizCanvas || {}).murmuration = create
})(this)
