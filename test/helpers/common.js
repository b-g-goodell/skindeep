'use strict'
// Helpers many test files share: a pause, a temp directory removed when
// its test ends, and a wait on a condition in real time.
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

module.exports = { sleep, tempDir, until }
