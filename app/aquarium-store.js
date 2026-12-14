'use strict'
// The Home aquarium between launches: tank.json, rewritten whole by
// write and rename. eco is the tank's slow ecology as the viz page keeps
// it (app/viz/aquarium-eco.js, which reads it defensively), sound the
// choice of its sound bed. The page's own storage dies with the launch.

const fs = require('fs')
const os = require('os')
const path = require('path')

// The most a tank's record may weigh, in bytes of JSON.
const MOST = 65536

function dir (env = process.env) {
  return path.join(env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state'), 'claude-skins', 'aquarium')
}

const plain = v => !!v && typeof v === 'object' && !Array.isArray(v)

// The record in d, or an empty one when the file is missing or broken.
function read (d) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(d, 'tank.json'), 'utf8'))
    return plain(v) ? { eco: plain(v.eco) ? v.eco : null, sound: v.sound === true } : { eco: null, sound: false }
  } catch {
    return { eco: null, sound: false }
  }
}

// Write the parts given over the record in d: true when it was written.
function write (d, part) {
  if (!plain(part)) return false
  const next = read(d)
  if (plain(part.eco)) next.eco = part.eco
  if (typeof part.sound === 'boolean') next.sound = part.sound
  const text = JSON.stringify(next)
  if (text.length > MOST) return false
  fs.mkdirSync(d, { recursive: true })
  const tmp = path.join(d, 'tank.json.' + process.pid + '.tmp')
  fs.writeFileSync(tmp, text)
  fs.renameSync(tmp, path.join(d, 'tank.json'))
  return true
}

module.exports = { MOST, dir, read, write }
