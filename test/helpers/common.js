'use strict'
// Helpers many test files share: a pause, a temp directory removed when
// its test ends, a wait on a condition in real time, a bus with fixed
// values, and the measures of a flock (app/viz/flock.js).
const fs = require('fs')
const os = require('os')
const path = require('path')

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// A new directory under the system temp dir whose name starts with
// prefix, removed when test t ends.
function tempDir (t, prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(d, { recursive: true, force: true }))
  return d
}

// Resolves once pred() holds, polling every 20 ms. Throws message after
// ms without it.
async function until (pred, ms = 5000, message = 'timed out waiting') {
  const end = Date.now() + ms
  while (!pred()) {
    if (Date.now() > end) throw new Error(message)
    await sleep(20)
  }
}

// A bus as Viz reads one: fixed values and a queue of events.
function fakeBus (values) {
  const b = { values, events: [] }
  b.get = n => b.values[n]
  b.drainEvents = () => { const e = b.events; b.events = []; return e }
  return b
}

// Member i of flock f as [x, y, z], the distance of two points, and the
// mean of a list.
const at = (f, i) => [f.pos[3 * i], f.pos[3 * i + 1], f.pos[3 * i + 2]]
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const mean = a => a.reduce((s, v) => s + v, 0) / a.length

// The sizes of the groups of members linked by chains of steps shorter
// than link, largest first.
function groups (f, link) {
  const up = Array.from({ length: f.n }, (_, i) => i)
  const root = i => (up[i] === i ? i : (up[i] = root(up[i])))
  for (let i = 0; i < f.n; i++) for (let j = i + 1; j < f.n; j++) if (dist(at(f, i), at(f, j)) < link) up[root(i)] = root(j)
  const size = new Map()
  for (let i = 0; i < f.n; i++) size.set(root(i), (size.get(root(i)) || 0) + 1)
  return [...size.values()].sort((a, b) => b - a)
}

// How much farther from spot each member within sight of it is once the
// flock has stepped secs, in the order the members were seen.
function away (f, spot, sight, secs) {
  const seen = []
  for (let i = 0; i < f.n; i++) if (dist(at(f, i), spot) < sight) seen.push([f.id[i], dist(at(f, i), spot)])
  f.step(secs)
  const now = new Map()
  for (let i = 0; i < f.n; i++) now.set(f.id[i], dist(at(f, i), spot))
  return seen.map(([id, d]) => now.get(id) - d)
}

module.exports = { sleep, tempDir, until, fakeBus, at, dist, mean, groups, away }
