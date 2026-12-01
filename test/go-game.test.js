'use strict'
// The Go game against the computer: the record of games and the rating
// (app/go-store.js), the rules, the count and the built-in engine
// (app/go-engine.js), and the board drawn for play (app/viz/go.js).
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const vm = require('vm')

const store = require('../app/go-store')
const engine = require('../app/go-engine')
const { Rules, GoGame, gtpCoord, parseGtpCoord, scoreBoard, builtinMove, detectEngine, BLACK, WHITE } = engine

// A seeded generator, so that the engine's moves repeat.
function seeded (s = 7) {
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

// A board of side n from rows of '.', 'X' (black) and 'O' (white).
function board (rows) {
  const n = rows.length
  const b = new Rules(n)
  rows.forEach((r, y) => [...r].forEach((ch, x) => { b.cells[y * n + x] = ch === 'X' ? BLACK : ch === 'O' ? WHITE : 0 }))
  return b
}

test('store: the rating reads as a rank, 15k at 1000, 1d at 2050, clamped', () => {
  assert.strictEqual(store.ratingToRank(1000), '15k')
  assert.strictEqual(store.ratingToRank(2050), '1d')
  assert.strictEqual(store.ratingToRank(1980), '1k')
  assert.strictEqual(store.ratingToRank(2120), '2d')
  assert.strictEqual(store.ratingToRank(-500), '25k')
  assert.strictEqual(store.ratingToRank(5000), '9d')
})

test('store: difficulty follows the rating, 400 to 2400 onto 1 to 10', () => {
  assert.strictEqual(store.difficultyForRating(400), 1)
  assert.strictEqual(store.difficultyForRating(2400), 10)
  assert.strictEqual(store.difficultyForRating(100), 1)
  assert.strictEqual(store.difficultyForRating(3000), 10)
  assert.strictEqual(store.difficultyForRating(1400), 6)
  let prev = 0
  for (let r = 400; r <= 2400; r += 50) {
    const d = store.difficultyForRating(r)
    assert.ok(d >= prev, `difficulty falls at ${r}`)
    prev = d
  }
})

test('store: Elo moves 16 points for an even game, less for an expected result', () => {
  assert.strictEqual(store.updateElo(1000, 1000, 1), 1016)
  assert.strictEqual(store.updateElo(1000, 1000, 0), 984)
  assert.strictEqual(store.updateElo(1000, 1000, 0.5), 1000)
  const upset = store.updateElo(1000, 1400, 1) - 1000
  const expected = store.updateElo(1400, 1000, 1) - 1400
  assert.ok(upset > 16 && expected < 16 && expected > 0, `upset ${upset}, expected ${expected}`)
})

test('store: recorded games update the stats and read back newest first', t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'go-store-test-'))
  t.after(() => fs.rmSync(d, { recursive: true, force: true }))
  assert.strictEqual(store.readStats(d).rating, 1000, 'a fresh record starts at 1000')
  assert.deepStrictEqual(store.readHistory(d), [])
  const game = (result, size, id) => ({ id, startedAt: 's', endedAt: 'e' + id, size, komi: 6.5, humanColor: 'B', engine: 'builtin', difficulty: store.difficultyForRating(1000), moves: ['D4', 'pass'], result, margin: 3.5 })
  const a = store.recordGame(d, game('win', 9, 'a'))
  assert.strictEqual(a.game.userRatingBefore, 1000)
  assert.ok(a.game.userRatingAfter > 1000)
  store.recordGame(d, game('win', 9, 'b'))
  store.recordGame(d, game('loss', 13, 'c'))
  store.recordGame(d, game('draw', 19, 'd'))
  const s = store.readStats(d)
  assert.deepStrictEqual([s.games, s.wins, s.losses, s.draws, s.streak, s.bestStreak], [4, 2, 1, 1, 0, 2])
  assert.deepStrictEqual(s.bySize[9], { w: 2, l: 0, d: 0 })
  assert.deepStrictEqual(s.bySize[13], { w: 0, l: 1, d: 0 })
  assert.deepStrictEqual(s.bySize[19], { w: 0, l: 0, d: 1 })
  assert.strictEqual(s.ratingHistory.length, 4)
  assert.strictEqual(s.rank, store.ratingToRank(s.rating))
  const h = store.readHistory(d, 3)
  assert.deepStrictEqual(h.map(g => g.id), ['d', 'c', 'b'])
  assert.strictEqual(h[0].userRankAfter, s.rank)
  assert.ok(!fs.readdirSync(d).some(f => f.endsWith('.tmp')), 'no temp file left')
})

test('engine: GTP vertices skip I and count rows from the bottom', () => {
  assert.strictEqual(gtpCoord(0, 0, 19), 'A19')
  assert.strictEqual(gtpCoord(8, 18, 19), 'J1')
  assert.strictEqual(gtpCoord(3, 5, 9), 'D4')
  assert.strictEqual(gtpCoord(-1, -1, 9), 'pass')
  assert.deepStrictEqual(parseGtpCoord('J1', 19), { x: 8, y: 18 })
  assert.deepStrictEqual(parseGtpCoord('d4', 9), { x: 3, y: 5 })
  assert.deepStrictEqual(parseGtpCoord('PASS', 9), { pass: true })
  assert.strictEqual(parseGtpCoord('I5', 9), null)
  assert.strictEqual(parseGtpCoord('K1', 9), null, 'past the board')
  for (const n of [9, 13, 19]) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) assert.deepStrictEqual(parseGtpCoord(gtpCoord(x, y, n), n), { x, y })
  }
})

test('engine: captures, suicide refused, ko refused at once and allowed after', () => {
  const b = board(['.X...', 'XO...', '.X...', '.....', '.....'])
  assert.strictEqual(b.play(2 * 5 + 2, BLACK), 0, 'a move beside, no capture')
  const c = board(['.X...', 'XOX..', '.....', '.....', '.....'])
  assert.strictEqual(c.play(2 * 5 + 1, BLACK), 1, 'white captured')
  assert.strictEqual(c.cells[1 * 5 + 1], 0)
  const s = board(['.X...', 'X....', '.....', '.....', '.....'])
  assert.strictEqual(s.play(0, WHITE), -1, 'suicide')
  assert.strictEqual(s.cells[0], 0, 'the board unchanged')
  const k = board(['.XO..', 'XO.O.', '.XO..', '.....', '.....'])
  assert.strictEqual(k.play(1 * 5 + 2, BLACK), 1, 'black takes the ko')
  assert.strictEqual(k.play(1 * 5 + 1, WHITE), -1, 'white may not retake at once')
  k.play(4 * 5 + 4, WHITE)
  k.play(4 * 5 + 0, BLACK)
  assert.strictEqual(k.play(1 * 5 + 1, WHITE), 1, 'white retakes after a move elsewhere')
})

test('engine: area count, stones plus surrounded empty plus komi', () => {
  const b = board(['..X..', '..XO.', '..XO.', '..XO.', '..XO.'])
  const sc = scoreBoard(b, 0.5)
  assert.strictEqual(sc.black, 15)
  assert.strictEqual(sc.white, 4.5, 'the right region touches black at the top, so it is no one\'s')
  const empty = scoreBoard(new Rules(9), 6.5)
  assert.strictEqual(empty.winner, WHITE)
  assert.strictEqual(empty.text, 'W+6.5')
})

test('engine: SKINNED_GO_ENGINE=builtin and an empty PATH choose the built-in engine', () => {
  assert.strictEqual(detectEngine({ SKINNED_GO_ENGINE: 'builtin', PATH: process.env.PATH }).name, 'builtin')
  assert.strictEqual(detectEngine({ PATH: '' }, '/nonexistent').name, 'builtin')
})

test('engine: the built-in engine plays a legal move at every level on every size', async () => {
  for (const n of [9, 13, 19]) {
    const r = new Rules(n)
    const rand = seeded(n)
    let color = BLACK
    for (let level = 1; level <= 10; level++) {
      const m = await builtinMove(r, color, -1, false, 6.5, level, { rand, budget: 40, rollouts: n === 19 ? 8 : 30 })
      assert.ok(m >= 0 && r.legal(m, color), `size ${n}, level ${level}: move ${m}`)
      r.play(m, color)
      color = 3 - color
    }
  }
})

test('engine: level 2 runs 30 rollouts and level 10 runs 500 when time allows', async t => {
  const counts = []
  for (const level of [2, 10]) {
    const stats = {}
    await builtinMove(new Rules(9), BLACK, -1, false, 6.5, level, { rand: seeded(), budget: 60000, stats })
    counts.push(stats.rollouts)
  }
  assert.deepStrictEqual(counts, [30, 500])
  // The rollouts level 10 reaches in its own 600 ms on 19 lines, for
  // the record: a measurement, asserted only to be some.
  const stats = {}
  await builtinMove(new Rules(19), BLACK, -1, false, 7.5, 10, { rand: seeded(), stats })
  t.diagnostic(`19x19 level 10: ${stats.rollouts} rollouts in the real budget`)
  assert.ok(stats.rollouts > 0)
})

test('engine: the built-in engine takes a capture and passes on a won board after a pass', async () => {
  const b = board(['.X...', 'XOX..', '.....', '.....', '.....'])
  const m = await builtinMove(b, BLACK, 1 * 5 + 2, false, 0.5, 6, { rand: seeded(), budget: 60000, rollouts: 200 })
  assert.strictEqual(m, 2 * 5 + 1, 'black captures')
  const won = board(['..X..', '..X..', '..X..', '..X..', '..X..'])
  assert.strictEqual(await builtinMove(won, BLACK, -1, true, 0.5, 6, { rand: seeded() }), -1)
})

const game = (extra = {}) => new GoGame(Object.assign({ engine: 'builtin', size: 9, difficulty: 3, rand: seeded(), budget: 30, rollouts: 20 }, extra))

test('game: a user move gets a legal answer, undo takes back the pair', async () => {
  const g = game()
  const s = g.playHuman(4, 4)
  assert.ok(!s.error)
  assert.strictEqual(s.thinking, true)
  assert.strictEqual(g.playHuman(2, 2).error, 'not your turn')
  await g.idle()
  const after = g.state()
  assert.strictEqual(after.moves.length, 2)
  assert.strictEqual(after.moves[0], 'E5')
  assert.strictEqual(after.toMove, BLACK)
  assert.strictEqual(after.board.filter(c => c === WHITE).length, 1, 'white answered on the board')
  const u = g.undo()
  assert.strictEqual(u.moves.length, 0)
  assert.ok(u.board.every(c => c === 0), 'the board restored')
  assert.strictEqual(u.legal.reduce((a, b) => a + b, 0), 81)
})

test('game: two passes end the game by the count and record it once', async () => {
  const ends = []
  const g = game({ onEnd: r => ends.push(r) })
  g.playHuman(4, 4)
  await g.idle()
  g.pass()
  await g.idle()
  if (!g.state().over) g.pass()
  await g.idle()
  while (!g.state().over) {
    g.pass()
    await g.idle()
  }
  const s = g.state()
  assert.strictEqual(s.over.reason, 'score')
  const sc = scoreBoard({ n: 9, cells: s.board }, 6.5)
  assert.strictEqual(s.over.text, sc.text)
  assert.strictEqual(ends.length, 1)
  assert.strictEqual(ends[0].result, sc.winner === BLACK ? 'win' : 'loss')
  assert.strictEqual(g.undo().error, 'the game is over')
  g.resign()
  assert.strictEqual(ends.length, 1, 'recorded once')
})

test('game: resign ends the game as a loss, recorded in the store', async t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'go-game-test-'))
  t.after(() => fs.rmSync(d, { recursive: true, force: true }))
  const g = game({ onEnd: r => store.recordGame(d, r) })
  g.playHuman(2, 2)
  g.resign()
  await g.idle()
  const s = g.state()
  assert.deepStrictEqual([s.over.reason, s.over.winner, s.over.text], ['resign', WHITE, 'W+R'])
  assert.strictEqual(s.board.filter(c => c === WHITE).length, 0, 'the answer pending at the resignation is dropped')
  const st = store.readStats(d)
  assert.deepStrictEqual([st.games, st.losses, st.streak], [1, 1, -1])
  assert.ok(st.rating < 1000)
  assert.strictEqual(store.readHistory(d)[0].result, 'loss')
})

test('game: as white the user waits for the computer\'s first move', async () => {
  const g = game({ humanColor: 'W', size: 13 })
  assert.strictEqual(g.state().thinking, true)
  await g.idle()
  const s = g.state()
  assert.strictEqual(s.size, 13)
  assert.strictEqual(s.komi, 6.5)
  assert.strictEqual(s.moves.length, 1)
  assert.strictEqual(s.toMove, WHITE)
  assert.strictEqual(g.undo().error, 'nothing to undo')
  assert.strictEqual(game({ size: 19 }).state().komi, 7.5)
})

// A fake GTP engine named gnugo: it logs its arguments and each command
// to LOG, answers genmove with the first point it holds empty, and by
// FAKE_MODE answers an occupied point (illegal), exits (exit), or waits
// 300 ms first (slow).
const FAKE = `#!/usr/bin/env node
const fs = require('fs')
const log = l => fs.appendFileSync(process.env.FAKE_LOG, l + '\\n')
log('start ' + process.argv.slice(2).join(' '))
const L = 'ABCDEFGHJKLMNOPQRST'
let n = 9
let taken = new Set()
let lastPlayed = 'E5'
let buf = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', d => {
  buf += d
  let k
  while ((k = buf.indexOf('\\n')) >= 0) {
    const line = buf.slice(0, k).trim()
    buf = buf.slice(k + 1)
    if (line) answer(line)
  }
})
function answer (line) {
  log(line)
  const [cmd, ...a] = line.split(/\\s+/)
  const ok = s => process.stdout.write('= ' + (s || '') + '\\n\\n')
  if (cmd === 'quit') { ok(); process.exit(0) }
  if (cmd === 'boardsize') { n = Number(a[0]); return ok() }
  if (cmd === 'clear_board') { taken = new Set(); return ok() }
  if (cmd === 'play') { if (a[1] !== 'pass') { taken.add(a[1].toUpperCase()); lastPlayed = a[1].toUpperCase() } return ok() }
  if (cmd === 'genmove') {
    const mode = process.env.FAKE_MODE
    if (mode === 'exit') process.exit(3)
    if (mode === 'illegal') return ok(lastPlayed)
    const go = () => {
      for (let y = 1; y <= n; y++) for (let x = 0; x < n; x++) {
        const v = L[x] + y
        if (!taken.has(v)) { taken.add(v); return ok(v) }
      }
      ok('pass')
    }
    if (mode === 'slow') return setTimeout(go, 300)
    return go()
  }
  ok()
}
`

function fakeEngine (t, mode) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'go-fake-gtp-'))
  t.after(() => fs.rmSync(d, { recursive: true, force: true }))
  const bin = path.join(d, 'gnugo')
  fs.writeFileSync(bin, FAKE, { mode: 0o755 })
  const log = path.join(d, 'log')
  fs.writeFileSync(log, '')
  const env = { PATH: process.env.PATH, SKINNED_GO_ENGINE: bin, FAKE_LOG: log, FAKE_MODE: mode || '' }
  const lines = () => fs.readFileSync(log, 'utf8').split('\n').filter(Boolean)
  return { env, lines }
}

const gtpGame = (env, extra = {}) => new GoGame(Object.assign({ env, size: 9, difficulty: 3, rand: seeded(), budget: 30, rollouts: 20 }, extra))

test('gtp: an external engine is told the game, answers, and is replayed after an undo', async t => {
  const { env, lines } = fakeEngine(t)
  const g = gtpGame(env)
  t.after(() => g.dispose())
  assert.strictEqual(g.engineInfo().name, 'gnugo')
  g.playHuman(4, 4)
  await g.idle()
  let s = g.state()
  assert.deepStrictEqual(s.moves, ['E5', 'A1'])
  assert.ok(lines().includes('play B E5') && lines().includes('genmove W'), lines().join('|'))
  g.undo()
  g.playHuman(2, 2)
  await g.idle()
  s = g.state()
  assert.deepStrictEqual(s.moves, ['C7', 'A1'])
  assert.strictEqual(lines().filter(l => l === 'clear_board').length, 2, 'replayed from a clear board after the undo')
  assert.strictEqual(g.engineInfo().name, 'gnugo')
})

test('gtp: an answer that arrives after an undo is dropped and the engine replayed', async t => {
  const { env, lines } = fakeEngine(t, 'slow')
  const g = gtpGame(env)
  t.after(() => g.dispose())
  g.playHuman(4, 4)
  // The first genmove is out, its answer 300 ms away.
  for (let k = 0; k < 200 && !lines().includes('genmove W'); k++) await new Promise(resolve => setTimeout(resolve, 10))
  assert.ok(lines().includes('genmove W'), 'no genmove sent')
  g.setDifficulty(5)
  g.undo()
  g.playHuman(4, 4)
  await g.idle()
  const s = g.state()
  assert.strictEqual(g.engineInfo().name, 'gnugo', `fell back: ${g.engineInfo().note}`)
  assert.strictEqual(s.moves.length, 2)
  const log = lines()
  const second = log.lastIndexOf('genmove W')
  const first = log.indexOf('genmove W')
  assert.ok(first < second, log.join('|'))
  assert.ok(log.slice(first + 1, second).includes('clear_board'), `the engine was not replayed after the stale answer: ${log.join('|')}`)
  assert.ok(log.some(l => l.startsWith('start') && l.includes('--level 5')), 'the new level started')
})

test('gtp: an illegal answer is replaced by a built-in move, a dead engine by the built-in engine', async t => {
  const bad = fakeEngine(t, 'illegal')
  const g = gtpGame(bad.env)
  t.after(() => g.dispose())
  g.playHuman(4, 4)
  await g.idle()
  let s = g.state()
  assert.strictEqual(s.moves.length, 2)
  assert.notStrictEqual(s.moves[1], 'E5')
  assert.strictEqual(s.board.filter(c => c === WHITE).length, 1)
  assert.strictEqual(g.engineInfo().name, 'gnugo', 'one bad answer keeps the engine')
  const dead = fakeEngine(t, 'exit')
  const h = gtpGame(dead.env)
  t.after(() => h.dispose())
  h.playHuman(4, 4)
  await h.idle()
  s = h.state()
  assert.strictEqual(s.moves.length, 2)
  assert.strictEqual(s.board.filter(c => c === WHITE).length, 1)
  assert.strictEqual(h.engineInfo().name, 'builtin')
  assert.match(h.engineInfo().note, /gnugo failed/)
})

// The viz page's go.js in a stub page, as the speed test loads it.
function goPage () {
  const canvas = (w, h) => {
    const ops = []
    const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { ops.push([k, ...a]); return { addColorStop () {} } }), set: (t, k, v) => { t[k] = v; return true } })
    return { width: w, height: h, ops, getContext: () => g }
  }
  const ctx = vm.createContext({ Math, document: { createElement: () => canvas(300, 150) }, console })
  ctx.window = ctx
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'viz', 'go.js'), 'utf8'), ctx)
  return { ctx, canvas }
}

test('viz go: play view draws each size and a click on a legal point plays it', () => {
  const { ctx, canvas } = goPage()
  for (const n of [9, 13, 19]) {
    const plays = []
    const st = { size: n, board: new Array(n * n).fill(0), legal: new Array(n * n).fill(1), toMove: BLACK, humanColor: BLACK, last: null, captures: { black: 0, white: 0 }, thinking: false, over: null }
    st.board[0] = WHITE
    st.legal[0] = 0
    const main = canvas(400, 300)
    const r = ctx.VizCanvas.go(main, { text: () => 1, go: { state: () => st, play: (x, y) => plays.push([x, y]) } })
    const synth = { t: 1, level: { busy: 0, idle: 0 }, since: () => [] }
    r.draw(synth, 1 / 60)
    assert.strictEqual(r.probe().view, 'play')
    assert.strictEqual(r.probe().size, n)
    const [px, py] = r.where(n - 2, 1)
    r.pointer('down', px, py)
    const [ox, oy] = r.where(0, 0)
    r.pointer('down', ox, oy)
    assert.deepStrictEqual(plays, [[n - 2, 1]], `size ${n}: an illegal point is not sent`)
    r.view('watch')
    r.draw(synth, 1 / 60)
    assert.strictEqual(r.probe().view, 'watch')
  }
  const w = ctx.VizCanvas.go(canvas(400, 300), { text: () => 1 })
  w.draw({ t: 1, level: { busy: 0, idle: 0 }, since: () => [] }, 1 / 60)
  assert.strictEqual(w.probe().view, 'watch', 'without the game the view is watch')
})
