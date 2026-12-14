'use strict'
// Dev driver: launch the app under Playwright's Electron driver so a test can
// type as a user would and capture the window. Run under xvfb-run.
const { _electron } = require('playwright-core')
const path = require('path')
const fs = require('fs')
const os = require('os')
const { spawnSync } = require('child_process')

const root = path.join(__dirname, '..')

// Chromium's sandbox, as bin/skinned probes it (decision 0001), once per
// process, with CHROME_DEVEL_SANDBOX as sandbox_env sets it. Returns
// that variable's value for the launch, '' for none. Where the sandbox
// cannot start, a check runs only with SKINNED_UNSAFE_NO_SANDBOX=1,
// which launches Electron with --no-sandbox.
let sandboxHelper = null
function checkSandbox () {
  if (sandboxHelper !== null) return sandboxHelper
  const electron = require('electron')
  const r = spawnSync('sh', ['-c', '. "$1" && sandbox_env "$2" && sandbox_starts "$2" && printf %s "${CHROME_DEVEL_SANDBOX:-}"', 'sh', path.join(root, 'scripts', 'sandbox.sh'), electron], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`Chromium's sandbox does not start for ${electron}: run install.sh once, or set SKINNED_UNSAFE_NO_SANDBOX=1 to run without it`)
  sandboxHelper = r.stdout
  return sandboxHelper
}

// opts.root: an app tree other than this checkout. Each launch gets a
// state dir of its own unless the caller names one,
// so the last skin one check records never steers the next launch
// (decision 0022). No session bus: a file dialog would otherwise go
// through the desktop's portal to the user's display, not Xvfb. No
// sound: a skin's sounds (decision 0024) would otherwise reach the
// user's speakers, so Chromium mutes all output and has no sound server.
async function launch (cmd, opts = {}) {
  const unsafe = process.env.SKINNED_UNSAFE_NO_SANDBOX === '1'
  const helper = unsafe ? '' : checkSandbox()
  const given = opts.env && opts.env.XDG_STATE_HOME
  const state = given || fs.mkdtempSync(path.join(os.tmpdir(), 'skinned-drive-'))
  const env = Object.assign({}, process.env, opts.env || {}, { XDG_STATE_HOME: state, PULSE_SERVER: 'unix:/nonexistent' })
  if (helper) env.CHROME_DEVEL_SANDBOX = helper
  delete env.DBUS_SESSION_BUS_ADDRESS
  const app = await _electron.launch({
    executablePath: require('electron'),
    args: [...(unsafe ? ['--no-sandbox'] : []), '--mute-audio', ...(opts.require ? ['-r', opts.require] : []), opts.root || root, ...(opts.appArgs || []), '--', ...cmd],
    cwd: opts.cwd || root,
    env,
    // Playwright adds --no-sandbox on Linux unless this is set.
    chromiumSandbox: !unsafe
  })
  if (!given) app.on('close', () => fs.rmSync(state, { recursive: true, force: true }))
  // A screenshot or a click waits up to two minutes in every window, not
  // Playwright's 30 s: software GL on a loaded host renders a frame
  // that slowly, and a check asserts what it shows, not how fast.
  app.context().setDefaultTimeout(120000)
  const win = await app.firstWindow()
  const pids = { electron: app.process().pid }
  return { app, win, pids }
}

// The app's one probe: { childPid, following, snapshot }. following is
// the agent's report (decision 0021), snapshot the bus.
async function probe (app) {
  return app.evaluate(() => global.skinnedProbe())
}

async function childPid (app) {
  return (await probe(app)).childPid
}

// Open a menu, File, Agents, Skins or Visualization, by the skin's
// button and the bar's title (decision 0022). The drop-down opens on File.
async function openMenu (win, name = 'File') {
  await win.locator('#menu-button').click()
  await sleep(400)
  if (name === 'File') return
  await win.locator('#menu .bar .title', { hasText: name }).click()
  await sleep(300)
}

async function shot (win, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  await win.screenshot({ path: file })
  return file
}

// A tab as the chooser's own defaults make it, the way Open does with no
// field touched: the active tab's agent, profile and folder, the window's
// command with the options its provider carries.
async function openDefaultTab (win) {
  const r = await win.evaluate(async () => {
    const s = await window.skinned.chooser()
    const a = s.agents.find(x => x.kind === s.agent)
    return window.skinned.chooserOpen({ agent: s.agent, profile: a.profile, folder: s.folder, line: a.line, snapshot: s.snapshot, codeMode: s.codeMode })
  })
  if (r && r.error) throw new Error(`openDefaultTab: ${r.error}`)
  return r
}

// A tab by the chord: Ctrl+Shift+T opens New tab..., and Enter opens its
// tab. A window of a plain command starts the dialog on Claude Code and
// its bare line, so such a check gives the line.
async function chordTab (win, line) {
  await win.keyboard.press('Control+Shift+T')
  await win.locator('#chooser').waitFor({ state: 'visible', timeout: 10000 })
  await sleep(300)
  if (line) await win.fill('#chooser .line', line)
  await win.keyboard.press('Enter')
  await win.locator('#chooser').waitFor({ state: 'hidden', timeout: 10000 })
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// A failed assertion: throws msg, with what was seen when given.
function check (ok, msg, seen) {
  if (!ok) throw new Error(seen === undefined ? msg : `${msg}, saw ${JSON.stringify(seen)}`)
}

// fn()'s first truthy value, read every step ms, else its value after
// ms of steps. A slow fn stretches the wait: it counts reads, not time.
async function until (fn, ms, step = 500) {
  for (let t = 0; t < ms; t += step) {
    const v = await fn()
    if (v) return v
    await sleep(step)
  }
  return fn()
}

// get() once ok(value) holds, read every step ms, else the last value
// read once ms have passed.
async function poll (get, ok, ms, step = 100) {
  const t0 = Date.now()
  let v = await get()
  while (!ok(v) && Date.now() - t0 < ms) {
    await sleep(step)
    v = await get()
  }
  return v
}

// Ends a launch: SIGHUP to each tab's process group, ms for the CLIs
// to go, then the app closed. A check's own end probes the app, so an
// app that died before its end fails the check. A failure's cleanup
// passes ms 0 and takes an app already gone.
async function end (app, ms = 1500) {
  const tabs = (ms ? await probe(app) : await probe(app).catch(() => ({ tabs: [] }))).tabs
  for (const t of tabs) if (t.childPid > 0) try { process.kill(-t.childPid, 'SIGHUP') } catch (e) {}
  await sleep(ms)
  await app.close().catch(() => {})
}

const alive = pid => { try { process.kill(pid, 0); return true } catch (e) { return false } }

// The app's exit status, or 'signal NAME', once it has exited.
function exited (app) {
  return new Promise(resolve => app.process().once('exit', (code, sig) => resolve(sig ? `signal ${sig}` : code)))
}

// The page's probe for the live checks (window.skinnedPage).
const page = win => win.evaluate(() => window.skinnedPage())

// The main window's content size, as a user's drag would set it.
const resize = (app, w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => {
  BrowserWindow.getAllWindows().find(x => !x.getTitle().startsWith('visualization')).setContentSize(w, h)
}, [w, h])

// The visualization window once its page has drawn, or null if none
// opens within 10 s. Its page and console errors go to errors, if given.
async function vizWindow (app, errors) {
  let viz = null
  for (let i = 0; i < 40 && !viz; i++) {
    await sleep(250)
    for (const w of app.windows()) if (w.url().includes('/viz/')) viz = w
  }
  if (!viz) return null
  if (errors) {
    viz.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
    viz.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  }
  await viz.waitForFunction(() => typeof window.vizState === 'function', null, { timeout: 30000 })
  return viz
}

module.exports = { launch, probe, childPid, openMenu, openDefaultTab, chordTab, shot, sleep, check, until, poll, end, alive, exited, page, resize, vizWindow }
