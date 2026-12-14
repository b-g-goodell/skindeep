'use strict'
// The viz page receives numeric frames (decision 0015). It sends nothing
// but the Go game's requests, window.vizGo, whose arguments are coerced
// here to numbers and to 'auto', and the Home aquarium's tank,
// window.vizTank, which the main process keeps between launches. One entry per pane: k the tab's id, i its place in the strip, a 1 for
// the active tab, m the index of the mode to show, o 1 while its mode
// drop-down is open, mem the long-memory averaging time constant in
// seconds (0 for default, in 0 to 600). src: the input, 0 the sessions, 1 the sound output,
// 2 both. st: the sound output's state, 0 none yet, 1 live, 2 failed. s:
// its newest samples, in -1 to 1. t: the text size, a factor of 0.5 to
// 2 (decision 0036). c: the frame rate cap, frames a second in 1 to
// 240, 0 for none. r: Gravity 3D's traced pixels a pane, in 1000 to
// 1000000, 0 for the mode's own (decision 0015). w: the Gravity modes'
// waves: 0 colour, 1 smoke, 2 lensing (decision 0015).
const { contextBridge, ipcRenderer } = require('electron')

// A number in lo to hi, else 0.
const within = (v, lo, hi) => (Number(v) >= lo && Number(v) <= hi ? Number(v) : 0)

const pane = p => ({ k: Number(p.k), i: Number(p.i), a: Number(p.a), m: Number(p.m), o: Number(p.o), mem: within(p.mem, 0, 600), n: Array.from(p.n, Number), e: Array.from(p.e, Number) })

contextBridge.exposeInMainWorld('vizFeed', {
  onFrame: fn => ipcRenderer.on('frame', (_e, f) => fn({
    p: Array.from(f.p, pane),
    src: Number(f.src),
    st: Number(f.st),
    s: Float32Array.from(f.s || [], v => Math.max(-1, Math.min(1, Number(v) || 0))),
    t: Math.max(0.5, Math.min(2, Number(f.t) || 1)),
    c: within(f.c, 1, 240),
    r: within(f.r, 1000, 1000000),
    w: within(f.w, 1, 2)
  }))
})

// The Go game against the computer, kept by the main process
// (app/go-engine.js). Each call answers { game, setting, rating, rank },
// stats and history answer the record (app/go-store.js).
const int = v => Math.round(Number(v)) || 0
const level = d => (d === 'auto' ? 'auto' : Math.max(1, Math.min(10, int(d))))
contextBridge.exposeInMainWorld('vizGo', {
  getState: () => ipcRenderer.invoke('viz-go:state'),
  newGame: (opts = {}) => ipcRenderer.invoke('viz-go:new', { size: int(opts && opts.size), humanColor: opts && ['B', 'W'].includes(opts.humanColor) ? opts.humanColor : undefined }),
  play: (x, y) => ipcRenderer.invoke('viz-go:play', int(x), int(y)),
  pass: () => ipcRenderer.invoke('viz-go:pass'),
  resign: () => ipcRenderer.invoke('viz-go:resign'),
  undo: () => ipcRenderer.invoke('viz-go:undo'),
  setDifficulty: d => ipcRenderer.invoke('viz-go:difficulty', level(d)),
  getStats: () => ipcRenderer.invoke('viz-go:stats'),
  getHistory: limit => ipcRenderer.invoke('viz-go:history', Math.max(1, Math.min(200, int(limit) || 20))),
  onUpdate: fn => ipcRenderer.on('viz-go:update', (_e, s) => fn(s))
})

// The Home aquarium's record (app/aquarium-store.js): load answers
// { eco, sound }, save writes the parts given, eco as plain JSON.
const json = v => { try { return JSON.parse(JSON.stringify(v)) } catch { return undefined } }
contextBridge.exposeInMainWorld('vizTank', {
  load: () => ipcRenderer.invoke('viz-tank:load'),
  save: (part = {}) => ipcRenderer.invoke('viz-tank:save', { eco: part && part.eco && typeof part.eco === 'object' ? json(part.eco) : undefined, sound: part && typeof part.sound === 'boolean' ? part.sound : undefined })
})
