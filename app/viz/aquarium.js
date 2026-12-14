'use strict'
// Home aquarium mode: the simulation of a heavily planted Walstad tank,
// with no canvas, so the tests run it too. The drawing is not here.
//
// Guppies school by the flocking core (flock.js) in three dimensions.
// Two bettas are its predators, which flare and chase but never take a
// fish: their reach is zero. Everything else is a plain agent with a
// small state machine: cories sift the sand in a group and dart up for
// air, plecos cling and shuffle, mystery snails climb the glass and let
// go, ramshorns graze, devil's spikes plough furrows, shrimp graze,
// hop, tail-flip from a betta and steal pellets, scuds dart in the
// litter, fry hide in the floaters' roots. The setting they live in,
// hardscape, gear and plants, is here as data. Lengths in centimetres,
// times in seconds. x runs left to right, y front glass to back, z up.

;(function (root) {
  const F = typeof module === 'object' && module.exports ? require('./flock') : root.VizFlock
  const E = typeof module === 'object' && module.exports ? require('./aquarium-eco') : root.VizAquariumEco
  const TAU = Math.PI * 2
  // The tank: 90 by 35 by 40 cm of water over the bed.
  const TANK = { w: 90, d: 35, h: 40 }
  // The bed's top at x: soil capped with sand, banked up to the left, a
  // hollow front centre where the cories sift.
  const bed = x => 4 + 1.6 * Math.sin(x / 14 + 0.6) + 2.6 * Math.exp(-1 * ((x - 12) / 16) ** 2) - 1.2 * Math.exp(-1 * ((x - 48) / 11) ** 2) + 1.6 * Math.exp(-1 * ((x - 80) / 11) ** 2)
  const SCHOOL = 22
  const CAP = 40
  // The guppies' rule (flock.js). A guppy is 3 cm, cruises at a body
  // length or two a second and bolts at ten. It sees a betta at 18 cm
  // and passes on less than half its fear, so a flare opens a hole and
  // a chase sends the school streaming, as Bait ball's does.
  const RULE = {
    neighbours: { by: 'rank', k: 6, r: 20 },
    sep: 4,
    bunch: 0.4,
    cruise: 5,
    flight: 30,
    minSpeed: 1,
    accel: 12,
    accelFlight: 90,
    alignW: 0.6,
    cohW: 0.4,
    alignFear: 2,
    cohFear: 1.5,
    sight: 18,
    flee: 1.6,
    fountain: 0.7,
    fearDecay: 0.6,
    fearSpread: 4,
    fearPass: 0.4,
    follow: 0,
    wander: 0.5,
    driftW: 0.3,
    gather: 0.5,
    gatherR: 12,
    level: 0.6,
    bounds: null,
    substep: 1 / 20,
    relist: 1
  }
  const GUPPY = ['orange-delta', 'blue-grass', 'yellow-cobra', 'red-tuxedo', 'purple-moscow', 'female-grey']
  // The bettas: where each keeps house, its cruise and its dash.
  const BETTA = {
    red: { variant: 'red-veiltail', home: { x: 46, y: 16, z: 26 }, cruise: 4, dash: 22 },
    blue: { variant: 'blue-halfmoon', home: { x: 15, y: 20, z: 21 }, cruise: 3.5, dash: 18 }
  }
  // Places an animal can be: on the wood, the stones, the moss, the
  // cholla, the leaf litter, the glass. kind names what the drawing
  // puts there.
  const ANCHOR = [
    { kind: 'moss', x: 31, y: 18, z: 16 }, { kind: 'moss', x: 56, y: 16, z: 23 }, { kind: 'wood', x: 36, y: 18, z: 19 },
    { kind: 'wood', x: 47, y: 17, z: 22 }, { kind: 'wood', x: 61, y: 15, z: 26 }, { kind: 'twig', x: 58, y: 14, z: 19 },
    { kind: 'cholla', x: 37, y: 6, z: 0 }, { kind: 'litter', x: 44, y: 5, z: 0 }, { kind: 'litter', x: 65, y: 4, z: 0 },
    { kind: 'marimo', x: 52, y: 6, z: 0 }, { kind: 'stone', x: 70, y: 12, z: 0, up: 7 }, { kind: 'stone', x: 9, y: 10, z: 0, up: 4 },
    { kind: 'sword', x: 20, y: 16, z: 22 }, { kind: 'sword', x: 16, y: 15, z: 15 }, { kind: 'anubias', x: 71, y: 13, z: 12 },
    { kind: 'lotus', x: 60, y: 20, z: 34 }, { kind: 'glass-left', x: 0.5, y: 12, z: 26 }, { kind: 'glass-right', x: 89.5, y: 14, z: 24 },
    { kind: 'glass-right', x: 89.5, y: 20, z: 34 }, { kind: 'glass-front', x: 30, y: 0.5, z: 30 }
  ].map(a => Object.assign(a, { z: a.z || bed(a.x) + (a.up || 0) + 0.5 }))
  // The setting, which the drawing (aquarium-draw.js) lays out and the
  // anchors above stand on: x, the depth y and z in centimetres, as the
  // animals'. A thing without z stands on the bed. Each plant carries
  // its size, which the drawing honours, so a plant can grow: h its
  // height or length, n its count of leaves, stems or rosettes, spread
  // its width. on names the hardscape an epiphyte holds.
  const HARDSCAPE = [
    // spine and twigs: [x, z] along the limb, w its thickness at each.
    { kind: 'driftwood', id: 'branch', y: 17, spine: [[23.5, 6], [28.5, 11.5], [36, 17.8], [44.5, 20.6], [52.5, 21.4], [60, 24.8], [65.5, 30.5]], w: [3.2, 2.8, 2.4, 2.1, 1.7, 1.2, 0.65], twigs: [[[44.5, 20.6], [47.5, 25.5], [49.5, 29]], [[52.5, 21.4], [57.5, 18.9], [61.5, 14.5]]], tw: [[1, 0.6, 0.25], [1.1, 0.7, 0.3]] },
    { kind: 'stone', id: 'big', x: 70, y: 12, w: 14, h: 7 },
    { kind: 'stone', id: 'mid', x: 9, y: 10, w: 8.6, h: 4 },
    { kind: 'stone', id: 'pebble', x: 56.5, y: 5, w: 4.2, h: 1.5 },
    { kind: 'cholla', x: 37, y: 6, len: 7, r: 1.2, rot: -0.12 },
    { kind: 'leaf-litter', x: 44, y: 5, len: 4.3, rot: 0.3 },
    { kind: 'leaf-litter', x: 65, y: 4, len: 3.6, rot: -0.5 },
    // Botanicals: alder cones, which stain the water as the leaves do.
    { kind: 'cone', x: 41.5, y: 3.5, w: 1 },
    { kind: 'cone', x: 49, y: 8, w: 1 },
    { kind: 'cone', x: 62, y: 6.5, w: 1 },
    { kind: 'cone', x: 23, y: 5, w: 1 }
  ]
  // The almond leaves on the sand: the ecology says how many lie there.
  const LEAVES = HARDSCAPE.filter(h => h.kind === 'leaf-litter').concat([
    { kind: 'leaf-litter', x: 26, y: 8, len: 3.8, rot: 0.9 },
    { kind: 'leaf-litter', x: 58.5, y: 9, len: 4.6, rot: -0.2 },
    { kind: 'leaf-litter', x: 77, y: 5, len: 3.9, rot: 0.6 }
  ])
  // What else of the slow ecology the setting shows, as grow last set it.
  const LOOK = { litter: 2, mulm: 0.1, flower: false, jungle: 0.5 }
  const GEAR = [
    { kind: 'sponge-filter', x: 85, y: 9, w: 3.2, h: 6.5 },
    { kind: 'thermometer', x: 2, y: 0, z: 29.5, h: 6.5 },
    // A mystery snail's clutch on the glass above the water.
    { kind: 'snail-eggs', x: 28, y: 0, z: 41.2 }
  ]
  const PLANTS = [
    { sp: 'vallisneria', x: 5.6, y: 30, h: 44, n: 16, spread: 11 },
    { sp: 'rotala', x: 75, y: 30, h: 33, n: 14, spread: 14 },
    // Loose stems afloat, under centimetres below the surface.
    { sp: 'hornwort', x: 52.5, y: 27, under: 4.3, h: 24, n: 4, spread: 8.5, floating: true },
    { sp: 'amazon-sword', x: 18.4, y: 16, h: 21, n: 14, spread: 30 },
    { sp: 'tiger-lotus', x: 60, y: 20, h: 32, n: 7, spread: 7 },
    { sp: 'crypt-wendtii', x: 47, y: 15, h: 8, n: 11, spread: 16 },
    { sp: 'crypt-wendtii', x: 79.3, y: 9, h: 6.5, n: 9, spread: 13 },
    { sp: 'java-fern', on: 'branch', x: 40.3, y: 17, h: 10, n: 9, spread: 14 },
    { sp: 'anubias', on: 'big', x: 70, y: 12, h: 5.2, n: 7, spread: 10 },
    { sp: 'java-moss', on: 'branch', x: 31, y: 17, h: 6.2, spread: 8.6 },
    { sp: 'java-moss', on: 'branch', x: 56, y: 17, h: 4, spread: 5.6 },
    // A carpet from x0 to x1: h its blades' height, n their count a decimetre.
    { sp: 'dwarf-sag', x0: 2, x1: 35.5, y: 12, h: 3.2, n: 110 },
    { sp: 'dwarf-sag', x0: 58, x1: 88, y: 12, h: 2.6, n: 95 },
    { sp: 'marimo', x: 52, y: 6, spread: 2.8 },
    // Floaters from x0 to x1: n rosettes or fronds, h their roots' length.
    { sp: 'frogbit', x0: 7.5, x1: 34, n: 9, h: 6.5, floating: true },
    { sp: 'water-lettuce', x0: 64.5, x1: 80.5, n: 4, h: 8.4, floating: true },
    { sp: 'duckweed', x0: 35.5, x1: 62, n: 40, floating: true },
    // A houseplant's roots trailing in over the rim.
    { sp: 'pothos-roots', x: 87.2, y: 0, h: 17.8 }
  ]
  // The driftwood's limb nearest (x, z): its middle's height at x, its
  // thickness there and its slope, or null where no limb passes x.
  function woodAt (x, z) {
    let best = null
    for (const h of HARDSCAPE) {
      if (h.kind !== 'driftwood') continue
      const limbs = [[h.spine, h.w], ...h.twigs.map((p, k) => [p, h.tw[k]])]
      for (const [p, w] of limbs) {
        for (let i = 0; i + 1 < p.length; i++) {
          const [a, b] = p[i][0] <= p[i + 1][0] ? [i, i + 1] : [i + 1, i]
          if (x < p[a][0] || x > p[b][0]) continue
          const u = (x - p[a][0]) / (p[b][0] - p[a][0] || 1)
          const c = { z: p[a][1] + (p[b][1] - p[a][1]) * u, w: w[a] + (w[b] - w[a]) * u, slope: (p[b][1] - p[a][1]) / (p[b][0] - p[a][0] || 1), y: h.y }
          if (!best || z === undefined || Math.abs(c.z - z) < Math.abs(best.z - z)) best = best && z === undefined ? best : c
        }
      }
    }
    return best
  }
  // The plants as planted, and grow: each plant's size by the ecology's
  // growth (aquarium-eco.js), in steps of a twentieth so that the
  // drawing's sprites change now and then, not each frame. A rooted
  // plant's growth is a factor of its planted size, a floater's is its
  // cover of the surface, 0.35 as planted. Returns whether any changed.
  const PLANTED = PLANTS.map(p => Object.assign({}, p))
  const PERCH = ANCHOR.map(a => a.z)
  function grow (eco) {
    let changed = false
    const set = (p, k, v) => { if (p[k] !== v) { p[k] = v; changed = true } }
    PLANTS.forEach((p, i) => {
      const b = PLANTED[i]
      if (eco.floaters[p.sp] !== undefined) {
        const f = Math.round(Math.max(0.2, Math.min(2.4, eco.floaters[p.sp] / 0.35)) * 10) / 10
        set(p, 'n', Math.max(1, Math.round(b.n * f)))
        if (b.h) set(p, 'h', Math.round(b.h * (0.6 + 0.4 * Math.min(1.6, f)) * 4) / 4)
        return
      }
      const g = eco.plants[p.sp]
      if (g === undefined) return
      const f = Math.round(g * 20) / 20
      if (b.x0 !== undefined) {
        set(p, 'n', Math.round(b.n * f))
        set(p, 'h', Math.round(b.h * (0.7 + 0.3 * f) * 4) / 4)
        return
      }
      if (b.h) set(p, 'h', Math.round(b.h * (p.sp === 'marimo' ? 1 : f) * 4) / 4)
      if (b.n) set(p, 'n', Math.max(2, Math.round(b.n * (0.5 + 0.5 * f))))
      if (b.spread) set(p, 'spread', Math.round(b.spread * (0.65 + 0.35 * f) * 2) / 2)
    })
    const look = { litter: Math.max(2, Math.min(LEAVES.length, eco.litter)), mulm: Math.round(eco.mulm * 10) / 10, flower: eco.flower > 0, jungle: Math.round(E.jungle(eco) * 10) / 10 }
    for (const k in look) if (LOOK[k] !== look[k]) { LOOK[k] = look[k]; changed = true }
    const rest = HARDSCAPE.filter(h => h.kind !== 'leaf-litter')
    HARDSCAPE.length = 0
    HARDSCAPE.push(...rest, ...LEAVES.slice(0, LOOK.litter))
    // A perch on a plant's leaves keeps to the leaves as they grow.
    const tall = { sword: 'amazon-sword', lotus: 'tiger-lotus' }
    ANCHOR.forEach((a, i) => {
      const g = tall[a.kind] && eco.plants[tall[a.kind]]
      if (g === undefined || !g) return
      const lo = bed(a.x) + 2
      a.z = Math.min(TANK.h - 3, lo + (PERCH[i] - lo) * Math.max(0.3, Math.min(1.25, g)))
    })
    return changed
  }
  const on = kinds => ANCHOR.filter(a => kinds.includes(a.kind))
  // How dark the tank is: the lamp's night where the caller gives it,
  // or else the session's idleness. The bettas keep the session's hours
  // (L.idle), the rest of the tank the lamp's.
  const dark = L => (L.night === undefined ? L.idle : L.night)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

  // eco: the slow ecology's state (aquarium-eco.js), or none for a tank
  // that stays as it is stocked.
  function world (rnd, eco) {
    const flock = new F.Flock({ dim: 3, cap: CAP, params: Object.assign({}, RULE, { drift: [0, 0, 0] }), rnd })
    const pick = a => a[Math.floor(rnd() * a.length)]
    const span = (a, b) => a + (b - a) * rnd()
    // Each guppy's strain, by its id in the flock.
    const strain = new Map()
    function guppy (x, y, z, v) {
      const i = flock.add(x, y, z, span(-2, 2), span(-1, 1), 0)
      if (i >= 0) strain.set(flock.id[i], v || pick(GUPPY))
      return i
    }
    for (let k = 0; k < (eco ? Math.min(CAP, eco.pop.guppy) : SCHOOL); k++) guppy(span(55, 75), span(8, 24), span(22, 32), GUPPY[k % GUPPY.length])
    let clock = 0
    let level = TANK.h - (eco ? eco.evap : 0)
    let change = 0
    let nips = 0
    let fights = 0
    let fed = 0
    let born = 0
    let next = span(25, 45)
    const food = []
    const marks = []
    const molts = []
    const bubbles = []
    const furrows = []

    // The bettas, predators of the flock that take nothing.
    const bettas = Object.keys(BETTA).map(id => {
      const K = BETTA[id]
      return Object.assign(flock.hunter({ x: K.home.x, y: K.home.y, z: K.home.z, speed: K.cruise, accel: 14, reach: 0, seen: 0.5, range: 40 }), { id, variant: K.variant, phase: 'patrol', t0: 0, until: 0, flare: 0, goal: Object.assign({}, K.home) })
    })
    const other = q => bettas[q === bettas[0] ? 1 : 0]
    function phase (q, p, secs) {
      q.phase = p
      q.t0 = clock
      q.until = clock + secs
      q.target = -1
      const K = BETTA[q.id]
      q.speed = p === 'chase' ? K.dash : p === 'rest' ? 2 : K.cruise
      q.seen = p === 'chase' ? 1.3 : p === 'flare' ? 1 : p === 'rest' ? 0.2 : 0.5
    }
    // The commotion: a betta turns on the guppies.
    function commotion (q) {
      q = q || bettas[0]
      phase(q, 'chase', span(3, 5.5))
      flock.pick(q, rnd() < 0.5 ? 'edge' : 'middle')
    }
    let finger = null
    function plan (h, L) {
      for (const q of bettas) {
        const K = BETTA[q.id]
        const o = other(q)
        const d = Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z)
        if (finger && L.idle < 0.6) {
          // A betta comes to a finger at the glass and flares at it.
          q.goal = { x: finger.x, y: 2, z: finger.z }
          if (q.phase !== 'flare') phase(q, 'flare', 4)
        } else if (q.phase === 'patrol') {
          if (clock > q.until) {
            q.goal = { x: clamp(K.home.x + span(-18, 18), 4, 86), y: clamp(K.home.y + span(-8, 8), 3, 32), z: clamp(K.home.z + span(-9, 9), bed(q.x) + 4, level - 2) }
            q.until = clock + span(4, 8)
          }
          // Two bettas that meet square up, fins spread.
          if (d < 14 && o.phase !== 'rest' && L.idle < 0.6) {
            fights++
            for (const b of [q, o]) phase(b, 'flare', span(4, 7))
          }
        } else if (q.phase === 'flare') {
          if (!finger) q.goal = { x: o.x + 6 * Math.sign(q.x - o.x || 1), y: o.y, z: o.z }
          if (clock > q.until) phase(q, 'rest', span(5, 9))
        } else if (q.phase === 'chase') {
          if (q.target < 0) flock.pick(q, 'edge')
          const i = q.target
          if (i >= 0 && Math.hypot(flock.pos[3 * i] - q.x, flock.pos[3 * i + 1] - q.y, flock.pos[3 * i + 2] - q.z) < 6) {
            // A nip at a tail: the guppy bolts, the betta picks again.
            if (clock > (q.nipped || 0) + 0.7) nips++
            flock.fear[i] = 1
            q.target = -1
            q.nipped = clock
          }
          if (clock > q.until) phase(q, 'rest', span(6, 10))
        } else if (q.phase === 'rest') {
          q.goal = Object.assign({}, K.home)
          if (clock > q.until && L.idle < 0.6) phase(q, 'patrol', 0)
        }
        if (L.idle > 0.6 && q.phase !== 'rest') phase(q, 'rest', 8)
        q.flare += ((q.phase === 'flare' || q.phase === 'chase' ? 1 : 0) - q.flare) * Math.min(1, h / 0.3)
      }
    }

    // The plain agents.
    const agent = (sp, variant, a, o) => Object.assign({ sp, variant, x: a.x, y: a.y, z: a.z, vx: 0, vy: 0, vz: 0, state: 'idle', until: span(1, 10), goal: null, face: rnd() < 0.5 ? 1 : -1 }, o)
    const floor = x => bed(x) + 0.6
    const onBed = (x, y) => ({ x, y, z: floor(x) })
    const cories = ['panda', 'panda', 'bronze', 'bronze', 'bronze'].map(v => agent('cory', v, onBed(span(26, 40), span(4, 10))))
    const pygmies = [0, 1, 2].map(() => agent('cory', 'pygmy', { x: span(46, 54), y: span(10, 16), z: span(12, 16) }))
    const plecos = [['bristlenose-adult', 'wood'], ['bristlenose-juvenile', 'glass-right'], ['clown', 'twig']].map(([v, k]) => agent('pleco', v, pick(on([k])), { until: span(30, 90) }))
    const mystery = ['gold', 'blue', 'ivory'].map((v, k) => agent('mystery-snail', v, k === 0 ? on(['glass-left'])[0] : onBed(span(30, 75), span(4, 12)), { wall: k === 0 }))
    const ramshorns = ['red', 'red', 'brown', 'pink', 'brown', 'red'].map(v => agent('ramshorn', v, pick(on(['sword', 'anubias', 'lotus', 'glass-right', 'glass-front', 'stone']))))
    const spikes = [14, 76].map(x => agent('devils-spike', 'black', onBed(x, span(4, 9)), { dir: rnd() < 0.5 ? 1 : -1 }))
    const shrimp = ['cherry', 'cherry', 'cherry', 'cherry', 'cherry-berried', 'cherry', 'blue-dream', 'blue-dream', 'amano', 'amano', 'cherry', 'blue-dream'].map(v => agent('shrimp', v, pick(on(['moss', 'cholla', 'litter', 'marimo', 'stone', 'wood']))))
    const scuds = Array.from({ length: 12 }, () => agent('scud', 'grey', pick(on(['litter', 'cholla', 'moss', 'marimo'])), { until: span(1, 8) }))
    const fry = [0, 1, 2].map(() => agent('guppy', 'fry', { x: span(10, 32), y: span(6, 20), z: span(TANK.h - 8, TANK.h - 2) }))
    let herd = { x: 33, y: 7 }
    // Move an agent toward its goal at speed v: true once there.
    function to (a, g, v, h) {
      const dx = g.x - a.x
      const dy = g.y - a.y
      const dz = g.z - a.z
      const d = Math.hypot(dx, dy, dz)
      if (d < v * h || d < 0.05) {
        a.x = g.x; a.y = g.y; a.z = g.z; a.vx = a.vy = a.vz = 0
        return true
      }
      a.vx = dx / d * v; a.vy = dy / d * v; a.vz = dz / d * v
      a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h
      if (Math.abs(a.vx) > 0.05) a.face = Math.sign(a.vx)
      return false
    }
    const nearBetta = (a, r) => bettas.find(q => Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z) < r)
    const pellet = () => food.find(f => f.kind === 'pellet' && f.z <= floor(f.x) + 0.2)
    function agents (h, L) {
      const night = dark(L) > 0.6
      // Cories: a group that sifts toward a wandering point, or a pellet.
      const p = pellet()
      if (p) herd = { x: p.x, y: p.y }
      else if (rnd() < h / 9) herd = { x: clamp(herd.x + span(-14, 14), 8, 82), y: span(3, 11) }
      cories.forEach((a, k) => {
        if (a.state === 'gulp') {
          if (to(a, { x: a.x, y: a.y, z: level - 0.5 }, 26, h)) { a.state = 'sink'; bubbles.push({ x: a.x, y: a.y, z: level - 1, t: clock }) }
        } else if (a.state === 'sink') {
          if (to(a, onBed(a.x, a.y), 16, h)) a.state = 'idle'
        } else if (clock > a.until) {
          a.state = a.state === 'sift' ? 'idle' : 'sift'
          a.until = clock + (a.state === 'sift' ? span(2, 5) : span(0.6, 2.5))
          const gx = clamp(herd.x + 5 * Math.cos(k * 1.9 + clock * 0.1) + span(-2, 2), 3, 87)
          a.goal = onBed(gx, clamp(herd.y + 3 * Math.sin(k * 2.3) + span(-1, 1), 2, 14))
          if (rnd() < 0.04 && !night) a.state = 'gulp'
        } else if (a.state === 'sift' && a.goal) {
          to(a, onBed(a.x + clamp(a.goal.x - a.x, -1, 1) * 3 * h, a.y + clamp(a.goal.y - a.y, -1, 1) * 2 * h), 3.2, h)
        }
      })
      pygmies.forEach((a, k) => {
        if (clock > a.until) { a.until = clock + span(3, 7); a.goal = { x: clamp(50 + span(-10, 10), 6, 84), y: span(9, 18), z: span(10, 18) } }
        if (a.goal) to(a, { x: a.goal.x + 2 * Math.cos(k * 2.1), y: a.goal.y, z: a.goal.z + Math.sin(k * 2.1) }, 4, h)
      })
      // Plecos: cling, then shuffle to another hold, more often at night.
      for (const a of plecos) {
        if (a.state === 'shuffle') { if (to(a, a.goal, 2.2, h)) { a.state = 'idle'; a.until = clock + span(30, 90) / (night ? 4 : 1) } } else if (clock > a.until) {
          a.goal = pick(on(a.variant === 'bristlenose-juvenile' ? ['glass-right', 'glass-front', 'stone'] : ['wood', 'twig', 'stone']))
          a.state = 'shuffle'
        }
      }
      // Mystery snails: across the bed and up the glass, and at the top
      // one lets go and parachutes down, foot spread.
      for (const a of mystery) {
        if (a.state === 'fall') {
          a.z -= 5 * h
          a.x += Math.sin(clock * 1.3 + a.y) * 0.8 * h
          if (a.z <= floor(a.x)) { a.z = floor(a.x); a.state = 'idle'; a.wall = false; a.until = clock + span(4, 10) }
        } else if (clock > a.until || !a.goal) {
          a.wall = !a.wall && rnd() < 0.4 ? true : a.wall && rnd() < 0.7
          a.goal = a.wall ? { x: a.x < 45 ? 0.5 : 89.5, y: a.y, z: span(14, level - 1) } : onBed(span(6, 84), span(3, 12))
          a.until = clock + span(40, 90)
          a.state = 'crawl'
        } else if (to(a, a.goal, 0.45, h) && a.wall && a.z > level - 6 && rnd() < 0.5) a.state = 'fall'
        else if (a.state === 'crawl' && a.vx === 0 && a.vz === 0) a.until = Math.min(a.until, clock + 3)
      }
      for (const a of ramshorns) {
        if (clock > a.until || !a.goal) { a.goal = pick(on(['sword', 'anubias', 'lotus', 'glass-right', 'glass-front', 'stone', 'wood'])); a.until = clock + span(60, 160) }
        to(a, { x: a.goal.x + 1.5 * Math.sin(a.until), y: a.goal.y, z: a.goal.z + 1.5 * Math.cos(a.until) }, 0.16, h)
      }
      // Devil's spikes plough the sand and leave a furrow that fills in.
      for (const a of spikes) {
        a.x += a.dir * 0.22 * h
        if (a.x < 4 || a.x > 86 || rnd() < h / 120) a.dir = -a.dir
        a.z = floor(a.x)
        a.face = a.dir
        const last = furrows[furrows.length - 1]
        if (!last || last.a !== a || Math.abs(last.x - a.x) > 0.5) furrows.push({ a, x: a.x, y: a.y, t: clock })
      }
      while (furrows.length && clock - furrows[0].t > 90) furrows.shift()
      // Shrimp: graze, hop to another perch, flick back from a betta,
      // and an amano makes off with a pellet.
      for (const a of shrimp) {
        const q = nearBetta(a, 8)
        if (q && a.state !== 'flick') {
          a.state = 'flick'
          a.until = clock + 0.5
          const d = Math.hypot(a.x - q.x, a.y - q.y, a.z - q.z) || 1
          a.vx = (a.x - q.x) / d * 28; a.vy = (a.y - q.y) / d * 10; a.vz = (a.z - q.z) / d * 14 + 6
        }
        if (a.state === 'flick') {
          a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h
          const k = Math.exp(-4 * h)
          a.vx *= k; a.vy *= k; a.vz *= k
          if (clock > a.until) { a.state = 'hop'; a.goal = pick(on(['moss', 'cholla', 'litter', 'stone', 'wood'])) }
        } else if (a.state === 'hop' || a.state === 'steal') {
          if (to(a, a.goal, a.state === 'steal' ? 7 : 5, h)) {
            if (a.state === 'steal' && a.carry === undefined) { const k = food.indexOf(a.prey); if (k >= 0) { food.splice(k, 1); a.carry = 12; fed++ } a.prey = null; a.goal = pick(on(['cholla', 'stone', 'moss'])) } else { a.state = 'idle'; a.until = clock + span(8, 25) }
          }
        } else {
          a.x += Math.sin(clock * 3 + a.until) * 0.3 * h
          if (a.carry !== undefined && (a.carry -= h) <= 0) a.carry = undefined
          const pl = a.variant === 'amano' && a.carry === undefined ? pellet() : null
          if (pl && !shrimp.some(o => o.prey === pl)) { a.state = 'steal'; a.prey = pl; a.goal = { x: pl.x, y: pl.y, z: pl.z } } else if (clock > a.until) { a.state = 'hop'; a.goal = pick(on(['moss', 'cholla', 'litter', 'marimo', 'stone', 'wood'])) }
        }
      }
      if (rnd() < h / 120) {
        const a = pick(shrimp)
        molts.push({ x: a.x, y: a.y, z: a.z, t: clock })
        if (molts.length > 3) molts.shift()
      }
      for (const a of scuds) {
        if (a.state === 'dart') { if (to(a, a.goal, 12, h)) { a.state = 'idle'; a.until = clock + span(2, 10) } } else if (clock > a.until) {
          const x = clamp(a.x + span(-7, 7), 3, 87)
          a.goal = onBed(x, clamp(a.y + span(-3, 3), 2, 12))
          a.state = 'dart'
        }
      }
      // Fry keep to the floaters' roots, tighter when a betta is near.
      for (const a of fry) {
        const scared = nearBetta(a, 14)
        if (clock > a.until || scared) { a.until = clock + span(1, 4); a.goal = { x: clamp(a.x + span(-4, 4), 8, 34), y: clamp(a.y + span(-3, 3), 4, 22), z: scared ? level - 1.5 : span(level - 8, level - 2) } }
        if (a.goal) to(a, a.goal, scared ? 9 : 2.5, h)
      }
      for (const a of all()) {
        a.x = clamp(a.x, 0.3, TANK.w - 0.3)
        a.y = clamp(a.y, 0.3, TANK.d - 0.3)
        a.z = clamp(a.z, bed(a.x), level)
      }
    }
    const all = () => [...cories, ...pygmies, ...plecos, ...mystery, ...ramshorns, ...spikes, ...shrimp, ...scuds, ...fry]

    // The animals made to agree with the ecology's numbers: one of each
    // kind comes or goes at a call, all of them when whole. A newcomer
    // starts at a hide, a guppy is a fry grown where it swam, and one
    // goes only when whole (the tank as it is found) or gone: in the
    // dark, the farthest back, so that nobody sees it go.
    const SHRIMP = ['cherry', 'cherry', 'cherry', 'blue-dream', 'cherry-berried', 'amano']
    const RAMS = ['red', 'brown', 'red', 'pink']
    const MYST = ['gold', 'blue', 'ivory', 'gold', 'blue']
    function settle (whole, gone) {
      if (!eco) return
      gone = whole || gone
      const P = eco.pop
      const fit = (list, want, make) => {
        for (let k = 0; k < (whole ? 99 : 1); k++) {
          if (list.length < want) list.push(make())
          else if (list.length > want && list.length > 0) {
            if (!gone) break
            let far = 0
            for (let i = 1; i < list.length; i++) if (list[i].y > list[far].y) far = i
            list.splice(far, 1)
          } else break
        }
      }
      for (let k = 0; k < (whole ? 99 : 1); k++) {
        if (flock.n < Math.min(CAP, P.guppy)) {
          const a = !whole && fry.length > P.fry ? fry.shift() : null
          if (a) guppy(a.x, a.y, a.z)
          else guppy(span(10, 32), span(24, 33), level - 4)
        } else if (flock.n > P.guppy && flock.n > 0) {
          if (!gone) break
          let far = 0
          for (let i = 1; i < flock.n; i++) if (flock.pos[3 * i + 1] > flock.pos[3 * far + 1]) far = i
          strain.delete(flock.id[far])
          flock.remove(far)
        } else break
      }
      fit(fry, P.fry, () => agent('guppy', 'fry', { x: span(10, 32), y: span(6, 20), z: level - 3 }))
      fit(shrimp, P.shrimp, () => agent('shrimp', pick(SHRIMP), pick(on(['moss', 'cholla', 'litter', 'stone', 'wood']))))
      fit(ramshorns, P.ramshorn, () => agent('ramshorn', pick(RAMS), pick(on(['sword', 'anubias', 'lotus', 'glass-right', 'glass-front', 'stone']))))
      fit(scuds, P.scud, () => agent('scud', 'grey', pick(on(['litter', 'cholla', 'moss', 'marimo'])), { until: clock + span(1, 8) }))
      fit(cories, Math.max(0, P.cory - pygmies.length), () => agent('cory', rnd() < 0.5 ? 'panda' : 'bronze', onBed(span(26, 40), span(4, 10))))
      fit(mystery, P.mystery, () => agent('mystery-snail', MYST[mystery.length % MYST.length], onBed(span(30, 75), span(4, 12)), { wall: false }))
    }
    settle(true)
    let settled = 0
    let evap = eco ? eco.evap : 0

    // A pinch of food: flakes that float and slowly sink, and a pellet
    // that goes straight to the bottom.
    function feed (x) {
      x = x === undefined ? span(30, 62) : x
      for (let k = 0; k < 9; k++) food.push({ kind: 'flake', x: x + span(-6, 6), y: span(6, 22), z: level, vz: -span(0.3, 1.2), t: clock, left: 3 })
      for (let k = 0; k < 2; k++) food.push({ kind: 'pellet', x: clamp(x + span(-10, 10), 5, 85), y: span(3, 10), z: level, vz: -6, t: clock, left: 30 })
    }
    // A tap on the glass: everything near it startles.
    function tap (x, z) {
      for (let i = 0; i < flock.n; i++) if (Math.hypot(flock.pos[3 * i] - x, flock.pos[3 * i + 2] - z) < 18) flock.fear[i] = 1
      for (const a of shrimp) if (Math.hypot(a.x - x, a.z - z) < 12) { a.state = 'flick'; a.until = clock + 0.5; a.vx = Math.sign(a.x - x || 1) * 24; a.vy = 6; a.vz = 10 }
      for (const a of scuds) if (Math.hypot(a.x - x, a.z - z) < 12) a.until = 0
      marks.push({ x, y: 0, z, cls: -1, t: clock })
    }
    const any = () => Math.floor(rnd() * flock.n)
    // The session's events (synth.js): 1 output, 2 tool call by class,
    // 3 prompt, 4 stop, 5 subagent, 6 compaction.
    function react (e) {
      if (e.kind === 3) { feed(); if (eco) E.feed(eco, 1) }
      else if (e.kind === 4) commotion(bettas[0])
      else if (e.kind === 5) {
        // A birth: a fry among the roots, and past nine the eldest joins
        // the school.
        born++
        if (eco) { if (eco.pop.fry < E.MOST.fry) eco.pop.fry++ } else {
          fry.push(agent('guppy', 'fry', { x: span(10, 32), y: span(6, 20), z: level - 3 }))
          if (fry.length > 9) { const a = fry.shift(); guppy(a.x, a.y, a.z) }
        }
      } else if (e.kind === 6) {
        // The keeper's hand: a water change and a trim.
        change = 1
        if (eco) { E.change(eco); E.trim(eco) }
      }
      else if (e.kind === 2) {
        const c = ((e.cls || 0) % 6 + 6) % 6
        let a = null
        if (c === 0 && flock.n) { const i = any(); flock.fear[i] = 1; a = { x: flock.pos[3 * i], y: flock.pos[3 * i + 1], z: flock.pos[3 * i + 2] } } else if (c === 1) { a = pick(cories); a.state = 'gulp' } else if (c === 2) { a = pick(shrimp); a.state = 'hop'; a.goal = pick(on(['moss', 'cholla', 'litter', 'stone', 'wood'])) } else if (c === 3) { a = mystery.find(m => m.wall && m.z > 12) || pick(mystery); if (a.wall) a.state = 'fall' } else if (c === 4) { a = pick(plecos); a.until = 0 } else { for (const s of scuds) s.until = 0; a = pick(scuds) }
        if (a) marks.push({ x: a.x, y: a.y, z: a.z, cls: e.cls || 0, t: clock })
      } else {
        // An output event: a leaf lets go a bead of oxygen.
        const a = pick(on(['sword', 'anubias', 'lotus', 'moss']))
        bubbles.push({ x: a.x + span(-3, 3), y: a.y, z: a.z, t: clock })
      }
      while (marks.length > 16) marks.shift()
      while (bubbles.length > 60) bubbles.shift()
    }

    // The walls, the surface and the bed steer each guppy back, and
    // food draws it.
    function steer () {
      const P = flock.pos
      const S = flock.push
      const flakes = food.filter(f => f.kind === 'flake')
      for (let i = 0; i < flock.n; i++) {
        const k = 3 * i
        const x = P[k]; const y = P[k + 1]; const z = P[k + 2]
        const m = 11
        // The glass turns a guppy back harder the nearer it is, so a
        // chased school rounds a corner and is not pinned in it.
        const wall = u => u * (1 + 2.5 * u)
        let sx = wall(Math.max(0, (m - x) / m)) - wall(Math.max(0, (x - (TANK.w - m)) / m))
        let sy = Math.max(0, (m - y) / m) - Math.max(0, (y - (TANK.d - m)) / m)
        let sz = Math.max(0, (bed(x) + m - z) / m) - Math.max(0, (z - (level - 3)) / 3)
        let best = null
        let bd = 45
        for (const f of flakes) { const d = Math.hypot(f.x - x, f.y - y, f.z - z); if (d < bd) [best, bd] = [f, d] }
        if (best && flock.fear[i] < 0.3) {
          sx += 0.9 * (best.x - x) / bd; sy += 0.9 * (best.y - y) / bd; sz += 0.9 * (best.z - z) / bd
          if (bd < 1.6 && --best.left <= 0) { food.splice(food.indexOf(best), 1); flakes.splice(flakes.indexOf(best), 1); fed++ }
        }
        S[k] = 1.5 * sx; S[k + 1] = 1.5 * sy; S[k + 2] = 1.5 * sz
      }
    }

    function advance (h, L) {
      plan(h, L)
      steer()
      // A water change: the level falls 7 cm and comes back over 20 s,
      // and the school bunches while it lasts.
      change = Math.max(0, change - h / 20)
      // The water lost to the air, which a change puts back as it fills.
      if (eco) evap += clamp(eco.evap - evap, -0.4 * h, 0.4 * h)
      level = TANK.h - evap - 7 * Math.sin(Math.PI * change)
      if (eco && clock - settled > 2) { settled = clock; settle(false, dark(L) > 0.7) }
      flock.p.gather = RULE.gather + 1.5 * Math.sin(Math.PI * change)
      // At night the school slows and sinks.
      flock.p.cruise = RULE.cruise * (1 - 0.6 * dark(L))
      flock.p.drift[2] = -0.4 * dark(L)
      flock.step(h)
      const P = flock.pos
      const V = flock.vel
      for (let i = 0; i < flock.n; i++) {
        const k = 3 * i
        P[k] = clamp(P[k], 0.5, TANK.w - 0.5)
        P[k + 1] = clamp(P[k + 1], 0.5, TANK.d - 0.5)
        const lo = bed(P[k]) + 1
        if (P[k + 2] > level - 0.3) { P[k + 2] = level - 0.3; if (V[k + 2] > 0) V[k + 2] = 0 }
        if (P[k + 2] < lo) { P[k + 2] = lo; if (V[k + 2] < 0) V[k + 2] = 0 }
      }
      for (const q of bettas) {
        q.x = clamp(q.x, 7, TANK.w - 7); q.y = clamp(q.y, 2, TANK.d - 2); q.z = clamp(q.z, bed(q.x) + 2, level - 1)
      }
      for (let k = food.length - 1; k >= 0; k--) {
        const f = food[k]
        const lo = floor(f.x)
        if (f.z > lo) f.z = Math.max(lo, f.z + f.vz * h)
        // Uneaten food is gone in time: the snails and the mulm have it.
        if (clock - f.t > (f.kind === 'pellet' ? 90 : 40)) food.splice(k, 1)
      }
      agents(h, L)
      while (bubbles.length && clock - bubbles[0].t > 12) bubbles.shift()
      while (marks.length && clock - marks[0].t > 4) marks.shift()
      // A commotion of its own now and then, while the session works.
      if (clock > next && L.idle < 0.3) {
        commotion(rnd() < 0.75 ? bettas[0] : bettas[1])
        next = clock + span(35, 70)
      }
      clock += h
    }

    return {
      flock, strain, bettas, cories, pygmies, plecos, mystery, ramshorns, spikes, shrimp, scuds, fry, food, marks, molts, bubbles, furrows,
      all, react, advance, feed, tap, commotion, settle,
      // What the slow ecology shows: the film on the glass, the stain
      // and the haze of the water, the eggs, how grown the tank is.
      get tank () {
        return eco
          ? { film: eco.film, tannin: eco.tannin, cloud: eco.cloud, mulm: eco.mulm, eggs: eco.clutch.some(c => c.kind === 'mystery'), flower: eco.flower > 0, jungle: E.jungle(eco), day: eco.day }
          : { film: 0.2, tannin: 0.1, cloud: 0, mulm: 0.3, eggs: true, flower: false, jungle: 0.5, day: 0 }
      },
      set finger (f) { finger = f },
      get clock () { return clock },
      get level () { return level },
      count () {
        return { guppies: flock.n, fry: fry.length, bettas: bettas.length, cories: cories.length + pygmies.length, plecos: plecos.length, snails: mystery.length + ramshorns.length + spikes.length, shrimp: shrimp.length, scuds: scuds.length, food: food.length, fed, nips, fights, born, clock }
      }
    }
  }

  const api = { TANK, RULE, SCHOOL, CAP, BETTA, ANCHOR, GUPPY, HARDSCAPE, GEAR, PLANTS, PLANTED, LOOK, bed, woodAt, grow, world }
  if (typeof module === 'object' && module.exports) module.exports = api
  else (root.VizAquarium = api)
})(this)
