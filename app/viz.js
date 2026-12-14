'use strict'
// The visualization window (decision 0015): never takes focus, gets a
// receive-only numeric feed at 30 Hz, one pane per tab from that tab's
// bus. Each pane's mode is kept here: the space bar and the menu act on
// the active tab's pane, a pane's own drop-down on that pane, and each
// pick is recorded as the last skin is (decision 0022), one file per window,
// the newest read at launch. The input, the sessions, the sound output or
// both, is recorded the same way, and the sound output is recorded only
// while the window is open on an input that takes it. The pointer belongs
// to the page, whose modes answer it, save a press on a drop-down, which
// is read here. The same numbers go each frame to the tab strip, open
// window or not, which draws each tab's own small visualization. The
// Go game against the computer (app/go-engine.js) is kept here too: the
// page's only requests are its viz-go channels and the Home aquarium's
// viz-tank channels (app/aquarium-store.js), answered for the viz
// window alone, and each finished game goes to the record
// (app/go-store.js), the adaptive difficulty then following the rating.

const electron = require('electron')
const { BrowserWindow, screen } = electron
const path = require('path')
const last = require('./skins/last')
const { MODES } = require('./viz/modes')
const layout = require('./viz/layout')
const { Sound } = require('./viz/sound')
const pages = require('./pages')

// What drives the panes, in the order of the menu. The index is sent.
const INPUTS = [
  { id: 'session', label: 'Session' },
  { id: 'sound', label: 'Sound output' },
  { id: 'both', label: 'Session and sound output' }
]
const SOUND_STATUS = { off: 0, starting: 0, live: 1, failed: 2 }

// Release time constant in seconds for patient Gemini/Antigravity agents
// whose sessions wait silently on long tasks without a busy channel.
const GEMINI_MEMORY_S = 90

// Seconds of long-memory averaging for a tab's visualizer, 0 for default.
function memoryFor (kind, cmd) {
  if (kind === 'antigravity') return GEMINI_MEMORY_S
  if (kind === 'claude' || kind === 'codex') return 0
  if (!Array.isArray(cmd) || !cmd.length) return 0
  const base = path.basename(String(cmd[0]))
  if (/^gemini(?:[_-]|$)/i.test(base)) return GEMINI_MEMORY_S
  for (let i = 1; i < cmd.length; i++) {
    const a = String(cmd[i])
    if (a === '--model' && i + 1 < cmd.length && /^gemini/i.test(String(cmd[i + 1]))) return GEMINI_MEMORY_S
    if (/^--model=gemini/i.test(a)) return GEMINI_MEMORY_S
  }
  return 0
}

// Beside last-skins under the app's state dir.
function modeDir (env = process.env) {
  return path.join(path.dirname(last.dir(env)), 'last-viz')
}

function inputDir (env = process.env) {
  return path.join(path.dirname(last.dir(env)), 'last-viz-input')
}

// The mode a launch starts in: the newest record that names a mode, else
// the first.
function startMode (records) {
  const r = records.find(r => MODES.some(m => m.id === r.spec))
  return r ? MODES.findIndex(m => m.id === r.spec) : 0
}

// The input a launch starts on: the newest record's, else the sessions.
function startInput (records) {
  const r = records.find(r => INPUTS.some(m => m.id === r.spec))
  return r ? INPUTS.findIndex(m => m.id === r.spec) : 0
}

class Viz {
  // tabs(): every tab in strip order, { id, bus, active, pane }, pane
  // false for a tab drawn by no pane, whose events are dropped. parent:
  // the main window's view (app/view.js). log: the app's log. strip:
  // called each frame, open or not, with every pane's tab's numbers,
  // [{ k, n, e, u, q }], for the tab strip's own drawing of each: u 1
  // when the tab has no busy state, q the seconds since its terminal's
  // last output or its last event, whichever is nearer.
  constructor (tabs, title, parent, log = () => {}, strip = () => {}) {
    this.tabs = tabs
    this.title = title
    this.parent = parent
    this.log = log
    this.strip = strip
    // Tab id -> the time of its last event, or of its first frame.
    this.heard = new Map()
    this.win = null
    this.dir = modeDir()
    const records = last.read(this.dir)
    try { last.prune(this.dir, records) } catch (e) { log(`last viz mode: ${e.message}`) }
    // Tab id -> mode index. A new pane starts at the first mode no other
    // pane shows, counting from the last one picked.
    this.modeOf = new Map()
    // The tab whose pane's drop-down is open, or null.
    this.menu = null
    // The visualization text size as a factor, and the frame rate cap,
    // 0 for none (decision 0036). Gravity 3D's traced pixels a pane, 0
    // for the mode's own, and the Gravity modes' waves, 0 colour,
    // 1 smoke and 2 lensing (decision 0015).
    this.text = 1
    this.cap = 0
    this.trace = 0
    this.waves = 0
    this.base = startMode(records)
    this.inputs = inputDir()
    const inputs = last.read(this.inputs)
    try { last.prune(this.inputs, inputs) } catch (e) { log(`last viz input: ${e.message}`) }
    this.input = startInput(inputs)
    this.sound = new Sound({ log })
    process.on('exit', () => this.sound.stop())
    this.timer = setInterval(() => this.feed(), 33)
    this.timer.unref()
    // Under node alone, as in the tests, electron is a path and has no
    // ipcMain, and there is no game.
    this.go = null
    if (electron && electron.ipcMain && typeof electron.ipcMain.handle === 'function') this.wireGo(electron.ipcMain)
  }

  // The Go game, its record, and its channels, each answered only for
  // the viz window's page.
  wireGo (ipc) {
    const { GoGame } = require('./go-engine')
    const store = require('./go-store')
    this.goStore = store
    this.goDir = store.dir()
    const stats = store.readStats(this.goDir)
    const d = stats.prefs.difficulty
    this.goSetting = d === 'auto' ? 'auto' : Math.max(1, Math.min(10, Math.round(Number(d)) || 5))
    this.goRating = stats.rating
    this.go = new GoGame({
      size: stats.prefs.size,
      difficulty: this.goLevel(),
      log: this.log,
      onUpdate: s => this.goSend(s),
      onEnd: r => this.goEnd(r)
    })
    process.on('exit', () => this.go.dispose())
    const own = e => this.isOpen() && e.sender === this.win.webContents
    const on = (channel, fn) => ipc.handle(channel, (e, ...args) => {
      if (!own(e)) return null
      try {
        return fn(...args)
      } catch (err) {
        this.log(`go: ${err.message}`)
        return null
      }
    })
    const answer = s => Object.assign(this.goView(), s && s.error ? { error: s.error } : {})
    const prefs = p => {
      try { store.writePrefs(this.goDir, p) } catch (err) { this.log(`go prefs: ${err.message}`) }
    }
    on('viz-go:state', () => this.goView())
    on('viz-go:new', (o = {}) => {
      this.go.newGame({ size: o.size, humanColor: o.humanColor, difficulty: this.goLevel() })
      prefs({ size: this.go.size })
      return this.goView()
    })
    on('viz-go:play', (x, y) => answer(this.go.playHuman(x, y)))
    on('viz-go:pass', () => answer(this.go.pass()))
    on('viz-go:resign', () => answer(this.go.resign()))
    on('viz-go:undo', () => answer(this.go.undo()))
    on('viz-go:difficulty', v => {
      this.goSetting = v === 'auto' ? 'auto' : Math.max(1, Math.min(10, Math.round(Number(v)) || 5))
      prefs({ difficulty: this.goSetting })
      this.go.setDifficulty(this.goLevel())
      return this.goView()
    })
    on('viz-go:stats', () => Object.assign(store.readStats(this.goDir), { engine: this.go.engineInfo() }))
    on('viz-go:history', n => store.readHistory(this.goDir, n))
    // The Home aquarium's tank and its sound's choice, kept between
    // launches (app/aquarium-store.js).
    const tank = require('./aquarium-store')
    on('viz-tank:load', () => tank.read(tank.dir()))
    on('viz-tank:save', part => tank.write(tank.dir(), part))
  }

  // The computer's level: the setting, or under 'auto' the rating's.
  goLevel () {
    return this.goSetting === 'auto' ? this.goStore.difficultyForRating(this.goRating) : this.goSetting
  }

  goView (game) {
    return { game: game || this.go.state(), setting: this.goSetting, rating: this.goRating, rank: this.goStore.ratingToRank(this.goRating) }
  }

  goSend (game) {
    if (this.isOpen() && this.go) this.win.webContents.send('viz-go:update', this.goView(game))
  }

  // A finished game: recorded, and under 'auto' the next level set by
  // the new rating.
  goEnd (record) {
    try {
      const { stats } = this.goStore.recordGame(this.goDir, record)
      this.goRating = stats.rating
    } catch (err) {
      this.log(`go record: ${err.message}`)
    }
    if (this.goSetting === 'auto') this.go.setDifficulty(this.goLevel())
    else this.goSend()
  }

  setTitle (title) {
    this.title = title
    if (this.isOpen()) this.win.setTitle(title)
  }

  // The tabs with a pane, each with its mode. Modes of tabs gone are
  // dropped.
  panes () {
    const out = this.tabs().filter(t => t.pane)
    for (const id of this.modeOf.keys()) if (!out.some(t => t.id === id)) this.modeOf.delete(id)
    if (!out.some(t => t.id === this.menu)) this.menu = null
    for (const t of out) {
      if (this.modeOf.has(t.id)) continue
      const used = new Set(this.modeOf.values())
      const free = MODES.map((_, k) => (this.base + k) % MODES.length).find(m => !used.has(m))
      this.modeOf.set(t.id, free === undefined ? this.base : free)
    }
    return out.map(t => Object.assign({}, t, { mode: this.modeOf.get(t.id) }))
  }

  // The active tab's pane, or null.
  activePane () {
    return this.panes().find(t => t.active) || null
  }

  isOpen () {
    return !!(this.win && !this.win.isDestroyed())
  }

  // Every mode, for the menu, the active tab's pane's marked.
  modes () {
    const a = this.activePane()
    return MODES.map((m, i) => ({ id: m.id, label: m.label, current: !!a && i === a.mode }))
  }

  // The menu's pick, for the active tab's pane: shown, the window opened
  // if it is closed. False for an id that is no mode.
  select (id) {
    const i = MODES.findIndex(m => m.id === id)
    if (i < 0) return false
    const a = this.activePane()
    if (a) this.set(a.id, i)
    this.open()
    return true
  }

  // Every input, for the menu, the current one marked.
  inputList () {
    return INPUTS.map((m, i) => ({ id: m.id, label: m.label, current: i === this.input }))
  }

  // The menu's pick of input, the window opened if it is closed. False
  // for an id that is no input.
  selectInput (id) {
    const i = INPUTS.findIndex(m => m.id === id)
    if (i < 0) return false
    if (i !== this.input) {
      this.input = i
      try { last.record(this.inputs, process.pid, id) } catch (e) { this.log(`last viz input: ${e.message}`) }
      if (this.sound.status === 'failed') this.sound.status = 'off'
    }
    this.open()
    this.syncSound()
    return true
  }

  // Record the sound output while the window is open on an input that
  // takes it, else stop.
  syncSound () {
    if (this.input > 0 && this.isOpen()) this.sound.start()
    else this.sound.stop()
  }

  set (tab, i) {
    if (this.modeOf.get(tab) === i) return
    this.modeOf.set(tab, i)
    this.base = i
    try { last.record(this.dir, process.pid, MODES[i].id) } catch (e) { this.log(`last viz mode: ${e.message}`) }
  }

  // The visualization text size, a factor, sent with every frame.
  setText (t) {
    this.text = t
  }

  // The frame rate cap, frames a second, null for none, sent with every
  // frame.
  setCap (fps) {
    this.cap = fps || 0
  }

  // Gravity 3D's traced pixels a pane, null for the mode's own, sent
  // with every frame.
  setTrace (px) {
    this.trace = px || 0
  }

  // Wave drawing: colour, smoke or lensing, sent as 0, 1 or 2.
  setWaves (style) {
    this.waves = style === 'lensing' ? 2 : style === 'smoke' ? 1 : 0
  }

  step (pane) {
    if (pane) this.set(pane.id, (pane.mode + 1) % MODES.length)
  }

  // A left press at (x, y) in the window: a pane's button opens its
  // drop-down, or closes it, a row of the open drop-down shows that mode
  // in that pane alone, and any other press closes the drop-down.
  press (x, y) {
    const list = this.panes()
    const [w, h] = this.win.getContentSize()
    const hit = layout.press(x, y, list.length, MODES.length, w, h, list.findIndex(t => t.id === this.menu), this.text)
    const was = this.menu
    this.menu = null
    if (!hit) return
    const tab = list[hit.pane].id
    if (hit.button) this.menu = was === tab ? null : tab
    else this.set(tab, hit.item)
  }

  open () {
    const b = this.parent.bounds()
    if (this.isOpen() || !b) return
    const area = screen.getDisplayMatching(b).workArea
    const w = 720
    const h = 460
    const opts = { width: w, height: h, minWidth: 320, minHeight: 200, title: this.title, show: false, backgroundColor: '#000000' }
    if (b.x + b.width + 8 + w <= area.x + area.width) Object.assign(opts, { x: b.x + b.width + 8, y: b.y })
    this.win = new BrowserWindow(Object.assign(opts, {
      webPreferences: {
        preload: pages.preload('viz'),
        contextIsolation: true,
        sandbox: true,
        spellcheck: false
      }
    }))
    this.win.on('page-title-updated', e => e.preventDefault())
    this.win.webContents.on('will-navigate', e => e.preventDefault())
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    // The page sends no key or press, so the space bar and the drop-downs'
    // presses are read here: space steps the active tab's pane. A real
    // key comes as rawKeyDown, one from the DevTools protocol as keyDown.
    // A press's x and y are in CSS pixels, as the page lays out.
    this.win.webContents.on('input-event', (_e, ie) => {
      const space = (ie.type === 'rawKeyDown' || ie.type === 'keyDown') && ie.code === 'Space' && !ie.isAutoRepeat
      if (space) this.step(this.activePane())
      else if (ie.type === 'mouseDown' && ie.button === 'left') this.press(ie.x, ie.y)
    })
    this.win.once('ready-to-show', () => {
      this.win.showInactive()
      this.parent.focus()
    })
    this.win.on('closed', () => {
      this.win = null
      this.menu = null
      this.syncSound()
    })
    this.win.loadURL(pages.url('app/viz/index.html'))
    this.syncSound()
  }

  close () {
    if (this.isOpen()) this.win.close()
  }

  toggle () {
    if (this.isOpen()) this.close()
    else this.open()
  }

  // Numbers only, per pane in strip order: the tab's id, its place in
  // the strip from 1, whether it is active, the mode's index, whether its
  // drop-down is open, rates, levels and event codes. No session text.
  // Every tab's events are drained here alone, and the same numbers go
  // to the tab strip, so none piles up while the window is closed and
  // the strip and the pane see the same events.
  // A monitor tab (decision 0027) has no terminal of its own, so its
  // pty.idle_s counts from its start, and a session read from its
  // transcript alone has no busy state: the strip's q and u let it tell
  // such a tab's work from its rest.
  feed (now = Date.now()) {
    const all = this.tabs()
    const events = new Map(all.map(t => [t.id, t.bus.drainEvents()]))
    for (const id of this.heard.keys()) if (!events.has(id)) this.heard.delete(id)
    for (const [id, e] of events) if (e.length || !this.heard.has(id)) this.heard.set(id, now)
    const nums = new Map(all.filter(t => t.pane).map(t => {
      const g = n => {
        const v = t.bus.get(n)
        return typeof v === 'number' && isFinite(v) ? v : 0
      }
      const n = [g('pty.out_bps'), g('pty.in_kps'), g('pty.idle_s'), g('tokens.out_rate'), g('state.busy'), g('proc.cpu_pct'), g('context.used_pct')]
      const idle = t.bus.get('pty.idle_s')
      const since = (now - this.heard.get(t.id)) / 1000
      const q = typeof idle === 'number' && isFinite(idle) ? Math.min(idle, since) : since
      const u = typeof t.bus.get('state.busy') === 'number' ? 0 : 1
      return [t.id, { k: t.id, n, e: (events.get(t.id) || []).map(Number), u, q }]
    }))
    this.strip([...nums.values()])
    if (!this.isOpen()) return
    const p = this.panes().map(t => {
      const { n, e } = nums.get(t.id)
      return { k: t.id, i: all.findIndex(x => x.id === t.id) + 1, a: t.active ? 1 : 0, m: t.mode, o: t.id === this.menu ? 1 : 0, mem: t.mem > 0 ? t.mem : 0, n, e }
    })
    // src: the input's index. st: the sound output's state, 0 none yet,
    // 1 live, 2 failed. s: its newest samples, while it takes them. t:
    // the text size. c: the frame rate cap. r: Gravity 3D's trace. w:
    // the Gravity modes' waves.
    const st = SOUND_STATUS[this.sound.status]
    this.win.webContents.send('frame', { p, src: this.input, st, s: this.input > 0 && st === 1 ? this.sound.samples() : new Float32Array(0), t: this.text, c: this.cap, r: this.trace, w: this.waves })
  }
}

module.exports = { Viz, modeDir, startMode, startInput, INPUTS, GEMINI_MEMORY_S, memoryFor }
