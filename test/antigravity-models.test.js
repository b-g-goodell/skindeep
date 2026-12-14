'use strict'
// The models New tab... offers for Antigravity (decision 0025): the
// output of `agy models` parsed, and the list kept when agy gives none.
const test = require('node:test')
const assert = require('node:assert')
const { parseModels, FALLBACK_MODELS } = require('../app/metrics/antigravity')

// agy 1.5.9 draws a spinner with carriage returns before the list.
const OUT = '\r\u280b Fetching available models...\r\u2819 Fetching available models...\rgemini-4-neon-high             Gemini 4 Neon (High)\r\ngemini-pro-orchestrator-neon   Orchestrator (Neon)\r\ngemini-pro-orchestrator        Orchestrator (Carbon)\r\nclaude-opus-5-5-low            Claude Opus 5.5 (Low)\r\n'

test('the list is read after the spinner, each id with its name', () => {
  assert.deepStrictEqual(parseModels(OUT), [
    { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' },
    { id: 'gemini-pro-orchestrator-neon', label: 'Orchestrator (Neon)' },
    { id: 'gemini-pro-orchestrator', label: 'Orchestrator (Carbon)' },
    { id: 'claude-opus-5-5-low', label: 'Claude Opus 5.5 (Low)' }
  ])
})

test('escape sequences and a plain status line are no model', () => {
  const out = '\x1b[2KFetching available models...\r\n\x1b[32mgemini-4-carbon-high\x1b[0m  Gemini 4 Carbon (High)\r\n'
  assert.deepStrictEqual(parseModels(out), [{ id: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)' }])
})

test('no output, or output with no model, is an empty list', () => {
  assert.deepStrictEqual(parseModels(''), [])
  assert.deepStrictEqual(parseModels(undefined), [])
  assert.deepStrictEqual(parseModels('error: not logged in\n'), [])
})

test('a model listed twice is listed once', () => {
  assert.strictEqual(parseModels('gemini-4-neon-low  A\ngemini-4-neon-low  B\n').length, 1)
})

test('the fallback holds the three orchestrators and the default model', () => {
  const ids = FALLBACK_MODELS.map(m => m.id)
  for (const id of ['gemini-pro-orchestrator-neon', 'gemini-pro-orchestrator', 'gemini-pro-orchestrator-argon', 'gemini-4-carbon-medium']) assert.ok(ids.includes(id), id)
  assert.strictEqual(new Set(ids).size, ids.length)
})
