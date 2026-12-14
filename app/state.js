'use strict'
// The files the app keeps between launches, in its state dir,
// $XDG_STATE_HOME/claude-skins (~/.local/state when unset): where one
// lies, and reading and writing one whole.

const fs = require('fs')
const os = require('os')
const path = require('path')

function home (env = process.env) {
  return env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state')
}

// name under the app's state dir.
function statePath (name, env = process.env) {
  return path.join(home(env), 'claude-skins', name)
}

// The JSON of file, or null when it is missing or broken.
function readJson (file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { return null }
}

// text written beside file, then renamed over it, so no reader sees a
// part of it. opts: writeFileSync's, such as a mode.
function writeWhole (file, text, opts) {
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, text, opts)
  fs.renameSync(tmp, file)
}

module.exports = { home, statePath, readJson, writeWhole }
