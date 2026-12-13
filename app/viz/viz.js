'use strict'
/* global Synth, VizModes, VizCanvas, VizPresets, VizStep, VizLayout, VizPace, butterchurn */
// The visualization page (decision 0015), fed only by window.vizFeed
// numeric frames: one entry per pane, each a tab of the main window with
// its own signal and the index of its mode in modes.js, and the input:
// the sessions, the sound output's samples, which every pane shares, or
// both. The main process
// owns the modes, and sees the space bar that steps them and the presses
// on each pane's mode drop-down, so the page sends nothing of them: it
// draws the drop-downs where layout.js puts them, open as the frame
// says. The panes tile the window by layout.js. The pointer goes to the
// mode in the pane under it, read here and never sent, save a press on a
// drop-down. The one exception is the Go game against the computer,
// window.vizGo: a Go pane's top bar and its board's clicks send the
// game's requests, and the main process answers with the game's state.

;(function () {
  // Butterchurn panes at most: each holds a WebGL2 context, and Chromium
  // drops the oldest context of a page past about 16.
  const MAX_GL = 8
  const root = document.getElementById('panes')
  const menu = document.getElementById('menu')
  let listed = ''
  const panes = new Map()
  let order = ''
  let bc = null
  let audio = null
  let note = ''
  let gl = 0
  let sound = { src: 0, st: 0, s: new Float32Array(0) }
  // The pane a press went to, which holds the pointer until the release,
  // and the time of the last pointer tone.
  let held = null
  let tone = -Infinity
  const SOURCE = ['', 'sound output', 'session and sound output']
  // The text size, a factor (decision 0036): the drop-downs, the
  // captions and a mode's own text, which reads it through text().
  let text = 1
  // The frame rate cap, frames a second or 0 for none (decision 0036),
  // and Gravity 3D's traced pixels a pane, 0 for the mode's own
  // (decision 0015), which a mode reads through trace(). The Gravity
  // modes' waves: 0 colour, 1 smoke, 2 lensing, read through waves().
  let cap = 0
  let trace = 0
  let waves = 0
  const env = { text: () => text, trace: () => trace, waves: () => ['colour', 'smoke', 'lensing'][waves] || 'colour' }
  // The Go game against the computer, kept by the main process: its
  // newest view, { game, setting, rating, rank }, which a Go pane draws
  // in its play view and its top bar controls.
  const vizGo = window.vizGo || null
  let goNow = null
  if (vizGo) {
    env.go = {
      state: () => goNow && goNow.game,
      play: (x, y) => vizGo.play(x, y).then(take)
    }
    vizGo.onUpdate(take)
    vizGo.getState().then(take)
  }

  try {
    const probe = document.createElement('canvas').getContext('webgl2')
    if (!probe) throw new Error('no WebGL2')
    const lose = probe.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
    // An OfflineAudioContext gives butterchurn its analysers without
    // opening any audio device. Levels come from render({audioLevels}).
    audio = new OfflineAudioContext(2, 44100, 44100)
    bc = butterchurn.default || butterchurn
  } catch (e) {
    note = 'needs WebGL2, showing scope: ' + e.message
  }

  function el (tag, cls) {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    return e
  }

  const DELAY = 150

  function make (k) {
    const p = { k, i: 0, a: 0, o: 0, x: 0, y: 0, w: 0, h: 0, zoomed: 0, turned: 0, menu: null, synth: new Synth.Synth(), bytesR: new Uint8Array(Synth.N), milk: null, why: '', shown: -1, flat: null, fadeTimer: null }
    p.el = el('div', 'pane')
    p.milkCanvas = el('canvas')
    p.flatCanvas = el('canvas')
    p.fadeCanvas = el('canvas', 'xfade')
    p.fadeCanvas.hidden = true
    p.label = el('div', 'mode')
    p.button = el('div', 'pick')
    // Keep milkCanvas and flatCanvas first so querySelector('canvas:not([hidden])') always picks the live mode canvas.
    p.el.append(p.milkCanvas, p.flatCanvas, p.fadeCanvas, p.label, p.button)
    root.appendChild(p.el)
    watch(p)
    return p
  }

  // When the GPU process exits, every WebGL context of the page is lost
  // and draws nothing again, so a butterchurn pane would stay blank while
  // its mode steps. The pane drops its butterchurn and its canvas, whose
  // context stays lost. The next frame shows a butterchurn mode afresh, on
  // a new context or on the scope with the reason, and a Canvas2D mode
  // draws on.
  function watch (p) {
    p.milkCanvas.addEventListener('webglcontextlost', () => {
      if (!p.milk) return
      p.milk = null
      p.why = ''
      gl--
      const c = el('canvas')
      c.width = p.w
      c.height = p.h
      c.hidden = p.milkCanvas.hidden
      p.milkCanvas.replaceWith(c)
      p.milkCanvas = c
      if (!p.flat) p.shown = -1
      watch(p)
    })
  }

  // The pane's butterchurn, made the first time it shows a milk mode, or
  // null with the reason in p.why.
  function milkOf (p) {
    if (p.milk || p.why) return p.milk
    if (!bc) p.why = note
    else if (gl >= MAX_GL) p.why = `scope: ${MAX_GL} WebGL2 panes at most`
    else {
      try {
        p.milk = bc.createVisualizer(audio, p.milkCanvas, { width: p.w || 1, height: p.h || 1, pixelRatio: 1 })
        gl++
      } catch (e) {
        p.why = 'needs WebGL2, showing scope: ' + e.message
      }
    }
    return p.milk
  }

  function drop (p) {
    if (p.fadeTimer) {
      clearTimeout(p.fadeTimer)
      p.fadeTimer = null
    }
    if (p.milk) {
      // Cleared first: the loss event below then counts nothing.
      p.milk = null
      gl--
      const ctx = p.milkCanvas.getContext('webgl2')
      const lose = ctx && ctx.getExtension('WEBGL_lose_context')
      if (lose) lose.loseContext()
    }
    if (held === p) held = null
    unbar(p)
    p.el.remove()
  }

  // A view of the Go game from the main process: kept, and every Go
  // pane's bar brought up to date.
  function take (v) {
    if (!v || !v.game) return
    const ended = !!v.game.over && !(goNow && goNow.game.over && goNow.game.id === v.game.id)
    goNow = v
    for (const p of panes.values()) {
      if (!p.go) continue
      p.go.sync()
      if (ended && p.go.open) p.go.load()
    }
  }

  function unbar (p) {
    if (!p.go) return
    p.go.bar.remove()
    p.go.stats.remove()
    p.go = null
  }

  // A control of the Go bar: its click or change runs fn, then gives the
  // focus back, so that the space bar steps the mode, not the control.
  function control (tag, label, cls, fn) {
    const c = el(tag, cls)
    if (label) c.textContent = label
    c.addEventListener(tag === 'select' ? 'change' : 'click', e => {
      fn(e)
      c.blur()
    })
    return c
  }

  // The Go pane's top bar beside the mode button and its stats overlay,
  // made when pane p shows Go with a game to play and removed when it
  // shows another mode.
  function goBar (p) {
    const want = vizGo && p.shown >= 0 && VizModes[p.shown].id === 'go' && p.flat && p.flat.view
    if (!want) return unbar(p)
    if (p.go) return p.go.sync()
    const bar = el('div', 'gobar')
    const stats = el('div', 'gostats')
    stats.hidden = true
    const opt = (v, label) => {
      const o = el('option')
      o.value = v
      o.textContent = label
      return o
    }
    const go = { bar, stats, open: false }
    const run = call => call.then(take)
    const viewBtn = control('button', '', '', () => {
      p.flat.view(p.flat.view() === 'play' ? 'watch' : 'play')
      go.sync()
    })
    const size = el('select', 'g')
    for (const n of [9, 13, 19]) size.appendChild(opt(n, `${n}x${n}`))
    // A size picked holds until New starts a game of it.
    size.addEventListener('change', () => {
      go.picked = true
      size.blur()
    })
    const fresh = control('button', 'New', 'g', () => run(vizGo.newGame({ size: Number(size.value) })))
    const pass = control('button', 'Pass', 'g', () => run(vizGo.pass()))
    const undo = control('button', 'Undo', 'g', () => run(vizGo.undo()))
    const resign = control('button', 'Resign', 'g', () => run(vizGo.resign()))
    const level = control('select', '', 'g', () => run(vizGo.setDifficulty(level.value === 'auto' ? 'auto' : Number(level.value))))
    level.appendChild(opt('auto', 'Auto'))
    for (let d = 1; d <= 10; d++) level.appendChild(opt(d, `Lv ${d}`))
    const statsBtn = control('button', 'Stats', '', () => {
      go.open = !go.open
      stats.hidden = !go.open
      statsBtn.classList.toggle('on', go.open)
      if (go.open) go.load()
    })
    bar.append(viewBtn, size, fresh, pass, undo, resign, level, statsBtn)
    // The pane's modes hear no press, move or wheel on the bar or the
    // overlay.
    for (const node of [bar, stats]) {
      for (const kind of ['mousedown', 'wheel']) node.addEventListener(kind, e => e.stopPropagation())
    }
    go.sync = () => {
      const view = p.flat && p.flat.view ? p.flat.view() : 'watch'
      viewBtn.textContent = view === 'play' ? 'Play' : 'Watch'
      viewBtn.title = view === 'play' ? 'playing the computer, click to watch the agent' : 'watching the agent, click to play'
      bar.classList.toggle('watching', view !== 'play')
      const v = goNow
      const g = v && v.game
      level.options[0].textContent = v ? `Auto (${v.rank})` : 'Auto'
      if (v && document.activeElement !== level) level.value = String(v.setting)
      if (g && document.activeElement !== size && !go.picked) size.value = String(g.size)
      const busy = !g || !!g.over
      pass.disabled = busy || g.thinking || g.toMove !== g.humanColor
      undo.disabled = busy || !g.moves.length
      resign.disabled = busy
      // The watch view hides controls, so the rows may change.
      if (p.go === go) place(p)
    }
    fresh.addEventListener('click', () => { go.picked = false })
    // The stats overlay, read afresh from the record.
    go.load = () => Promise.all([vizGo.getStats(), vizGo.getHistory(8)]).then(([s, h]) => {
      if (p.go === go && s) fill(stats, s, h || [])
    })
    p.go = go
    p.el.append(bar, stats)
    place(p)
    go.sync()
  }

  // The Go bar right of the mode button, in as many rows as the pane's
  // width needs, and the overlay below it. The board starts below the
  // bar's last row.
  function place (p) {
    if (!p.go || !p.menu) return
    const b = p.menu.button
    const left = b.x - p.x + b.w + 6
    Object.assign(p.go.bar.style, { left: left + 'px', top: (b.y - p.y) + 'px', right: '4px' })
    p.go.bar.style.setProperty('--gobar-h', b.h + 'px')
    const below = Math.max(b.y - p.y + b.h, p.go.bar.offsetTop + p.go.bar.offsetHeight) + 6
    Object.assign(p.go.stats.style, { left: '8px', right: '8px', top: below + 'px', bottom: Math.round(24 * text) + 'px' })
    if (p.flat && p.flat.inset) p.flat.inset(below)
  }

  // The stats overlay's text from stats s and history h, newest first.
  function fill (box, s, h) {
    const line = (t, cls) => {
      const d = el('div', cls)
      d.textContent = t
      return d
    }
    const pct = s.games ? Math.round(100 * (s.wins + 0.5 * s.draws) / s.games) : 0
    const nodes = [
      line(`${s.rank}  Elo ${Math.round(s.rating)}`, 'big'),
      line(`W ${s.wins}  L ${s.losses}  D ${s.draws}   ${pct}% of ${s.games}`),
      line(`streak ${s.streak}  best ${s.bestStreak}`)
    ]
    // The rating's last games as a sparkline with soft gradient fill.
    const spark = el('canvas')
    spark.width = 240
    spark.height = 48
    const r = s.ratingHistory.map(x => x.rating)
    if (r.length > 1) {
      const g = spark.getContext('2d')
      const lo = Math.min(...r)
      const hi = Math.max(lo + 1, ...r)
      const pts = r.map((v, i) => [2 + i * 236 / (r.length - 1), 43 - (v - lo) / (hi - lo) * 37])
      const fill = g.createLinearGradient(0, 4, 0, 46)
      fill.addColorStop(0, 'rgba(130, 245, 175, 0.3)')
      fill.addColorStop(1, 'rgba(130, 245, 175, 0)')
      g.beginPath()
      g.moveTo(pts[0][0], 46)
      for (const [x, y] of pts) g.lineTo(x, y)
      g.lineTo(pts[pts.length - 1][0], 46)
      g.closePath()
      g.fillStyle = fill
      g.fill()
      g.strokeStyle = 'rgba(170, 255, 200, 0.92)'
      g.lineWidth = 1.6
      g.lineJoin = 'round'
      g.beginPath()
      pts.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y) })
      g.stroke()
      const last = pts[pts.length - 1]
      g.fillStyle = '#e8fff0'
      g.beginPath()
      g.arc(last[0], last[1], 2.5, 0, Math.PI * 2)
      g.fill()
      nodes.push(spark)
    }
    const table = (head, rows) => {
      const t = el('table')
      const tr = cells => {
        const row = el('tr')
        cells.forEach(c => {
          const td = el(cells === head ? 'th' : 'td')
          td.textContent = String(c)
          row.appendChild(td)
        })
        t.appendChild(row)
      }
      tr(head)
      for (const row of rows) tr(row)
      return t
    }
    nodes.push(table(['size', 'W', 'L', 'D'], [9, 13, 19].map(n => {
      const b = s.bySize[n] || { w: 0, l: 0, d: 0 }
      return [`${n}x${n}`, b.w, b.l, b.d]
    })))
    if (h.length) {
      nodes.push(table(['ended', 'size', 'you', 'result', 'score', 'lv', 'rank'], h.map(g => [
        String(g.endedAt || '').slice(0, 16).replace('T', ' '), g.size, g.humanColor, g.result, g.score || '', g.difficulty, g.userRankAfter
      ])))
    }
    const e = s.engine || {}
    nodes.push(line(`engine: ${e.name || '?'}${e.detail ? ' (' + e.detail + ')' : ''}`))
    if (e.note) nodes.push(line(e.note, 'note'))
    if (e.builtin) nodes.push(line('Installing katago, pachi or gnugo on the PATH upgrades the engine automatically.', 'note'))
    box.replaceChildren(...nodes)
  }

  function caption (p) {
    if (p.shown < 0) return
    const mode = VizModes[p.shown]
    const why = mode.kind === 'milk' && !p.milk && p.why ? '  (' + p.why + ')' : ''
    const src = sound.src > 0 ? '  [' + SOURCE[sound.src] + (sound.st === 2 ? ': none, see the log' : '') + ']' : ''
    p.label.textContent = (panes.size > 1 ? p.i + '  ' : '') + mode.label + src + why
    p.button.textContent = mode.label + ' \u25be'
  }

  // The open drop-down, if any: a row per mode where layout.js puts it,
  // the pane's own mode marked. Redrawn only when it changes.
  function dropdown () {
    const p = [...panes.values()].find(q => q.o === 1 && q.menu)
    const key = p ? [p.k, p.shown, JSON.stringify(p.menu.items)].join() : ''
    for (const q of panes.values()) q.button.classList.toggle('open', q === p)
    if (key === listed) return
    listed = key
    menu.replaceChildren()
    if (!p) return
    VizModes.forEach((m, i) => {
      const b = p.menu.items[i]
      const row = el('div', i === p.shown ? 'item current' : 'item')
      row.textContent = (i === p.shown ? '\u25b8 ' : '  ') + m.label
      Object.assign(row.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' })
      menu.appendChild(row)
    })
  }

  // Show mode m in pane p. A butterchurn preset blends from the one
  // before; switching from a Canvas2D mode crossfades out a snapshot of
  // the outgoing frame over 320 ms. A milk mode without WebGL2 shows the scope.
  function show (p, m) {
    if (!(m >= 0 && m < VizModes.length) || m === p.shown) return
    const prev = p.shown >= 0 ? VizModes[p.shown] : null
    const wasFlat = !!p.flat && p.w > 0 && p.h > 0
    const mode = VizModes[m]
    p.shown = m
    const milk = mode.kind === 'milk' && milkOf(p)
    const snap = wasFlat && (!milk || (prev && prev.kind !== 'milk'))
    if (snap) {
      const fg = p.fadeCanvas.getContext('2d')
      fg.clearRect(0, 0, p.fadeCanvas.width, p.fadeCanvas.height)
      fg.drawImage(p.flatCanvas, 0, 0)
    }
    if (milk) {
      milk.loadPreset(VizPresets[mode.id], prev && prev.kind === 'milk' ? 1.5 : 0)
      p.flat = null
    } else {
      // Opaque: every mode paints its own ground.
      const g = p.flatCanvas.getContext('2d', { alpha: false })
      g.fillStyle = '#000'
      g.fillRect(0, 0, p.flatCanvas.width, p.flatCanvas.height)
      p.flat = VizCanvas[mode.kind === 'milk' ? 'scope' : mode.id](p.flatCanvas, env)
    }
    p.milkCanvas.hidden = !milk
    p.flatCanvas.hidden = !!milk
    crossfade(p, snap, !milk && !snap)
    caption(p)
    goBar(p)
  }

  // Crossfade out the outgoing snapshot over 320 ms, or fade in a fresh
  // Canvas2D canvas over 250 ms when there is no outgoing snapshot.
  function crossfade (p, hasSnap, fadeIn) {
    if (p.fadeTimer) {
      clearTimeout(p.fadeTimer)
      p.fadeTimer = null
    }
    const fs = p.fadeCanvas.style
    const s = p.flatCanvas.style
    if (hasSnap) {
      s.transition = 'none'
      s.opacity = '1'
      p.fadeCanvas.hidden = false
      fs.transition = 'none'
      fs.opacity = '1'
      void p.fadeCanvas.offsetWidth
      requestAnimationFrame(() => {
        fs.transition = 'opacity 320ms ease-out'
        fs.opacity = '0'
      })
      p.fadeTimer = setTimeout(() => {
        p.fadeCanvas.hidden = true
        p.fadeTimer = null
      }, 360)
      return
    }
    p.fadeCanvas.hidden = true
    s.transition = 'none'
    s.opacity = fadeIn ? '0' : '1'
    if (!fadeIn) return
    void p.flatCanvas.offsetWidth
    requestAnimationFrame(() => {
      s.transition = 'opacity 250ms ease-out'
      s.opacity = '1'
    })
  }

  // Each pane's place, in the order of the frame.
  function layout () {
    const list = [...panes.values()]
    const W = window.innerWidth
    const H = window.innerHeight
    list.forEach((p, i) => {
      const r = VizLayout.rect(i, list.length, W, H)
      Object.assign(p.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' })
      p.el.classList.toggle('active', list.length > 1 && p.a === 1)
      p.x = r.x
      p.y = r.y
      p.menu = VizLayout.menu(r, VizModes.length, W, H, text)
      const b = p.menu.button
      Object.assign(p.button.style, { left: (b.x - r.x) + 'px', top: (b.y - r.y) + 'px', width: b.w + 'px', height: b.h + 'px' })
      place(p)
      if (r.w === p.w && r.h === p.h) return
      p.w = r.w
      p.h = r.h
      for (const c of [p.milkCanvas, p.flatCanvas, p.fadeCanvas]) {
        c.width = r.w
        c.height = r.h
      }
      if (p.milk) p.milk.setRendererSize(r.w, r.h)
    })
    for (const p of list) caption(p)
  }

  window.addEventListener('resize', () => {
    layout()
    dropdown()
  })

  // The pointer, in the pane's canvas pixels, to the mode's pointer(kind,
  // x, y, down), kind down, move or up. A mode without the method hears a
  // tone in its pane's signal instead, at the press and every 60 ms of a
  // drag. Moves come unpressed too. The left button alone.
  // A press on a drop-down's button, or any press while one is open, is
  // the main process's, and no mode hears it.
  function point (kind, e) {
    const all = [...panes.values()]
    const W = window.innerWidth
    const H = window.innerHeight
    if (kind === 'down' && (all.some(q => q.o === 1) || VizLayout.press(e.clientX, e.clientY, all.length, VizModes.length, W, H, -1, text))) return
    const p = held || all[VizLayout.at(e.clientX, e.clientY, all.length, W, H)]
    if (!p) return
    if (kind === 'down') held = p
    const down = kind !== 'up' && held === p
    if (kind === 'up') held = null
    const x = e.clientX - p.x
    const y = e.clientY - p.y
    if (p.flat && p.flat.pointer) p.flat.pointer(kind, x, y, down)
    else if (down && p.shown >= 0 && (kind === 'down' || e.timeStamp - tone > 60)) {
      tone = e.timeStamp
      p.synth.touch(x / Math.max(1, p.w), y / Math.max(1, p.h))
    }
  }
  window.addEventListener('mousedown', e => { if (e.button === 0) point('down', e) })
  window.addEventListener('mousemove', e => point(held && !(e.buttons & 1) ? 'up' : 'move', e))
  window.addEventListener('mouseup', e => { if (e.button === 0 && held) point('up', e) })
  // The wheel, and a pinch on a touchpad, to the mode's pointer as a
  // fourth kind, wheel, with down as for a move and its delta in steps:
  // a notch of a mouse wheel, 100 pixels or 3 lines, is one, positive
  // away from the user. Chromium sends a pinch as a wheel with ctrlKey
  // and deltaY = -100 ln of the pinch's scale, so a pinch's steps are
  // that over 100 ln WHEEL_ZOOM, and a mode that zooms by WHEEL_ZOOM a
  // step follows the fingers. A mode without a pointer ignores it, and
  // the page neither scrolls nor zooms.
  const WHEEL_ZOOM = 1.2
  window.addEventListener('wheel', e => {
    e.preventDefault()
    const all = [...panes.values()]
    if (all.some(q => q.o === 1)) return
    const p = held || all[VizLayout.at(e.clientX, e.clientY, all.length, window.innerWidth, window.innerHeight)]
    if (!p || !p.flat || !p.flat.pointer) return
    const d = e.deltaY * (e.deltaMode === 1 ? 1 / 3 : e.deltaMode === 2 ? 1 : 1 / 100)
    const steps = e.ctrlKey && e.deltaMode === 0 ? e.deltaY / (100 * Math.log(WHEEL_ZOOM)) : d
    if (steps) p.flat.pointer('wheel', e.clientX - p.x, e.clientY - p.y, held === p, steps)
  }, { passive: false })
  window.vizFeed.onFrame(f => {
    const was = sound.src + ':' + sound.st
    sound = { src: f.src, st: f.st, s: f.s }
    cap = f.c
    trace = f.r
    waves = f.w
    if (f.t !== text) {
      text = f.t
      document.documentElement.style.setProperty('--viz-text', String(text))
      order = ''
      listed = ''
    }
    const keys = f.p.map(e => e.k)
    for (const [k, p] of panes) {
      if (!keys.includes(k)) {
        drop(p)
        panes.delete(k)
      }
    }
    // The map keeps the frame's order.
    const next = new Map()
    for (const e of f.p) next.set(e.k, panes.get(e.k) || make(e.k))
    panes.clear()
    for (const [k, p] of next) panes.set(k, p)
    const now = f.p.map(e => `${e.k}:${e.i}:${e.a}`).join()
    for (const e of f.p) {
      const p = panes.get(e.k)
      p.i = e.i
      p.a = e.a
      p.o = e.o
      if (sound.src !== 1) p.synth.input(e)
    }
    if (now !== order || was !== sound.src + ':' + sound.st) {
      order = now
      layout()
    }
    for (const e of f.p) show(panes.get(e.k), e.m)
    dropdown()
  })

  // Each display frame the cap lets through is drawn, and every mode
  // advances by the time since the frame drawn before (pace.js). drawn:
  // the frames drawn, for the live checks.
  let prev = performance.now()
  let next = 0
  let drawn = 0
  function loop (now) {
    const d = VizPace.due(now, next, cap)
    next = d.next
    if (!d.draw) {
      requestAnimationFrame(loop)
      return
    }
    const dt = Math.min(0.1, (now - prev) / 1000)
    prev = now
    drawn++
    // The butterchurn presets' steps of this frame, in frames of 1/60 s
    // (presets.js).
    VizStep.k = 60 * dt
    for (const p of panes.values()) {
      p.synth.step(dt, sound)
      if (p.shown < 0) continue
      if (p.flat) {
        p.flat.draw(p.synth, dt)
      } else if (p.milk) {
        const b = p.synth.bytes()
        const br = p.bytesR
        const n = b.length
        for (let j = 0; j < n; j++) br[j] = b[(j + DELAY) % n]
        p.milk.render({ audioLevels: { timeByteArray: b, timeByteArrayL: b, timeByteArrayR: br } })
        // For the live checks: the warp butterchurn applied this frame at
        // its mesh's last vertex, summed: the log of the zoom and the turn.
        const v = p.milk.renderer.mdVSVertex
        if (v) {
          p.zoomed += Math.log(v.zoom)
          p.turned += v.rot
        }
      }
    }
    requestAnimationFrame(loop)
  }

  // mode: the active pane's, else the first's. drawn: the frames drawn,
  // cap, trace and waves as the last frame set them. A pane's clock: its synthesiser's
  // seconds, and milkTime its butterchurn's, which steps by its own
  // reading of the time between the frames it renders. warp: the zoom's
  // log and the turn butterchurn has applied, summed (loop).
  window.vizState = () => {
    const list = [...panes.values()]
    const main = list.find(p => p.a === 1) || list[0]
    const id = p => p && p.shown >= 0 ? VizModes[p.shown].id : null
    return {
      modes: VizModes.map(m => m.id),
      menu: [...menu.children].map(r => ({ label: r.textContent.trim(), current: r.classList.contains('current'), x: parseFloat(r.style.left), y: parseFloat(r.style.top), w: parseFloat(r.style.width), h: parseFloat(r.style.height) })),
      mode: id(main),
      webgl: !!bc,
      drawn,
      cap,
      trace,
      waves: env.waves(),
      sound: { src: sound.src, st: sound.st, peak: sound.s.reduce((m, v) => Math.max(m, Math.abs(v)), 0) },
      panes: list.map(p => ({ tab: p.k, place: p.i, active: p.a === 1, mode: id(p), open: p.o === 1, button: p.menu && p.menu.button, milk: !!p.milk, lost: !!p.milk && p.milkCanvas.getContext('webgl2').isContextLost(), x: p.x, y: p.y, w: p.w, h: p.h, touches: p.synth.touches.length, clock: p.synth.t, milkTime: p.milk && !p.flat ? p.milk.renderer.time : null, warp: p.milk && !p.flat ? { zoom: p.zoomed, rot: p.turned } : null, beats: p.synth.beats, rises: p.synth.rises, idle: p.synth.level.idle, probe: p.flat && p.flat.probe ? p.flat.probe() : null }))
    }
  }
  // For the live checks alone: pane k's mode stages a scene and holds it
  // still, lets it go, or ages it (gravity3d stage, unstage, age).
  // Nothing else calls them, and a mode without them answers null.
  const flat = k => {
    const p = [...panes.values()][k]
    return p && p.flat && p.flat.stage ? p.flat : null
  }
  window.vizStage = (k, spec) => {
    const f = flat(k)
    return f ? f.stage(spec) : null
  }
  window.vizUnstage = k => {
    const f = flat(k)
    return f ? (f.unstage(), true) : null
  }
  // Pane k's holes evaporated at once by s s of full idle (gravity3d age).
  window.vizAge = (k, s) => {
    const f = flat(k)
    return f && f.age ? (f.age(s), true) : null
  }
  requestAnimationFrame(loop)
})()
