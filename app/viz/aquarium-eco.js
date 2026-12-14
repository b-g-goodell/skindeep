'use strict'
// The Home aquarium's slow ecology: what changes over tank days, not
// seconds. Nutrients, the green film on the glass, mulm, tannins and
// evaporation, each plant's growth, and the numbers of each animal,
// which rise and fall with food and cover. It keeps its own clock: a
// tank day passes each real hour, the app open or not, and an absence
// is caught up to at most CATCHUP tank days. The state is plain JSON,
// which the mode keeps between runs. Draws nothing, moves no animal:
// aquarium.js makes its animals agree with the numbers here.
//
// The balance is Walstad's (Ecology of the Planted Aquarium, 1999):
// food and waste feed the plants, the plants starve the algae, the
// grazers keep the film down, and nothing is added but food and water.

;(function (root) {
  // Real milliseconds a tank day, and the most tank days one absence
  // catches up.
  const DAY_MS = 3600e3
  const CATCHUP = 14
  // The longest step, tank days.
  const STEP = 1 / 24
  // Each plant kind's growth a day at full light and food, and the most
  // it grows to, as a factor of its planted size. Floaters are a cover
  // of the surface in 0 to 1 instead.
  const PLANT = {
    vallisneria: { r: 0.09, max: 1.5, runs: true },
    rotala: { r: 0.12, max: 1.5, stem: true },
    hornwort: { r: 0.14, max: 1.6, stem: true },
    'amazon-sword': { r: 0.04, max: 1.4 },
    'tiger-lotus': { r: 0.06, max: 1.4 },
    'crypt-wendtii': { r: 0.03, max: 1.5 },
    'java-fern': { r: 0.02, max: 1.5 },
    anubias: { r: 0.012, max: 1.4 },
    'java-moss': { r: 0.04, max: 1.8 },
    'dwarf-sag': { r: 0.06, max: 1.6, runs: true },
    marimo: { r: 0.002, max: 1.2 },
    'pothos-roots': { r: 0.03, max: 1.8 }
  }
  const FLOATER = { frogbit: 0.16, 'water-lettuce': 0.1, duckweed: 0.3 }
  // The most of each animal the tank shows.
  const MOST = { guppy: 34, fry: 14, shrimp: 30, ramshorn: 22, scud: 30, cory: 10, mystery: 5 }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

  // A new tank, a week after planting: sparse, a little cloudy.
  function fresh (now) {
    const plants = {}
    for (const k of Object.keys(PLANT)) plants[k] = 0.55
    const floaters = {}
    for (const k of Object.keys(FLOATER)) floaters[k] = 0.12
    return {
      v: 1,
      wall: now,
      day: 0,
      n: 0.3, // nutrients in the water, about 0 to 1
      film: 0.05, // the green film on the glass, 0 to 1
      mulm: 0.1, // soft debris on the sand, 0 to 1
      tannin: 0.25, // the amber stain, 0 to 1
      cloud: 0.5, // a new tank's haze, 0 to 1
      evap: 0, // centimetres lost to the air
      litter: 2, // almond leaves on the sand
      leafAt: 6, // the day the next leaf falls
      fedAt: 0, // food lately, fading: what the snails boom on
      trimAt: 0,
      plants,
      floaters,
      pop: { guppy: 12, fry: 3, shrimp: 6, ramshorn: 4, scud: 5, cory: 8, mystery: 3 },
      // Fractions carried between steps, eggs waiting, and the flower.
      acc: { guppy: 0, fry: 0, grown: 0, shrimp: 0, ramshorn: 0, scud: 0, old: 0 },
      clutch: [], // { kind: 'mystery' | 'cory', day }
      flower: 0, // days the lotus flower has left
      log: [] // the last notable things: { day, kind, n }
    }
  }

  // The state from what was kept, or a new tank when it is none of ours.
  function load (kept, now) {
    const s = kept && kept.v === 1 && kept.pop && kept.plants && Number.isFinite(kept.day) ? kept : fresh(now)
    const f = fresh(now)
    for (const k of Object.keys(f)) if (s[k] === undefined) s[k] = f[k]
    for (const g of ['plants', 'floaters', 'pop', 'acc']) for (const k of Object.keys(f[g])) if (!Number.isFinite(s[g][k])) s[g][k] = f[g][k]
    return s
  }

  function note (s, kind, n) {
    s.log.push({ day: Math.round(s.day * 100) / 100, kind, n: n || 1 })
    if (s.log.length > 40) s.log.shift()
  }

  // The floaters' cover of the surface, and the plants' cover of the
  // water, which hides fry.
  const shade = s => clamp(s.floaters.frogbit * 0.4 + s.floaters['water-lettuce'] * 0.25 + s.floaters.duckweed * 0.35, 0, 0.9)
  const cover = s => clamp((s.plants.rotala + s.plants.hornwort + s.plants['java-moss'] + s.plants.vallisneria + shade(s) * 2) / 7, 0, 1)
  // How grown the tank is, 0 a new one, 1 a jungle.
  const jungle = s => clamp((Object.values(s.plants).reduce((a, b) => a + b, 0) / Object.keys(s.plants).length - 0.55) / 0.8, 0, 1)

  // The keeper's hand: stems cut back, floaters thinned.
  function trim (s) {
    for (const k of Object.keys(PLANT)) if (PLANT[k].stem || PLANT[k].runs) s.plants[k] = Math.min(s.plants[k], 0.85)
    for (const k of Object.keys(FLOATER)) s.floaters[k] = Math.min(s.floaters[k], 0.3)
    s.trimAt = s.day
    s.mulm = clamp(s.mulm + 0.05, 0, 1)
    note(s, 'trim')
  }
  // A water change: half the nutrients and stain out, the level back,
  // and the cories take it for rain and spawn.
  function change (s) {
    s.n *= 0.5
    s.tannin *= 0.6
    s.cloud *= 0.5
    s.evap = 0
    if (s.pop.cory >= 4 && !s.clutch.some(c => c.kind === 'cory')) { s.clutch.push({ kind: 'cory', day: s.day }); note(s, 'cory-spawn') }
    note(s, 'water-change')
  }
  // Food given: amount about 1 a pinch.
  function feed (s, amount) {
    const a = amount === undefined ? 1 : amount
    s.n = clamp(s.n + 0.03 * a, 0, 2)
    s.fedAt = clamp(s.fedAt + 0.25 * a, 0, 3)
  }

  // One step of at most STEP tank days.
  function sub (s, h) {
    const P = s.pop
    const food = s.n / (s.n + 0.35)
    const sh = shade(s)
    // The keeper feeds a little each day whether or not anyone works.
    s.fedAt = clamp(s.fedAt + (0.35 - 0.5 * s.fedAt) * h, 0, 3)
    const waste = 0.0016 * (P.guppy + 0.3 * P.fry + P.cory + 2) + 0.0004 * (P.shrimp + P.ramshorn + P.scud)
    // Plants.
    let uptake = 0
    for (const k of Object.keys(PLANT)) {
      const K = PLANT[k]
      const light = k === 'pothos-roots' ? 1 : 1 - 0.6 * sh
      const g = K.r * food * light * s.plants[k] * (1 - s.plants[k] / K.max)
      s.plants[k] = clamp(s.plants[k] + g * h, 0.2, K.max)
      uptake += 0.012 * s.plants[k] * food * light
      // A plant at its most sheds old leaves to the mulm.
      if (s.plants[k] > 0.92 * K.max) s.mulm = clamp(s.mulm + 0.004 * h, 0, 1)
    }
    for (const k of Object.keys(FLOATER)) {
      s.floaters[k] = clamp(s.floaters[k] + FLOATER[k] * food * s.floaters[k] * (1 - s.floaters[k]) * h, 0.03, 1)
      uptake += 0.03 * s.floaters[k] * food
    }
    // The film: it grows on what the plants leave, in what light the
    // floaters let through, and the grazers take it down.
    const grazers = P.ramshorn + 0.6 * P.shrimp + 2 * P.mystery + 4
    s.film = clamp(s.film + (0.5 * food * (1 - 0.7 * sh) * (0.04 + s.film) * (1 - s.film) - 0.006 * grazers * s.film) * h, 0, 1)
    s.mulm = clamp(s.mulm + (0.02 * s.fedAt + 0.004 * s.litter - 0.0025 * (P.scud + 0.5 * P.shrimp) * s.mulm - 0.03 * s.mulm) * h, 0, 1)
    s.n = clamp(s.n + (waste + 0.02 * s.mulm - uptake - 0.02 * s.film * food) * h, 0, 2)
    s.tannin = clamp(s.tannin - 0.05 * s.tannin * h, 0, 1)
    s.cloud = clamp(s.cloud - 0.12 * s.cloud * h, 0, 1)
    s.evap = clamp(s.evap + 0.12 * h, 0, 4)
    // An almond leaf falls now and then, and old ones rot away.
    if (s.day >= s.leafAt) {
      s.litter = Math.min(5, s.litter + 1)
      s.tannin = clamp(s.tannin + 0.3, 0, 1)
      s.leafAt = s.day + 9 + 6 * ((s.day * 7.3) % 1)
      if (s.litter >= 5) s.litter = 3
      note(s, 'leaf-fall')
    }
    // The keeper trims a choked tank, and tops it up, about weekly.
    const choked = s.plants.rotala > 1.42 || s.plants.hornwort > 1.5 || sh > 0.8
    if (choked && s.day - s.trimAt > 5) trim(s)
    if (s.evap >= 3.5) change(s)
    // Guppies: fry drop by food, hide by cover, grow up in 20 days. Old
    // fish go, a few a month, more in a crowd.
    const A = s.acc
    A.fry += 0.045 * P.guppy * (0.4 + 0.6 * Math.min(1, s.fedAt)) * (1 - P.guppy / (MOST.guppy + 6)) * h
    while (A.fry >= 1 && P.fry < MOST.fry) { A.fry--; P.fry++; note(s, 'fry') }
    A.fry = Math.min(A.fry, 2)
    A.guppy += P.fry * (0.11 - 0.07 * cover(s)) * h
    while (A.guppy >= 1 && P.fry > 0) { A.guppy--; P.fry-- }
    A.grown += P.fry / 20 * h
    while (A.grown >= 1 && P.fry > 0 && P.guppy < MOST.guppy) { A.grown--; P.fry--; P.guppy++; note(s, 'grown') }
    A.grown = Math.min(A.grown, 2)
    A.old += P.guppy * (0.004 + 0.02 * Math.max(0, P.guppy - 26) / 8) * h
    while (A.old >= 1 && P.guppy > 6) { A.old--; P.guppy--; s.mulm = clamp(s.mulm + 0.03, 0, 1); note(s, 'passing') }
    // The small things follow their food: shrimp the film and mulm,
    // ramshorns the leftovers, scuds the mulm.
    const toward = (k, cap, r) => {
      A[k] += r * (cap - P[k]) * h
      while (A[k] >= 1 && P[k] < MOST[k]) { A[k]--; P[k]++ }
      while (A[k] <= -1 && P[k] > 2) { A[k]++; P[k]-- }
    }
    toward('shrimp', 5 + 22 * (0.6 * s.film + 0.4 * s.mulm) + 6 * jungle(s), 0.07)
    toward('ramshorn', 2 + 9 * s.fedAt + 8 * s.film, 0.12)
    toward('scud', 3 + 30 * s.mulm, 0.1)
    // Clutches: the mystery snail's pink eggs over the waterline, two
    // weeks to hatch, and the cories' on the glass, mostly eaten.
    if (!s.clutch.some(c => c.kind === 'mystery') && P.mystery >= 2 && (s.day * 3.1) % 12 < h * 3.1) { s.clutch.push({ kind: 'mystery', day: s.day }); note(s, 'snail-eggs') }
    for (let k = s.clutch.length - 1; k >= 0; k--) {
      const c = s.clutch[k]
      const age = s.day - c.day
      if (c.kind === 'mystery' && age > 14) { s.clutch.splice(k, 1); if (P.mystery < MOST.mystery) { P.mystery++; note(s, 'snail-hatch') } else if (P.mystery > 3) P.mystery-- } else if (c.kind === 'cory' && age > 5) { s.clutch.splice(k, 1); if (P.cory < MOST.cory && cover(s) > 0.5) { P.cory++; note(s, 'cory-fry') } }
    }
    // The lotus flowers for a night or two once it is grown.
    if (s.flower > 0) s.flower = Math.max(0, s.flower - h)
    else if (s.plants['tiger-lotus'] > 1.2 && (s.day * 1.7) % 23 < h * 1.7) { s.flower = 1.5; note(s, 'lotus-flower') }
    s.day += h
  }

  // Advance by tank days.
  function advance (s, days) {
    let left = Math.max(0, days)
    while (left > 1e-9) {
      const h = Math.min(STEP, left)
      sub(s, h)
      left -= h
    }
    return s
  }
  // Advance to the wall clock now, ms: a tank day each real hour, an
  // absence caught up to CATCHUP days at most.
  function tick (s, now) {
    const days = clamp((now - s.wall) / DAY_MS, 0, CATCHUP)
    s.wall = now
    return advance(s, days)
  }
  // The lamp by the local clock, hours in 0 to 24: 0 dark, 1 full, with
  // an hour's dawn from 8 and dusk to 21, and a little moonlight.
  function lamp (hours) {
    const up = clamp(hours - 8, 0, 1)
    const down = clamp(21 - hours, 0, 1)
    return 0.06 + 0.94 * Math.min(up, down)
  }

  const api = { DAY_MS, CATCHUP, PLANT, FLOATER, MOST, fresh, load, advance, tick, trim, change, feed, shade, cover, jungle, lamp }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.VizAquariumEco = api
})(this)
