'use strict'
// The Home aquarium's slow ecology (app/viz/aquarium-eco.js): a tank
// left alone for a year stays alive and within bounds, grows from sparse
// to jungle, heavy feeding booms the snails and the film, the clock
// catches up an absence to its cap, and the state survives JSON.
const test = require('node:test')
const assert = require('node:assert')
const E = require('../app/viz/aquarium-eco')

const bounded = (s, what) => {
  for (const k of ['n', 'film', 'mulm', 'tannin', 'cloud', 'evap']) assert.ok(Number.isFinite(s[k]) && s[k] >= 0 && s[k] <= 4, what + ': ' + k + ' ' + s[k])
  for (const [k, v] of Object.entries(s.pop)) assert.ok(Number.isInteger(v) && v >= 0 && v <= E.MOST[k], what + ': ' + k + ' ' + v)
  for (const [k, v] of Object.entries(s.plants)) assert.ok(v >= 0.2 && v <= E.PLANT[k].max, what + ': ' + k + ' ' + v)
}

test('eco: a tank left alone for a year stays alive and within bounds', () => {
  const s = E.fresh(0)
  const seen = { guppy: new Set(), ramshorn: new Set(), shrimp: new Set() }
  for (let d = 0; d < 365; d++) {
    E.advance(s, 1)
    bounded(s, 'day ' + d)
    for (const k of Object.keys(seen)) seen[k].add(s.pop[k])
    assert.ok(s.pop.guppy >= 6 && s.pop.shrimp >= 2 && s.pop.cory >= 8, 'day ' + d + ': ' + JSON.stringify(s.pop))
    assert.ok(s.film < 0.9, 'day ' + d + ': the glass is green, film ' + s.film.toFixed(2))
  }
  // It moves: the numbers are not one value all year.
  for (const k of Object.keys(seen)) assert.ok(seen[k].size >= 3, k + ' took only ' + [...seen[k]].join(','))
  const kinds = new Set(s.log.map(e => e.kind))
  assert.ok(kinds.size >= 4, 'log holds only ' + [...kinds].join(','))
})

test('eco: a new tank grows to a jungle in about a week of use', () => {
  const s = E.fresh(0)
  const j0 = E.jungle(s)
  E.advance(s, 24 * 7)
  assert.ok(j0 < 0.05 && E.jungle(s) > 0.5, 'jungle ' + j0.toFixed(2) + ' to ' + E.jungle(s).toFixed(2))
  assert.ok(s.cloud < 0.05)
})

test('eco: heavy feeding booms the ramshorns and the film', () => {
  const run = fed => { const s = E.fresh(0); for (let d = 0; d < 40; d++) { if (fed) for (let k = 0; k < 6; k++) E.feed(s); E.advance(s, 1) } return s }
  const lean = run(false)
  const rich = run(true)
  assert.ok(rich.pop.ramshorn > lean.pop.ramshorn + 3, 'ramshorns ' + lean.pop.ramshorn + ' lean, ' + rich.pop.ramshorn + ' rich')
  assert.ok(rich.film > lean.film, 'film ' + lean.film.toFixed(3) + ' lean, ' + rich.film.toFixed(3) + ' rich')
})

test('eco: the clock runs a tank day an hour and caps an absence', () => {
  const s = E.fresh(1000)
  E.tick(s, 1000 + 3 * E.DAY_MS)
  assert.ok(Math.abs(s.day - 3) < 1e-6)
  E.tick(s, s.wall + 400 * E.DAY_MS)
  assert.ok(Math.abs(s.day - 3 - E.CATCHUP) < 1e-6, 'day ' + s.day)
  E.tick(s, s.wall - 5000)
  assert.ok(Math.abs(s.day - 3 - E.CATCHUP) < 1e-6, 'a clock set back moved the tank')
})

test('eco: the state survives JSON, and junk makes a new tank', () => {
  const s = E.advance(E.fresh(0), 30)
  const back = E.load(JSON.parse(JSON.stringify(s)), 0)
  assert.deepStrictEqual(E.advance(back, 10), E.advance(s, 10))
  for (const junk of [null, 7, {}, { v: 1 }, { v: 2, pop: {}, plants: {}, day: 1 }]) assert.strictEqual(E.load(junk, 5).day, 0)
})

test('eco: a water change and a trim do what the keeper means', () => {
  const s = E.advance(E.fresh(0), 60)
  s.evap = 2
  const n = s.n
  E.change(s)
  assert.ok(s.n < n && s.evap === 0 && s.clutch.some(c => c.kind === 'cory'))
  s.plants.rotala = 1.4
  E.trim(s)
  assert.ok(s.plants.rotala <= 0.85)
})

test('eco: the lamp follows the clock', () => {
  assert.ok(E.lamp(3) < 0.1 && E.lamp(12) === 1 && E.lamp(8.5) > 0.4 && E.lamp(8.5) < 0.6 && E.lamp(23) < 0.1)
})
