'use strict'
// The visualization's colour (app/viz/color.js): Oklab to sRGB, the
// mixes and the tables the modes read.
const test = require('node:test')
const assert = require('node:assert')
const color = require('../app/viz/color')

const inRange = rgb => rgb.length === 3 && rgb.every(v => Number.isInteger(v) && v >= 0 && v <= 255)

test('oklch: white, black and a red of known sRGB', () => {
  assert.deepStrictEqual(color.oklch(1, 0, 0), [255, 255, 255])
  assert.deepStrictEqual(color.oklch(0, 0, 0), [0, 0, 0])
  // Ottosson's sRGB red is L 0.628, C 0.2577, hue 29.23 degrees.
  const red = color.oklch(0.62796, 0.25768, 29.234)
  assert.ok(red[0] >= 253 && red[1] <= 3 && red[2] <= 3, `red ${red}`)
})

test('toOklab inverts oklab for colours inside the gamut', () => {
  for (const rgb of [[200, 30, 40], [10, 120, 250], [128, 128, 128], [250, 240, 20]]) {
    const [L, a, b] = color.toOklab(rgb)
    const back = color.oklab(L, a, b)
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(back[i] - rgb[i]) <= 1, `${rgb} became ${back}`)
  }
})

test('a mix in Oklab has its ends at 0 and 1 and stays in range', () => {
  const a = [220, 20, 30]
  const b = [20, 60, 230]
  assert.deepStrictEqual(color.oklabLerp(a, b, 0), a)
  assert.deepStrictEqual(color.oklabLerp(a, b, 1), b)
  for (let t = 0; t <= 1; t += 0.1) assert.ok(inRange(color.oklabLerp(a, b, t)))
  assert.strictEqual(color.ramp(a, b, 5).length, 5)
})

test('the cosine palette follows Quilez and loops with an integer c', () => {
  const a = [0.5, 0.5, 0.5]
  const b = [0.5, 0.5, 0.5]
  const c = [1, 1, 1]
  const d = [0, 0.1, 0.2]
  assert.deepStrictEqual(color.cosinePalette(0, a, b, c, d), color.cosinePalette(1, a, b, c, d))
  assert.ok(inRange(color.cosinePalette(0.37, a, b, c, d)))
})

test('the six class colours weigh the same and are told apart', () => {
  assert.strictEqual(color.CLASS_RGB.length, 6)
  const lum = rgb => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
  const L = color.CLASS_RGB.map(rgb => { assert.ok(inRange(rgb)); return color.toOklab(rgb)[0] })
  assert.ok(Math.max(...L) - Math.min(...L) < 0.02, `lightness ${L}`)
  assert.ok(lum(color.CLASS_RGB[2]) > 0)
  assert.strictEqual(new Set(color.CLASS_RGB.map(String)).size, 6)
  assert.strictEqual(color.classRgba(9, 0.5), color.classRgba(0, 0.5), 'an unknown class falls back to read')
  assert.match(color.classRgba(3, 0.25), /^rgba\(\d+, \d+, \d+, 0\.25\)$/)
})

test('the spectral table has 256 steps, all in range, no two ends alike', () => {
  assert.strictEqual(color.SPECTRAL.length, 256)
  for (const rgb of color.SPECTRAL) assert.ok(inRange(rgb))
  assert.notDeepStrictEqual(color.SPECTRAL[0], color.SPECTRAL[255])
  const L = color.SPECTRAL.map(rgb => color.toOklab(rgb)[0])
  assert.ok(Math.max(...L) - Math.min(...L) < 0.03, 'one lightness all along')
})
