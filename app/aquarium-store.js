'use strict'
// The Home aquarium between launches: tank.json, rewritten whole by
// write and rename. eco is the tank's slow ecology as the viz page keeps
// it (app/viz/aquarium-eco.js, which reads it defensively), sound the
// choice of its sound bed. The page's own storage dies with the launch.

const fs = require('fs')
const path = require('path')
const { statePath, readJson, writeWhole } = require('./state')

// The most a tank's record may weigh, in bytes of JSON.
const MOST = 65536

function dir (env = process.env) {
  return statePath('aquarium', env)
}

const plain = v => !!v && typeof v === 'object' && !Array.isArray(v)

// The record in d, or an empty one when the file is missing or broken.
function read (d) {
  const v = readJson(path.join(d, 'tank.json'))
  return plain(v) ? { eco: plain(v.eco) ? v.eco : null, sound: v.sound === true } : { eco: null, sound: false }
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
  writeWhole(path.join(d, 'tank.json'), text)
  return true
}

module.exports = { MOST, dir, read, write }
