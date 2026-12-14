'use strict'
// Long-memory time-averaging for Gemini agents' visualizers: memoryFor
// detection, Viz.feed propagation, and Synth's asymmetric exponential
// moving average across silent waits.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')

const state = fs.mkdtempSync(path.join(os.tmpdir(), 'viz-synth-test-'))
process.env.XDG_STATE_HOME = state
test.after(() => fs.rmSync(state, { recursive: true, force: true }))

const { Viz, GEMINI_MEMORY_S, memoryFor } = require('../app/viz')
const { Synth, N } = require('../app/viz/synth')

function bus (values) {
  const b = { values, events: [] }
  b.get = n => b.values[n]
  b.drainEvents = () => { const e = b.events; b.events = []; return e }
  return b
}

test('memoryFor enables long-memory averaging for Antigravity and Gemini commands only', () => {
  assert.strictEqual(GEMINI_MEMORY_S, 90)
  assert.strictEqual(memoryFor('antigravity', ['agy']), GEMINI_MEMORY_S)
  assert.strictEqual(memoryFor('antigravity', ['agy', '--model', 'gemini-4-neon-high']), GEMINI_MEMORY_S)
  assert.strictEqual(memoryFor('plain', ['gemini']), GEMINI_MEMORY_S)
  assert.strictEqual(memoryFor('plain', ['/usr/local/bin/gemini']), GEMINI_MEMORY_S)
  assert.strictEqual(memoryFor('plain', ['gemini-cli']), GEMINI_MEMORY_S)
  assert.strictEqual(memoryFor('plain', ['my-agent', '--model', 'gemini-4-neon-high']), GEMINI_MEMORY_S)
  assert.strictEqual(memoryFor('plain', ['my-agent', '--model=gemini-4-carbon-high']), GEMINI_MEMORY_S)
  assert.strictEqual(memoryFor('claude', ['claude']), 0)
  assert.strictEqual(memoryFor('claude', ['claude', '--model', 'gemini-4-neon-high']), 0)
  assert.strictEqual(memoryFor('codex', ['codex']), 0)
  assert.strictEqual(memoryFor('plain', ['bash']), 0)
  assert.strictEqual(memoryFor(null, null), 0)
})

test('Viz.feed forwards each pane memory constant in the frame payload', () => {
  const a = bus({ 'pty.idle_s': 0, 'pty.out_bps': 500 })
  const b = bus({ 'pty.idle_s': 0, 'pty.out_bps': 500 })
  const tabs = [
    { id: 1, bus: a, active: true, pane: true, mem: GEMINI_MEMORY_S },
    { id: 2, bus: b, active: false, pane: true, mem: 0 }
  ]
  const sent = []
  const viz = new Viz(() => tabs, 't', { bounds: () => null, focus () {} })
  clearInterval(viz.timer)
  viz.win = { isDestroyed: () => false, webContents: { send: (ch, payload) => sent.push({ ch, payload }) } }
  viz.feed(1000)
  assert.strictEqual(sent.length, 1)
  assert.strictEqual(sent[0].ch, 'frame')
  assert.deepStrictEqual(sent[0].payload.p.map(p => [p.k, p.mem]), [[1, GEMINI_MEMORY_S], [2, 0]])
})

test('Synth with mem 0 preserves the fast idle ramp and rapid bass decay', () => {
  const s = new Synth()
  s.input({ n: [2000, 0, 0, 0, 0, 0, 0], e: [1, 0], mem: 0 })
  for (let i = 0; i < 60; i++) s.step(1 / 60)
  assert.ok(s.level.bass > 0.7, `bass ${s.level.bass}`)
  assert.strictEqual(s.level.idle, 0)
  for (let i = 0; i < 15 * 60; i++) {
    s.input({ n: [0, 0, i / 60, 0, 0, 0, 0], e: [], mem: 0 })
    s.step(1 / 60)
  }
  assert.ok(s.level.idle > 0.98, `default idle should reach 1 quickly, got ${s.level.idle}`)
  assert.ok(s.level.bass < 0.01, `default bass should decay quickly, got ${s.level.bass}`)
})

test('Synth with mem 90 holds activity across silent waits and settles gently after long silence', () => {
  const s = new Synth()
  const dt = 1 / 30
  // 2 s burst of output with an output event.
  for (let i = 0; i < 60; i++) {
    s.input({ n: [1500, 0, 0, 0, 0, 0, 0], e: i === 0 ? [1, 0] : [], mem: 90 })
    s.step(dt)
  }
  assert.ok(s.level.bass > 0.4, `burst bass ${s.level.bass}`)
  assert.ok(s.level.busy > 0.4, `burst busy ${s.level.busy}`)
  assert.strictEqual(s.level.idle, 0)

  // 60 s of complete silence while Neon waits on a subagent or build.
  for (let i = 0; i < 60 * 30; i++) {
    s.input({ n: [0, 0, (i + 1) * dt, 0, 0, 0, 0], e: [], mem: 90 })
    s.step(dt)
  }
  assert.ok(s.level.idle < 0.2, `after 60 s wait, idle should stay low, got ${s.level.idle}`)
  assert.ok(s.level.bass > 0.15, `after 60 s wait, bass should stay alive, got ${s.level.bass}`)
  assert.ok(s.level.busy > 0.2, `after 60 s wait, busy should stay alive, got ${s.level.busy}`)
  assert.strictEqual(s.quiet, 0, 'quiet clock waits out the memory window')

  // 180 s more (240 s total silence): settles gently to rest.
  for (let i = 0; i < 180 * 30; i++) {
    s.input({ n: [0, 0, 60 + (i + 1) * dt, 0, 0, 0, 0], e: [], mem: 90 })
    s.step(dt)
  }
  assert.ok(s.level.idle > 0.9, `after 240 s silence, idle should settle near 1, got ${s.level.idle}`)
  assert.ok(s.level.bass < 0.08, `after 240 s silence, bass should decay low, got ${s.level.bass}`)
  assert.ok(s.quiet > 140, `quiet should advance past memory window, got ${s.quiet}`)

  // Wakes up promptly when new output arrives.
  for (let i = 0; i < 30; i++) {
    s.input({ n: [800, 0, 0, 0, 0, 0, 0], e: i === 0 ? [1, 0] : [], mem: 90 })
    s.step(dt)
  }
  assert.ok(s.level.idle < 0.1, `idle should clear quickly on resume, got ${s.level.idle}`)
  assert.ok(s.level.bass > 0.3, `bass should wake promptly, got ${s.level.bass}`)
})

test('Synth with mem 90 counts child CPU during silent waits', () => {
  const s = new Synth()
  const dt = 1 / 30
  for (let i = 0; i < 90 * 30; i++) {
    s.input({ n: [0, 0, (i + 1) * dt, 0, 0, 50, 0], e: [], mem: 90 })
    s.step(dt)
  }
  assert.strictEqual(s.level.idle, 0, `active child CPU holds idle at 0, got ${s.level.idle}`)
  assert.strictEqual(s.quiet, 0)
  assert.ok(s.level.busy > 0.3, `active child CPU keeps busy alive, got ${s.level.busy}`)
  assert.ok(s.level.bass > 0.15, `active child CPU keeps bass alive, got ${s.level.bass}`)
})

test('Synth long-memory averaging is frame-rate independent', () => {
  function run (fps) {
    const s = new Synth()
    const dt = 1 / fps
    for (let i = 0; i < 2 * fps; i++) {
      s.input({ n: [1800, 0, 0, 0, 0, 0, 0], e: i === 0 ? [1, 0] : [], mem: 90 })
      s.step(dt)
    }
    for (let i = 0; i < 60 * fps; i++) {
      s.input({ n: [0, 0, (i + 1) * dt, 0, 0, 0, 0], e: [], mem: 90 })
      s.step(dt)
    }
    return { level: Object.assign({}, s.level), mem: Object.assign({}, s.mem) }
  }
  const slow = run(15)
  const fast = run(60)
  for (const k of ['bass', 'treble', 'busy', 'idle']) {
    const scale = Math.max(0.05, Math.abs(fast.level[k]))
    assert.ok(Math.abs(slow.level[k] - fast.level[k]) <= 0.02 * scale, `level.${k}: 15 fps ${slow.level[k]} vs 60 fps ${fast.level[k]}`)
  }
  for (const k of ['bass', 'treble', 'act']) {
    const scale = Math.max(0.05, Math.abs(fast.mem[k]))
    assert.ok(Math.abs(slow.mem[k] - fast.mem[k]) <= 0.02 * scale, `mem.${k}: 15 fps ${slow.mem[k]} vs 60 fps ${fast.mem[k]}`)
  }
})

test('Synth sound-output-only mode bypasses long-memory averaging', () => {
  const s = new Synth()
  s.input({ n: [2000, 0, 0, 0, 0, 0, 0], e: [1, 0], mem: 90 })
  for (let i = 0; i < 30; i++) s.step(1 / 30)
  assert.ok(s.level.bass > 0.5)
  const silence = new Float32Array(N)
  for (let i = 0; i < 60; i++) s.step(1 / 30, { src: 1, s: silence })
  assert.ok(s.level.bass < 0.02, `sound-only silence should drop quickly, got ${s.level.bass}`)
  assert.strictEqual(s.level.idle, 0)
})
