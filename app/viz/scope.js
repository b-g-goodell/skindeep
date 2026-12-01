'use strict'
// Scope mode: a Canvas2D oscilloscope with spectrum bars and event rings.
// The waveform's glow is three layered strokes under 'lighter', in place
// of a blur. Colour comes from VizColor (color.js, loaded before this).

window.VizCanvas = window.VizCanvas || {}

;(function (reg) {
  const C = window.VizColor
  const FADE = 0.22
  // The bars rise at once and sink by this much of the full height a
  // second, as classic.js does.
  const SINK = 1.4
  const BARS = 48
  // A ring lives RING_LIFE seconds.
  const RING_LIFE = 1.5
  // The bars' ramp, green to orange-red, mixed in Oklab, built once.
  const RAMP = C.ramp(C.oklch(0.74, 0.17, 150), C.oklch(0.7, 0.18, 40), BARS)
  // The ring colour of each event kind but a tool call, at the lightness
  // and chroma of the six class colours. Kind 1 is also the default.
  const KIND_H = { 1: 175, 3: 100, 4: 215, 5: 330, 6: 15 }
  const KIND_RGB = {}
  for (const k of Object.keys(KIND_H)) KIND_RGB[k] = C.oklch(0.74, 0.13, KIND_H[k])
  // The old waveform hue, in HSL degrees, as an Oklch hue: the red of HSL
  // 0 lies at Oklch 29 and the green of HSL 120 at 142.
  const oklchHue = h => 29 + 0.97 * h
  // The layers of the waveform's glow: width and alpha, widest first.
  const LAYERS = [[9, 0.07], [5, 0.18], [2, 1]]

  function create (canvas) {
    const g = canvas.getContext('2d')
    let bars = new Float32Array(0)
    let xs = new Float32Array(0)
    let ys = new Float32Array(0)
    return {
      // dt: the seconds since the frame before. The afterglow fades by
      // FADE each 1/60 s.
      draw (synth, dt = 1 / 60) {
        const w = canvas.width
        const h = canvas.height
        const L = synth.level
        g.fillStyle = `rgba(0, 0, 0, ${1 - Math.pow(1 - FADE, 60 * dt)})`
        g.fillRect(0, 0, w, h)

        // Spectrum along the bottom.
        const bands = synth.bands
        if (bars.length !== bands.length) bars = new Float32Array(bands.length)
        const bw = w / bands.length
        for (let b = 0; b < bands.length; b++) {
          const m = Math.min(1, Math.log10(1 + 30 * bands[b]) / 1.2)
          bars[b] = m >= bars[b] ? m : Math.max(m, bars[b] - dt * SINK)
          const bh = bars[b] * h * 0.38
          g.fillStyle = C.rgba(RAMP[Math.min(BARS - 1, Math.floor(b * BARS / bands.length))], 0.5 + 0.4 * bars[b])
          g.fillRect(b * bw + 1, h - bh, bw - 2, bh)
        }

        // Event rings, coloured by tool class or event kind. The radius
        // eases out, the line thins as the ring grows, the alpha falls
        // by its square.
        for (const f of synth.flashes) {
          const u = Math.max(0, (synth.t - f.t) / RING_LIFE)
          if (u >= 1) continue
          const e = 1 - Math.pow(1 - u, 3)
          const a = (1 - u) * (1 - u)
          g.strokeStyle = f.kind === 2 ? C.classRgba(f.cls, a) : C.rgba(KIND_RGB[f.kind] || KIND_RGB[1], a)
          g.lineWidth = 3.5 - 2.7 * e
          g.beginPath()
          g.arc(w * (f.kind === 2 ? 0.15 + 0.14 * f.cls : 0.5), h * 0.42, 10 + e * w * 0.375, 0, Math.PI * 2)
          g.stroke()
        }

        // The waveform, one point per pixel column at most.
        const s = synth.samples
        const n = Math.min(s.length, Math.max(2, Math.floor(w)))
        if (xs.length !== n) {
          xs = new Float32Array(n)
          ys = new Float32Array(n)
        }
        for (let j = 0; j < n; j++) {
          xs[j] = j / (n - 1) * w
          ys[j] = h * 0.42 - s[Math.round(j * (s.length - 1) / (n - 1))] * h * 0.32
        }
        const rgb = C.oklch(0.78 + 0.1 * L.bass, 0.17, oklchHue(150 - 110 * L.treble + 40 * L.busy))
        g.globalCompositeOperation = 'lighter'
        g.lineJoin = 'round'
        for (const [width, alpha] of LAYERS) {
          g.strokeStyle = C.rgba(rgb, alpha)
          g.lineWidth = width
          g.beginPath()
          g.moveTo(xs[0], ys[0])
          for (let j = 1; j < n; j++) g.lineTo(xs[j], ys[j])
          g.stroke()
        }
        g.globalCompositeOperation = 'source-over'
      }
    }
  }

  reg.scope = create
})(window.VizCanvas)
