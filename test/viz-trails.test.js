'use strict'
// Trails (decision 0015): Fluoddity's rule on a wrapped flow trail. The
// rule treats left and right alike, the world stays bounded at rest and
// under a busy session, a seed gives one history, a stop and a click
// select a parent, and the pointer paints flow.
const test = require('node:test')
const assert = require('node:assert/strict')
const T = require('../app/viz/trails')

const { GRID_W: W, GRID_H: H, COHORTS, RULE_LEN, DEFAULTS: P } = T

test('trails: the rule on mirrored sensors gives the mirrored steer', () => {
  const rand = T.rng(17)
  const a = new Float64Array(4)
  const b = new Float64Array(4)
  let lateral = 0
  for (let r = 0; r < 12; r++) {
    const rule = T.mutate(T.randomRule(rand), 0.8, rand)
    assert.equal(rule.length, RULE_LEN)
    for (let k = 0; k < 40; k++) {
      const [la, ll, ra, rl] = [0, 1, 2, 3].map(() => 6 * rand() - 3)
      T.steer(rule, la, ll, ra, rl, a)
      // The mirror swaps the sensors and negates their lateral parts.
      T.steer(rule, ra, -rl, la, -ll, b)
      assert.ok(Math.abs(b[0] - a[0]) < 1e-6, `axial force ${a[0]} against ${b[0]}`)
      assert.ok(Math.abs(b[1] + a[1]) < 1e-6, `lateral force ${a[1]} against ${b[1]}`)
      assert.ok(Math.abs(b[2] - a[2]) < 1e-6, `axial strafe ${a[2]} against ${b[2]}`)
      assert.ok(Math.abs(b[3] + a[3]) < 1e-6, `lateral strafe ${a[3]} against ${b[3]}`)
      lateral = Math.max(lateral, Math.abs(a[1]))
    }
    // A symmetric reading turns neither way.
    T.steer(rule, 0.7, 0.4, 0.7, -0.4, a)
    assert.ok(Math.abs(a[1]) < 1e-6 && Math.abs(a[3]) < 1e-6, `symmetric reading turns by ${a[1]}, strafes by ${a[3]}`)
  }
  assert.ok(lateral > 0.1, `the rule never turns: ${lateral}`)
})

// Every entity on the torus, every speed finite and at most the limit,
// every cell of the trail finite.
function bounded (w, what) {
  const total = w.N + T.SUB_N
  for (let i = 0; i < total; i++) {
    assert.ok(w.px[i] >= 0 && w.px[i] < W && w.py[i] >= 0 && w.py[i] < H, `${what}: entity ${i} at ${w.px[i]}, ${w.py[i]}`)
    const s = Math.hypot(w.vx[i], w.vy[i])
    assert.ok(Number.isFinite(s) && s <= w.P.MAX_SPEED + 1e-4, `${what}: entity ${i} at speed ${s}`)
  }
  for (const ch of ['tx', 'ty', 'td', 'tr', 'tg', 'tb']) {
    for (const v of w[ch]) assert.ok(Number.isFinite(v), `${what}: ${ch} ${v}`)
  }
}

test('trails: bounded and wrapped at idle, and under a heavy session with every event', () => {
  const idle = T.world({ seed: 3, n: 1500 })
  idle.calm = 1
  for (let k = 0; k < 240; k++) idle.step()
  bounded(idle, 'idle')
  assert.ok(idle.metrics().speed < 0.2, `idle speed ${idle.metrics().speed}`)

  const busy = T.world({ seed: 4, n: 1500 })
  busy.force = 2
  busy.gain = 2
  for (let k = 0; k < 480; k++) {
    if (k % 12 === 0) busy.event(1 + (k / 12) % 6, (k / 12) % 7)
    busy.step()
  }
  bounded(busy, 'busy')
  const m = busy.metrics()
  assert.ok(m.speed > 0.05, `busy speed ${m.speed}`)
})

test('trails: the grid density stays bounded by what the entities can leave', () => {
  const w = T.world({ seed: 9, n: 1500 })
  w.force = 2
  w.gain = 2
  for (let k = 0; k < 400; k++) {
    w.calm = k < 200 ? 0 : 1
    if (k % 20 === 0) w.event(1 + (k / 20) % 6, k % 6)
    w.step()
  }
  // A step leaves at most one a live entity, plus the strokes' paint,
  // and keeps at most PERSIST_IDLE of the grid.
  const each = w.N + T.SUB_N + 6 * 25
  let sum = 0
  for (const d of w.td) {
    assert.ok(d >= 0 && Number.isFinite(d))
    sum += d
  }
  assert.ok(sum > 0 && sum <= each / (1 - P.PERSIST_IDLE), `density ${sum}`)
})

test('trails: a seed gives one mutation and one history, another seed another', () => {
  const parent = T.randomRule(T.rng(5))
  const a = T.mutate(parent, 0.3, T.rng(11))
  const b = T.mutate(parent, 0.3, T.rng(11))
  const c = T.mutate(parent, 0.3, T.rng(12))
  assert.deepEqual(Array.from(a), Array.from(b))
  assert.notDeepEqual(Array.from(a), Array.from(c))
  assert.notDeepEqual(Array.from(a), Array.from(parent))
  for (let k = 0; k < RULE_LEN; k++) {
    const lim = k % 8 < 4 ? P.FREQ_LIM : P.AMP_LIM
    assert.ok(Math.abs(a[k]) <= lim, `parameter ${k}: ${a[k]}`)
  }
  const run = seed => {
    const w = T.world({ seed, n: 600 })
    for (let k = 0; k < 60; k++) {
      if (k === 10) w.event(2, 3)
      if (k === 30) w.event(3)
      w.step()
    }
    return [Array.from(w.px), Array.from(w.rules[3]), Array.from(w.goals[0])]
  }
  assert.deepEqual(run(21), run(21))
  assert.notDeepEqual(run(21), run(22))
})

test('trails: a tool call retargets its cohort and blooms it, a prompt retargets all', () => {
  const w = T.world({ seed: 6, n: 600 })
  const before = w.goals.map(g => Array.from(g))
  w.event(2, 4)
  for (let c = 0; c < COHORTS; c++) {
    if (c === 4) assert.notDeepEqual(Array.from(w.goals[c]), before[c])
    else assert.deepEqual(Array.from(w.goals[c]), before[c])
  }
  assert.equal(w.newest, 4)
  const mid = w.goals.map(g => Array.from(g))
  w.event(3)
  for (let c = 0; c < COHORTS; c++) assert.notDeepEqual(Array.from(w.goals[c]), mid[c])
  // The rules ease toward the goals, not jump.
  const r0 = Array.from(w.rules[0])
  w.step()
  const d1 = r0.reduce((s, v, k) => s + Math.abs(w.rules[0][k] - v), 0)
  const dg = r0.reduce((s, v, k) => s + Math.abs(w.goals[0][k] - v), 0)
  assert.ok(d1 > 0 && d1 < 0.1 * dg, `a step moved the rule ${d1} of ${dg}`)
})

test('trails: a stop and a click each pick a cohort as the parent', () => {
  const w = T.world({ seed: 8, n: 1200 })
  for (let k = 0; k < 120; k++) w.step()
  const c = w.select()
  assert.ok(Number.isInteger(c) && c >= 0 && c < COHORTS, `selected ${c}`)
  assert.equal(w.selected, c)
  assert.deepEqual(Array.from(w.parent), Array.from(w.rules[c]))
  assert.equal(w.hazard, 0)
  // A click on an entity picks its cohort.
  const i = 7
  const picked = w.pick(w.px[i], w.py[i])
  assert.equal(picked, w.cohort[i])
  assert.equal(w.selected, w.cohort[i])
  assert.deepEqual(Array.from(w.parent), Array.from(w.rules[picked]))
})

test('trails: the pointer brush lays flow along the drag', () => {
  const w = T.world({ seed: 10, n: 600 })
  const tx0 = Array.from(w.tx)
  const ty0 = Array.from(w.ty)
  w.brush(40, 50, 70, 50)
  let along = 0
  let across = 0
  for (let i = 0; i < w.tx.length; i++) {
    along += w.tx[i] - tx0[i]
    across += Math.abs(w.ty[i] - ty0[i])
  }
  assert.ok(along > 10, `flow along the drag ${along}`)
  assert.ok(across < 1e-3 * along, `flow across the drag ${across}`)
  assert.ok(w.td[50 * W + 55] > 0, 'the path has density')

  // The mode: a drag paints, a press without a move picks.
  const canvas = { width: 384, height: 216, getContext: () => ({}) }
  const mode = T.create(canvas)
  const sum = () => mode.world.tx.reduce((s, v) => s + v, 0)
  const s0 = sum()
  mode.pointer('down', 100, 100, true)
  mode.pointer('move', 140, 100, true)
  mode.pointer('move', 180, 100, true)
  mode.pointer('up', 180, 100, false)
  assert.ok(sum() - s0 > 5, `a drag left flow ${sum() - s0}`)
  mode.pointer('down', 200, 120, true)
  mode.pointer('up', 200, 120, false)
  const p = mode.probe()
  assert.equal(p.presses, 2)
  assert.equal(p.strokes, 1)
  assert.equal(p.picks, 1)
  assert.ok(p.selected >= 0 && p.selected < COHORTS)
  mode.pointer('wheel', 200, 120, false, 1)
})

test('trails: the mode runs as many steps a second at 15 frames a second as at 60', () => {
  const rate = (fps, busy) => {
    const canvas = { width: 384, height: 216, getContext: () => ({}) }
    const mode = T.create(canvas)
    const synth = { level: { bass: 1, treble: 0.5, busy, idle: 0 }, since: () => [] }
    for (let k = 0; k < 2 * fps; k++) mode.draw(synth, 1 / fps)
    return mode.probe().steps / 2
  }
  for (const busy of [0, 1]) {
    const slow = rate(15, busy)
    const fast = rate(60, busy)
    const want = P.STEP_HZ + busy * P.BUSY_HZ
    assert.ok(Math.abs(slow - want) <= 1 && Math.abs(fast - want) <= 1, `busy ${busy}: ${slow} steps a second at 15 fps, ${fast} at 60, want ${want}`)
  }
})

test('trails: the picture neither collapses, nor goes even, nor races', () => {
  for (const seed of [1, 2, 3]) {
    const w = T.world({ seed })
    for (let k = 0; k < 600; k++) {
      if (k === 200) w.event(2, 1)
      if (k === 300) w.event(3)
      w.step()
    }
    const m = w.metrics()
    assert.ok(m.cv > 0.5, `seed ${seed}: density cv ${m.cv}, an even sheet`)
    assert.ok(m.head < 0.5, `seed ${seed}: ${m.head} of the density in a hundredth of the cells`)
    assert.ok(m.fast < 0.3, `seed ${seed}: ${m.fast} of the entities at the limit`)
  }
})
