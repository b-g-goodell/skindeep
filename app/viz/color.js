'use strict'
// Colour for the visualization's modes: Oklab and Oklch to sRGB (Bjorn
// Ottosson's matrices, public domain), a mix in Oklab, Inigo Quilez's
// cosine palette, the six tool class colours at one lightness, and a
// table of the spectral scale. Every table is built once at load, so a
// frame pays a lookup. No DOM. Loaded before the modes, and by tests.

;(function (root) {
  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v)
  const encode = c => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055))
  const decode = v => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }

  // Oklab (L 0..1, a and b about -0.4..0.4) to sRGB 0..255, clamped.
  function oklab (L, a, b) {
    const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
    const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
    const s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3)
    return [
      encode(clamp01(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
      encode(clamp01(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
      encode(clamp01(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s))
    ]
  }

  // L in 0..1, C about 0..0.3, h in degrees.
  function oklch (L, C, h) {
    const r = h * Math.PI / 180
    return oklab(L, C * Math.cos(r), C * Math.sin(r))
  }

  // sRGB 0..255 to Oklab [L, a, b].
  function toOklab (rgb) {
    const r = decode(rgb[0])
    const g = decode(rgb[1])
    const b = decode(rgb[2])
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    ]
  }

  // The colour a fraction t of the way from rgb1 to rgb2, mixed in Oklab.
  function oklabLerp (rgb1, rgb2, t) {
    const p = toOklab(rgb1)
    const q = toOklab(rgb2)
    return oklab(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t)
  }

  // Quilez: a + b cos(2 pi (c t + d)), each a vector of three, to sRGB.
  function cosinePalette (t, a, b, c, d) {
    const out = [0, 0, 0]
    for (let i = 0; i < 3; i++) out[i] = Math.round(255 * clamp01(a[i] + b[i] * Math.cos(6.283185307179586 * (c[i] * t + d[i]))))
    return out
  }

  // The tool classes, read, edit, shell, web, agent and other, in the
  // order of the modes' old hues 200, 120, 40, 0, 280 and 320, at one
  // Oklch lightness and chroma so that no class weighs more than another.
  const CLASS_L = 0.74
  const CLASS_C = 0.13
  const CLASS_H = [235, 150, 80, 28, 305, 350]
  const CLASS_RGB = CLASS_H.map(h => oklch(CLASS_L, CLASS_C, h))
  const rgba = (rgb, a) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`
  const rgbOf = cls => CLASS_RGB[cls] || CLASS_RGB[0]
  // A class colour as a canvas colour string, an unknown class as read.
  const classRgba = (cls, a) => rgba(rgbOf(cls), a)

  // The spectral scale, 256 steps of one open arc of hue from red to
  // violet at one lightness and chroma, for a value scaled to 0..1. The
  // chroma is held where every step stays in gamut.
  const SPECTRAL = Array.from({ length: 256 }, (_, i) => oklch(0.74, 0.14, 25 + 275 * i / 255))

  // A ramp of n colours from rgb1 to rgb2 mixed in Oklab, for a bar or a
  // density.
  function ramp (rgb1, rgb2, n) {
    return Array.from({ length: n }, (_, i) => oklabLerp(rgb1, rgb2, n === 1 ? 0 : i / (n - 1)))
  }

  const api = { oklab, oklch, toOklab, oklabLerp, cosinePalette, CLASS_RGB, rgba, rgbOf, classRgba, SPECTRAL, ramp }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.VizColor = api
})(typeof window !== 'undefined' ? window : this)
