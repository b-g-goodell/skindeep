'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const store = require('../app/aquarium-store')
const E = require('../app/viz/aquarium-eco')

test('aquarium store: a tank written is read back, part by part, and junk is an empty record', () => {
  const d = fs.mkdtempSync(path.join(process.env.XDG_RUNTIME_DIR || os.tmpdir(), 'aquarium-store-'))
  try {
    assert.deepStrictEqual(store.read(d), { eco: null, sound: false })
    const eco = E.advance(E.fresh(0), 40)
    assert.ok(store.write(d, { eco }))
    assert.ok(store.write(d, { sound: true }))
    const got = store.read(d)
    assert.strictEqual(got.sound, true)
    assert.deepStrictEqual(got.eco, JSON.parse(JSON.stringify(eco)))
    assert.ok(JSON.stringify(eco).length < store.MOST / 4, 'a tank is far under the bound')
    assert.strictEqual(store.write(d, { eco: { big: 'x'.repeat(store.MOST) } }), false)
    assert.strictEqual(store.write(d, 'junk'), false)
    assert.strictEqual(store.read(d).eco.day, eco.day)
    fs.writeFileSync(path.join(d, 'tank.json'), '{"eco": [1], "sound": "yes"')
    assert.deepStrictEqual(store.read(d), { eco: null, sound: false })
    assert.strictEqual(store.dir({ XDG_STATE_HOME: '/s' }), '/s/claude-skins/aquarium')
  } finally {
    fs.rmSync(d, { recursive: true, force: true })
  }
})
