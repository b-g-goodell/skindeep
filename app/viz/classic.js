'use strict'
// Classic analyzer and fire modes (decision 0015): 19 precision LED bars
// with falling peak caps on an offscreen CPU canvas with optical bloom.
// analyzer: studio rack LED meter with beveled diodes, ghost matrix,
// color-memory peak caps, and smoked-glass floor reflection.
// fire: volcanic forge hearth with blackbody incandescent flame palette,
// slow organic tip shimmer, rising cooling ember sparks, and warm glow.

window.VizCanvas = window.VizCanvas || {}

;(function (reg) {
  const F = window.VizFinish
  const COLS = 76
  const BARS = 19
  // Classic studio LED ramp (top to foot): coral-red -> amber -> gold -> lime -> emerald -> deep jade.
  const METER_STOPS = [[248, 62, 34], [245, 134, 24], [238, 194, 38], [148, 224, 52], [44, 206, 82], [18, 134, 58]]
  // Incandescent blackbody fire ramp (tip to hearth foot): white-gold -> solar yellow -> molten orange -> crimson -> ember maroon.
  const FIRE_STOPS = [[255, 246, 206], [255, 204, 64], [248, 114, 18], [202, 34, 14], [96, 14, 10]]

  function shadeRGB (stops, t) {
    const x = Math.max(0, Math.min(1, t)) * (stops.length - 1)
    const i = Math.min(stops.length - 2, Math.floor(x))
    const f = x - i
    return [
      Math.round(stops[i][0] + (stops[i + 1][0] - stops[i][0]) * f),
      Math.round(stops[i][1] + (stops[i + 1][1] - stops[i][1]) * f),
      Math.round(stops[i][2] + (stops[i + 1][2] - stops[i][2]) * f)
    ]
  }

  // Pre-render one 3-cell beveled LED row sprite (3*px by px) so each lit
  // segment blits in a single drawImage call instead of 3 fillRects.
  function makeRowSprite (px, gap, rgb, fire) {
    const sw = Math.max(3, Math.ceil(3 * px))
    const sh = Math.max(2, Math.ceil(px))
    const buf = F.makeCanvas(sw, sh, true)
    const g = buf.g
    const cw = Math.max(1, px - gap)
    const ch = Math.max(1, px - gap)
    const r = rgb[0]
    const gr = rgb[1]
    const b = rgb[2]
    const hiR = Math.min(255, r + 68)
    const hiG = Math.min(255, gr + 68)
    const hiB = Math.min(255, b + 58)
    const loR = Math.max(0, Math.round(r * 0.62))
    const loG = Math.max(0, Math.round(gr * 0.62))
    const loB = Math.max(0, Math.round(b * 0.65))
    for (let c = 0; c < 3; c++) {
      const x = Math.round(c * px)
      const grad = g.createLinearGradient(x, 0, x, ch)
      grad.addColorStop(0, `rgb(${hiR}, ${hiG}, ${hiB})`)
      grad.addColorStop(0.45, `rgb(${r}, ${gr}, ${b})`)
      grad.addColorStop(1, `rgb(${loR}, ${loG}, ${loB})`)
      g.fillStyle = grad
      g.fillRect(x, 0, cw, ch)
      // Tiny hot inner lens highlight when cells are large enough
      if (cw >= 4 && ch >= 4) {
        g.fillStyle = fire ? 'rgba(255, 250, 224, 0.34)' : 'rgba(255, 255, 255, 0.26)'
        g.fillRect(x + 1, 1, Math.max(1, cw - 2), Math.max(1, Math.floor(ch * 0.3)))
      }
    }
    return buf.c
  }

  // Paint static chassis backdrop (brushed dark studio face or volcanic hearth)
  // with recessed display bezel and unlit ghost diode matrix.
  function paintChassis (g, w, h, ox, oy, px, gap, rows, fire) {
    if (fire) {
      const bg = g.createRadialGradient(w * 0.5, h * 0.92, h * 0.05, w * 0.5, h * 0.65, Math.hypot(w, h) * 0.72)
      bg.addColorStop(0, '#1e0b06')
      bg.addColorStop(0.48, '#0c0505')
      bg.addColorStop(1, '#040203')
      g.fillStyle = bg
      g.fillRect(0, 0, w, h)
    } else {
      const bg = g.createLinearGradient(0, 0, 0, h)
      bg.addColorStop(0, '#0f1318')
      bg.addColorStop(0.5, '#090c10')
      bg.addColorStop(1, '#06080b')
      g.fillStyle = bg
      g.fillRect(0, 0, w, h)
      // Subtle horizontal brushed-metal micro-grain
      g.fillStyle = 'rgba(210, 230, 255, 0.018)'
      for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1)
    }

    // Recessed display well framing the LED matrix
    const pad = Math.max(6, Math.round(px * 0.9))
    const wellX = Math.max(2, ox - pad)
    const wellY = Math.max(2, oy - pad)
    const wellW = Math.min(w - wellX * 2, Math.round(COLS * px + pad * 2))
    const wellH = Math.min(h - wellY - 4, Math.round(rows * px + pad * 1.4))
    g.fillStyle = fire ? 'rgba(6, 2, 2, 0.84)' : 'rgba(3, 5, 8, 0.88)'
    g.fillRect(wellX, wellY, wellW, wellH)
    g.strokeStyle = fire ? 'rgba(255, 130, 60, 0.14)' : 'rgba(160, 210, 200, 0.16)'
    g.lineWidth = 1
    g.strokeRect(wellX + 0.5, wellY + 0.5, wellW - 1, wellH - 1)

    // Unlit ghost diode matrix so hardware depth reads even in dark space
    const cw = Math.max(1, px - gap)
    const ch = Math.max(1, px - gap)
    g.fillStyle = fire ? 'rgba(58, 22, 14, 0.22)' : 'rgba(34, 46, 56, 0.34)'
    for (let b = 0; b < BARS; b++) {
      const x0 = ox + b * 4 * px
      for (let r = 0; r < rows; r++) {
        const y0 = oy + r * px
        for (let c = 0; c < 3; c++) g.fillRect(Math.round(x0 + c * px), Math.round(y0), cw, ch)
      }
    }

    // Fine studio dB reference ticks along side margins
    if (!fire && wellX > 10) {
      g.fillStyle = 'rgba(160, 205, 195, 0.24)'
      for (let k = 0; k <= 4; k++) {
        const ty = Math.round(oy + (rows * px * k) / 4)
        g.fillRect(wellX - 5, ty, 4, 1)
        g.fillRect(wellX + wellW + 1, ty, 4, 1)
      }
    }
  }

  function create (canvas, fire) {
    const useCpu = !!(F && F.hasDoc())
    const out = canvas.getContext('2d', useCpu ? { alpha: false } : undefined)
    const bars = new Float32Array(BARS)
    const peaks = new Float32Array(BARS)
    const peakAge = new Float32Array(BARS)
    const peakColorRow = new Int16Array(BARS)
    const fall = new Float32Array(BARS)
    const hold = new Float32Array(BARS)
    // Fixed ember particle pool for fire mode (zero GC allocations)
    const MAX_EMBERS = 72
    const embX = new Float32Array(MAX_EMBERS)
    const embY = new Float32Array(MAX_EMBERS)
    const embVx = new Float32Array(MAX_EMBERS)
    const embVy = new Float32Array(MAX_EMBERS)
    const embLife = new Float32Array(MAX_EMBERS)
    const embMax = new Float32Array(MAX_EMBERS)
    const embSeed = new Float32Array(MAX_EMBERS)
    let embNext = 0

    let layer = null
    let chassis = null
    let litBuf = null
    const bloom = useCpu ? new F.Bloom(4) : null
    const vig = useCpu ? new F.Vignette(0.42, 0.48, fire ? '12, 3, 1' : '0, 3, 6') : null
    let sprites = []
    let rgbs = []
    let cacheKey = ''
    let time = 0

    function spawnEmber (x, y, px, energy) {
      const i = embNext
      embNext = (embNext + 1) % MAX_EMBERS
      embX[i] = x + (Math.random() - 0.5) * px * 2.6
      embY[i] = y
      embVx[i] = (Math.random() - 0.5) * px * 2.6
      embVy[i] = -(px * (3.5 + Math.random() * 5.5) * (0.7 + 0.6 * energy))
      embMax[i] = 0.75 + Math.random() * 1.15
      embLife[i] = embMax[i]
      embSeed[i] = Math.random() * 6.283
    }

    function level (synth, b) {
      const n = synth.bands.length
      const lo = Math.floor(b * n / BARS)
      const hi = Math.max(lo + 1, Math.floor((b + 1) * n / BARS))
      let m = 0
      for (let k = lo; k < hi; k++) m = Math.max(m, synth.bands[k])
      return Math.min(1, Math.log10(1 + 30 * m) / 1.2)
    }

    return {
      draw (synth, dt = 1 / 60) {
        const w = canvas.width
        const h = canvas.height
        if (w < 4 || h < 4) return
        time += dt

        // Reserve subtle floor reflection apron (10% height in analyzer, 4% in fire)
        const meterH = Math.round(h * (fire ? 0.94 : 0.87))
        const rows = Math.max(16, Math.round(COLS * meterH / w))
        const px = Math.min((w * 0.94) / COLS, (meterH * 0.94) / rows)
        const ox = Math.floor((w - px * COLS) / 2)
        const oy = Math.floor((meterH - px * rows) / 2) + Math.round(h * 0.02)
        const gap = px >= 4 ? Math.max(1, Math.round(px * 0.16)) : 0
        const stops = fire ? FIRE_STOPS : METER_STOPS

        const key = `${w}x${h}:${rows}:${Math.round(px * 10)}`
        if (useCpu && key !== cacheKey) {
          cacheKey = key
          layer = F.ensureCanvas(layer, w, h, true)
          chassis = F.ensureCanvas(chassis, w, h, true)
          litBuf = F.ensureCanvas(litBuf, w, h, true)
          paintChassis(chassis.g, w, h, ox, oy, px, gap, rows, fire)
          rgbs = Array.from({ length: rows }, (_, r) => shadeRGB(stops, r / Math.max(1, rows - 1)))
          sprites = rgbs.map(rgb => makeRowSprite(px, gap, rgb, fire))
        } else if (!useCpu && rgbs.length !== rows) {
          rgbs = Array.from({ length: rows }, (_, r) => shadeRGB(stops, r / Math.max(1, rows - 1)))
        }

        let energy = 0
        for (let b = 0; b < BARS; b++) {
          const v = level(synth, b)
          energy += v
          bars[b] = v >= bars[b] ? v : Math.max(v, bars[b] - dt * 1.4)
          if (bars[b] >= peaks[b]) {
            peaks[b] = bars[b]
            peakAge[b] = 0
            peakColorRow[b] = Math.max(0, rows - Math.max(1, Math.round(bars[b] * rows)))
            fall[b] = 0
            hold[b] = 0.42
          } else {
            const held = Math.min(hold[b], dt)
            const t = dt - held
            hold[b] -= held
            peakAge[b] += dt
            if (t > 0) {
              const prevP = peaks[b]
              peaks[b] = Math.max(bars[b], peaks[b] - fall[b] * t - 1.1 * t * t)
              fall[b] += 2.2 * t
              if (fire && prevP > 0.25 && Math.random() < dt * 7 * prevP) {
                const bx = ox + (b * 4 + 1.5) * px
                const by = oy + (rows - prevP * rows) * px
                spawnEmber(bx, by, px, prevP)
              }
            }
          }
          // Gentle ambient sparks rising off tall active flames
          if (fire && bars[b] > 0.35 && Math.random() < dt * 4.5 * bars[b]) {
            const bx = ox + (b * 4 + 1.5) * px
            const by = oy + (rows - bars[b] * rows) * px
            spawnEmber(bx, by, px, bars[b])
          }
        }
        energy /= BARS

        if (!useCpu) {
          out.fillStyle = '#000'
          out.fillRect(0, 0, w, h)
          for (let b = 0; b < BARS; b++) {
            const x0 = ox + b * 4 * px
            const n = Math.round(bars[b] * rows)
            for (let k = 0; k < n; k++) {
              const row = rows - 1 - k
              const rgb = fire ? rgbs[Math.min(rows - 1, n - 1 - k)] : rgbs[row]
              out.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
              for (let c = 0; c < 3; c++) out.fillRect(x0 + c * px, oy + row * px, px - gap, px - gap)
            }
          }
          return
        }

        const g = layer.g
        const lg = litBuf.g
        g.globalCompositeOperation = 'source-over'
        g.globalAlpha = 1
        g.drawImage(chassis.c, 0, 0)

        // Breathing warm hearth underglow in fire mode
        if (fire && energy > 0.01) {
          const glow = g.createRadialGradient(w * 0.5, oy + rows * px, px * 2, w * 0.5, oy + rows * px * 0.72, w * 0.58)
          const a = Math.min(0.42, 0.1 + 0.36 * energy)
          glow.addColorStop(0, `rgba(255, 92, 22, ${a.toFixed(3)})`)
          glow.addColorStop(0.55, `rgba(180, 34, 10, ${(a * 0.35).toFixed(3)})`)
          glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
          g.globalCompositeOperation = 'lighter'
          g.fillStyle = glow
          g.fillRect(0, 0, w, h)
          g.globalCompositeOperation = 'source-over'
        }

        // Draw active luminous diodes & caps into litBuf so bloom reads ONLY lit emitters!
        lg.clearRect(0, 0, w, h)
        const cw = Math.max(1, px - gap)
        const ch = Math.max(1, px - gap)
        for (let b = 0; b < BARS; b++) {
          const x0 = Math.round(ox + b * 4 * px)
          const n = Math.round(bars[b] * rows)
          // Smooth slow (<2.1 Hz) thermal shimmer on top 3 fire rows
          const flick = fire ? 0.91 + 0.09 * Math.sin(time * 9.5 + b * 1.7) : 1
          for (let k = 0; k < n; k++) {
            const row = rows - 1 - k
            const distFromTip = n - 1 - k
            const idx = fire ? Math.min(rows - 1, Math.round((distFromTip + 0.6) * (rows - 1) / Math.max(5, rows * 0.42))) : row
            if (fire && distFromTip < 3) lg.globalAlpha = flick
            else lg.globalAlpha = 1
            lg.drawImage(sprites[idx], x0, Math.round(oy + row * px))
          }
          lg.globalAlpha = 1

          // Peak cap: color-memory cooling toward luminous pearl in analyzer, ember-gold in fire
          const p = Math.round(peaks[b] * rows)
          if (p > 0) {
            const row = rows - p
            const cool = Math.min(1, peakAge[b] / 1.4)
            const baseRgb = fire ? [255, 226, 148] : rgbs[Math.min(rows - 1, Math.max(0, peakColorRow[b]))]
            const targetRgb = fire ? [220, 88, 28] : [206, 224, 232]
            const cr = Math.round(baseRgb[0] + (targetRgb[0] - baseRgb[0]) * cool)
            const cg = Math.round(baseRgb[1] + (targetRgb[1] - baseRgb[1]) * cool)
            const cb = Math.round(baseRgb[2] + (targetRgb[2] - baseRgb[2]) * cool)
            lg.fillStyle = `rgb(${cr}, ${cg}, ${cb})`
            const py = Math.round(oy + row * px)
            for (let c = 0; c < 3; c++) lg.fillRect(Math.round(x0 + c * px), py, cw, ch)
          }
        }

        // Rising cooling ember sparks in fire mode
        if (fire) {
          for (let i = 0; i < MAX_EMBERS; i++) {
            if (embLife[i] <= 0) continue
            embLife[i] -= dt
            if (embLife[i] <= 0) continue
            const u = 1 - embLife[i] / embMax[i]
            embX[i] += (embVx[i] + Math.sin(time * 3.2 + embSeed[i]) * px * 1.4) * dt
            embY[i] += embVy[i] * dt
            embVy[i] *= Math.exp(-dt * 0.85)
            const rgb = shadeRGB(FIRE_STOPS, Math.min(1, u * 0.92))
            const a = (1 - u) * (1 - u) * 0.95
            const r = Math.max(1.1, px * 0.28 * (1 - 0.55 * u))
            lg.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`
            lg.beginPath()
            lg.arc(embX[i], embY[i], r, 0, Math.PI * 2)
            lg.fill()
          }
        }

        // Composite lit emitters onto chassis
        g.drawImage(litBuf.c, 0, 0)

        // Smoked-glass mirrored floor reflection in analyzer mode
        if (!fire) {
          const footY = Math.round(oy + rows * px)
          const reflH = Math.min(Math.round(rows * px * 0.28), h - footY - 2)
          if (reflH > 4) {
            g.save()
            g.beginPath()
            g.rect(ox, footY + 2, COLS * px, reflH)
            g.clip()
            g.translate(0, (footY + 1) * 2)
            g.scale(1, -1)
            g.globalAlpha = 0.24
            g.drawImage(litBuf.c, 0, 0)
            g.restore()
            const fade = g.createLinearGradient(0, footY + 2, 0, footY + 2 + reflH)
            fade.addColorStop(0, 'rgba(6, 8, 11, 0.15)')
            fade.addColorStop(1, 'rgba(6, 8, 11, 0.98)')
            g.fillStyle = fade
            g.fillRect(ox, footY + 2, COLS * px, reflH)
          }
        }

        // Optical bloom solely from lit emitters so dark diodes stay crisp
        bloom.apply(g, litBuf.c, w, h, {
          strength: fire ? 0.78 : 0.60,
          tight: 0.55,
          wide: 0.70,
          tint: fire ? '#ffbe82' : null
        })
        vig.draw(g, w, h)
        out.drawImage(layer.c, 0, 0)
      }
    }
  }

  reg.analyzer = canvas => create(canvas, false)
  reg.fire = canvas => create(canvas, true)
})(window.VizCanvas)
