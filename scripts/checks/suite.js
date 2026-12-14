'use strict'
// The live check suite (decision 0019): every check of scripts/checks
// that runs on the fakes alone, each mode of it, each under
// scripts/clean-env xvfb-run, with scripts/fake first on PATH so no
// real claude, codex or gh runs and no token is spent.
//   node scripts/checks/suite.js OUT [--full] [--jobs N] [--timeout S] [--only NAME,...] [--no-record]
// With no option it runs the smoke set, SMOKE below: a few minutes of
// checks, one or two of each part of the app, and the gate of a
// publish. --full runs every job, about 75 minutes one at a time, for a
// change that wants it. --jobs: checks run at once, default 3. --timeout: seconds a check may
// take, default 900. --only: the jobs named, as their OUT folder is
// named (tabs-keys, p5). Each check's log goes to OUT/<job>.log and its
// own OUT to OUT/<job>/. A job that fails runs once more at once, and a
// pass of that run counts as its pass. The summary names each failing
// job with its log's error line, and the exit is 1 on any failure.
// Once every smoke job has passed in a run on a clean tree, the tree's
// pass record is written (scripts/checks/passrecord.js), which
// ops/publish.py requires, and it says whether every job passed (full)
// or the smoke set alone (smoke). --no-record writes none.
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const passrecord = require('./passrecord')

const root = path.join(__dirname, '..', '..')
const fakes = path.join(root, 'scripts', 'fake')

// [check, ...args]: every mode of every hermetic check.
const JOBS = [
  ['attach'], ['board'], ['checklist'], ['claude-bus'], ['claude-bus', '--continue'],
  ['dashboard'], ['dials'], ['effort'], ['foreign'], ['halfscreen'], ['limits'], ['listtoggle'],
  ['manager'], ['menufit'], ...['deck', 'phosphor', 'coffee', 'library'].map(m => ['menus', m]), ['newtab', 'profiles'], ['newtab', 'codex'], ['newtab', 'snapshot'], ['newtab', 'antigravity'], ['newtab', 'codemode'],
  ['p1', 'bash'],
  ...['widgets', 'hostile', 'menu', 'switching', 'reload', 'collision', 'button', 'openskin', 'keys', 'remember'].map(m => ['p3', m]),
  ['p5'], ['panels'], ['popout'], ['providers'], ['quarter'], ['rename'],
  ...['claude', 'plain', 'codex'].map(m => ['reopen', m]),
  ['settings'],
  ...['play', 'mute', 'start', 'skins', 'coffee'].map(m => ['sounds', m]),
  ...['keys', 'strip', 'exit', 'execfail', 'meters', 'closewin', 'carry'].map(m => ['tabs', m]),
  ...['deck', 'phosphor', 'coffee', 'library', 'viz'].map(m => ['textsize', m]),
  ['tabviz', 'look'], ['twoskins'], ['vizcaps'], ['vizcarbon'], ['vizfern'], ['vizflash'], ['vizlens'], ['vizmenu'], ['vizmodes'], ['vizpointer'], ['vizzeeman'],
  ['vizreopen', 'rounds'], ['vizreopen', 'build'], ['vizsound'], ['vizsplit'], ['vizstep']
]

// The gate of a publish: the app starts and attaches, a tab opens by
// the dialog and takes keys, a skin draws its widgets and its menus,
// the bus and the meters follow a session, a sound plays, and the
// visualization window draws.
const SMOKE = ['attach', 'claude-bus', 'effort', 'menus-deck', 'newtab-codex', 'p3-widgets', 'p3-menu', 'p3-keys', 'sounds-play', 'tabs-keys', 'tabs-carry', 'twoskins', 'vizmenu']

// What the suite leaves out, and why.
const EXCLUDED = {
  final: 'a real claude session on the caller\'s own config',
  look: 'a frame capture of a given command: asserts nothing',
  'p1 claude': 'a real claude, only xdg-open faked',
  p2: 'real claude sessions',
  p6: 'a real codex session',
  usage: 'a real claude session: spends a prompt of the profile\'s quota',
  'stub-dialog': 'not a check: the launch dialog\'s stub twoskins loads',
  'tabviz cost': 'a measurement under the host\'s load: asserts nothing'
}

// A job's folder and log name: the check and its mode, a flag cut to
// four letters (claude-bus-cont).
const name = job => [job[0], ...job.slice(1).map(a => a.startsWith('--') ? a.slice(2, 6) : a)].join('-')

function args (argv) {
  const o = { jobs: 3, timeout: 900, only: null, full: false, record: true, out: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--jobs') o.jobs = Number(argv[++i])
    else if (a === '--timeout') o.timeout = Number(argv[++i])
    else if (a === '--only') o.only = argv[++i].split(',')
    else if (a === '--full') o.full = true
    else if (a === '--no-record') o.record = false
    else if (!a.startsWith('--') && !o.out) o.out = path.resolve(a)
    else throw new Error(`unknown argument ${a}`)
  }
  if (!o.out || !(o.jobs >= 1) || !(o.timeout > 0)) throw new Error('usage: node scripts/checks/suite.js OUT [--full] [--jobs N] [--timeout S] [--only NAME,...] [--no-record]')
  return o
}

// Every file of scripts/checks is a job or excluded, so a new check is
// never left out unseen.
function unlisted () {
  const known = new Set(JOBS.map(j => j[0]).concat(Object.keys(EXCLUDED).map(k => k.split(' ')[0]), ['suite', 'passrecord']))
  return fs.readdirSync(__dirname).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)).filter(n => !known.has(n))
}

// The tier of the tree's pass record, given the jobs that passed in a
// run: full when every job did, smoke when every smoke job did, else
// null, and no record.
function tier (passed) {
  if (!SMOKE.every(n => passed.includes(n))) return null
  return JOBS.every(j => passed.includes(name(j))) ? 'full' : 'smoke'
}

// The first line of a log that says what failed.
function errorLine (log) {
  const lines = log.split('\n').map(l => l.trim()).filter(Boolean)
  return lines.find(l => /^(\w+)?Error\b|^\w*Error:|xvfb-run: error/.test(l)) || lines[lines.length - 1] || '(empty log)'
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const running = new Set()

// One run of a job, its line printed: { job, ok, s, why }. The process
// group is killed on a timeout: xvfb-run, Xvfb and node are in it, and
// Playwright ends the Electron it launched when node ends.
async function attempt (job, o) {
  const t0 = Date.now()
  const dir = path.join(o.out, name(job))
  const logFile = `${dir}.log`
  fs.rmSync(dir, { recursive: true, force: true })
  const fd = fs.openSync(logFile, 'w')
  const env = Object.assign({}, process.env, { PATH: `${fakes}:${process.env.PATH}` })
  const p = spawn(path.join(root, 'scripts', 'clean-env'), ['xvfb-run', '-a', '-s', '-screen 0 1920x1080x24', 'node', path.join(__dirname, `${job[0]}.js`), dir, ...job.slice(1)], { cwd: root, env, detached: true, stdio: ['ignore', fd, fd] })
  fs.closeSync(fd)
  running.add(p.pid)
  const code = await new Promise(resolve => {
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      try { process.kill(-p.pid, 'SIGTERM') } catch (e) {}
      setTimeout(() => { try { process.kill(-p.pid, 'SIGKILL') } catch (e) {} }, 5000).unref()
    }, o.timeout * 1000)
    p.on('exit', c => {
      clearTimeout(timer)
      running.delete(p.pid)
      resolve(timedOut ? 'timeout' : c)
    })
  })
  const s = Math.round((Date.now() - t0) / 1000)
  const res = { job: name(job), ok: code === 0, s, why: code === 0 ? '' : code === 'timeout' ? `timeout after ${o.timeout} s` : `exit ${code}: ${errorLine(fs.readFileSync(logFile, 'utf8'))}` }
  console.log(`${res.ok ? 'PASS' : 'FAIL'} ${res.job} ${s} s${res.ok ? '' : ` ${res.why}`}`)
  return res
}

// A job that fails runs once more, at once: a loaded host fails the
// checks that time real frames, xvfb-run -a can lose a display number
// to a launch beside it, and a defect fails twice (issue #217).
async function run (job, o) {
  const first = await attempt(job, o)
  if (first.ok) return first
  console.log(`retry ${first.job}`)
  return Object.assign(await attempt(job, o), { retried: true })
}

async function main () {
  const o = args(process.argv.slice(2))
  const missing = unlisted()
  if (missing.length) throw new Error(`neither a job nor excluded in suite.js: ${missing.join(', ')}`)
  const gate = JOBS.filter(j => SMOKE.includes(name(j)))
  if (gate.length !== SMOKE.length) throw new Error(`no such job among the smoke set: ${SMOKE.filter(n => !JOBS.some(j => name(j) === n)).join(', ')}`)
  const jobs = o.only ? JOBS.filter(j => o.only.includes(name(j))) : o.full ? JOBS : gate
  if (o.only && jobs.length !== o.only.length) throw new Error(`no such job among ${o.only.join(', ')}`)

  const tree = passrecord.tree(root)
  const changes = passrecord.dirty(root)
  // Why no record will be written, or '' if one may be.
  const skip = !o.record ? '--no-record' : changes ? `tree dirty (${changes.split('\n')[0]})` : ''
  if (skip) console.log(`no pass record: ${skip}`)
  for (const [k, why] of Object.entries(EXCLUDED)) console.log(`excluded ${k}: ${why}`)
  fs.mkdirSync(o.out, { recursive: true })
  console.log(`${jobs.length} jobs, ${o.jobs} at once, tree ${tree}`)

  const t0 = Date.now()
  const queue = jobs.slice()
  const results = []
  // Starts are a second apart, so xvfb-run's display picks rarely race.
  await Promise.all(Array.from({ length: Math.min(o.jobs, queue.length) }, async (_, i) => {
    await sleep(i * 1000)
    while (queue.length) results.push(await run(queue.shift(), o))
  }))
  const wall = Math.round((Date.now() - t0) / 1000)
  const passed = results.filter(r => r.ok).map(r => r.job)
  const retried = results.filter(r => r.ok && r.retried).map(r => r.job)
  const failed = results.filter(r => !r.ok)
  for (const r of failed) console.log(`failed ${r.job}: ${r.why}`)
  for (const j of retried) console.log(`passed on a retry: ${j}`)

  // The tree's record, if every smoke job passed and the tree is still
  // the clean one the run started on.
  const t = tier(passed)
  let note
  if (skip) note = `no pass record: ${skip}`
  else if (passrecord.tree(root) !== tree || passrecord.dirty(root)) note = 'no pass record: the tree changed during the run'
  else if (!t) note = `no pass record: smoke jobs not passed: ${SMOKE.filter(n => !passed.includes(n)).join(', ')}`
  else note = `recorded ${passrecord.write(root, { tier: t, jobs: passed.length, wall_s: wall, reran: retried })}`
  console.log(`suite: ${passed.length} pass (${retried.length} on a retry), ${failed.length} fail of ${jobs.length}, wall ${wall} s, tree ${tree}, ${note}`)
  process.exitCode = failed.length ? 1 : 0
}

if (require.main === module) {
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      for (const pid of running) try { process.kill(-pid, 'SIGTERM') } catch (e) {}
      process.exit(1)
    })
  }
  main().catch(e => { console.error(e.message); process.exit(2) })
}

module.exports = { JOBS, SMOKE, name, tier }
