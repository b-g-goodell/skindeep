'use strict'
// Scope mode: a precision phosphor CRT oscilloscope with illuminated
// graticule, rising-edge trigger lock, volumetric filament trace,
// spectrum analyzer with smoked-glass reflection, and Oklch event rings.

window.VizCanvas = window.VizCanvas || {}

;(function (reg) {
  const C = window.VizColor
  const F = window.VizFinish
  const SINK = 1.35
  const PEAK_FALL = 0.85
  const BARS = 48
  const RING_LIFE = 1.55
  // Spectrum ramp: luminous seafoam-emerald through warm amber to coral.
  const RAMP = C.ramp(C.oklch(0.76, 0.16, 165), C.oklch(0.72, 0.18, 36), BARS)
  const KIND_H = { 1: 175, 3: 100, 4: 215, 5: 330, 6: 15 }
  const KIND_RGB = {}
  for (const k of Object.keys(KIND_H)) KIND_RGB[k] = C.oklch(0.76, 0.14, KIND_H[k])
  const oklchHue = h => 29 + 0.97 * h
  // Volumetric phosphor passes: wide outer halo, mid corona, core body, incandescent filament.
  const LAYERS = [[13, 0.055], [6.5, 0.16], [2.8, 0.78]]

  // Smooth 16-sample box-averaged rising-edge trigger index in first half of s.
  function findTrigger (s) {
    const n = s.length
    if (n < 48) return 0
    const half = n >> 1
    let sum = 0
    for (let i = 0; i < 16; i++) sum += s[i]
    let prev = sum
    let best = 0
    let bestSlope = -1
    for (let i = 16; i < half; i++) {
      sum += s[i] - s[i - 16]
      if (prev <= 0 && sum > 0) {
        const slope = sum - prev
        if (slope > bestSlope) {
          bestSlope = slope
          best = i - 8
          if (slope > 0.35) break
        }
      }
      prev = sum
    }
    return best
  }

  // Paint the static CRT glass, 10x8 scientific graticule, sub-ticks, and sheen.
  function paintBezel (g, w, h) {
    const cx = w * 0.5
    const cy = h * 0.42
    const rad = Math.hypot(w, h) * 0.65
    const bg = g.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad)
    bg.addColorStop(0, '#071712')
    bg.addColorStop(0.55, '#040c0b')
    bg.addColorStop(1, '#010405')
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)

    const padX = Math.round(Math.min(w, h) * 0.04)
    const padY = Math.round(Math.min(w, h) * 0.045)
    const gw = w - padX * 2
    const gh = h - padY * 2
    const cols = 10
    const rows = 8

    // Major 10x8 illuminated phosphor graticule lines.
    g.strokeStyle = 'rgba(78, 196, 152, 0.11)'
    g.lineWidth = 1
    g.beginPath()
    for (let i = 0; i <= cols; i++) {
      const x = Math.round(padX + (gw * i) / cols) + 0.5
      g.moveTo(x, padY)
      g.lineTo(x, padY + gh)
    }
    for (let j = 0; j <= rows; j++) {
      const y = Math.round(padY + (gh * j) / rows) + 0.5
      g.moveTo(padX, y)
      g.lineTo(padX + gw, y)
    }
    g.stroke()

    // Emphasized center axes with 5 fine sub-ticks per division.
    const midX = Math.round(padX + gw * 0.5) + 0.5
    const midY = Math.round(padY + gh * 0.5) + 0.5
    g.strokeStyle = 'rgba(110, 232, 184, 0.22)'
    g.beginPath()
    g.moveTo(padX, midY)
    g.lineTo(padX + gw, midY)
    g.moveTo(midX, padY)
    g.lineTo(midX, padY + gh)
    const tick = Math.max(3, Math.round(Math.min(gw, gh) * 0.011))
    for (let i = 0; i <= cols * 5; i++) {
      const x = Math.round(padX + (gw * i) / (cols * 5)) + 0.5
      const t = i % 5 === 0 ? tick * 1.45 : tick
      g.moveTo(x, midY - t)
      g.lineTo(x, midY + t)
    }
    for (let j = 0; j <= rows * 5; j++) {
      const y = Math.round(padY + (gh * j) / (rows * 5)) + 0.5
      const t = j % 5 === 0 ? tick * 1.45 : tick
      g.moveTo(midX - t, y)
      g.lineTo(midX + t, y)
    }
    g.stroke()

    // Subtle upper curved CRT glass sheen.
    const sheen = g.createLinearGradient(0, 0, w * 0.35, h * 0.45)
    sheen.addColorStop(0, 'rgba(175, 245, 225, 0.045)')
    sheen.addColorStop(0.55, 'rgba(175, 245, 225, 0.012)')
    sheen.addColorStop(1, 'rgba(175, 245, 225, 0)')
    g.fillStyle = sheen
    g.fillRect(0, 0, w, h)

    // Subtle recessed bezel inner shadow.
    const rim = g.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.56)
    rim.addColorStop(0, 'rgba(0, 0, 0, 0)')
    rim.addColorStop(0.82, 'rgba(0, 0, 0, 0.16)')
    rim.addColorStop(1, 'rgba(0, 0, 0, 0.58)')
    g.fillStyle = rim
    g.fillRect(0, 0, w, h)
  }

  function create (canvas) {
    const useCpu = !!(F && F.hasDoc())
    const out = canvas.getContext('2d', useCpu ? { alpha: false } : undefined)
    let layer = null
    let bezel = null
    let trace = null
    let bars = new Float32Array(0)
    let peaks = new Float32Array(0)
    let hold = new Float32Array(0)
    let xs = new Float32Array(0)
    let ys = new Float32Array(0)
    const bloom = useCpu ? new F.Bloom(4) : null
    const fadeAcc = { t: 0 }
    let lastTrig = 0

    return {
      draw (synth, dt = 1 / 60) {
        const w = canvas.width
        const h = canvas.height
        if (w < 2 || h < 2) return
        const L = synth.level

        // Headless unit test path (no document): draw straight onto mock ctx.
        if (!useCpu) {
          out.fillStyle = `rgba(0, 0, 0, ${1 - Math.pow(1 - 0.22, 60 * dt)})`
          out.fillRect(0, 0, w, h)
          for (const f of synth.flashes) {
            const u = Math.max(0, (synth.t - f.t) / RING_LIFE)
            if (u >= 1) continue
            const e = 1 - Math.pow(1 - u, 3)
            const a = (1 - u) * (1 - u)
            out.strokeStyle = f.kind === 2 ? C.classRgba(f.cls, a) : C.rgba(KIND_RGB[f.kind] || KIND_RGB[1], a)
            out.lineWidth = 3.5 - 2.7 * e
            out.beginPath()
            out.arc(w * (f.kind === 2 ? 0.15 + 0.14 * f.cls : 0.5), h * 0.42, 10 + e * w * 0.375, 0, Math.PI * 2)
            out.stroke()
          }
          const s = synth.samples
          const n = Math.min(s.length, Math.max(2, Math.floor(w)))
          out.strokeStyle = C.rgba(C.oklch(0.8, 0.17, oklchHue(150 - 110 * L.treble + 40 * L.busy)), 1)
          out.beginPath()
          for (let j = 0; j < n; j++) {
            const x = j / (n - 1) * w
            const y = h * 0.42 - s[Math.round(j * (s.length - 1) / (n - 1))] * h * 0.32
            if (j) out.lineTo(x, y)
            else out.moveTo(x, y)
          }
          out.stroke()
          return
        }

        const resized = !layer || layer.w !== w || layer.h !== h
        layer = F.ensureCanvas(layer, w, h, true)
        bezel = F.ensureCanvas(bezel, w, h, true)
        trace = F.ensureCanvas(trace, w, h, true)
        if (resized) {
          paintBezel(bezel.g, w, h)
          trace.g.fillStyle = '#000'
          trace.g.fillRect(0, 0, w, h)
        }
        const g = layer.g
        const tg = trace.g

        // 1. Lay down cached CRT glass & illuminated graticule.
        g.globalCompositeOperation = 'source-over'
        g.globalAlpha = 1
        g.drawImage(bezel.c, 0, 0)

        // 2. Spectrum analyzer along the lower apron + smoked-glass reflection.
        const bands = synth.bands
        if (bars.length !== bands.length) {
          bars = new Float32Array(bands.length)
          peaks = new Float32Array(bands.length)
          hold = new Float32Array(bands.length)
        }
        const floorY = Math.round(h * 0.87)
        const maxBarH = h * 0.32
        const reflH = h - floorY
        const padX = Math.round(Math.min(w, h) * 0.04)
        const spanW = w - padX * 2
        const bw = spanW / bands.length
        const barW = Math.max(1.5, bw - (bw >= 5 ? 2.2 : 1))
        for (let b = 0; b < bands.length; b++) {
          const m = Math.min(1, Math.log10(1 + 30 * bands[b]) / 1.2)
          bars[b] = m >= bars[b] ? m : Math.max(m, bars[b] - dt * SINK)
          if (bars[b] >= peaks[b]) {
            peaks[b] = bars[b]
            hold[b] = 0.35
          } else if (hold[b] > 0) {
            hold[b] = Math.max(0, hold[b] - dt)
          } else {
            peaks[b] = Math.max(bars[b], peaks[b] - dt * PEAK_FALL)
          }
          const rgb = RAMP[Math.min(BARS - 1, Math.floor(b * BARS / bands.length))]
          const x = padX + b * bw + (bw - barW) * 0.5
          const bh = bars[b] * maxBarH
          if (bh > 0.8) {
            const topY = floorY - bh
            const grad = g.createLinearGradient(0, topY, 0, floorY)
            grad.addColorStop(0, C.rgba(rgb, 0.92))
            grad.addColorStop(0.55, C.rgba(rgb, 0.52))
            grad.addColorStop(1, C.rgba(rgb, 0.16))
            g.fillStyle = grad
            g.fillRect(x, topY, barW, bh)
            // Bright luminous top crest
            g.fillStyle = `rgba(${Math.min(255, rgb[0] + 75)}, ${Math.min(255, rgb[1] + 75)}, ${Math.min(255, rgb[2] + 75)}, ${0.55 + 0.4 * bars[b]})`
            g.fillRect(x, topY, barW, Math.min(2.2, bh))
            // Mirrored floor reflection
            const rh = Math.min(reflH - 2, bh * 0.34)
            if (rh > 1) {
              const rg = g.createLinearGradient(0, floorY + 1, 0, floorY + 1 + rh)
              rg.addColorStop(0, C.rgba(rgb, 0.22))
              rg.addColorStop(1, C.rgba(rgb, 0))
              g.fillStyle = rg
              g.fillRect(x, floorY + 1, barW, rh)
            }
          }
          // Falling luminous peak hold tick
          const py = floorY - peaks[b] * maxBarH
          if (peaks[b] > 0.03) {
            g.fillStyle = `rgba(${Math.min(255, rgb[0] + 90)}, ${Math.min(255, rgb[1] + 90)}, ${Math.min(255, rgb[2] + 90)}, 0.86)`
            g.fillRect(x, py - 2, barW, 1.8)
          }
        }
        // Subtle floor reflection horizon rule
        g.fillStyle = 'rgba(130, 235, 195, 0.16)'
        g.fillRect(padX, floorY, spanW, 1)

        // 3. Soft-halo Oklch event rings expanding behind the phosphor trace.
        g.globalCompositeOperation = 'lighter'
        for (const f of synth.flashes) {
          const u = Math.max(0, (synth.t - f.t) / RING_LIFE)
          if (u >= 1) continue
          const e = 1 - Math.pow(1 - u, 3)
          const a = (1 - u) * (1 - u)
          const rgb = f.kind === 2 ? C.rgbOf(f.cls) : (KIND_RGB[f.kind] || KIND_RGB[1])
          const rx = w * (f.kind === 2 ? 0.15 + 0.14 * f.cls : 0.5)
          const ry = h * 0.41
          const rad = 12 + e * w * 0.38
          g.strokeStyle = C.rgba(rgb, a * 0.28)
          g.lineWidth = Math.max(1.5, 9 - 6.5 * e)
          g.beginPath()
          g.arc(rx, ry, rad, 0, Math.PI * 2)
          g.stroke()
          g.strokeStyle = C.rgba(rgb, a * 0.92)
          g.lineWidth = Math.max(0.8, 2.8 - 2.0 * e)
          g.beginPath()
          g.arc(rx, ry, rad, 0, Math.PI * 2)
          g.stroke()
        }
        g.globalCompositeOperation = 'source-over'

        // 4. Stepped persistence fade on the additive phosphor trace buffer.
        const fa = F.fadeAlpha(fadeAcc, dt, 0.19, 0.035)
        if (fa > 0) {
          tg.globalCompositeOperation = 'source-over'
          tg.globalAlpha = 1
          tg.fillStyle = `rgba(0, 0, 0, ${fa.toFixed(5)})`
          tg.fillRect(0, 0, w, h)
        }

        // 5. Rising-edge trigger-locked waveform with 4-pass volumetric filament.
        const s = synth.samples
        const trig = findTrigger(s)
        // Blend trigger gently so quiet frames never jitter.
        lastTrig = Math.round(lastTrig + (trig - lastTrig) * 0.55)
        const avail = Math.max(2, s.length - lastTrig)
        const span = Math.min(avail, s.length >> 1)
        const n = Math.min(span, Math.max(2, Math.floor(w * 0.7)))
        if (xs.length !== n) {
          xs = new Float32Array(n)
          ys = new Float32Array(n)
        }
        const traceY = h * 0.41
        const traceAmp = h * 0.28
        for (let j = 0; j < n; j++) {
          const u = j / (n - 1)
          const idx = lastTrig + u * (span - 1)
          const i0 = Math.min(s.length - 2, idx | 0)
          const frac = idx - i0
          const val = s[i0] + (s[i0 + 1] - s[i0]) * frac
          xs[j] = padX + u * spanW
          ys[j] = traceY - val * traceAmp
        }

        const rgb = C.oklch(0.80 + 0.08 * L.bass, 0.16, oklchHue(152 - 98 * L.treble + 36 * L.busy))
        tg.globalCompositeOperation = 'lighter'
        tg.lineJoin = 'round'
        tg.lineCap = 'round'
        for (const [width, alpha] of LAYERS) {
          tg.strokeStyle = C.rgba(rgb, alpha)
          tg.lineWidth = width
          tg.beginPath()
          tg.moveTo(xs[0], ys[0])
          for (let j = 1; j < n; j++) tg.lineTo(xs[j], ys[j])
          tg.stroke()
        }
        // Incandescent white-hot inner phosphor filament core.
        tg.strokeStyle = `rgba(${Math.min(255, rgb[0] + 125)}, ${Math.min(255, rgb[1] + 125)}, ${Math.min(255, rgb[2] + 125)}, 0.94)`
        tg.lineWidth = 1.25
        tg.beginPath()
        tg.moveTo(xs[0], ys[0])
        for (let j = 1; j < n; j++) tg.lineTo(xs[j], ys[j])
        tg.stroke()
        tg.globalCompositeOperation = 'source-over'

        // 6. Composite trace + pyramid optical bloom onto CPU layer, blit once.
        g.globalCompositeOperation = 'lighter'
        g.drawImage(trace.c, 0, 0)
        g.globalCompositeOperation = 'source-over'
        bloom.apply(g, trace.c, w, h, { strength: 0.62, tight: 0.55, wide: 0.65 })
        out.drawImage(layer.c, 0, 0)
      }
    }
  }

  reg.scope = create
})(window.VizCanvas)
