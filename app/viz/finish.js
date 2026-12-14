'use strict'
// Shared visual finishing and offscreen rendering helpers for Canvas2D
// visualization modes: ghost-free stepped fades, fast pyramid optical
// bloom, cached radial vignettes, anti-banding photographic grain, and
// pre-rendered CPU sprite factories. Safe to load with no DOM.

;(function (root) {
  const hasDoc = () => typeof document !== 'undefined' && typeof document.createElement === 'function'

  function makeCanvas (w, h, cpu) {
    if (!hasDoc()) return null
    const c = document.createElement('canvas')
    c.width = Math.max(1, w | 0)
    c.height = Math.max(1, h | 0)
    const g = c.getContext('2d', cpu === false ? undefined : { willReadFrequently: true })
    return { c, g, w: c.width, h: c.height }
  }

  function ensureCanvas (buf, w, h, cpu) {
    const rw = Math.max(1, w | 0)
    const rh = Math.max(1, h | 0)
    if (!buf) return makeCanvas(rw, rh, cpu)
    if (buf.w !== rw || buf.h !== rh) {
      buf.c.width = rw
      buf.c.height = rh
      buf.w = rw
      buf.h = rh
    }
    return buf
  }

  // A seeded linear congruential generator of numbers in [0, 1), for
  // procedural textures that must come out the same on every run.
  function lcg (seed) {
    let s = seed >>> 0
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 4294967296
    }
  }

  // A seeded generator of numbers in [0, 1), mulberry32: the same seed
  // gives the same sequence on every machine.
  function mulberry32 (seed) {
    let a = seed >>> 0
    return () => {
      a = (a + 0x6D2B79F5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  // A canvas of the CPU and its 2D context, [canvas, context], s pixels
  // square when s is given.
  function cpuCanvas (s) {
    const c = document.createElement('canvas')
    if (s !== undefined) c.width = c.height = s
    return [c, c.getContext('2d', { willReadFrequently: true })]
  }

  // A gradient given its stops, [offset, colour] each.
  function colorStops (gr, stops) {
    for (const [t, col] of stops) gr.addColorStop(t, col)
    return gr
  }

  // A closed polygon through [x, y] points, filled.
  function fillPoly (c, pts) {
    c.beginPath()
    c.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1])
    c.closePath()
    c.fill()
  }

  // A disc of colour col.
  function disc (c, x, y, r, col) {
    c.fillStyle = col
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }

  // A line stroked from (x0, y0) to (x1, y1), through (cx, cy) as a
  // quadratic curve's control point when one is given.
  function stroke (c, x0, y0, x1, y1, cx, cy) {
    c.beginPath()
    c.moveTo(x0, y0)
    if (cx === undefined) c.lineTo(x1, y1)
    else c.quadraticCurveTo(cx, cy, x1, y1)
    c.stroke()
  }

  // A hash of an integer to [0, 1).
  function jit (n) {
    let h = Math.imul(n ^ (n >>> 16), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }

  // Squares batched by fill and alpha and filled one path a batch: on a
  // canvas of the CPU a call costs more than its few pixels. Past keep
  // fills the batch starts empty again.
  class Squares {
    constructor (keep) {
      this.keep = keep
      this.batch = new Map()
    }

    // A square of side s centred at (x, y), of alpha a in steps of a
    // twentieth, off its rounding.
    add (fill, a, x, y, s, off = 0.5) {
      const k = Math.min(20, Math.floor(a * 20 + off))
      if (k <= 0) return
      let bins = this.batch.get(fill)
      if (!bins) {
        bins = []
        this.batch.set(fill, bins)
      }
      ;(bins[k] || (bins[k] = [])).push(x - s / 2, y - s / 2, s)
    }

    // Every square added since the last flush, filled on g.
    flush (g) {
      for (const [fill, bins] of this.batch) {
        g.fillStyle = fill
        for (let k = 1; k < bins.length; k++) {
          const b = bins[k]
          if (!b || !b.length) continue
          g.globalAlpha = k / 20
          g.beginPath()
          for (let i = 0; i < b.length; i += 3) g.rect(b[i], b[i + 1], b[i + 2], b[i + 2])
          g.fill()
          b.length = 0
        }
      }
      if (this.batch.size > this.keep) this.batch.clear()
      g.globalAlpha = 1
    }
  }

  // Ghost-free stepped exponential fade: accumulates dt until the step
  // exceeds minStep (default 0.045), preventing 8-bit colour rounding
  // stalls while staying frame-rate invariant.
  function fadeAlpha (acc, dt, tau, minStep) {
    acc.t += dt
    const step = minStep === undefined ? 0.045 : minStep
    const a = 1 - Math.exp(-acc.t / Math.max(1e-4, tau))
    if (a < step) return 0
    acc.t = 0
    return a > 1 ? 1 : a
  }

  // Two-level CPU pyramid optical bloom: downsamples src to 1/4, 1/8,
  // and 1/16, optionally squares highlights via multiply so dark grounds
  // stay pitch clean, merges the wide 1/8+1/16 atmospheric corona into
  // the 1/4 tight halo, and composites once onto dst under 'lighter'.
  class Bloom {
    constructor (scale) {
      this.scale = scale || 4
      this.q1 = null
      this.q2 = null
      this.q3 = null
    }

    apply (dst, src, w, h, opts) {
      if (!hasDoc() || w < 8 || h < 8) return
      const o = opts || {}
      const s = this.scale
      const w1 = Math.max(4, Math.round(w / s))
      const h1 = Math.max(4, Math.round(h / s))
      const w2 = Math.max(2, Math.round(w1 / 2))
      const h2 = Math.max(2, Math.round(h1 / 2))
      const w3 = Math.max(2, Math.round(w2 / 2))
      const h3 = Math.max(2, Math.round(h2 / 2))
      this.q1 = ensureCanvas(this.q1, w1, h1, true)
      this.q2 = ensureCanvas(this.q2, w2, h2, true)
      this.q3 = ensureCanvas(this.q3, w3, h3, true)

      const g1 = this.q1.g
      const g2 = this.q2.g
      const g3 = this.q3.g
      g1.globalCompositeOperation = 'source-over'
      g1.globalAlpha = 1
      g1.imageSmoothingEnabled = true
      g1.clearRect(0, 0, w1, h1)
      g1.drawImage(src, 0, 0, w1, h1)

      if (o.threshold) {
        g1.globalCompositeOperation = 'multiply'
        g1.drawImage(this.q1.c, 0, 0)
        if (o.threshold > 1) g1.drawImage(this.q1.c, 0, 0)
        g1.globalCompositeOperation = 'source-over'
      }

      if (o.tint) {
        g1.globalCompositeOperation = 'source-atop'
        g1.globalAlpha = 0.45
        g1.fillStyle = o.tint
        g1.fillRect(0, 0, w1, h1)
        g1.globalAlpha = 1
        g1.globalCompositeOperation = 'source-over'
      }

      g2.globalCompositeOperation = 'source-over'
      g2.globalAlpha = 1
      g2.imageSmoothingEnabled = true
      g2.clearRect(0, 0, w2, h2)
      g2.drawImage(this.q1.c, 0, 0, w2, h2)

      g3.globalCompositeOperation = 'source-over'
      g3.globalAlpha = 1
      g3.imageSmoothingEnabled = true
      g3.clearRect(0, 0, w3, h3)
      g3.drawImage(this.q2.c, 0, 0, w3, h3)

      const wide = o.wide === undefined ? 0.65 : o.wide
      const tight = o.tight === undefined ? 0.55 : o.tight
      const strength = o.strength === undefined ? 0.72 : o.strength

      // Merge 1/16 wide glow into 1/8 with slight isotropic softening.
      g2.globalCompositeOperation = 'lighter'
      g2.globalAlpha = wide * 0.55
      g2.drawImage(this.q3.c, 0, 0, w2, h2)
      g2.globalAlpha = 1
      g2.globalCompositeOperation = 'source-over'

      // Merge 1/8 into 1/4 so only one full-size additive blit hits dst.
      if (tight < 1) {
        g1.globalCompositeOperation = 'destination-in'
        g1.fillStyle = `rgba(255,255,255,${tight})`
        g1.fillRect(0, 0, w1, h1)
      }
      g1.globalCompositeOperation = 'lighter'
      g1.globalAlpha = wide
      g1.drawImage(this.q2.c, 0, 0, w1, h1)
      g1.globalAlpha = 1
      g1.globalCompositeOperation = 'source-over'

      const prevOp = dst.globalCompositeOperation
      const prevA = dst.globalAlpha
      const prevSmooth = dst.imageSmoothingEnabled
      dst.globalCompositeOperation = 'lighter'
      dst.globalAlpha = strength
      dst.imageSmoothingEnabled = true
      dst.drawImage(this.q1.c, 0, 0, w, h)
      dst.globalCompositeOperation = prevOp
      dst.globalAlpha = prevA
      dst.imageSmoothingEnabled = prevSmooth
    }
  }

  // Cached half-res radial lens vignette.
  class Vignette {
    constructor (inner, outer, rgb) {
      this.inner = inner === undefined ? 0.36 : inner
      this.outer = outer === undefined ? 0.55 : outer
      this.rgb = rgb || '0, 0, 0'
      this.buf = null
    }

    draw (dst, w, h) {
      if (!hasDoc() || w < 4 || h < 4) return
      const vw = Math.max(8, Math.round(w / 2))
      const vh = Math.max(8, Math.round(h / 2))
      if (!this.buf || this.buf.w !== vw || this.buf.h !== vh) {
        this.buf = ensureCanvas(this.buf, vw, vh, true)
        const g = this.buf.g
        g.clearRect(0, 0, vw, vh)
        const cx = vw * 0.5
        const cy = vh * 0.5
        const r = Math.hypot(cx, cy)
        const gr = g.createRadialGradient(cx, cy, r * this.inner, cx, cy, r)
        gr.addColorStop(0, `rgba(${this.rgb}, 0)`)
        gr.addColorStop(0.65, `rgba(${this.rgb}, ${(this.outer * 0.35).toFixed(3)})`)
        gr.addColorStop(1, `rgba(${this.rgb}, ${this.outer.toFixed(3)})`)
        g.fillStyle = gr
        g.fillRect(0, 0, vw, vh)
      }
      dst.drawImage(this.buf.c, 0, 0, w, h)
    }
  }

  // Cached 128x128 seamless anti-banding photographic grain tile.
  const grainCache = new Map()
  function grainCanvas (alpha, warm) {
    if (!hasDoc()) return null
    const key = `${Math.round((alpha || 0.03) * 1000)}:${warm ? 1 : 0}`
    if (grainCache.has(key)) return grainCache.get(key)
    const size = 128
    const buf = makeCanvas(size, size, true)
    const img = buf.g.createImageData(size, size)
    const d = img.data
    const rnd = lcg(warm ? 133791 : 49157)
    const maxA = Math.max(1, Math.min(255, Math.round((alpha || 0.03) * 255)))
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() + rnd()) * 0.5
      const bright = n > 0.5
      const mag = Math.abs(n - 0.5) * 2
      d[i] = bright ? (warm ? 255 : 238) : 6
      d[i + 1] = bright ? (warm ? 244 : 242) : 8
      d[i + 2] = bright ? (warm ? 226 : 250) : 14
      d[i + 3] = Math.round(mag * maxA)
    }
    buf.g.putImageData(img, 0, 0)
    grainCache.set(key, buf.c)
    return buf.c
  }

  function applyGrain (dst, w, h, alpha, warm, ox, oy) {
    const tile = grainCanvas(alpha, warm)
    if (!tile) return
    const pat = dst.createPattern(tile, 'repeat')
    if (!pat) return
    dst.save()
    if (ox || oy) dst.translate(ox || 0, oy || 0)
    dst.fillStyle = pat
    dst.fillRect(-(ox || 0), -(oy || 0), w, h)
    dst.restore()
  }

  // Pre-rendered radial glow orb sprite (CPU canvas, zero alloc per frame).
  function radialGlow (size, r, g, b, coreWhite) {
    if (!hasDoc()) return null
    const buf = makeCanvas(size, size, true)
    const ctx = buf.g
    const c = size * 0.5
    const gr = ctx.createRadialGradient(c, c, 0, c, c, c)
    if (coreWhite) {
      gr.addColorStop(0, 'rgba(255, 255, 255, 1)')
      gr.addColorStop(0.18, `rgba(${Math.min(255, r + 90)}, ${Math.min(255, g + 90)}, ${Math.min(255, b + 90)}, 0.9)`)
      gr.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, 0.42)`)
      gr.addColorStop(0.75, `rgba(${r}, ${g}, ${b}, 0.1)`)
      gr.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    } else {
      gr.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`)
      gr.addColorStop(0.32, `rgba(${r}, ${g}, ${b}, 0.45)`)
      gr.addColorStop(0.68, `rgba(${r}, ${g}, ${b}, 0.11)`)
      gr.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    }
    ctx.fillStyle = gr
    ctx.fillRect(0, 0, size, size)
    return buf.c
  }

  // Pre-rendered 4-point diffraction star sprite with luminous core.
  function starSpike (size, r, g, b) {
    if (!hasDoc()) return null
    const buf = makeCanvas(size, size, true)
    const ctx = buf.g
    const c = size * 0.5
    const core = ctx.createRadialGradient(c, c, 0, c, c, c * 0.55)
    core.addColorStop(0, 'rgba(255, 255, 255, 1)')
    core.addColorStop(0.22, `rgba(${Math.min(255, r + 70)}, ${Math.min(255, g + 70)}, ${Math.min(255, b + 70)}, 0.78)`)
    core.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.18)`)
    core.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    ctx.fillStyle = core
    ctx.fillRect(0, 0, size, size)
    ctx.globalCompositeOperation = 'lighter'
    for (let k = 0; k < 2; k++) {
      ctx.save()
      ctx.translate(c, c)
      ctx.rotate(k * Math.PI * 0.5)
      const gr = ctx.createLinearGradient(-c, 0, c, 0)
      gr.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`)
      gr.addColorStop(0.36, `rgba(${r}, ${g}, ${b}, 0.25)`)
      gr.addColorStop(0.5, 'rgba(255, 255, 255, 0.92)')
      gr.addColorStop(0.64, `rgba(${r}, ${g}, ${b}, 0.25)`)
      gr.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
      ctx.fillStyle = gr
      ctx.fillRect(-c, -Math.max(0.7, size * 0.018), size, Math.max(1.4, size * 0.036))
      ctx.restore()
    }
    return buf.c
  }

  // Pre-rendered 3D shaded sphere with day/night terminator and subtle
  // atmospheric rim crescent, lit from top-left (-0.55, -0.55).
  function litOrb (size, r, g, b, rimRgb) {
    if (!hasDoc()) return null
    const buf = makeCanvas(size, size, true)
    const ctx = buf.g
    const c = size * 0.5
    const rad = c * 0.86
    ctx.save()
    ctx.beginPath()
    ctx.arc(c, c, rad, 0, Math.PI * 2)
    ctx.clip()
    // Base sphere lighting from upper-left
    const gr = ctx.createRadialGradient(c - rad * 0.36, c - rad * 0.38, rad * 0.04, c, c, rad * 1.12)
    gr.addColorStop(0, `rgb(${Math.min(255, Math.round(r * 1.25 + 60))}, ${Math.min(255, Math.round(g * 1.25 + 60))}, ${Math.min(255, Math.round(b * 1.25 + 60))})`)
    gr.addColorStop(0.38, `rgb(${r}, ${g}, ${b})`)
    gr.addColorStop(0.76, `rgb(${Math.round(r * 0.38)}, ${Math.round(g * 0.38)}, ${Math.round(b * 0.42)})`)
    gr.addColorStop(1, `rgb(${Math.round(r * 0.1)}, ${Math.round(g * 0.11)}, ${Math.round(b * 0.15)})`)
    ctx.fillStyle = gr
    ctx.fillRect(0, 0, size, size)
    // Atmospheric Fresnel crescent rim on sunlit edge
    const rr = rimRgb ? rimRgb[0] : Math.min(255, r + 90)
    const rg = rimRgb ? rimRgb[1] : Math.min(255, g + 95)
    const rb = rimRgb ? rimRgb[2] : Math.min(255, b + 115)
    const rim = ctx.createRadialGradient(c + rad * 0.14, c + rad * 0.14, rad * 0.72, c, c, rad)
    rim.addColorStop(0, `rgba(${rr}, ${rg}, ${rb}, 0)`)
    rim.addColorStop(0.84, `rgba(${rr}, ${rg}, ${rb}, 0.14)`)
    rim.addColorStop(1, `rgba(${rr}, ${rg}, ${rb}, 0.62)`)
    ctx.fillStyle = rim
    ctx.fillRect(0, 0, size, size)
    ctx.restore()
    return buf.c
  }

  const api = {
    hasDoc,
    makeCanvas,
    ensureCanvas,
    lcg,
    mulberry32,
    jit,
    Squares,
    cpuCanvas,
    colorStops,
    fillPoly,
    disc,
    stroke,
    fadeAlpha,
    Bloom,
    Vignette,
    grainCanvas,
    applyGrain,
    radialGlow,
    starSpike,
    litOrb
  }

  if (typeof module === 'object' && module.exports) module.exports = api
  else root.VizFinish = api
})(typeof window !== 'undefined' ? window : this)
