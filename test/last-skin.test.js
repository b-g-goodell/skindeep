'use strict'
// The last skin used: one record per window, the newest wins, a race
// within RACE_MS of the newest offers every skin it names.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const last = require('../app/skins/last')
const common = require('./helpers/common')

// A records directory not made yet, in a temp dir.
const tempDir = t => path.join(common.tempDir(t, 'last-skin-test-'), 'last-skins')

test('no record: nothing to pick', t => {
  assert.strictEqual(last.pick(last.read(tempDir(t))), null)
})

test('a window\'s own switches: its newest record alone counts', t => {
  const d = tempDir(t)
  last.record(d, 100, 'deck', 1000)
  last.record(d, 100, 'phosphor', 1500)
  assert.deepStrictEqual(last.read(d), [{ pid: 100, t: 1500, spec: 'phosphor' }])
  assert.deepStrictEqual(last.pick(last.read(d)), { spec: 'phosphor' })
})

// Records of [pid, skin, time], and the pick they give.
const PICKS = [
  ['windows apart by more than the race window: the newest wins',
    [[100, 'deck', 1000], [200, '/home/u/my-skin', 1000 + last.RACE_MS + 1]], { spec: '/home/u/my-skin' }],
  ['windows within the race window with different skins: every skin, newest first, once',
    [[100, 'deck', 10000], [200, 'phosphor', 12000], [300, 'deck', 13000], [400, 'old', 1000]], { choices: ['deck', 'phosphor'] }],
  ['windows within the race window with one skin: no question',
    [[100, 'deck', 10000], [200, 'deck', 10001]], { spec: 'deck' }]
]
for (const [name, records, want] of PICKS) {
  test(name, t => {
    const d = tempDir(t)
    for (const [pid, spec, at] of records) last.record(d, pid, spec, at)
    assert.deepStrictEqual(last.pick(last.read(d)), want)
  })
}

test('prune keeps the race window, forget keeps nothing, a torn file is skipped', t => {
  const d = tempDir(t)
  last.record(d, 100, 'deck', 1000)
  last.record(d, 200, 'phosphor', 20000)
  last.record(d, 300, 'deck', 19000)
  fs.writeFileSync(path.join(d, '400'), '{"t": 3')
  last.prune(d, last.read(d))
  assert.deepStrictEqual(last.read(d).map(r => r.pid), [200, 300])
  last.forget(d)
  assert.deepStrictEqual(fs.readdirSync(d), [])
})
