'use strict'
// The Home aquarium's simulation (app/viz/aquarium.js), seeded: nothing
// leaves the water, the bettas chase and never take a guppy, a chase alarms
// the school, food is found and eaten, and a run repeats.
const test = require('node:test')
const assert = require('node:assert')
const { rng } = require('../app/viz/flock')
const { TANK, SCHOOL, ANCHOR, HARDSCAPE, PLANTS, GEAR, bed, woodAt, world } = require('../app/viz/aquarium')

const WORK = { bass: 0.5, treble: 0.5, busy: 1, idle: 0 }
const run = (w, secs, L = WORK) => { for (let k = 0; k < secs * 20; k++) w.advance(0.05, L) }
const inside = (w, what) => {
  const f = w.flock
  for (let i = 0; i < f.n; i++) {
    const [x, y, z] = [f.pos[3 * i], f.pos[3 * i + 1], f.pos[3 * i + 2]]
    assert.ok(x >= 0 && x <= TANK.w && y >= 0 && y <= TANK.d && z >= bed(x) && z <= w.level, what + ': guppy ' + i + ' at ' + [x, y, z].map(v => v.toFixed(1)))
  }
  for (const a of [...w.all(), ...w.bettas]) assert.ok(a.x >= 0 && a.x <= TANK.w && a.y >= 0 && a.y <= TANK.d && a.z >= bed(a.x) - 1e-9 && a.z <= w.level + 1e-9 && [a.x, a.y, a.z].every(Number.isFinite), what + ': ' + (a.sp || a.id) + ' at ' + [a.x, a.y, a.z].map(v => v.toFixed(1)))
}

test('aquarium: every animal stays in the water through every event', () => {
  const w = world(rng(11))
  const r = rng(5)
  for (let t = 0; t < 180; t += 3) {
    w.react({ kind: 1 + Math.floor(r() * 6), cls: Math.floor(r() * 6) })
    if (t % 30 === 0) w.tap(r() * TANK.w, 5 + r() * 30)
    run(w, 3, t > 120 ? { bass: 0, treble: 0, busy: 0, idle: 1 } : WORK)
    inside(w, 'at ' + (t + 3) + ' s')
  }
})

test('aquarium: the bettas chase and nip, and no guppy is ever taken', () => {
  const w = world(rng(3))
  run(w, 5)
  for (let k = 0; k < 8; k++) { w.commotion(w.bettas[k % 2]); run(w, 12) }
  assert.strictEqual(w.count().guppies, SCHOOL)
  assert.ok(w.count().nips > 0, 'no nip in eight chases')
})

test('aquarium: a betta that turns on the school alarms it', () => {
  const w = world(rng(9))
  run(w, 5)
  const f = w.flock
  const fear = () => Array.from({ length: f.n }, (_, i) => f.fear[i]).reduce((a, b) => a + b, 0)
  const before = fear()
  const c = f.centre()
  Object.assign(w.bettas[0], { x: c.x, y: c.y, z: c.z })
  w.commotion(w.bettas[0])
  run(w, 1)
  assert.ok(fear() > before + 2, 'fear ' + before.toFixed(2) + ' to ' + fear().toFixed(2))
})

test('aquarium: food is found and eaten', () => {
  const w = world(rng(21))
  run(w, 5)
  w.feed(45)
  const dropped = w.food.length
  run(w, 35)
  assert.ok(w.count().fed >= 3, 'fed ' + w.count().fed + ' of ' + dropped)
})

test('aquarium: a seeded run repeats', () => {
  const go = () => { const w = world(rng(77)); for (let t = 0; t < 40; t += 4) { w.react({ kind: 1 + (t / 4) % 6, cls: t % 6 }); run(w, 4) } return JSON.stringify([w.count(), Array.from(w.flock.pos.slice(0, 30)), w.all().map(a => [a.x, a.y, a.z])]) }
  assert.strictEqual(go(), go())
})

test('aquarium: every anchor stands on the setting the drawing lays out', () => {
  const plant = sp => PLANTS.filter(p => p.sp.includes(sp))
  for (const a of ANCHOR) {
    const where = a.kind + ' at ' + [a.x, a.y, a.z].map(v => v.toFixed(1))
    if (a.kind === 'wood' || a.kind === 'twig') {
      const w = woodAt(a.x, a.z)
      assert.ok(w && Math.abs(w.z + w.w / 2 - a.z) < 1 && Math.abs(w.y - a.y) <= 3, where + ': no limb under it')
    } else if (a.kind === 'moss') {
      const w = woodAt(a.x)
      assert.ok(w && plant('java-moss').some(p => Math.abs(p.x - a.x) < p.spread / 2 && Math.abs(a.z - w.z - 1) < p.h / 2), where + ': no moss on the wood there')
    } else if (a.kind === 'stone') {
      assert.ok(HARDSCAPE.some(h => h.kind === 'stone' && Math.abs(h.x - a.x) < h.w / 2 && Math.abs(h.y - a.y) <= 2 && h.h === a.up), where + ': no stone of that height')
    } else if (['cholla', 'litter', 'marimo'].includes(a.kind)) {
      assert.ok([...HARDSCAPE, ...PLANTS].some(h => (h.kind || h.sp).includes(a.kind) && Math.abs(h.x - a.x) < 1.5 && Math.abs(h.y - a.y) < 1.5), where + ': nothing of that kind')
    } else if (['sword', 'anubias', 'lotus'].includes(a.kind)) {
      const ok = plant(a.kind).some(p => {
        const st = p.on && HARDSCAPE.find(h => h.id === p.on)
        const base = bed(p.x) + (st ? st.h : 0)
        return Math.abs(a.x - p.x) <= p.spread / 2 && Math.abs(a.y - p.y) <= 1.5 && a.z >= base && a.z <= base + p.h + 1
      })
      assert.ok(ok, where + ': outside the plant')
    } else assert.ok(a.x === 0.5 || a.x === TANK.w - 0.5 || a.y === 0.5, where + ': not on the glass')
  }
  for (const p of PLANTS) assert.ok(p.h > 0 || p.n > 0 || p.spread > 0, p.sp + ' carries no size')
  assert.ok(GEAR.length > 0)
})

test('aquarium: the animals come to agree with the ecology, and the plants with its growth', () => {
  const E = require('../app/viz/aquarium-eco')
  const { grow, PLANTED } = require('../app/viz/aquarium')
  const eco = E.fresh(0)
  const w = world(rng(4), eco)
  assert.deepStrictEqual([w.count().guppies, w.fry.length, w.shrimp.length, w.scuds.length], [eco.pop.guppy, eco.pop.fry, eco.pop.shrimp, eco.pop.scud])
  E.advance(eco, 120)
  run(w, 90)
  inside(w, 'after 120 tank days')
  assert.deepStrictEqual([w.count().guppies, w.fry.length, w.shrimp.length, w.ramshorns.length, w.scuds.length, w.cories.length + w.pygmies.length, w.mystery.length], [eco.pop.guppy, eco.pop.fry, eco.pop.shrimp, eco.pop.ramshorn, eco.pop.scud, eco.pop.cory, eco.pop.mystery])
  assert.ok(w.level < TANK.h || eco.evap === 0)
  const young = E.fresh(0)
  grow(young)
  const h0 = PLANTS.find(p => p.sp === 'rotala').h
  assert.ok(grow(eco))
  const h1 = PLANTS.find(p => p.sp === 'rotala').h
  assert.ok(h0 < PLANTED.find(p => p.sp === 'rotala').h && h1 > h0, 'rotala ' + h0 + ' young, ' + h1 + ' grown')
  w.react({ kind: 6 })
  assert.ok(eco.log.some(e => e.kind === 'water-change') && eco.log.some(e => e.kind === 'trim'))
  // Leave the plants as planted for the tests that follow.
  PLANTS.forEach((p, i) => Object.assign(p, PLANTED[i]))
})

test('aquarium: an animal the ecology has lost goes only in the dark, and a guppy is a fry grown', () => {
  const E = require('../app/viz/aquarium-eco')
  const eco = E.fresh(0)
  const w = world(rng(6), eco)
  const day = { bass: 0.5, treble: 0.5, busy: 1, idle: 0, night: 0 }
  const go = (L, secs) => { for (let k = 0; k < secs * 60; k++) w.advance(1 / 60, L) }
  const had = { guppies: w.count().guppies, shrimp: w.shrimp.length, scuds: w.scuds.length }
  eco.pop.guppy -= 3
  eco.pop.shrimp -= 2
  eco.pop.scud -= 2
  go(day, 30)
  assert.deepStrictEqual({ guppies: w.count().guppies, shrimp: w.shrimp.length, scuds: w.scuds.length }, had, 'none goes by day')
  go(Object.assign({}, day, { night: 1 }), 30)
  assert.deepStrictEqual({ guppies: w.count().guppies, shrimp: w.shrimp.length, scuds: w.scuds.length }, { guppies: eco.pop.guppy, shrimp: eco.pop.shrimp, scuds: eco.pop.scud })
  inside(w, 'after the dark')
  // A guppy more and a fry fewer: the fry becomes the guppy, by day.
  eco.pop.guppy++
  eco.pop.fry--
  const fry = w.fry.length
  go(day, 10)
  assert.deepStrictEqual([w.count().guppies, w.fry.length], [eco.pop.guppy, fry - 1])
})
