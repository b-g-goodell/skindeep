'use strict'
const test = require('node:test')
const assert = require('node:assert')
const path = require('node:path')
const vm = require('node:vm')
const fs = require('node:fs')

const WIDGETS_PATH = path.join(__dirname, '..', 'app', 'renderer', 'widgets.js')

// Minimal DOM harness that counts every textContent, attribute, style and
// classList mutation on created elements.
function makeDom () {
  const counts = { text: 0, attr: 0, style: 0, cls: 0 }
  const total = () => counts.text + counts.attr + counts.style + counts.cls
  const reset = () => { counts.text = counts.attr = counts.style = counts.cls = 0 }

  function makeEl (tag) {
    const attrs = new Map()
    const classes = new Set()
    const styleObj = {}
    const children = []
    let text = ''
    const el = {
      tagName: tag.toUpperCase(),
      dataset: {},
      children,
      parentElement: null,
      offsetLeft: 0,
      offsetTop: 0,
      offsetWidth: 100,
      offsetHeight: 20,
      clientWidth: 100,
      clientHeight: 20,
      get className () { return [...classes].join(' ') },
      set className (v) {
        classes.clear()
        for (const c of String(v || '').split(/\s+/).filter(Boolean)) classes.add(c)
      },
      classList: {
        add (...cs) { for (const c of cs) classes.add(c) },
        remove (...cs) { for (const c of cs) classes.delete(c) },
        contains (c) { return classes.has(c) },
        toggle (c, force) {
          counts.cls++
          const on = force === undefined ? !classes.has(c) : !!force
          if (on) classes.add(c)
          else classes.delete(c)
          return on
        },
        [Symbol.iterator] () { return classes[Symbol.iterator]() }
      },
      style: new Proxy(styleObj, {
        set (target, prop, value) {
          counts.style++
          target[prop] = value
          return true
        }
      }),
      get textContent () { return text },
      set textContent (v) {
        counts.text++
        text = String(v)
        if (text === '') children.length = 0
      },
      setAttribute (k, v) {
        counts.attr++
        attrs.set(k, String(v))
      },
      getAttribute (k) { return attrs.get(k) },
      appendChild (child) {
        child.parentElement = el
        children.push(child)
        return child
      },
      append (...nodes) {
        for (const n of nodes) el.appendChild(n)
      },
      addEventListener () {},
      querySelector (sel) {
        const parts = sel.trim().split(/\s+/)
        const match = (node, cls) => node.classList.contains(cls.slice(1))
        function find (root, idx) {
          for (const ch of root.children) {
            if (match(ch, parts[idx])) {
              if (idx === parts.length - 1) return ch
              const sub = find(ch, idx + 1)
              if (sub) return sub
            }
            const deep = find(ch, idx)
            if (deep) return deep
          }
          return null
        }
        return find(el, 0)
      }
    }
    return el
  }

  const document = {
    createElement: tag => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag)
  }
  return { document, counts, total, reset }
}

function loadWidgets () {
  const dom = makeDom()
  const win = { skinned: { toggleDial () {} } }
  const sandbox = {
    window: win,
    document: dom.document,
    performance: { now: () => 0 },
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    Date,
    JSON,
    isFinite
  }
  vm.runInNewContext(fs.readFileSync(WIDGETS_PATH, 'utf8'), sandbox, { filename: WIDGETS_PATH })
  return { Widgets: win.Widgets, dom }
}

test('Spring snaps to target and reports moving() false once settled', () => {
  const { Widgets } = loadWidgets()
  const sp = new Widgets.Spring(1, 3)
  sp.set(0)
  assert.strictEqual(typeof sp.moving, 'function')
  assert.strictEqual(sp.moving(), false)
  sp.set(50)
  assert.strictEqual(sp.moving(), true)
  for (let i = 0; i < 120; i++) sp.step(1 / 60)
  assert.strictEqual(sp.moving(), false)
  assert.strictEqual(sp.v, 50)
  assert.strictEqual(sp.vel, 0)
})

test('settled widgets perform zero DOM writes on idle frames and return false', () => {
  const { Widgets, dom } = loadWidgets()
  const list = [
    Widgets.gauge({ id: 'g', bind: 'context.used_pct', format: 'pct', max: 100 }),
    Widgets.needle({ id: 'n', bind: 'tokens.out_rate', max: 150 }),
    Widgets.knob({ id: 'k', bind: 'proc.cpu_pct', max: 100 }),
    Widgets.bar({ id: 'b1', bind: 'context.used_pct', max: 100 }),
    Widgets.bar({ id: 'b2', bind: 'proc.cpu_pct', orientation: 'vertical', segments: 14, max: 100 }),
    Widgets.led({ id: 'l1', bind: 'state.busy', on: 1 }),
    Widgets.led({ id: 'l2', bind: 'event.tool', pulse: true, pulseMs: 250 }),
    Widgets.led({ id: 'l3', bind: 'agents.active', on: 1, blink: 450 }),
    Widgets.readout({ id: 'r1', bind: 'tokens.in', format: 'tokens' }),
    Widgets.readout({ id: 'r2', bind: 'model.name', format: 'text' }),
    Widgets.sprite({ id: 's1', bind: 'context.used_pct', sheetUrl: 'skin://deck/s.png', frames: 28, max: 100 }),
    Widgets.limits({ id: 'lim', bind: 'limits.items', meter: 'bar', segments: 10, max: 100 })
  ]

  const snap = {
    'context.used_pct': 42,
    'tokens.out_rate': 25,
    'proc.cpu_pct': 18,
    'state.busy': 0,
    'event.tool': 3,
    'agents.active': 0,
    'tokens.in': 12500,
    'model.name': null,
    'limits.items': [{ key: '5h', label: '5h', window: '5h', pct: 30, resets_at: Date.now() / 1000 + 3600 }]
  }
  for (const w of list) w.update(snap, 0)

  // Advance enough frames for every spring and pulse to settle.
  let t = 0
  for (let i = 0; i < 180; i++) {
    t += 16.67
    for (const w of list) w.frame(t, 0.01667)
  }

  dom.reset()
  for (let i = 0; i < 60; i++) {
    t += 16.67
    for (const w of list) {
      const moving = w.frame(t, 0.01667)
      assert.strictEqual(moving, false, `widget ${w.el.dataset.id} should be settled`)
    }
  }
  assert.strictEqual(dom.total(), 0, `expected 0 DOM writes while idle, saw ${JSON.stringify(dom.counts)}`)
})

test('duration readout updates once per second without spinning a spring', () => {
  const { Widgets, dom } = loadWidgets()
  const clock = Widgets.readout({ id: 'clock', bind: 'session.clock_s', format: 'duration' })
  clock.update({ 'session.clock_s': 65 }, 0)
  assert.strictEqual(clock.frame(16, 0.016), false)

  clock.update({ 'session.clock_s': 66 }, 1000)
  dom.reset()
  assert.strictEqual(clock.frame(1016, 0.016), false)
  assert.strictEqual(dom.counts.text, 1)
  assert.strictEqual(clock.el.querySelector('.value').textContent, '1:06')

  dom.reset()
  for (let i = 0; i < 60; i++) {
    assert.strictEqual(clock.frame(1032 + i * 16, 0.016), false)
  }
  assert.strictEqual(dom.total(), 0)
})
