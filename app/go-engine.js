'use strict'
// The Go game against the computer: the rules, the area count, and the
// computer's move. The move comes from an external GTP engine when one
// is installed (KataGo, Pachi or GNU Go, in that order of preference),
// else from a built-in UCT search with fast tactical priors. The board
// here is the authority: an external engine is replayed the game before
// each move it is asked for, and a move it answers that these rules
// refuse falls back to the built-in search.

const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')
const { spawn } = require('child_process')

const EMPTY = 0
const BLACK = 1
const WHITE = 2
const SIZES = [9, 13, 19]
const LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ'

// Board, ko and rules. Points are y * n + x, y = 0 the top row.
class Rules {
  constructor (n) {
    this.n = n
    this.cells = new Int8Array(n * n)
    this.ko = -1
    const adj = []
    const diag = []
    for (let i = 0; i < n * n; i++) {
      const x = i % n
      const y = (i - x) / n
      const a = []
      const d = []
      if (x > 0) a.push(i - 1)
      if (x < n - 1) a.push(i + 1)
      if (y > 0) a.push(i - n)
      if (y < n - 1) a.push(i + n)
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (x + dx >= 0 && x + dx < n && y + dy >= 0 && y + dy < n) d.push(i + dy * n + dx)
      }
      adj.push(a)
      diag.push(d)
    }
    this.adj = adj
    this.diag = diag
    this.mark = new Int32Array(n * n)
    this.lmark = new Int32Array(n * n)
    this.stamp = 0
    this.stack = new Int32Array(n * n)
  }

  clone () {
    const b = Object.create(Rules.prototype)
    b.n = this.n
    b.cells = Int8Array.from(this.cells)
    b.ko = this.ko
    b.adj = this.adj
    b.diag = this.diag
    b.mark = new Int32Array(this.n * this.n)
    b.lmark = new Int32Array(this.n * this.n)
    b.stamp = 0
    b.stack = new Int32Array(this.n * this.n)
    return b
  }

  // The distinct liberties of the group at i, counted up to max.
  libs (i, max = Infinity) {
    const c = this.cells[i]
    const s = ++this.stamp
    let top = 0
    let count = 0
    this.stack[top++] = i
    this.mark[i] = s
    while (top) {
      const k = this.stack[--top]
      for (const j of this.adj[k]) {
        const v = this.cells[j]
        if (v === EMPTY) {
          if (this.lmark[j] !== s) {
            this.lmark[j] = s
            if (++count >= max) return count
          }
        } else if (v === c && this.mark[j] !== s) {
          this.mark[j] = s
          this.stack[top++] = j
        }
      }
    }
    return count
  }

  // The stones of the group at i.
  stones (i) {
    const c = this.cells[i]
    const s = ++this.stamp
    const out = [i]
    this.mark[i] = s
    for (let k = 0; k < out.length; k++) {
      for (const j of this.adj[out[k]]) {
        if (this.cells[j] === c && this.mark[j] !== s) {
          this.mark[j] = s
          out.push(j)
        }
      }
    }
    return out
  }

  // The one liberty of a group in atari at i, or -1.
  lastLib (i) {
    const c = this.cells[i]
    const s = ++this.stamp
    let top = 0
    let lib = -1
    this.stack[top++] = i
    this.mark[i] = s
    while (top) {
      const k = this.stack[--top]
      for (const j of this.adj[k]) {
        const v = this.cells[j]
        if (v === EMPTY) {
          if (lib >= 0 && lib !== j) return -1
          lib = j
        } else if (v === c && this.mark[j] !== s) {
          this.mark[j] = s
          this.stack[top++] = j
        }
      }
    }
    return lib
  }

  // Play color at i: the stones it took, or -1 for an illegal move (the
  // point taken, the ko point, or suicide), the board then unchanged.
  play (i, color) {
    if (i < 0 || i >= this.cells.length || this.cells[i] !== EMPTY || i === this.ko) return -1
    const other = 3 - color
    this.cells[i] = color
    let taken = 0
    let at = -1
    for (const j of this.adj[i]) {
      if (this.cells[j] !== other || this.libs(j, 1) > 0) continue
      for (const s of this.stones(j)) {
        this.cells[s] = EMPTY
        taken++
        at = s
      }
    }
    if (!taken && this.libs(i, 1) === 0) {
      this.cells[i] = EMPTY
      return -1
    }
    const single = this.adj[i].every(j => this.cells[j] !== color)
    this.ko = taken === 1 && single && this.libs(i, 2) === 1 ? at : -1
    return taken
  }

  pass () {
    this.ko = -1
  }

  legal (i, color) {
    if (this.cells[i] !== EMPTY || i === this.ko) return false
    return this.clone().play(i, color) >= 0
  }

  // An empty point walled by color, with at most one diagonal of the
  // other colour, none on the edge: an eye color should not fill.
  eye (i, color) {
    if (this.cells[i] !== EMPTY) return false
    for (const j of this.adj[i]) if (this.cells[j] !== color) return false
    let bad = 0
    for (const j of this.diag[i]) if (this.cells[j] === 3 - color) bad++
    return this.diag[i].length === 4 ? bad <= 1 : bad === 0
  }
}

// Chinese area count: stones plus empty regions that touch one colour
// only, komi to white. Dead stones are not removed.
function scoreBoard (board, komi = 0) {
  const n = board.n || board.size
  const cells = board.cells
  const seen = new Uint8Array(n * n)
  let black = 0
  let white = 0
  for (let i = 0; i < n * n; i++) {
    if (cells[i] === BLACK) black++
    else if (cells[i] === WHITE) white++
    else if (!seen[i]) {
      const region = [i]
      seen[i] = 1
      let touch = 0
      for (let k = 0; k < region.length; k++) {
        const p = region[k]
        const x = p % n
        const y = (p - x) / n
        const nb = []
        if (x > 0) nb.push(p - 1)
        if (x < n - 1) nb.push(p + 1)
        if (y > 0) nb.push(p - n)
        if (y < n - 1) nb.push(p + n)
        for (const j of nb) {
          if (cells[j]) touch |= cells[j]
          else if (!seen[j]) {
            seen[j] = 1
            region.push(j)
          }
        }
      }
      if (touch === BLACK) black += region.length
      else if (touch === WHITE) white += region.length
    }
  }
  white += komi
  const margin = black - white
  const winner = margin > 0 ? BLACK : margin < 0 ? WHITE : EMPTY
  const text = winner ? `${winner === BLACK ? 'B' : 'W'}+${Math.abs(margin)}` : '0'
  return { black, white, margin, winner, text }
}

// A point in GTP form: column letters skip I, row 1 at the bottom.
function gtpCoord (x, y, size) {
  if (x < 0 || y < 0) return 'pass'
  return LETTERS[x] + String(size - y)
}

// A GTP vertex: { x, y }, { pass: true } for pass, null when invalid.
function parseGtpCoord (str, size) {
  const s = String(str || '').trim().toUpperCase()
  if (s === 'PASS') return { pass: true }
  const m = /^([A-HJ-Z])(\d{1,2})$/.exec(s)
  if (!m) return null
  const x = LETTERS.indexOf(m[1])
  const row = Number(m[2])
  if (x < 0 || x >= size || row < 1 || row > size) return null
  return { x, y: size - row }
}

const clampLevel = d => Math.max(1, Math.min(10, Math.round(Number(d) || 1)))

// The built-in engine's effort at level 2 to 10: rollouts 30 to 500 and
// a budget of 150 to 600 ms.
function effort (level) {
  const k = (clampLevel(level) - 2) / 8
  return { rollouts: Math.round(30 + 470 * k), budget: Math.round(150 + 450 * k) }
}

// Every legal move of color but its own eyes, scored by fast tactics
// and shape, best first. last: the move before, or -1.
function candidates (rules, color, last, rand, noise) {
  const n = rules.n
  const out = []
  let stones = 0
  for (const c of rules.cells) if (c) stones++
  const opening = stones < n * n / 6
  const lx = last >= 0 ? last % n : 0
  const ly = last >= 0 ? (last - lx) / n : 0
  for (let i = 0; i < n * n; i++) {
    if (rules.cells[i] !== EMPTY || i === rules.ko || rules.eye(i, color)) continue
    const b = rules.clone()
    const taken = b.play(i, color)
    if (taken < 0) continue
    const own = b.libs(i, 4)
    let s = 10 * Math.min(taken, 4)
    if (own === 1 && !taken) s -= 9
    else if (own === 2) s -= 1
    for (const j of rules.adj[i]) {
      const c = rules.cells[j]
      if (c === color && rules.libs(j, 2) === 1 && own >= 2) s += 7 * Math.min(4, rules.stones(j).length)
      if (c === 3 - color && b.cells[j]) {
        const l = b.libs(j, 3)
        s += l === 1 ? 5 : l === 2 ? 1 : 0
      }
    }
    const x = i % n
    const y = (i - x) / n
    const line = Math.min(x, y, n - 1 - x, n - 1 - y)
    if (opening) s += line === 2 || line === 3 ? 2.5 : line === 0 ? -4 : line === 1 ? -1.5 : 0.5
    else if (line === 0) s -= 1.5
    if (last >= 0) {
      const d = Math.max(Math.abs(lx - x), Math.abs(ly - y))
      if (d <= 2) s += 1.5 - 0.5 * d
    }
    s += rand() * noise
    out.push({ i, s })
  }
  out.sort((a, b) => b.s - a.s)
  return out
}

// The tactical reply of color to the move at last: take a group of the
// other colour in atari at or beside last, else save an own group
// beside last that it put in atari, when the extension gains liberties.
// The point played, or -1 with the board unchanged.
function reply (rules, color, last) {
  if (last < 0 || rules.cells[last] !== 3 - color) return -1
  const near = [last, ...rules.adj[last]]
  for (const j of near) {
    if (rules.cells[j] !== 3 - color) continue
    const lib = rules.lastLib(j)
    if (lib >= 0 && rules.play(lib, color) >= 0) return lib
  }
  for (const j of rules.adj[last]) {
    if (rules.cells[j] !== color) continue
    const lib = rules.lastLib(j)
    if (lib < 0 || rules.cells[lib] !== EMPTY || lib === rules.ko) continue
    const b = rules.clone()
    if (b.play(lib, color) >= 0 && b.libs(lib, 3) >= 3 && rules.play(lib, color) >= 0) return lib
  }
  return -1
}

// One random game from rules with color to move: the winner. Moves are
// random but never fill an own eye, after the tactical reply of reply().
function playout (rules, color, last, komi, rand) {
  const n = rules.n
  const size = n * n
  let passes = 0
  for (let k = 0; k < 3 * size && passes < 2; k++) {
    let move = reply(rules, color, last)
    if (move < 0) {
      const start = Math.floor(rand() * size)
      for (let d = 0; d < size; d++) {
        const i = (start + d) % size
        if (rules.cells[i] !== EMPTY || i === rules.ko || rules.eye(i, color)) continue
        if (rules.play(i, color) >= 0) {
          move = i
          break
        }
      }
    }
    if (move < 0) {
      rules.pass()
      passes++
    } else passes = 0
    last = move
    color = 3 - color
  }
  return scoreBoard(rules, komi).winner
}

const PRIOR = 10
const EXPAND = 4
const WIDTH = 24

function expand (node, rules, color, last, rand) {
  const list = candidates(rules, color, last, rand, 0.5).slice(0, WIDTH)
  const top = list.length ? list[0].s : 0
  const bottom = list.length ? list[list.length - 1].s : 0
  const span = Math.max(1e-6, top - bottom)
  node.children = list.map(c => {
    const p = 0.25 + 0.6 * (c.s - bottom) / span
    return { move: c.i, color, parent: node, children: null, n: PRIOR, w: PRIOR * p }
  })
}

// The UCT search's move for color, or -1 for a pass, yielding to the
// event loop every few ms so that the main process keeps its frames.
// opts.stats, when given, gets the rollouts run.
function search (rules, color, last, komi, level, opts) {
  const rand = opts.rand || Math.random
  const { rollouts, budget } = effort(level)
  const limit = opts.budget === undefined ? budget : opts.budget
  const max = opts.rollouts === undefined ? rollouts : opts.rollouts
  const root = { move: -2, color: 3 - color, parent: null, children: null, n: 0, w: 0 }
  expand(root, rules, color, last, rand)
  if (!root.children.length) return Promise.resolve(-1)
  const deadline = Date.now() + limit
  let done = 0
  const iterate = () => {
    const b = rules.clone()
    let node = root
    let mover = color
    let prev = last
    while (node.children && node.children.length) {
      const logN = Math.log(Math.max(1, node.children.reduce((s, c) => s + c.n, 0)))
      let best = null
      let top = -Infinity
      for (const c of node.children) {
        const u = c.w / c.n + 0.9 * Math.sqrt(logN / c.n)
        if (u > top) {
          top = u
          best = c
        }
      }
      if (b.play(best.move, mover) < 0) b.pass()
      prev = best.move
      node = best
      mover = 3 - mover
    }
    // A node expands after EXPAND real visits, its prior's not counted.
    if (node.n - PRIOR >= EXPAND) {
      expand(node, b, mover, prev, rand)
      if (node.children.length) {
        const c = node.children[0]
        b.play(c.move, mover)
        prev = c.move
        node = c
        mover = 3 - mover
      }
    }
    const winner = playout(b, mover, prev, komi, rand)
    for (let p = node; p; p = p.parent) {
      p.n++
      if (winner === p.color) p.w++
    }
    done++
  }
  return new Promise(resolve => {
    const slice = () => {
      const end = Date.now() + 8
      do iterate()
      while (done < max && Date.now() < end && Date.now() < deadline)
      if (done < max && Date.now() < deadline) return setImmediate(slice)
      let best = root.children[0]
      for (const c of root.children) if (c.n > best.n) best = c
      if (opts.stats) opts.stats.rollouts = done
      resolve(best.move)
    }
    setImmediate(slice)
  })
}

// The built-in engine's move for color: level 1 picks among the best
// few by its tactics with heavy noise, levels 2 to 10 search. A pass
// when it has no move but its eyes, or when the other side just passed
// and the count already favours it.
function builtinMove (rules, color, last, otherPassed, komi, level, opts = {}) {
  const rand = opts.rand || Math.random
  if (otherPassed) {
    const sc = scoreBoard(rules, komi)
    if (sc.winner === color) return Promise.resolve(-1)
  }
  if (clampLevel(level) === 1) {
    const list = candidates(rules, color, last, rand, 14).slice(0, 8)
    return Promise.resolve(list.length ? list[Math.floor(rand() * Math.min(3, list.length))].i : -1)
  }
  return search(rules, color, last, komi, level, opts)
}

// An executable called name on the PATH, or null.
function which (name, env) {
  for (const d of String(env.PATH || '').split(path.delimiter)) {
    if (!d) continue
    const f = path.join(d, name)
    try {
      fs.accessSync(f, fs.constants.X_OK)
      if (fs.statSync(f).isFile()) return f
    } catch {}
  }
  return null
}

function executable (f) {
  try {
    fs.accessSync(f, fs.constants.X_OK)
    return fs.statSync(f).isFile()
  } catch {
    return false
  }
}

// KataGo's model and GTP config: from the environment, else the first
// found in ~/.katago or /usr/share/katago.
function katagoFiles (env, home) {
  let model = env.SKINNED_KATAGO_MODEL || null
  let config = env.SKINNED_KATAGO_CONFIG || null
  for (const d of [path.join(home, '.katago'), '/usr/share/katago']) {
    let names
    try {
      names = fs.readdirSync(d).sort()
    } catch {
      continue
    }
    if (!model) {
      const m = names.find(f => /\.(bin|txt)\.gz$/.test(f))
      if (m) model = path.join(d, m)
    }
    if (!config) {
      const c = names.find(f => /gtp.*\.cfg$/.test(f)) || names.find(f => f.endsWith('.cfg'))
      if (c) config = path.join(d, c)
    }
  }
  return model && config ? { model, config } : null
}

const KINDS = ['katago', 'pachi', 'gnugo']

// The engine's command for a given binary: its arguments at a level,
// the GTP commands that set the level, and whether a new level needs a
// new process.
function spec (kind, bin, env, home) {
  if (kind === 'katago') {
    const files = katagoFiles(env, home)
    if (!files) return null
    const visits = l => Math.round(2 * Math.pow(500, (clampLevel(l) - 1) / 9))
    return { name: 'katago', path: bin, args: () => ['gtp', '-model', files.model, '-config', files.config], tune: l => [`kata-set-param maxVisits ${visits(l)}`], restart: false, detail: l => `maxVisits ${visits(l)}` }
  }
  if (kind === 'pachi') {
    const playouts = l => Math.round(50 * Math.pow(160, (clampLevel(l) - 1) / 9))
    return { name: 'pachi', path: bin, args: l => ['-t', `=${playouts(l)}`], tune: () => [], restart: true, detail: l => `${playouts(l)} playouts` }
  }
  if (kind === 'gnugo') {
    return { name: 'gnugo', path: bin, args: l => ['--mode', 'gtp', '--level', String(clampLevel(l))], tune: () => [], restart: true, detail: l => `level ${clampLevel(l)}` }
  }
  return null
}

const BUILTIN = { name: 'builtin', detail: l => (clampLevel(l) === 1 ? 'tactics only' : `UCT ${effort(l).rollouts} rollouts`) }

// The engine to use: SKINNED_GO_ENGINE names one (katago, pachi, gnugo
// or builtin) or gives a binary's path, else the first of KataGo, Pachi
// and GNU Go on the PATH, else the built-in engine.
function detectEngine (env = process.env, home = os.homedir()) {
  const want = String(env.SKINNED_GO_ENGINE || '').trim()
  if (want === 'builtin') return BUILTIN
  if (want) {
    if (want.includes(path.sep)) {
      const kind = KINDS.find(k => path.basename(want).toLowerCase().includes(k))
      return (kind && executable(want) && spec(kind, want, env, home)) || BUILTIN
    }
    const bin = KINDS.includes(want) && which(want, env)
    return (bin && spec(want, bin, env, home)) || BUILTIN
  }
  for (const kind of KINDS) {
    const bin = which(kind, env)
    const s = bin && spec(kind, bin, env, home)
    if (s) return s
  }
  return BUILTIN
}

// A GTP engine process: send(command) answers the response's text, or
// rejects on a failure response or the process's end.
class Gtp {
  constructor (bin, args, log = () => {}, env = process.env) {
    this.queue = []
    this.buf = ''
    this.dead = null
    this.child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], env })
    this.child.stdout.setEncoding('utf8')
    this.child.stdout.on('data', d => this.read(d))
    this.child.stderr.on('data', () => {})
    const fail = e => {
      this.dead = e
      for (const q of this.queue.splice(0)) q.reject(e)
    }
    this.child.on('error', e => { log(`go engine: ${e.message}`); fail(e) })
    this.child.on('exit', code => fail(new Error(`go engine exited with ${code}`)))
    this.child.stdin.on('error', () => {})
  }

  read (d) {
    this.buf += d.replace(/\r/g, '')
    let k
    while ((k = this.buf.indexOf('\n\n')) >= 0) {
      const text = this.buf.slice(0, k).trim()
      this.buf = this.buf.slice(k + 2)
      const q = this.queue.shift()
      if (!q) continue
      if (text.startsWith('=')) q.resolve(text.slice(1).trim())
      else q.reject(new Error(`gtp: ${text.slice(1).trim() || 'failed'}`))
    }
  }

  send (cmd) {
    if (this.dead) return Promise.reject(this.dead)
    return new Promise((resolve, reject) => {
      this.queue.push({ resolve, reject })
      this.child.stdin.write(cmd + '\n')
    })
  }

  close () {
    if (this.dead) return
    this.dead = new Error('closed')
    try { this.child.stdin.write('quit\n') } catch {}
    this.child.kill()
  }
}

const colorName = c => (c === BLACK ? 'B' : 'W')

// One game between the user and the computer. The update callback gets
// every new state, the end callback each finished game's record once.
// opts: size, komi, humanColor, difficulty, env, engine ('builtin'
// forces the built-in engine), rand, budget and rollouts (the built-in
// search's limits, for tests), onUpdate, onEnd, log.
class GoGame {
  constructor (opts = {}) {
    this.env = opts.env || process.env
    this.rand = opts.rand || Math.random
    this.limits = { budget: opts.budget, rollouts: opts.rollouts }
    this.onUpdate = opts.onUpdate || (() => {})
    this.onEnd = opts.onEnd || (() => {})
    this.log = opts.log || (() => {})
    this.engine = opts.engine === 'builtin' ? BUILTIN : detectEngine(this.env)
    this.note = ''
    this.gtp = null
    this.gtpLevel = 0
    this.gtpMoves = null
    this.gen = 0
    this.pending = Promise.resolve()
    this.chain = Promise.resolve()
    this.thinking = false
    this.difficulty = clampLevel(opts.difficulty || 5)
    this.newGame(opts)
  }

  newGame (opts = {}) {
    this.gen++
    this.size = SIZES.includes(Number(opts.size)) ? Number(opts.size) : (this.size || 9)
    this.komi = Number.isFinite(Number(opts.komi)) && opts.komi !== null && opts.komi !== undefined ? Number(opts.komi) : (this.size === 19 ? 7.5 : 6.5)
    const hc = opts.humanColor
    this.human = hc === WHITE || hc === 'W' || hc === 'w' || hc === 'white' ? WHITE : hc === undefined && this.human ? this.human : BLACK
    if (opts.difficulty !== undefined) this.difficulty = clampLevel(opts.difficulty)
    this.rules = new Rules(this.size)
    this.moves = []
    this.captures = { [BLACK]: 0, [WHITE]: 0 }
    this.over = null
    this.recorded = false
    this.thinking = false
    this.id = crypto.randomUUID()
    this.startedAt = new Date().toISOString()
    this.gtpMoves = null
    this.emit()
    if (this.toMove() !== this.human) this.engineMove()
    return this.state()
  }

  toMove () {
    return this.moves.length % 2 === 0 ? BLACK : WHITE
  }

  engineInfo () {
    const builtin = this.engine.name === 'builtin'
    return { name: this.engine.name, builtin, level: this.difficulty, detail: this.engine.detail(this.difficulty), note: this.note }
  }

  state () {
    const n = this.size
    const color = this.toMove()
    const open = !this.over && !this.thinking && color === this.human
    const legal = new Array(n * n).fill(0)
    if (open) for (let i = 0; i < n * n; i++) if (this.rules.legal(i, color)) legal[i] = 1
    const lastMove = this.moves.length ? this.moves[this.moves.length - 1] : null
    return {
      id: this.id,
      size: n,
      komi: this.komi,
      board: Array.from(this.rules.cells),
      toMove: color,
      humanColor: this.human,
      moves: this.moves.map(m => gtpCoord(m.i < 0 ? -1 : m.i % n, m.i < 0 ? -1 : Math.floor(m.i / n), n)),
      last: lastMove && lastMove.i >= 0 ? [lastMove.i % n, Math.floor(lastMove.i / n)] : null,
      lastPass: !!lastMove && lastMove.i < 0,
      captures: { black: this.captures[BLACK], white: this.captures[WHITE] },
      legal,
      thinking: this.thinking,
      over: this.over,
      difficulty: this.difficulty,
      engine: this.engineInfo()
    }
  }

  emit () {
    try { this.onUpdate(this.state()) } catch (e) { this.log(`go update: ${e.message}`) }
  }

  // The user's stone at (x, y): the new state, with error set when the
  // move is refused. The computer's answer follows, see idle().
  playHuman (x, y) {
    const refuse = error => Object.assign(this.state(), { error })
    if (this.over) return refuse('the game is over')
    if (this.thinking || this.toMove() !== this.human) return refuse('not your turn')
    const n = this.size
    if (!(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < n && y < n)) return refuse('off the board')
    const i = y * n + x
    const taken = this.rules.play(i, this.human)
    if (taken < 0) return refuse('illegal move')
    this.moves.push({ color: this.human, i })
    this.captures[this.human] += taken
    this.emit()
    this.engineMove()
    return this.state()
  }

  pass () {
    if (this.over) return Object.assign(this.state(), { error: 'the game is over' })
    if (this.thinking || this.toMove() !== this.human) return Object.assign(this.state(), { error: 'not your turn' })
    const before = this.moves.length && this.moves[this.moves.length - 1].i < 0
    this.rules.pass()
    this.moves.push({ color: this.human, i: -1 })
    if (before) this.finish(null, 'score')
    else {
      this.emit()
      this.engineMove()
    }
    return this.state()
  }

  resign () {
    if (this.over) return Object.assign(this.state(), { error: 'the game is over' })
    this.finish(3 - this.human, 'resign')
    return this.state()
  }

  // Take back the user's last move and every move after it, the
  // computer's answer included. Refused once the game is over.
  undo () {
    if (this.over) return Object.assign(this.state(), { error: 'the game is over' })
    let k = this.moves.length - 1
    while (k >= 0 && this.moves[k].color !== this.human) k--
    if (k < 0) return Object.assign(this.state(), { error: 'nothing to undo' })
    this.gen++
    this.thinking = false
    this.moves = this.moves.slice(0, k)
    this.replay()
    this.emit()
    return this.state()
  }

  replay () {
    this.rules = new Rules(this.size)
    this.captures = { [BLACK]: 0, [WHITE]: 0 }
    for (const m of this.moves) {
      if (m.i < 0) this.rules.pass()
      else this.captures[m.color] += Math.max(0, this.rules.play(m.i, m.color))
    }
  }

  setDifficulty (d) {
    this.difficulty = clampLevel(d)
    if (this.gtp && !this.engine.restart) {
      const level = this.difficulty
      this.serial(async () => {
        if (!this.gtp) return
        for (const c of this.engine.tune(level)) await this.gtp.send(c)
        this.gtpLevel = level
      }).catch(e => this.log(`go engine: ${e.message}`))
    }
    this.emit()
    return this.state()
  }

  // Resolves once the computer has no move pending.
  async idle () {
    let p
    do {
      p = this.pending
      await p
    } while (p !== this.pending)
  }

  engineMove () {
    const token = ++this.gen
    const color = this.toMove()
    this.thinking = true
    this.emit()
    // A request outrun by an undo, a new game or the end answers null,
    // and its failure changes no engine.
    this.pending = this.think(color, token).catch(e => {
      if (token !== this.gen) return null
      this.log(`go engine: ${e.message}`)
      this.fallback(e.message)
      return this.builtin(color)
    }).then(move => {
      if (move === null || token !== this.gen || this.over) return
      this.thinking = false
      this.apply(color, move)
    }).catch(e => this.log(`go engine: ${e.message}`))
  }

  builtin (color) {
    const last = this.moves.length ? this.moves[this.moves.length - 1].i : -1
    const passed = this.moves.length > 0 && last < 0
    return builtinMove(this.rules, color, last, passed, this.komi, this.difficulty, { rand: this.rand, budget: this.limits.budget, rollouts: this.limits.rollouts })
  }

  fallback (why) {
    if (this.gtp) this.gtp.close()
    this.gtp = null
    this.note = `${this.engine.name} failed (${why}), using the built-in engine`
    this.engine = BUILTIN
  }

  // fn after every external engine's request before it, so that a
  // stale request and a new one never interleave.
  serial (fn) {
    const p = this.chain.then(fn)
    this.chain = p.catch(() => {})
    return p
  }

  // The computer's move: a point, -1 for a pass, 'resign', or null when
  // token is outrun. While a genmove is out the engine's moves are
  // unknown, so a request outrun leaves the next to replay the game.
  async think (color, token) {
    if (this.engine.name === 'builtin') return this.builtin(color)
    return this.serial(async () => {
      if (token !== this.gen) return null
      if (this.engine.name === 'builtin') return this.builtin(color)
      await this.sync()
      if (token !== this.gen) return null
      const known = this.gtpMoves
      this.gtpMoves = null
      const reply = (await this.gtp.send(`genmove ${colorName(color)}`)).toLowerCase()
      if (token !== this.gen) return null
      if (reply === 'resign') return 'resign'
      const v = parseGtpCoord(reply, this.size)
      if (!v) throw new Error(`unreadable move ${reply}`)
      const i = v.pass ? -1 : v.y * this.size + v.x
      if (i >= 0 && !this.rules.legal(i, color)) {
        this.log(`go engine: ${this.engine.name} played ${reply}, illegal here`)
        return this.builtin(color)
      }
      known.push({ color, i })
      this.gtpMoves = known
      return i
    })
  }

  // The external engine started at this level and told this game's
  // moves: only the new ones when it already holds the rest.
  async sync () {
    if (this.gtp && this.engine.restart && this.gtpLevel !== this.difficulty) {
      this.gtp.close()
      this.gtp = null
    }
    if (!this.gtp || this.gtp.dead) {
      this.gtp = new Gtp(this.engine.path, this.engine.args(this.difficulty), this.log, this.env)
      this.gtpLevel = this.difficulty
      this.gtpMoves = null
      for (const c of this.engine.tune(this.difficulty)) await this.gtp.send(c)
    }
    const n = this.size
    const known = this.gtpMoves
    const prefix = known && known.length <= this.moves.length && known.every((m, k) => m.i === this.moves[k].i && m.color === this.moves[k].color)
    if (!prefix) {
      await this.gtp.send(`boardsize ${n}`)
      await this.gtp.send('clear_board')
      await this.gtp.send(`komi ${this.komi}`)
      this.gtpMoves = []
    }
    for (const m of this.moves.slice(this.gtpMoves.length)) {
      const v = m.i < 0 ? 'pass' : gtpCoord(m.i % n, Math.floor(m.i / n), n)
      await this.gtp.send(`play ${colorName(m.color)} ${v}`)
      this.gtpMoves.push(m)
    }
  }

  apply (color, move) {
    if (move === 'resign') return this.finish(this.human, 'resign')
    if (move < 0) {
      const before = this.moves.length && this.moves[this.moves.length - 1].i < 0
      this.rules.pass()
      this.moves.push({ color, i: -1 })
      if (before) return this.finish(null, 'score')
    } else {
      const taken = this.rules.play(move, color)
      if (taken < 0) {
        this.rules.pass()
        this.moves.push({ color, i: -1 })
      } else {
        this.moves.push({ color, i: move })
        this.captures[color] += taken
      }
    }
    this.emit()
  }

  // End the game: by resignation, winner given, or by the count.
  finish (winner, reason) {
    this.gen++
    this.thinking = false
    const sc = scoreBoard(this.rules, this.komi)
    if (reason === 'score') winner = sc.winner
    const text = reason === 'resign' ? `${colorName(winner)}+R` : sc.text
    this.over = { winner, reason, black: sc.black, white: sc.white, margin: sc.margin, text }
    this.emit()
    if (this.recorded) return
    this.recorded = true
    const result = winner === this.human ? 'win' : winner === EMPTY ? 'draw' : 'loss'
    const n = this.size
    const record = {
      id: this.id,
      startedAt: this.startedAt,
      endedAt: new Date().toISOString(),
      size: n,
      komi: this.komi,
      humanColor: colorName(this.human),
      engine: this.engine.name,
      difficulty: this.difficulty,
      moves: this.moves.map(m => gtpCoord(m.i < 0 ? -1 : m.i % n, m.i < 0 ? -1 : Math.floor(m.i / n), n)),
      result,
      margin: reason === 'resign' ? null : (this.human === BLACK ? sc.margin : -sc.margin),
      score: text
    }
    try { this.onEnd(record) } catch (e) { this.log(`go record: ${e.message}`) }
  }

  dispose () {
    this.gen++
    if (this.gtp) this.gtp.close()
    this.gtp = null
  }
}

module.exports = { GoGame, Rules, detectEngine, gtpCoord, parseGtpCoord, scoreBoard, builtinMove, effort, candidates, EMPTY, BLACK, WHITE }
