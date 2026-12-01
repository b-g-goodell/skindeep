'use strict'
// The adapter of the Antigravity CLI, `agy`: like plain it injects
// nothing and has no channel, so the session runs on Generic alone, but
// a new tab carries its setup options (decision 0023). Options of agy
// 1.5.9 (`agy --help`). Not carried: --continue, --conversation and the
// print mode with its formats, timeout and schema, which belong to one
// session, --new-project, --remote-agent and --remote-control, and any
// option missing here.

const { pick } = require('./carry')

const kind = 'antigravity'

function matches (base) {
  return base === 'agy'
}

const OPTIONS = {
  '--dangerously-skip-permissions': 0,
  '--sandbox': 0,
  '--disable-slash-commands': 0,
  '--model': 1,
  '--mode': 1,
  '--effort': 1,
  '--agent': 1,
  '--add-dir': 1,
  '--settings': 1,
  '--project': 1,
  '--log-file': 1
}

const carry = argv => pick(argv, OPTIONS)

// The models of `agy models`, for New tab... (decision 0025): the list
// the tool prints, else this one when agy is missing or prints none.
const FALLBACK_MODELS = [
  ['gemini-4-neon-high', 'Gemini 4 Neon (High)'],
  ['gemini-4-neon-xhigh', 'Gemini 4 Neon (XHigh)'],
  ['gemini-4-neon-medium', 'Gemini 4 Neon (Medium)'],
  ['gemini-4-neon-low', 'Gemini 4 Neon (Low)'],
  ['gemini-4-carbon-medium', 'Gemini 4 Carbon (Medium)'],
  ['gemini-4-carbon-high', 'Gemini 4 Carbon (High)'],
  ['gemini-4-carbon-low', 'Gemini 4 Carbon (Low)'],
  ['gemini-4-hydrogen-high', 'Gemini 4 Hydrogen (High)'],
  ['gemini-4-hydrogen-xhigh', 'Gemini 4 Hydrogen (XHigh)'],
  ['gemini-4-hydrogen-medium', 'Gemini 4 Hydrogen (Medium)'],
  ['gemini-4-hydrogen-low', 'Gemini 4 Hydrogen (Low)'],
  ['gemini-pro-orchestrator-neon', 'Orchestrator (Neon)'],
  ['gemini-pro-orchestrator', 'Orchestrator (Carbon)'],
  ['gemini-pro-orchestrator-argon', 'Orchestrator (Argon)'],
  ['claude-opus-5-5-low', 'Claude Opus 5.5 (Low)'],
  ['claude-opus-5-5-medium', 'Claude Opus 5.5 (Medium)'],
  ['claude-opus-5-5-high', 'Claude Opus 5.5 (High)'],
  ['claude-sonnet-5-5-low', 'Claude Sonnet 5.5 (Low)'],
  ['claude-sonnet-5-5-medium', 'Claude Sonnet 5.5 (Medium)'],
  ['claude-sonnet-5-5-high', 'Claude Sonnet 5.5 (High)']
].map(([id, label]) => ({ id, label }))

// Each line of the output: an id, blanks, the name. The spinner `agy`
// draws while it fetches, and any escape sequence, are dropped.
function parseModels (output) {
  const text = String(output || '').replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\r/g, '\n')
  const out = []
  for (const line of text.split('\n')) {
    const m = /^([a-z0-9]+(?:[-._][a-z0-9]+)+)\s+(\S.*?)\s*$/i.exec(line)
    if (m && !out.some(x => x.id === m[1])) out.push({ id: m[1], label: m[2] })
  }
  return out
}

let cached = null
let fetching = false
const MODELS_AGE = 60000

// `agy models` takes 4 s, so it never runs while the dialog waits: the
// list is the last one read, else the fallback, and a read in the
// background refreshes it for the next opening, at most once a minute.
function listModels (env = process.env, now = Date.now()) {
  if (!fetching && (!cached || now - cached.t >= MODELS_AGE)) {
    fetching = true
    const done = list => {
      fetching = false
      cached = { t: Date.now(), list: list.length ? list : FALLBACK_MODELS.slice() }
    }
    try {
      require('child_process').execFile('agy', ['models'], { env, encoding: 'utf8', timeout: 15000 }, (err, out) => done(err ? [] : parseModels(out)))
    } catch (e) { done([]) }
  }
  return cached ? cached.list : FALLBACK_MODELS.slice()
}

function create () {
  return {
    prepare: async () => ({ args: [], notice: null }),
    attach () {},
    poll () {},
    report: () => ({ session: null, channels: [], notice: null }),
    close () {}
  }
}

module.exports = { kind, matches, create, carry, OPTIONS, FALLBACK_MODELS, parseModels, listModels }
