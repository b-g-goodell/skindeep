'use strict'
// The seven display widgets (decision 0007), the list (decision 0034)
// and the usage limits (decision 0011). Each returns
// { el, update(snapshot, now), frame(now, dt) }. Values move toward their
// targets with a damped spring. Parts carry stable class names that skin
// CSS styles, colours come from CSS custom properties.

const SVGNS = 'http://www.w3.org/2000/svg'

function svg (tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag)
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v)
  if (parent) parent.appendChild(e)
  return e
}

function div (cls, parent, text) {
  const e = document.createElement('div')
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  if (parent) parent.appendChild(e)
  return e
}

// Frame and metric writes touch the DOM only when the value changes,
// so idle widgets cost no layout or repaint.
function setText (node, v) {
  if (node.__text !== v) node.textContent = node.__text = v
}
function setAttr (el, k, v) {
  const m = el.__attrs || (el.__attrs = {})
  if (m[k] !== v) el.setAttribute(k, m[k] = v)
}
function setStyle (el, k, v) {
  const m = el.__styles || (el.__styles = {})
  if (m[k] !== v) el.style[k] = m[k] = v
}
function setClass (el, cls, on) {
  const m = el.__classes || (el.__classes = {})
  const b = !!on
  if (m[cls] !== b) {
    m[cls] = b
    el.classList.toggle(cls, b)
  }
}

function format (v, fmt) {
  if (v === null || v === undefined) return '--'
  if (typeof v === 'string' || fmt === 'text') return String(v)
  if (!isFinite(v)) return '--'
  if (Math.abs(v) < 1e-9) v = 0
  const f = fmt || 'int'
  if (f === 'int' && Math.round(v) === 0) return '0'
  if (f === 'int') return Math.round(v).toLocaleString('en-US')
  if (f.startsWith('fixed:')) return v.toFixed(Number(f.slice(6)))
  if (f === 'pct') return v.toFixed(1) + '%'
  if (f === 'usd') return '$' + v.toFixed(v < 10 ? 2 : 1)
  if (f === 'tokens') {
    if (Math.abs(v) < 1000) return String(Math.round(v))
    if (Math.abs(v) < 1e6) return (v / 1e3).toFixed(1) + 'k'
    return (v / 1e6).toFixed(2) + 'M'
  }
  if (f === 'duration') {
    const s = Math.max(0, Math.floor(v))
    const h = Math.floor(s / 3600)
    const m = Math.floor(s / 60) % 60
    const ss = String(s % 60).padStart(2, '0')
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
  }
  // Unix seconds to the time left until then.
  if (f === 'until') {
    const s = Math.floor(v - Date.now() / 1000)
    if (s <= 0) return 'now'
    const d = Math.floor(s / 86400)
    const h = Math.floor(s / 3600) % 24
    const m = Math.floor(s / 60) % 60
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${Math.max(1, m)}m`
  }
  if (f === 'bytes') {
    if (v < 1024) return Math.round(v) + ' B'
    if (v < 1048576) return (v / 1024).toFixed(1) + ' KB'
    return (v / 1048576).toFixed(1) + ' MB'
  }
  return String(v)
}

// Damped spring toward a target, frequency in Hz, damping 1 = critical.
class Spring {
  constructor (damping = 1, hz = 3) {
    this.v = null
    this.vel = 0
    this.target = null
    this.zeta = damping
    this.w = 2 * Math.PI * hz
  }

  set (t) {
    this.target = t
    if (this.v === null || t === null) { this.v = t; this.vel = 0 }
  }

  // Semi-implicit Euler in substeps of at most 1/240 s, so a slow frame
  // never makes the spring unstable. Snaps to exact rest once settled.
  step (dt) {
    if (this.v === null || this.target === null) return this.v
    if (this.v === this.target && this.vel === 0) return this.v
    const total = Math.min(Math.max(dt, 0), 0.1)
    const n = Math.max(1, Math.ceil(total * 240))
    const h = total / n
    for (let i = 0; i < n; i++) {
      const a = this.w * this.w * (this.target - this.v) - 2 * this.zeta * this.w * this.vel
      this.vel += a * h
      this.v += this.vel * h
    }
    if (Math.abs(this.target - this.v) <= 1e-4 && Math.abs(this.vel) <= 1e-4) {
      this.v = this.target
      this.vel = 0
    }
    return this.v
  }

  moving () {
    return this.v !== null && this.target !== null && (this.v !== this.target || this.vel !== 0)
  }
}

const DEG = Math.PI / 180

function polar (cx, cy, r, deg) {
  return [cx + r * Math.sin(deg * DEG), cy - r * Math.cos(deg * DEG)]
}

function arcPath (cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0)
  const [x1, y1] = polar(cx, cy, r, a1)
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

function base (spec, type) {
  const el = div(`w w-${type}${spec.class ? ' ' + spec.class : ''}`)
  el.dataset.id = spec.id
  const min = spec.min !== undefined ? spec.min : 0
  const max = spec.max !== undefined ? spec.max : 100
  const frac = v => v === null ? 0 : Math.max(0, Math.min(1, (v - min) / (max - min)))
  return { el, min, max, frac }
}

function labelled (el, spec) {
  if (spec.label) div('label', el, spec.label)
}

function valueOf (snap, name) {
  const v = snap[name]
  return v === undefined ? null : v
}

function gauge (spec) {
  const { el, frac } = base(spec, 'gauge')
  const a0 = spec.startAngle !== undefined ? spec.startAngle : -135
  const a1 = spec.endAngle !== undefined ? spec.endAngle : 135
  const th = spec.thickness !== undefined ? spec.thickness : 10
  const r = 50 - th / 2 - 2
  const s = svg('svg', { viewBox: '0 0 100 100', class: 'dial' }, el)
  svg('path', { d: arcPath(50, 50, r, a0, a1), class: 'track', fill: 'none', 'stroke-width': th, pathLength: 100 }, s)
  const fill = svg('path', { d: arcPath(50, 50, r, a0, a1), class: 'fill', fill: 'none', 'stroke-width': th, pathLength: 100, 'stroke-dasharray': '0 100' }, s)
  for (let i = 0; i <= (spec.ticks || 0) && spec.ticks; i++) {
    const a = a0 + (a1 - a0) * i / spec.ticks
    const [x0, y0] = polar(50, 50, r - th / 2 - 1, a)
    const [x1, y1] = polar(50, 50, r - th / 2 - 5, a)
    svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'tick' }, s)
  }
  const marks = (spec.marks || []).map(m => ({ m, line: svg('line', { class: 'mark' + (m.class ? ' ' + m.class : '') }, s) }))
  const txt = svg('text', { x: 50, y: 56, class: 'value', 'text-anchor': 'middle' }, s)
  labelled(el, spec)
  const sp = new Spring(spec.damping !== undefined ? spec.damping : 1)
  let raw = null
  return {
    el,
    update (snap) {
      raw = valueOf(snap, spec.bind)
      sp.set(typeof raw === 'number' ? raw : null)
      setClass(el, 'nodata', raw === null)
      for (const { m, line } of marks) {
        const mv = m.bind ? valueOf(snap, m.bind) : m.value
        if (typeof mv !== 'number') { setAttr(line, 'visibility', 'hidden'); continue }
        const a = a0 + (a1 - a0) * frac(mv)
        const [x0, y0] = polar(50, 50, r + th / 2 + 1, a)
        const [x1, y1] = polar(50, 50, r - th / 2 - 1, a)
        Object.entries({ x1: x0, y1: y0, x2: x1, y2: y1, visibility: 'visible' }).forEach(([k, v]) => setAttr(line, k, v))
      }
    },
    frame (now, dt) {
      const v = sp.step(dt)
      setAttr(fill, 'stroke-dasharray', `${(frac(v) * 100).toFixed(2)} 100`)
      setText(txt, format(v === null ? raw : v, spec.format))
      return sp.moving()
    }
  }
}

function needle (spec) {
  const { el, frac } = base(spec, 'needle')
  const a0 = spec.startAngle !== undefined ? spec.startAngle : -60
  const a1 = spec.endAngle !== undefined ? spec.endAngle : 60
  const s = svg('svg', { viewBox: '0 0 100 75', class: 'dial' }, el)
  if (spec.face) svg('image', { href: spec.faceUrl, x: 0, y: 0, width: 100, height: 75, preserveAspectRatio: 'none', class: 'face' }, s)
  else svg('path', { d: arcPath(50, 70, 55, a0, a1), class: 'track', fill: 'none' }, s)
  for (let i = 0; spec.ticks && i <= spec.ticks; i++) {
    const a = a0 + (a1 - a0) * i / spec.ticks
    const [x0, y0] = polar(50, 70, 55, a)
    const [x1, y1] = polar(50, 70, 49, a)
    svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'tick' }, s)
  }
  const g = svg('g', { class: 'needle-g' }, s)
  svg('line', { x1: 50, y1: 70, x2: 50, y2: 14, class: 'needle' }, g)
  svg('circle', { cx: 50, cy: 70, r: 4, class: 'pivot' }, s)
  labelled(el, spec)
  const val = div('value', el)
  const resets = resetsOf(el, spec)
  const sp = new Spring(spec.damping !== undefined ? spec.damping : 0.55, 2.5)
  let raw = null
  return {
    el,
    update (snap) {
      raw = valueOf(snap, spec.bind)
      sp.set(typeof raw === 'number' ? raw : null)
      setClass(el, 'nodata', raw === null)
      resets(snap, spec.resets)
    },
    frame (now, dt) {
      const v = sp.step(dt)
      const f = v === null ? 0 : (v - (spec.min || 0)) / ((spec.max !== undefined ? spec.max : 100) - (spec.min || 0))
      const a = a0 + (a1 - a0) * Math.max(-0.04, Math.min(1.04, f))
      setAttr(g, 'transform', `rotate(${a.toFixed(2)} 50 70)`)
      setText(val, format(v === null ? raw : v, spec.format))
      return sp.moving()
    }
  }
}

function knob (spec) {
  const { el, frac } = base(spec, 'knob')
  const a0 = spec.startAngle !== undefined ? spec.startAngle : -135
  const a1 = spec.endAngle !== undefined ? spec.endAngle : 135
  const s = svg('svg', { viewBox: '0 0 100 100', class: 'knob-box', preserveAspectRatio: 'xMidYMid meet' }, el)
  const turn = svg('g', {}, s)
  if (spec.image) {
    svg('image', { href: spec.imageUrl, x: 2, y: 2, width: 96, height: 96, class: 'knob-image' }, turn)
  } else {
    svg('circle', { cx: 50, cy: 50, r: 46, class: 'knob-face' }, turn)
    svg('line', { x1: 50, y1: 12, x2: 50, y2: 36, class: 'knob-pointer' }, turn)
  }
  labelled(el, spec)
  const val = div('value', el)
  const sp = new Spring(spec.damping !== undefined ? spec.damping : 0.8)
  let raw = null
  return {
    el,
    update (snap) {
      raw = valueOf(snap, spec.bind)
      sp.set(typeof raw === 'number' ? raw : null)
      setClass(el, 'nodata', raw === null)
    },
    frame (now, dt) {
      const v = sp.step(dt)
      setAttr(turn, 'transform', `rotate(${(a0 + (a1 - a0) * frac(v)).toFixed(2)} 50 50)`)
      setText(val, format(v === null ? raw : v, spec.format))
      return sp.moving()
    }
  }
}

// A bar's or readout's resets: a metric of Unix seconds, shown as the
// time left, for a usage limit. Its word and its time are spans
// of their own, so a narrow skin can hide the word.
function resetsOf (el, spec) {
  if (!spec.resets && !(spec.fallback && spec.fallback.resets)) return () => {}
  const box = div('resets', el)
  const word = document.createElement('span')
  word.className = 'word'
  word.textContent = 'resets '
  const left = document.createElement('span')
  left.className = 'left'
  box.append(word, left)
  return (snap, name) => {
    const at = name ? valueOf(snap, name) : null
    setClass(box, 'nodata', at === null)
    setText(left, at === null ? '--' : format(at, 'until'))
  }
}

// A bar's or readout's fallback, { bind, label, resets }: shown in the
// widget's place, its label too, while the widget's own metric is
// absent and the fallback's is present, as a gateway session's spend
// limit in the place of a subscription's limit. Gives the spec
// in force.
function fallbackOf (el, spec) {
  const label = el.querySelector('.label')
  return snap => {
    const f = spec.fallback
    const use = f && valueOf(snap, spec.bind) === null && valueOf(snap, f.bind) !== null
    setClass(el, 'fallback', !!use)
    if (label && f) setText(label, use && f.label ? f.label : spec.label)
    return use ? Object.assign({}, spec, f) : spec
  }
}

function bar (spec) {
  const { el, frac } = base(spec, 'bar')
  const vertical = spec.orientation === 'vertical'
  if (vertical) el.classList.add('vertical')
  labelled(el, spec)
  const resets = resetsOf(el, spec)
  const inForce = fallbackOf(el, spec)
  const track = div('track', el)
  const n = spec.segments || 0
  const gap = spec.gap !== undefined ? spec.gap : 2
  let fill = null
  const segs = []
  if (n) {
    track.style.display = 'flex'
    track.style.flexDirection = vertical ? 'column-reverse' : 'row'
    track.style.gap = gap + 'px'
    for (let i = 0; i < n; i++) segs.push(div('seg', track))
  } else {
    fill = div('fill', track)
  }
  const sp = new Spring(spec.damping !== undefined ? spec.damping : 1)
  let raw = null
  let lastLit = -1
  return {
    el,
    update (snap) {
      const s = inForce(snap)
      raw = valueOf(snap, s.bind)
      sp.set(typeof raw === 'number' ? raw : null)
      setClass(el, 'nodata', raw === null)
      resets(snap, s.resets)
    },
    frame (now, dt) {
      const f = frac(sp.step(dt))
      if (fill) setStyle(fill, vertical ? 'height' : 'width', (f * 100).toFixed(2) + '%')
      else {
        const lit = Math.round(f * n)
        if (lit !== lastLit) {
          lastLit = lit
          segs.forEach((s, i) => setClass(s, 'on', i < lit))
        }
      }
      return sp.moving()
    }
  }
}

function led (spec) {
  const { el } = base(spec, 'led')
  const lamp = div('lamp', el)
  labelled(el, spec)
  let lit = false
  let last = null
  let pulseAt = -1e9
  return {
    el,
    update (snap, now) {
      const v = valueOf(snap, spec.bind)
      setClass(el, 'nodata', v === null)
      if (spec.pulse) {
        if (typeof v === 'number' && last !== null && v > last) pulseAt = now
        last = typeof v === 'number' ? v : last
      } else {
        lit = typeof v === 'number' && v >= spec.on
      }
    },
    frame (now) {
      const pulsing = !!spec.pulse && now - pulseAt < (spec.pulseMs || 250)
      const active = spec.pulse ? pulsing : lit
      const on = active && spec.blink ? Math.floor(now / spec.blink) % 2 === 0 : active
      setClass(lamp, 'on', on)
      return pulsing || (active && !!spec.blink)
    }
  }
}

// A click on a numeric readout opens or closes its metric's dial on the
// sessions dashboard (decision 0033). mousedown is swallowed so the
// terminal keeps the keyboard.
function clickable (el, name) {
  el.classList.add('click')
  el.addEventListener('mousedown', e => e.preventDefault())
  el.addEventListener('click', () => window.skinned.toggleDial(name))
  return open => el.classList.toggle('open', open.has(name))
}

function readout (spec) {
  const { el } = base(spec, 'readout')
  labelled(el, spec)
  const val = div('value', el)
  const resets = resetsOf(el, spec)
  const inForce = fallbackOf(el, spec)
  const sp = new Spring(spec.damping !== undefined ? spec.damping : 1, 4)
  const smooth = spec.format !== 'text' && spec.format !== 'duration' && spec.format !== 'until'
  let raw = null
  const affix = s => (spec.prefix || '') + s + (spec.suffix || '')
  const dials = spec.format === 'text' ? null : clickable(el, spec.bind)
  return {
    el,
    dials,
    update (snap) {
      const s = inForce(snap)
      raw = valueOf(snap, s.bind)
      sp.set(typeof raw === 'number' && smooth ? raw : null)
      setClass(el, 'nodata', raw === null)
      resets(snap, s.resets)
    },
    frame (now, dt) {
      const v = sp.step(dt)
      setText(val, affix(format(v === null ? raw : v, spec.format)))
      return sp.moving()
    }
  }
}

// The session's effort level and two buttons that lower and raise it,
// as Shift+Down and Shift+Up do in Claude Code: a click writes that key
// to the active tab's terminal through spec.keys. Five pips light up to
// the level. While the session reports no level the buttons do nothing.
// mousedown is swallowed so the terminal keeps the keyboard.
const KEYS = { down: '\x1b[1;2B', up: '\x1b[1;2A' }

function effort (spec) {
  const { el } = base(spec, 'effort')
  labelled(el, spec)
  const [lower, raise] = spec.buttons || ['-', '+']
  let raw = null
  const button = (dir, text) => {
    const b = div(`btn ${dir}`, null, text)
    b.dataset.dir = dir
    b.title = dir === 'up' ? 'Raise effort (Shift+Up)' : 'Lower effort (Shift+Down)'
    b.addEventListener('mousedown', e => e.preventDefault())
    b.addEventListener('click', () => { if (raw !== null && spec.keys) spec.keys(KEYS[dir]) })
    return b
  }
  const down = button('down', lower)
  el.appendChild(down)
  const val = div('value', el)
  el.appendChild(button('up', raise))
  const pips = div('pips', el)
  const pip = [1, 2, 3, 4, 5].map(() => div('pip', pips))
  return {
    el,
    update (snap) {
      raw = valueOf(snap, spec.bind)
      if (typeof raw !== 'number') raw = null
      const name = valueOf(snap, 'effort.name')
      setClass(el, 'nodata', raw === null)
      setText(val, raw === null ? '--' : String(name || raw))
      pip.forEach((p, i) => setClass(p, 'on', raw !== null && i < raw))
    },
    frame () { return false }
  }
}

function sprite (spec) {
  const { el, frac } = base(spec, 'sprite')
  const img = div('sheet', el)
  const n = spec.frames
  const column = spec.layout === 'column'
  img.style.backgroundImage = `url("${spec.sheetUrl}")`
  img.style.backgroundSize = column ? `100% ${n * 100}%` : `${n * 100}% 100%`
  labelled(el, spec)
  const sp = new Spring(spec.damping !== undefined ? spec.damping : 1)
  let raw = null
  let runFrame = 0
  let runAt = 0
  const show = i => {
    const p = n > 1 ? (i / (n - 1)) * 100 : 0
    setStyle(img, 'backgroundPosition', column ? `0 ${p}%` : `${p}% 0`)
  }
  return {
    el,
    update (snap) {
      raw = valueOf(snap, spec.bind)
      sp.set(typeof raw === 'number' ? raw : null)
      setClass(el, 'nodata', raw === null)
    },
    frame (now, dt) {
      const v = sp.step(dt)
      if (spec.mode === 'run') {
        const running = typeof raw === 'number' && raw > 0
        if (running && now - runAt > 1000 / (spec.fps || 12)) {
          runFrame = (runFrame + 1) % n
          runAt = now
        }
        show(runFrame)
        return running
      }
      show(Math.round(frac(v) * (n - 1)))
      return sp.moving()
    }
  }
}

// The agent's task list (decision 0034): one row per item, a mark and
// the text, in the item's state. nodata while the list is empty or
// absent, which hides the widget. With spec.toggle, a button of two
// options, the list and what it replaces: a click on an option calls
// spec.pick(off), off true for the second. show(off) marks the option
// shown with `on`.
const MARK = { todo: '[ ]', doing: '[>]', done: '[x]' }

function toggle (spec) {
  const t = spec.toggle
  const el = div(`w w-toggle${t.class ? ' ' + t.class : ''}`)
  el.dataset.id = spec.id + ':toggle'
  const opts = (t.labels || ['tasks', 'readouts']).map((text, i) => {
    const o = div('option ' + (i ? 'other' : 'list'), el, text)
    o.addEventListener('click', () => spec.pick(i === 1))
    return o
  })
  return {
    el,
    rect: t.rect,
    show (off) { opts.forEach((o, i) => o.classList.toggle('on', (i === 1) === off)) },
    options: () => opts.map(o => {
      const b = o.getBoundingClientRect()
      return { text: o.textContent, on: o.classList.contains('on'), box: { x: b.x, y: b.y, width: b.width, height: b.height } }
    })
  }
}

function list (spec) {
  const { el } = base(spec, 'list')
  labelled(el, spec)
  const box = div('items', el)
  let items = []
  let drawn = null
  return {
    el,
    toggle: spec.toggle ? toggle(spec) : null,
    rows: () => items.map(i => ({ text: i.text, state: i.state })),
    update (snap) {
      const v = valueOf(snap, spec.bind)
      items = Array.isArray(v) ? v.slice(0, spec.rows || v.length) : []
      setClass(el, 'nodata', !items.length)
      const key = JSON.stringify(items)
      if (key === drawn) return
      drawn = key
      box.textContent = ''
      for (const it of items) {
        const row = div('item ' + (MARK[it.state] ? it.state : 'todo'), box)
        div('mark', row, MARK[it.state] || MARK.todo)
        div('text', row, String(it.text))
      }
    },
    frame () { return false }
  }
}

// A balance in its currency, never a percent (decision 0038):
// 110.00 CNY.
function money (amount, currency) {
  return `${amount.toFixed(2)} ${currency}`
}

// A provider's balance as a readout of the limits widget (decision
// 0038): its label, the amount in its currency, and a note while the
// provider says it no longer pays for calls.
function balanceItem (spec, item) {
  const el = div(['w w-readout limit-item balance', spec.itemClass].filter(Boolean).join(' '))
  el.dataset.id = `${spec.id}-${item.key}`
  div('label', el, item.label)
  const val = div('value', el)
  const note = div('note', el)
  return {
    el,
    update (i, available) {
      setText(val, money(i.amount, i.currency))
      setText(note, available === 0 ? 'too low to call' : '')
      setClass(note, 'nodata', available !== 0)
      setClass(el, 'unavailable', available === 0)
    },
    frame () { return false }
  }
}

// A provider's peak price state as a lamp of the limits widget
// (decision 0038): lit in the peak hours, with the time to the switch.
function peakItem (spec) {
  const el = div(['w w-led limit-item peak', spec.itemClass].filter(Boolean).join(' '))
  el.dataset.id = `${spec.id}-peak`
  const lamp = div('lamp', el)
  const label = div('label', el)
  const box = div('resets', el)
  const word = document.createElement('span')
  word.className = 'word'
  const left = document.createElement('span')
  left.className = 'left'
  box.append(word, left)
  return {
    el,
    update (on, at) {
      setText(label, on ? 'peak price' : 'off-peak')
      setText(word, on ? 'ends ' : 'peak in ')
      setText(left, at === null ? '--' : format(at, 'until'))
      setClass(box, 'nodata', at === null)
      setClass(el, 'on', !!on)
      setClass(lamp, 'on', !!on)
    },
    frame () { return false }
  }
}

// Every usage limit the provider sends (decision 0011): one meter per
// item of limits.items, a bar or a needle with that type's options,
// labelled with the item's label and suffix (a span of its own, which a
// crowded layout can hide) and its time to reset. A
// limit not in the list has no meter, and the meters there share the
// rect, so an absent limit leaves no gap. An item whose reset has
// passed is left out: its window has started over and no reading of
// the new one has come. With spec.provider, the provider's readings
// follow the limits in the same rect (decision 0038): `balance`, a
// readout per currency of limits.balances, and `peak`, a lamp of
// limits.peak, each drawn only while it reads. The widget carries
// n-<count>, so a skin can lay out three meters unlike two, and is
// hidden while there is none.
function limits (spec) {
  const { el } = base(spec, 'limits')
  el.classList.add(spec.direction === 'row' ? 'across' : 'down')
  const make = spec.meter === 'needle' ? needle : bar
  const wants = new Set(Array.isArray(spec.provider) ? spec.provider : [])
  let meters = []
  let drawn = null
  let count = 0
  const span = i => i.window ? 'span-' + String(i.window).toLowerCase().replace(/[^a-z0-9]/g, '') : 'spend'
  return {
    el,
    // For the live checks: each meter's layout box in the widget's
    // own pixels, before any scaling, and the widget's size.
    rows: () => meters.map(m => {
      const e = m.w.el
      const left = e.querySelector('.resets .left')
      const value = e.querySelector('.value')
      const label = e.querySelector('.label')
      return { key: m.key, label: m.kind === 'limit' ? m.label : label ? label.textContent : '', kind: m.kind, value: value ? value.textContent : '', resets: left ? left.textContent : '', classes: [...e.classList], box: { x: e.offsetLeft, y: e.offsetTop, width: e.offsetWidth, height: e.offsetHeight }, within: { width: el.clientWidth, height: el.clientHeight } }
    }),
    update (snap, now) {
      const v = valueOf(snap, spec.bind)
      const t = Date.now() / 1000
      const items = (Array.isArray(v) ? v : []).filter(i => i && typeof i.pct === 'number' && !(typeof i.resets_at === 'number' && i.resets_at <= t))
      const bv = wants.has('balance') ? valueOf(snap, 'limits.balances') : null
      const balances = (Array.isArray(bv) ? bv : []).filter(i => i && typeof i.amount === 'number' && isFinite(i.amount) && typeof i.currency === 'string')
      const pk = wants.has('peak') ? valueOf(snap, 'limits.peak') : null
      const peak = typeof pk === 'number' ? pk : null
      const key = JSON.stringify([items.map(i => [i.key, i.label, i.window, i.model]), balances.map(i => [i.key, i.label]), peak !== null])
      if (key !== drawn) {
        drawn = key
        el.textContent = ''
        meters = items.map(i => {
          const cls = ['limit-item', i.model ? 'model' : 'account', span(i), spec.itemClass].filter(Boolean).join(' ')
          const sub = Object.assign({}, spec, { id: `${spec.id}-${i.key}`, type: spec.meter === 'needle' ? 'needle' : 'bar', bind: 'pct', resets: 'resets', label: i.label + (spec.suffix || ''), class: cls })
          delete sub.fallback
          delete sub.provider
          const w = make(sub)
          const label = w.el.querySelector('.label')
          if (label && spec.suffix) {
            label.textContent = i.label
            const tail = document.createElement('span')
            tail.className = 'suffix'
            tail.textContent = spec.suffix
            label.appendChild(tail)
          }
          el.appendChild(w.el)
          return { key: i.key, label: sub.label, kind: 'limit', w }
        })
        for (const i of balances) {
          const w = balanceItem(spec, i)
          el.appendChild(w.el)
          meters.push({ key: i.key, label: i.label, kind: 'balance', w })
        }
        if (peak !== null) {
          const w = peakItem(spec)
          el.appendChild(w.el)
          meters.push({ key: 'peak', label: 'peak', kind: 'peak', w })
        }
        el.classList.remove('n-' + count)
        count = meters.length
        el.classList.add('n-' + count)
      }
      items.forEach((i, n) => meters[n].w.update({ pct: i.pct, resets: i.resets_at }, now))
      const avail = valueOf(snap, 'limits.balance_available')
      balances.forEach((i, n) => meters[items.length + n].w.update(i, typeof avail === 'number' ? avail : null))
      if (peak !== null) {
        const at = valueOf(snap, 'limits.peak_changes_at')
        meters[meters.length - 1].w.update(peak, typeof at === 'number' ? at : null)
      }
      setClass(el, 'nodata', !meters.length)
      setClass(el, 'provider', balances.length + (peak !== null) > 0)
    },
    frame (now, dt) {
      let moving = false
      for (const m of meters) if (m.w.frame(now, dt)) moving = true
      return moving
    }
  }
}

const Widgets = { gauge, needle, knob, bar, led, readout, sprite, list, effort, limits, format, Spring }
if (typeof window !== 'undefined') window.Widgets = Widgets
if (typeof module === 'object' && module.exports) module.exports = Widgets
