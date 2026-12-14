'use strict'
// The Go game's record: stats.json, rewritten whole by write and rename,
// and games.jsonl, one line per finished game, appended. The user's
// strength is an Elo rating, shown as a Go rank, and the computer's
// difficulty can follow it so that the games stay even.

const fs = require('fs')
const os = require('os')
const path = require('path')

const HISTORY = 200
const START = 1000
const SIZES = [9, 13, 19]

// The state directory of the game's record.
function dir (env = process.env) {
  return path.join(env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state'), 'claude-skins', 'go')
}

// One rank is 70 points: 15k at 1000, 1d at 2050, clamped to 25k and 9d.
function ratingToRank (rating) {
  const k = Math.round((2050 - Number(rating || 0)) / 70)
  if (k >= 1) return `${Math.min(25, k)}k`
  return `${Math.min(9, 1 - k)}d`
}

// Rating 400 to 2400 onto difficulty 1 to 10, linearly, clamped.
function difficultyForRating (rating) {
  const d = 1 + Math.round((Number(rating || 0) - 400) / 2000 * 9)
  return Math.max(1, Math.min(10, d))
}

// The rating difficultyForRating maps onto difficulty d.
function ratingForDifficulty (d) {
  return 400 + (Math.max(1, Math.min(10, Number(d) || 1)) - 1) * 2000 / 9
}

// The user's new rating after a game scored 1, 0.5 or 0 against opp.
function updateElo (userRating, oppRating, score, k = 32) {
  const expected = 1 / (1 + Math.pow(10, (oppRating - userRating) / 400))
  return userRating + k * (score - expected)
}

function blank () {
  const bySize = {}
  for (const s of SIZES) bySize[s] = { w: 0, l: 0, d: 0 }
  return { rating: START, rank: ratingToRank(START), games: 0, wins: 0, losses: 0, draws: 0, streak: 0, bestStreak: 0, bySize, ratingHistory: [], prefs: { difficulty: 'auto', size: 9 } }
}

// The stats in d, or a fresh record when the file is missing or broken.
function readStats (d) {
  const out = blank()
  let s
  try {
    s = JSON.parse(fs.readFileSync(path.join(d, 'stats.json'), 'utf8'))
  } catch {
    return out
  }
  if (!s || typeof s !== 'object') return out
  for (const k of ['rating', 'games', 'wins', 'losses', 'draws', 'streak', 'bestStreak']) {
    if (Number.isFinite(s[k])) out[k] = s[k]
  }
  if (s.bySize && typeof s.bySize === 'object') {
    for (const sz of SIZES) {
      const r = s.bySize[sz]
      if (r) out.bySize[sz] = { w: r.w | 0, l: r.l | 0, d: r.d | 0 }
    }
  }
  if (Array.isArray(s.ratingHistory)) out.ratingHistory = s.ratingHistory.slice(-HISTORY)
  if (s.prefs && typeof s.prefs === 'object') Object.assign(out.prefs, s.prefs)
  out.rank = ratingToRank(out.rating)
  return out
}

function writeStats (d, stats) {
  fs.mkdirSync(d, { recursive: true })
  const file = path.join(d, 'stats.json')
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(stats, null, 1) + '\n')
  fs.renameSync(tmp, file)
}

// Store the preferences, the rest of the stats as they are.
function writePrefs (d, prefs) {
  const s = readStats(d)
  Object.assign(s.prefs, prefs)
  writeStats(d, s)
  return s
}

// Record a finished game: game.result is 'win', 'loss' or 'draw' from
// the user's side, game.difficulty the computer's level 1 to 10. The
// game line as written and the new stats.
function recordGame (d, game) {
  const s = readStats(d)
  const score = game.result === 'win' ? 1 : game.result === 'draw' ? 0.5 : 0
  const before = s.rating
  const after = Math.round(updateElo(before, ratingForDifficulty(game.difficulty), score) * 10) / 10
  const rank = ratingToRank(after)
  const t = game.endedAt || new Date().toISOString()
  const line = {
    id: game.id,
    startedAt: game.startedAt,
    endedAt: t,
    size: game.size,
    komi: game.komi,
    humanColor: game.humanColor,
    engine: game.engine,
    difficulty: game.difficulty,
    moves: game.moves || [],
    result: game.result,
    margin: game.margin === undefined ? null : game.margin,
    score: game.score || null,
    userRatingBefore: before,
    userRatingAfter: after,
    userRankAfter: rank
  }
  s.rating = after
  s.rank = rank
  s.games++
  const row = s.bySize[game.size] || (s.bySize[game.size] = { w: 0, l: 0, d: 0 })
  if (score === 1) {
    s.wins++
    row.w++
    s.streak = s.streak > 0 ? s.streak + 1 : 1
  } else if (score === 0) {
    s.losses++
    row.l++
    s.streak = s.streak < 0 ? s.streak - 1 : -1
  } else {
    s.draws++
    row.d++
    s.streak = 0
  }
  s.bestStreak = Math.max(s.bestStreak, s.streak)
  s.ratingHistory.push({ t, rating: after, rank, result: game.result, difficulty: game.difficulty, size: game.size })
  s.ratingHistory = s.ratingHistory.slice(-HISTORY)
  fs.mkdirSync(d, { recursive: true })
  fs.appendFileSync(path.join(d, 'games.jsonl'), JSON.stringify(line) + '\n')
  writeStats(d, s)
  return { game: line, stats: s }
}

// The last limit games, newest first. A broken line is skipped.
function readHistory (d, limit = 20) {
  let text
  try {
    text = fs.readFileSync(path.join(d, 'games.jsonl'), 'utf8')
  } catch {
    return []
  }
  const out = []
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
    if (!lines[i].trim()) continue
    try {
      out.push(JSON.parse(lines[i]))
    } catch {}
  }
  return out
}

module.exports = { dir, ratingToRank, difficultyForRating, ratingForDifficulty, updateElo, recordGame, readStats, readHistory, writePrefs, START }
