'use strict'
/* global VizModes, VizLayout */
// The Home aquarium's sound bed (aquarium-sound.ogg, ASSETS.json): a
// softly gurgling sponge filter, looped at a quarter of the file's level
// while a pane shows the aquarium. Off until the button beside that
// pane's mode button turns it on, and the choice is kept by the main
// process between launches (window.vizTank, app/aquarium-store.js), or
// in localStorage where the page has no such channel. It fades
// in and out over a second as the button or the mode turns it, and
// pauses at once when the page hides. A media element's own loop leaves
// about 13 ms of silence at each wrap, so two players take turns: the
// next starts at the head 1.5 s before the end and they crossfade at
// equal power over 1 s. It reads the frames viz.js reads, the panes'
// modes and the text size, and sends nothing. At its level it moves the
// sound output's bass level by under 0.02 and treble by under 0.004 (of
// 1) and makes no rise, so it needs no gate. It does nothing where the
// page has no button, as in the tests' bare window.

;(function (root) {
  const doc = root.document
  const btn = doc && typeof doc.getElementById === 'function' ? doc.getElementById('aqsound') : null
  if (!btn || !root.vizFeed || typeof root.Audio !== 'function') return
  const FILE = 'aquarium-sound.ogg'
  // The file's length, scripts/art/aquarium-sound.py's LOOP, in seconds:
  // a streamed element reads its duration as Infinity at first.
  const LENGTH = 30
  const XFADE = 1
  const TURN = LENGTH - 0.5 - XFADE
  const GAIN = 0.25
  const FADE_MS = 1000
  const TICK_MS = 40
  const KEY = 'aquarium-sound'
  const mode = VizModes.findIndex(m => m.id === 'aquarium')
  let on = false
  const TANK = root.vizTank
  if (TANK) TANK.load().then(v => { if (v && v.sound === true && !on) { on = true; sync() } }, () => {})
  else try { on = root.localStorage.getItem(KEY) === 'on' } catch (e) {}
  // shown: a pane shows the aquarium. players: the two, made at the
  // first play, lead the one playing on, the other paused at the head.
  // turn: the crossfade under way, { t0 } from the next's first advance.
  // level: the master volume, ramping toward aim. timer: the ticker,
  // while any plays.
  let shown = false
  let players = null
  let lead = 0
  let turn = null
  let level = 0
  let aim = 0
  let ramp = null
  let timer = null
  let placed = ''

  const play = el => el.play().catch(e => console.error('aquarium sound', e.message))

  function make () {
    const el = new root.Audio(FILE)
    el.preload = 'auto'
    el.volume = 0
    // A late tick: the next takes over at once.
    el.addEventListener('ended', () => {
      if (players[lead] !== el || !timer) return
      lead = 1 - lead
      if (!turn) {
        players[lead].currentTime = 0
        play(players[lead])
      }
      turn = null
    })
    return el
  }

  // Each tick: the master ramp, the turn of the players, their volumes.
  function tick () {
    const now = Date.now()
    if (ramp) {
      const k = ramp.ms > 0 ? Math.min(1, (now - ramp.t0) / ramp.ms) : 1
      level = ramp.from + (aim - ramp.from) * k
      if (k >= 1) ramp = null
    }
    const a = players[lead]
    const b = players[1 - lead]
    if (!turn && a.currentTime >= TURN) {
      if (b.currentTime > 0.05) b.currentTime = 0
      play(b)
      turn = { t0: 0 }
    }
    // The weights move once the next has started to play.
    if (turn && !turn.t0 && b.currentTime > 0) turn.t0 = now
    let wa = 1
    let wb = 0
    if (turn && turn.t0) {
      const u = Math.min(1, (now - turn.t0) / (1000 * XFADE))
      wa = Math.cos(u * Math.PI / 2)
      wb = Math.sin(u * Math.PI / 2)
      if (u >= 1) {
        a.pause()
        a.currentTime = 0
        lead = 1 - lead
        turn = null
        wa = 0
        wb = 1
      }
    }
    a.volume = Math.max(0, Math.min(1, level * wa))
    b.volume = Math.max(0, Math.min(1, level * wb))
    if (!ramp && aim === 0) halt()
  }

  // Every player paused, a turn under way completed, the ticker stopped.
  function halt () {
    clearInterval(timer)
    timer = null
    ramp = null
    level = 0
    if (turn) {
      players[lead].pause()
      players[lead].currentTime = 0
      lead = 1 - lead
      turn = null
    }
    for (const el of players) {
      el.pause()
      el.volume = 0
    }
  }

  function toward (to) {
    if (aim === to && (ramp || level === to)) return
    aim = to
    ramp = { from: level, t0: Date.now(), ms: FADE_MS * Math.abs(to - level) / GAIN }
    if (!timer) timer = setInterval(tick, TICK_MS)
  }

  function sync () {
    const want = on && shown && !doc.hidden
    btn.textContent = on ? 'Sound on' : 'Sound off'
    btn.title = on ? 'the filter gurgles quietly, click to stop it' : 'click to hear the filter gurgle quietly'
    btn.classList.toggle('on', on)
    if (want) {
      if (!players) players = [make(), make()]
      if (players[lead].paused) play(players[lead])
      toward(GAIN)
    } else if (players && timer) {
      if (doc.hidden) halt()
      else toward(0)
    }
  }

  // The button right of the mode button of the active pane if it shows
  // the aquarium, else of the first that does, where viz.js lays them.
  function place (f) {
    const list = f.p
    const at = list.findIndex(e => e.m === mode && e.a === 1)
    const i = at >= 0 ? at : list.findIndex(e => e.m === mode)
    const W = root.innerWidth
    const H = root.innerHeight
    let key = 'none'
    let r = null
    let b = null
    if (i >= 0) {
      r = VizLayout.rect(i, list.length, W, H)
      b = VizLayout.menu(r, VizModes.length, W, H, f.t).button
      key = [b.x, b.y, b.w, b.h, r.x + r.w].join()
    }
    if (key === placed) return
    placed = key
    const left = b ? b.x + b.w + 6 : 0
    const room = r ? r.x + r.w - 4 - left : 0
    btn.hidden = !b || room < 24
    if (btn.hidden) return
    Object.assign(btn.style, { left: left + 'px', top: b.y + 'px', height: b.h + 'px', maxWidth: room + 'px' })
  }

  btn.addEventListener('click', () => {
    on = !on
    try {
      if (TANK) TANK.save({ sound: on })
      else root.localStorage.setItem(KEY, on ? 'on' : 'off')
    } catch (e) {}
    sync()
    // The space bar steps the mode, not the button.
    btn.blur()
  })
  // The pane's mode hears no press or wheel on the button.
  btn.addEventListener('mousedown', e => e.stopPropagation())
  btn.addEventListener('wheel', e => {
    e.preventDefault()
    e.stopPropagation()
  }, { passive: false })
  doc.addEventListener('visibilitychange', sync)
  root.vizFeed.onFrame(f => {
    const now = f.p.some(e => e.m === mode)
    place(f)
    if (now !== shown) {
      shown = now
      sync()
    }
  })
  sync()

  // For the live checks alone: the choice and the players' state, the
  // lead player first sent to second seek if one is given.
  const state = () => ({
    on,
    shown,
    level,
    lead,
    turning: !!turn,
    button: { hidden: btn.hidden, text: btn.textContent },
    players: players ? players.map(el => ({ src: el.currentSrc, paused: el.paused, volume: el.volume, readyState: el.readyState, currentTime: el.currentTime, error: el.error ? el.error.code : null })) : null
  })
  root.vizAquariumSound = seek => {
    if (players && seek >= 0) players[lead].currentTime = seek
    return state()
  }
})(this)
