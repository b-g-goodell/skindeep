'use strict'
// Zoom mode (decision 0015): an endless pullback through six nested
// procedural paintings, each R times the scale of the one inside it:
// atom -> snowflake -> eye -> peacock -> butterfly -> galaxy -> atom.
// High-resolution procedural paintings are baked lazily once onto CPU
// canvases and composited with live animations, continuous seamless
// camera roll, optical bloom, and subtle vignette.

;(function (root) {
  const F = root.VizFinish
  const R = 4
  const TAU = Math.PI * 2
  const CLASS_HUE = [200, 120, 40, 0, 280, 320]

  function smooth (x) {
    const t = Math.max(0, Math.min(1, x))
    return t * t * (3 - 2 * t)
  }

  function bump (x, a, b) {
    return x <= a || x >= b ? 0 : Math.sin(Math.PI * (x - a) / (b - a))
  }

  function lcg (seed) {
    let s = seed >>> 0
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 4294967296
    }
  }

  const hasDoc = () => typeof document !== 'undefined' && typeof document.createElement === 'function'

  function makeBuf (w, h) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })
    return { c, g }
  }

  // Radial falloff sprite cache (CPU canvases)
  const SPRITES = new Map()
  function sprite (rgb, mid, size) {
    if (!hasDoc()) return null
    const key = `${rgb}/${mid}/${size}`
    let c = SPRITES.get(key)
    if (!c) {
      const b = makeBuf(size, size)
      const p = b.g
      const h = size / 2
      const grad = p.createRadialGradient(h, h, 0, h, h, h)
      grad.addColorStop(0, `rgba(${rgb}, 1)`)
      if (mid > 0) grad.addColorStop(mid, `rgba(${rgb}, 1)`)
      grad.addColorStop(1, `rgba(${rgb}, 0)`)
      p.fillStyle = grad
      p.fillRect(0, 0, size, size)
      c = b.c
      SPRITES.set(key, c)
    }
    return c
  }

  function backdrop (g, rgb) {
    const sp = sprite(rgb, 0.68, 256)
    if (sp) {
      g.drawImage(sp, -1.04, -1.04, 2.08, 2.08)
      return
    }
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    grad.addColorStop(0, `rgba(${rgb}, 1)`)
    grad.addColorStop(0.68, `rgba(${rgb}, 1)`)
    grad.addColorStop(1, `rgba(${rgb}, 0)`)
    g.fillStyle = grad
    g.fillRect(-1, -1, 2, 2)
  }

  function glow (g, x, y, r, rgb, a) {
    const sp = sprite(rgb, 0, 128)
    if (sp) {
      const was = g.globalAlpha
      g.globalAlpha = was * a
      g.drawImage(sp, x - r, y - r, 2 * r, 2 * r)
      g.globalAlpha = was
      return
    }
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, `rgba(${rgb}, ${a})`)
    grad.addColorStop(1, `rgba(${rgb}, 0)`)
    g.fillStyle = grad
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }

  // ---- Lazy high-res procedural paintings (cached once per process) -----
  const BAKED = {}

  function paintAtom () {
    const S = 768
    const b = makeBuf(S, S)
    const g = b.g
    g.translate(S / 2, S / 2)
    g.scale(S / 2, S / 2)
    // Quantum vacuum radial depth
    const bg = g.createRadialGradient(0, 0, 0.05, 0, 0, 1.0)
    bg.addColorStop(0, 'rgba(20, 26, 68, 1)')
    bg.addColorStop(0.55, 'rgba(7, 10, 32, 1)')
    bg.addColorStop(0.84, 'rgba(3, 5, 18, 0.96)')
    bg.addColorStop(1, 'rgba(3, 5, 18, 0)')
    g.fillStyle = bg
    g.beginPath()
    g.arc(0, 0, 1, 0, TAU)
    g.fill()

    // Soft probability-density d-orbital lobes
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 6; i++) {
      g.save()
      g.rotate(i * Math.PI / 3)
      const gr = g.createRadialGradient(0.46, 0, 0.02, 0.46, 0, 0.42)
      gr.addColorStop(0, i % 2 === 0 ? 'rgba(90, 200, 255, 0.20)' : 'rgba(170, 115, 255, 0.16)')
      gr.addColorStop(0.6, 'rgba(65, 130, 240, 0.05)')
      gr.addColorStop(1, 'rgba(0, 0, 0, 0)')
      g.fillStyle = gr
      g.beginPath()
      g.ellipse(0.44, 0, 0.36, 0.18, 0, 0, TAU)
      g.fill()
      g.restore()
    }
    // Fine quantum cloud stipple
    const rnd = lcg(1019)
    for (let k = 0; k < 420; k++) {
      const ang = rnd() * TAU
      const rad = 0.25 + 0.65 * Math.pow(rnd(), 0.7)
      const x = rad * Math.cos(ang)
      const y = rad * Math.sin(ang)
      const a = (1 - rad) * 0.25 * rnd()
      g.fillStyle = k % 3 === 0 ? `rgba(180, 235, 255, ${a.toFixed(3)})` : `rgba(140, 185, 255, ${a.toFixed(3)})`
      g.beginPath()
      g.arc(x, y, 0.004 + 0.006 * rnd(), 0, TAU)
      g.fill()
    }
    // Radiant golden-coral nucleus corona (framing the nested galaxy)
    glow(g, 0, 0, 0.36, '255, 196, 128', 0.48)
    glow(g, 0, 0, 0.28, '125, 210, 255', 0.22)
    g.globalCompositeOperation = 'source-over'
    return b.c
  }

  // One intricately faceted hexagonal ice dendrite arm along +X (radius 0..1)
  function paintSnowflakeArm () {
    const W = 420
    const H = 260
    const b = makeBuf(W, H)
    const g = b.g
    const ox = 20
    const oy = H / 2
    const sc = W - 40
    g.translate(ox, oy)
    g.scale(sc, sc)
    g.lineCap = 'round'
    g.lineJoin = 'round'

    // Helper: draw one faceted translucent crystal spear from (x0,y0) at angle ang, length len, half-width hw
    function spear (x0, y0, ang, len, hw, bright) {
      g.save()
      g.translate(x0, y0)
      g.rotate(ang)
      // Soft icy glow beneath branch
      g.strokeStyle = `rgba(115, 215, 255, ${(0.24 * bright).toFixed(3)})`
      g.lineWidth = hw * 4.2
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(len, 0)
      g.stroke()
      // Upper sunlit crystal facet
      g.fillStyle = `rgba(235, 250, 255, ${(0.92 * bright).toFixed(3)})`
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(len * 0.14, -hw)
      g.lineTo(len * 0.88, -hw * 0.65)
      g.lineTo(len, 0)
      g.closePath()
      g.fill()
      // Lower refracted sapphire-ice facet
      g.fillStyle = `rgba(148, 218, 252, ${(0.86 * bright).toFixed(3)})`
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(len, 0)
      g.lineTo(len * 0.88, hw * 0.65)
      g.lineTo(len * 0.14, hw)
      g.closePath()
      g.fill()
      // Crisp specular center ridge
      g.strokeStyle = `rgba(255, 255, 255, ${(0.85 * bright).toFixed(3)})`
      g.lineWidth = Math.max(0.0025, hw * 0.35)
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(len * 0.96, 0)
      g.stroke()
      g.restore()
    }

    // Main dendrite spine from hex collar (0.21) to tip (0.94)
    spear(0.20, 0, 0, 0.74, 0.017, 1.0)
    // Primary 60-degree dendritic side branches + secondary sub-branches
    const nodes = [
      [0.31, 0.25, 0.012, true],
      [0.43, 0.29, 0.012, true],
      [0.56, 0.24, 0.010, true],
      [0.68, 0.18, 0.009, true],
      [0.79, 0.12, 0.007, false],
      [0.87, 0.065, 0.006, false]
    ]
    for (const [at, len, hw, sub] of nodes) {
      for (const sgn of [-1, 1]) {
        const a = sgn * Math.PI / 3
        spear(at, 0, a, len, hw, 0.95)
        if (sub) {
          for (const f of [0.36, 0.64]) {
            const sx = at + Math.cos(a) * len * f
            const sy = Math.sin(a) * len * f
            const sl = len * (0.42 - 0.16 * f)
            spear(sx, sy, 0, sl, hw * 0.62, 0.82)
            spear(sx, sy, a + sgn * Math.PI / 3, sl * 0.75, hw * 0.58, 0.78)
          }
        }
      }
      // Small hexagonal ice plate node along the spine
      g.fillStyle = 'rgba(215, 245, 255, 0.55)'
      g.beginPath()
      for (let k = 0; k < 6; k++) {
        const r = 0.022 * (1.15 - at * 0.6)
        const px = at + r * Math.cos(k * Math.PI / 3)
        const py = r * Math.sin(k * Math.PI / 3)
        if (k) g.lineTo(px, py)
        else g.moveTo(px, py)
      }
      g.closePath()
      g.fill()
    }
    return { c: b.c, ox, oy, sc }
  }

  // Hyper-detailed macro emerald-amber-teal human eye painting
  function paintEye () {
    const S = 768
    const b = makeBuf(S, S)
    const g = b.g
    g.translate(S / 2, S / 2)
    g.scale(S / 2, S / 2)

    // Warm velvety skin surround softly feathering into the peacock eyespot behind it
    const skin = g.createRadialGradient(0, -0.06, 0.24, 0, 0, 1.0)
    skin.addColorStop(0, 'rgba(132, 84, 64, 1)')
    skin.addColorStop(0.46, 'rgba(84, 48, 38, 0.94)')
    skin.addColorStop(0.74, 'rgba(42, 22, 22, 0.56)')
    skin.addColorStop(1, 'rgba(18, 12, 16, 0)')
    g.fillStyle = skin
    g.beginPath()
    g.arc(0, 0, 1, 0, TAU)
    g.fill()

    // Upper eyelid fold crease
    g.strokeStyle = 'rgba(42, 18, 14, 0.45)'
    g.lineWidth = 0.022
    g.beginPath()
    g.moveTo(-0.92, -0.10)
    g.quadraticCurveTo(0, -0.96, 0.92, -0.08)
    g.stroke()

    // Clip to open eye almond
    g.save()
    g.beginPath()
    g.moveTo(-0.94, 0)
    g.quadraticCurveTo(0, -0.80, 0.94, 0)
    g.quadraticCurveTo(0, 0.80, -0.94, 0)
    g.closePath()
    g.clip()

    // Realistic ivory-porcelain sclera with subtle curved sphere shading
    const sc = g.createRadialGradient(-0.08, -0.08, 0.18, 0, 0, 0.98)
    sc.addColorStop(0, '#f7f3ea')
    sc.addColorStop(0.55, '#e8dfd4')
    sc.addColorStop(0.85, '#c7b4a6')
    sc.addColorStop(1, '#8c6960')
    g.fillStyle = sc
    g.fillRect(-1, -1, 2, 2)

    // Subtle warm pink inner caruncle shading at eye corners
    for (const cx of [-0.88, 0.88]) {
      const cr = g.createRadialGradient(cx, 0, 0.02, cx, 0, 0.26)
      cr.addColorStop(0, 'rgba(190, 96, 86, 0.65)')
      cr.addColorStop(1, 'rgba(190, 96, 86, 0)')
      g.fillStyle = cr
      g.fillRect(-1, -1, 2, 2)
    }

    // Photorealistic emerald-teal-amber iris (radius 0.455)
    const irR = 0.455
    const iris = g.createRadialGradient(0, 0, 0.21, 0, 0, irR)
    iris.addColorStop(0, '#2a4d3c')
    iris.addColorStop(0.24, '#24755d')
    iris.addColorStop(0.58, '#4e914d')
    iris.addColorStop(0.82, '#215442')
    iris.addColorStop(0.92, '#102826')
    iris.addColorStop(1, '#081214')
    g.fillStyle = iris
    g.beginPath()
    g.arc(0, 0, irR, 0, TAU)
    g.fill()

    // 320 layered radial collagen stroma fibers with subtle organic waviness
    const rnd = lcg(7331)
    g.save()
    g.beginPath()
    g.arc(0, 0, irR * 0.96, 0, TAU)
    g.clip()
    for (let k = 0; k < 320; k++) {
      const a = (k / 320) * TAU + (rnd() - 0.5) * 0.018
      const r0 = 0.215 + rnd() * 0.05
      const r1 = 0.36 + rnd() * 0.085
      const midR = (r0 + r1) * 0.5
      const bend = (rnd() - 0.5) * 0.09
      const kind = rnd()
      if (kind < 0.32) g.strokeStyle = `rgba(235, 198, 96, ${(0.18 + 0.24 * rnd()).toFixed(3)})`
      else if (kind < 0.68) g.strokeStyle = `rgba(116, 224, 178, ${(0.15 + 0.22 * rnd()).toFixed(3)})`
      else g.strokeStyle = `rgba(18, 48, 38, ${(0.25 + 0.28 * rnd()).toFixed(3)})`
      g.lineWidth = 0.003 + 0.0045 * rnd()
      g.beginPath()
      g.moveTo(r0 * Math.cos(a), r0 * Math.sin(a))
      g.quadraticCurveTo(midR * Math.cos(a + bend), midR * Math.sin(a + bend), r1 * Math.cos(a + bend * 0.4), r1 * Math.sin(a + bend * 0.4))
      g.stroke()
    }
    // Golden-ochre central heterochromia starburst & serrated collarette ring
    const het = g.createRadialGradient(0, 0, 0.22, 0, 0, 0.34)
    het.addColorStop(0, 'rgba(218, 152, 46, 0.72)')
    het.addColorStop(0.55, 'rgba(232, 184, 68, 0.28)')
    het.addColorStop(1, 'rgba(218, 152, 46, 0)')
    g.fillStyle = het
    g.beginPath()
    g.arc(0, 0, 0.35, 0, TAU)
    g.fill()
    // Subtle dark limbal ring shadow
    g.strokeStyle = 'rgba(6, 18, 20, 0.78)'
    g.lineWidth = 0.032
    g.beginPath()
    g.arc(0, 0, irR - 0.012, 0, TAU)
    g.stroke()
    g.restore()

    // Upper eyelid soft cast shadow across top of sclera and iris
    const topSh = g.createLinearGradient(0, -0.58, 0, 0.08)
    topSh.addColorStop(0, 'rgba(18, 10, 14, 0.62)')
    topSh.addColorStop(0.55, 'rgba(18, 10, 14, 0.18)')
    topSh.addColorStop(1, 'rgba(18, 10, 14, 0)')
    g.fillStyle = topSh
    g.fillRect(-1, -0.6, 2, 0.7)

    // Deep velvety pupil hosting the snowflake
    g.fillStyle = '#04060c'
    g.beginPath()
    g.arc(0, 0, 0.244, 0, TAU)
    g.fill()
    g.restore()

    // Delicate waterline rim along eyelid edge
    g.strokeStyle = 'rgba(54, 24, 20, 0.72)'
    g.lineWidth = 0.022
    g.beginPath()
    g.moveTo(-0.94, 0)
    g.quadraticCurveTo(0, -0.80, 0.94, 0)
    g.quadraticCurveTo(0, 0.80, -0.94, 0)
    g.closePath()
    g.stroke()

    return b.c
  }

  // Lavishly painted single iridescent peacock feather (quill pointing up along -Y)
  function paintFeather () {
    const W = 240
    const H = 480
    const b = makeBuf(W, H)
    const g = b.g
    const cx = W / 2
    const footY = H - 14
    const sc = H - 50
    g.translate(cx, footY)
    g.scale(sc, sc)

    const rnd = lcg(5521)
    // 240 shimmering bronze-emerald-turquoise diagonal barbules fanning from quill
    g.lineCap = 'round'
    for (let i = 0; i < 120; i++) {
      const u = i / 120
      const y = -0.08 - u * 0.86
      const w = (0.04 + 0.145 * Math.sin(Math.pow(u, 0.75) * Math.PI)) * (0.88 + 0.24 * rnd())
      const rise = 0.08 + 0.07 * (1 - u)
      for (const sgn of [-1, 1]) {
        const hue = u > 0.62 ? (158 + 32 * rnd()) : (92 + 56 * u + 16 * rnd())
        const lit = 36 + 22 * u + 8 * rnd()
        g.strokeStyle = `hsla(${hue.toFixed(0)}, 68%, ${lit.toFixed(0)}%, ${(0.34 + 0.34 * u).toFixed(3)})`
        g.lineWidth = 0.0042
        g.beginPath()
        g.moveTo(0, y)
        g.quadraticCurveTo(sgn * w * 0.55, y - rise * 0.45, sgn * w, y - rise)
        g.stroke()
      }
    }
    // Gleaming central rachis / quill shaft
    const qg = g.createLinearGradient(0, 0, 0, -0.92)
    qg.addColorStop(0, '#c8c498')
    qg.addColorStop(0.7, '#d8c272')
    qg.addColorStop(1, '#7ab872')
    g.strokeStyle = qg
    g.lineWidth = 0.009
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, -0.92)
    g.stroke()

    // Exquisite layered iridescent ocellus eyespot at tip (0, -0.84)
    const ey = -0.83
    const layers = [
      [0.145, 0.175, '#c4902c', '#7a5216'],
      [0.118, 0.144, '#38ba74', '#166642'],
      [0.088, 0.108, '#1fa6c4', '#15449e'],
      [0.056, 0.072, '#1d329c', '#070e36']
    ]
    for (const [rx, ry, c0, c1] of layers) {
      const gr = g.createRadialGradient(-rx * 0.15, ey - ry * 0.18, rx * 0.08, 0, ey, ry)
      gr.addColorStop(0, c0)
      gr.addColorStop(1, c1)
      g.fillStyle = gr
      g.beginPath()
      g.ellipse(0, ey, rx, ry, 0, 0, TAU)
      g.fill()
    }
    // Delicate metallic-gold fine fringe lines radiating across the eyespot
    g.strokeStyle = 'rgba(248, 224, 130, 0.24)'
    g.lineWidth = 0.0028
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * TAU
      g.beginPath()
      g.moveTo(0.065 * Math.cos(a), ey + 0.082 * Math.sin(a))
      g.lineTo(0.142 * Math.cos(a), ey + 0.172 * Math.sin(a))
      g.stroke()
    }
    return { c: b.c, cx, footY, sc }
  }

  // Velvety veined swallowtail butterfly painting
  function paintButterfly () {
    const S = 768
    const b = makeBuf(S, S)
    const g = b.g
    g.translate(S / 2, S / 2)
    g.scale(S / 2, S / 2)

    // Deep plum-velvet twilight backdrop
    const bg = g.createRadialGradient(0, 0, 0.1, 0, 0, 1.0)
    bg.addColorStop(0, 'rgba(42, 20, 56, 1)')
    bg.addColorStop(0.65, 'rgba(20, 11, 32, 1)')
    bg.addColorStop(1, 'rgba(14, 8, 24, 0)')
    g.fillStyle = bg
    g.beginPath()
    g.arc(0, 0, 1, 0, TAU)
    g.fill()

    const rnd = lcg(9103)
    for (const side of [-1, 1]) {
      g.save()
      g.scale(side, 1)

      // Forewing silhouette (graceful scalloped swallowtail edge)
      const forePath = () => {
        g.beginPath()
        g.moveTo(-0.04, -0.14)
        g.bezierCurveTo(-0.26, -0.82, -0.84, -0.90, -0.94, -0.54)
        g.bezierCurveTo(-0.98, -0.34, -0.86, -0.16, -0.76, -0.06)
        g.bezierCurveTo(-0.56, 0.08, -0.24, 0.07, -0.04, 0.03)
        g.closePath()
      }
      // Hindwing silhouette with elegant swallowtail curve
      const hindPath = () => {
        g.beginPath()
        g.moveTo(-0.04, 0.02)
        g.bezierCurveTo(-0.46, 0.0, -0.74, 0.24, -0.66, 0.54)
        g.bezierCurveTo(-0.58, 0.72, -0.46, 0.84, -0.34, 0.72)
        g.bezierCurveTo(-0.20, 0.80, -0.08, 0.54, -0.03, 0.16)
        g.closePath()
      }

      // Rich layered wing pigments (crimson-vermilion -> burnt-gold -> midnight velvet border)
      for (const [pathFn, isFore] of [[hindPath, false], [forePath, true]]) {
        pathFn()
        g.save()
        g.clip()
        const wg = g.createRadialGradient(-0.22, isFore ? -0.28 : 0.22, 0.06, -0.46, isFore ? -0.34 : 0.32, isFore ? 0.76 : 0.62)
        if (isFore) {
          wg.addColorStop(0, '#f29e38')
          wg.addColorStop(0.32, '#d8452c')
          wg.addColorStop(0.68, '#7a1c36')
          wg.addColorStop(0.86, '#261228')
          wg.addColorStop(1, '#120912')
        } else {
          wg.addColorStop(0, '#c84a28')
          wg.addColorStop(0.45, '#722238')
          wg.addColorStop(0.76, '#2a2254')
          wg.addColorStop(1, '#120a14')
        }
        g.fillStyle = wg
        g.fillRect(-1, -1, 1.1, 2)

        // Iridescent micro-scale shimmer speckles dusted across the wing
        for (let k = 0; k < 180; k++) {
          const sx = -0.08 - rnd() * 0.84
          const sy = isFore ? (-0.82 + rnd() * 0.88) : (0.0 + rnd() * 0.78)
          const col = k % 3 === 0 ? 'rgba(255, 224, 130, 0.24)' : k % 3 === 1 ? 'rgba(130, 215, 255, 0.22)' : 'rgba(255, 135, 165, 0.22)'
          g.fillStyle = col
          g.beginPath()
          g.arc(sx, sy, 0.005 + 0.007 * rnd(), 0, TAU)
          g.fill()
        }

        // Anatomical branching dark chitin veins from discal cell
        g.strokeStyle = 'rgba(18, 7, 10, 0.78)'
        g.lineCap = 'round'
        const veins = isFore
          ? [[-0.08, -0.10, -0.42, -0.68, -0.78, -0.74], [-0.08, -0.08, -0.52, -0.52, -0.92, -0.50], [-0.08, -0.06, -0.52, -0.32, -0.88, -0.24], [-0.08, -0.03, -0.45, -0.14, -0.78, -0.07], [-0.08, 0.0, -0.36, 0.02, -0.58, 0.03]]
          : [[-0.06, 0.06, -0.34, 0.16, -0.64, 0.28], [-0.06, 0.09, -0.34, 0.34, -0.62, 0.56], [-0.06, 0.12, -0.26, 0.46, -0.42, 0.74], [-0.05, 0.14, -0.16, 0.48, -0.24, 0.70]]
        for (const [x0, y0, cx1, cy1, x2, y2] of veins) {
          g.lineWidth = 0.011
          g.beginPath()
          g.moveTo(x0, y0)
          g.quadraticCurveTo(cx1, cy1, x2, y2)
          g.stroke()
        }
        g.restore()

        // Crisp dark velvet border stroke
        pathFn()
        g.strokeStyle = 'rgba(16, 7, 10, 0.92)'
        g.lineWidth = 0.022
        g.stroke()
      }

      // Pearlescent-ivory marginal wing spots
      for (const [mx, my, mr] of [[-0.86, -0.58, 0.024], [-0.88, -0.43, 0.022], [-0.82, -0.28, 0.020], [-0.74, -0.15, 0.017], [-0.56, 0.46, 0.022], [-0.46, 0.62, 0.020]]) {
        g.fillStyle = 'rgba(252, 240, 214, 0.86)'
        g.beginPath()
        g.arc(mx, my, mr, 0, TAU)
        g.fill()
      }
      g.restore()
    }

    // Right forewing's painted eyespot twin (matching the peacock's ocellus)
    for (const [r, c0, c1] of [[0.24, '#362216', '#160d0a'], [0.20, '#d89b38', '#86581a'], [0.15, '#34a872', '#17543c'], [0.095, '#2c6ce0', '#132a78'], [0.052, '#101846', '#050816']]) {
      const eg = g.createRadialGradient(0.42, -0.33, r * 0.1, 0.45, -0.3, r)
      eg.addColorStop(0, c0)
      eg.addColorStop(1, c1)
      g.fillStyle = eg
      g.beginPath()
      g.arc(0.45, -0.3, r, 0, TAU)
      g.fill()
    }
    // Delicate specular crescent on right eyespot
    g.fillStyle = 'rgba(255, 250, 232, 0.65)'
    g.beginPath()
    g.arc(0.41, -0.34, 0.022, 0, TAU)
    g.fill()

    // Velvety segmented thorax & head
    const tb = g.createLinearGradient(-0.05, 0, 0.05, 0)
    tb.addColorStop(0, '#120a0c')
    tb.addColorStop(0.42, '#4a3228')
    tb.addColorStop(1, '#120a0c')
    g.fillStyle = tb
    g.beginPath()
    g.ellipse(0, 0.04, 0.048, 0.40, 0, 0, TAU)
    g.fill()
    g.beginPath()
    g.arc(0, -0.36, 0.042, 0, TAU)
    g.fill()

    return b.c
  }

  // Hubble Deep-Field grand-design spiral galaxy painting
  function paintGalaxy () {
    const S = 768
    const b = makeBuf(S, S)
    const g = b.g
    g.translate(S / 2, S / 2)
    g.scale(S / 2, S / 2)

    // Deep cosmic velvet backdrop
    const bg = g.createRadialGradient(0, 0, 0.05, 0, 0, 1.0)
    bg.addColorStop(0, 'rgba(10, 12, 30, 1)')
    bg.addColorStop(0.65, 'rgba(3, 4, 14, 1)')
    bg.addColorStop(1, 'rgba(2, 2, 8, 0)')
    g.fillStyle = bg
    g.beginPath()
    g.arc(0, 0, 1, 0, TAU)
    g.fill()

    const rnd = lcg(42071)
    // Soft luminous spiral arm gas clouds
    g.globalCompositeOperation = 'lighter'
    for (let arm = 0; arm < 2; arm++) {
      for (let k = 0; k < 95; k++) {
        const u = k / 95
        const r = 0.07 + 0.84 * u
        const th = arm * Math.PI + Math.log(r + 0.04) / 0.34
        const x = r * Math.cos(th)
        const y = r * Math.sin(th) * 0.88
        const rad = 0.09 + 0.14 * (1 - u * 0.5)
        const col = u < 0.25 ? '255, 212, 152' : (k % 5 === 0 ? '255, 120, 185' : '96, 150, 255')
        glow(g, x, y, rad, col, 0.068 * (1 - u * 0.45))
      }
    }
    // Star-forming rose-magenta H-II nebula framing the butterfly anchor [0.42, 0.22]
    glow(g, 0.42, 0.22, 0.34, '255, 110, 175', 0.36)
    glow(g, 0.38, 0.25, 0.18, '140, 185, 255', 0.24)
    g.globalCompositeOperation = 'source-over'

    // Dark absorbing interstellar dust lanes sculpting inner spiral contrast
    for (let arm = 0; arm < 2; arm++) {
      for (let k = 0; k < 55; k++) {
        const u = k / 55
        const r = 0.08 + 0.72 * u
        const th = arm * Math.PI + Math.log(r + 0.04) / 0.34 - 0.16
        const x = r * Math.cos(th) + (rnd() - 0.5) * 0.04
        const y = r * Math.sin(th) * 0.88 + (rnd() - 0.5) * 0.04
        const rad = 0.055 + 0.05 * rnd()
        const dg = g.createRadialGradient(x, y, 0, x, y, rad)
        dg.addColorStop(0, 'rgba(6, 4, 14, 0.46)')
        dg.addColorStop(1, 'rgba(6, 4, 14, 0)')
        g.fillStyle = dg
        g.beginPath()
        g.arc(x, y, rad, 0, TAU)
        g.fill()
      }
    }

    // Warm golden galactic core bulge
    g.globalCompositeOperation = 'lighter'
    glow(g, 0, 0, 0.46, '255, 214, 154', 0.52)
    glow(g, 0, 0, 0.22, '255, 246, 224', 0.68)

    // 1400 rich multi-temperature stars distributed along both logarithmic arms
    const palettes = ['255, 232, 184', '166, 206, 255', '255, 166, 205', '238, 246, 255']
    for (let k = 0; k < 1400; k++) {
      const arm = k % 2
      const r = 0.04 + 0.90 * Math.pow(rnd(), 0.78)
      const spread = (0.35 + 0.85 * (1 - r * 0.35)) * (rnd() - 0.5)
      const th = arm * Math.PI + Math.log(r + 0.04) / 0.34 + spread
      const x = r * Math.cos(th)
      const y = r * Math.sin(th) * 0.88
      const col = r < 0.22 ? palettes[0] : palettes[Math.floor(rnd() * palettes.length)]
      const mag = Math.pow(rnd(), 2.8)
      const sr = 0.0025 + 0.011 * mag
      if (mag > 0.72) {
        glow(g, x, y, sr * 3.8, col, 0.68)
        // Subtle 4-point diffraction spikes on bright OB stars
        g.strokeStyle = `rgba(${col}, 0.55)`
        g.lineWidth = 0.0022
        const sp = sr * 4.5
        g.beginPath()
        g.moveTo(x - sp, y)
        g.lineTo(x + sp, y)
        g.moveTo(x, y - sp)
        g.lineTo(x, y + sp)
        g.stroke()
      } else {
        g.fillStyle = `rgba(${col}, ${(0.35 + 0.62 * mag).toFixed(3)})`
        g.beginPath()
        g.arc(x, y, sr, 0, TAU)
        g.fill()
      }
    }
    g.globalCompositeOperation = 'source-over'
    return b.c
  }

  function getBaked (name, fn) {
    if (!hasDoc()) return null
    if (!BAKED[name]) BAKED[name] = fn()
    return BAKED[name]
  }

  // ---- The 6 nested scenes ----------------------------------------------
  const SCENES = [
    {
      name: 'atom',
      anchor: [0, 0],
      under (g) {
        const img = getBaked('atom', paintAtom)
        if (img) g.drawImage(img, -1, -1, 2, 2)
        else backdrop(g, '4, 6, 22')
      },
      over (g, s) {
        g.save()
        g.globalCompositeOperation = 'lighter'
        for (let i = 0; i < 3; i++) {
          g.save()
          g.rotate(i * Math.PI / 3 + s.t * 0.08 * (i % 2 ? 1 : -1))
          // Luminous double-pass elliptical orbital track
          g.strokeStyle = `rgba(96, 198, 255, ${(0.18 + 0.25 * s.u).toFixed(3)})`
          g.lineWidth = 0.026
          g.beginPath()
          g.ellipse(0, 0, 0.84, 0.27, 0, 0, TAU * (0.15 + 0.85 * s.u))
          g.stroke()
          g.strokeStyle = `rgba(210, 245, 255, ${(0.35 + 0.5 * s.u).toFixed(3)})`
          g.lineWidth = 0.008
          g.stroke()

          const a = s.t * (1.35 + 0.28 * i) + i * 2.1
          // Glowing comet tail trailing behind each orbiting electron
          for (let k = 1; k <= 10; k++) {
            const ta = a - k * 0.085
            const tx = 0.84 * Math.cos(ta)
            const ty = 0.27 * Math.sin(ta)
            const fa = (1 - k / 11) * 0.48
            g.fillStyle = `rgba(145, 232, 255, ${fa.toFixed(3)})`
            g.beginPath()
            g.arc(tx, ty, 0.026 * (1 - k / 12), 0, TAU)
            g.fill()
          }
          const x = 0.84 * Math.cos(a)
          const y = 0.27 * Math.sin(a)
          glow(g, x, y, 0.11 + 0.09 * s.p, '145, 232, 255', 0.65 + 0.35 * s.p)
          g.fillStyle = s.p > 0 ? `hsla(${s.hue}, 100%, 78%, 1)` : '#f0fbff'
          g.beginPath()
          g.arc(x, y, 0.032, 0, TAU)
          g.fill()
          if (s.p > 0) {
            g.strokeStyle = `hsla(${s.hue}, 100%, 76%, ${s.p})`
            g.lineWidth = 0.012
            g.beginPath()
            const len = 0.62 * (1 - s.p)
            for (let k = 0; k <= 30; k++) {
              const d = k / 30 * len
              const px = x + d * Math.cos(a)
              const py = y + d * Math.sin(a) + 0.026 * Math.sin(k * 1.3 - s.t * 20)
              if (k) g.lineTo(px, py)
              else g.moveTo(px, py)
            }
            g.stroke()
          }
          g.restore()
        }
        g.restore()
      }
    },
    {
      name: 'snowflake',
      anchor: [0, 0],
      under (g, s) {
        backdrop(g, '8, 24, 62')
        glow(g, 0, 0, 0.72, '58, 148, 235', 0.22)
        const grow = 0.42 + 0.58 * smooth(s.u)
        const arm = getBaked('snowArm', paintSnowflakeArm)
        if (arm) {
          const sx = arm.c.width / arm.sc
          const sy = arm.c.height / arm.sc
          const ox = -arm.ox / arm.sc
          const oy = -arm.oy / arm.sc
          for (let i = 0; i < 6; i++) {
            g.save()
            g.rotate(i * Math.PI / 3)
            g.scale(grow, grow)
            g.drawImage(arm.c, ox, oy, sx, sy)
            g.restore()
          }
        }
        // Central faceted hexagonal stellar collar framing the atom
        g.strokeStyle = 'rgba(220, 246, 255, 0.92)'
        g.lineWidth = 0.018
        g.beginPath()
        for (let i = 0; i <= 6; i++) {
          const a = i * Math.PI / 3
          if (i) g.lineTo(0.21 * Math.cos(a), 0.21 * Math.sin(a))
          else g.moveTo(0.21, 0)
        }
        g.stroke()
        // Sparkling prismatic crystal tip glints
        const shimmer = 0.28 + 0.72 * Math.max(s.p, 0.35 + 0.35 * Math.sin(s.t * 2.4))
        g.save()
        g.globalCompositeOperation = 'lighter'
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3
          const r = 0.94 * grow
          const gx = r * Math.cos(a)
          const gy = r * Math.sin(a)
          const tw = shimmer * (0.65 + 0.35 * Math.sin(s.t * 3.1 + i * 1.1))
          glow(g, gx, gy, 0.08 * tw, s.p > 0.1 ? '185, 242, 255' : '205, 240, 255', 0.65 * tw)
          g.strokeStyle = s.p > 0.1 ? `hsla(${s.hue}, 100%, 82%, ${tw.toFixed(3)})` : `rgba(240, 252, 255, ${(tw * 0.85).toFixed(3)})`
          g.lineWidth = 0.008
          const sp = 0.065 * tw
          g.beginPath()
          g.moveTo(gx - sp, gy)
          g.lineTo(gx + sp, gy)
          g.moveTo(gx, gy - sp)
          g.lineTo(gx, gy + sp)
          g.stroke()
        }
        g.restore()
      }
    },
    {
      name: 'eye',
      anchor: [0, 0],
      under (g, s) {
        const img = getBaked('eye', paintEye)
        if (img) {
          g.drawImage(img, -1, -1, 2, 2)
          // Subtle chroma shimmer on event pulse
          if (s.p > 0.02) {
            g.save()
            g.globalCompositeOperation = 'lighter'
            g.strokeStyle = `hsla(${s.hue}, 95%, 65%, ${(0.32 * s.p).toFixed(3)})`
            g.lineWidth = 0.045
            g.beginPath()
            g.arc(0, 0, 0.34, 0, TAU)
            g.stroke()
            g.restore()
          }
        } else {
          backdrop(g, '40, 22, 18')
        }
      },
      over (g, s) {
        // Soft luminous corneal window catchlights hovering above iris edge
        g.save()
        const cg = g.createRadialGradient(-0.19, -0.19, 0.005, -0.19, -0.19, 0.075)
        cg.addColorStop(0, 'rgba(255, 253, 248, 0.72)')
        cg.addColorStop(0.55, 'rgba(240, 250, 255, 0.28)')
        cg.addColorStop(1, 'rgba(240, 250, 255, 0)')
        g.fillStyle = cg
        g.beginPath()
        g.ellipse(-0.19, -0.19, 0.072, 0.048, -0.45, 0, TAU)
        g.fill()
        g.fillStyle = 'rgba(235, 248, 255, 0.34)'
        g.beginPath()
        g.arc(0.18, 0.16, 0.018, 0, TAU)
        g.fill()
        g.restore()

        // Shaded blinking eyelids & graceful swept lashes
        const shut = Math.max(bump(s.u, 0.55, 0.85), bump(1 - s.p, 0, 0.5))
        if (shut > 0.01) {
          g.save()
          g.beginPath()
          g.rect(-1, -1, 2, 2)
          this.lids(g, 1 - shut)
          g.clip('evenodd')
          g.beginPath()
          this.lids(g, 1)
          const lidGrad = g.createLinearGradient(0, -0.65, 0, 0.65)
          lidGrad.addColorStop(0, '#96634d')
          lidGrad.addColorStop(0.5, '#724535')
          lidGrad.addColorStop(1, '#4c2a21')
          g.fillStyle = lidGrad
          g.fill()
          g.restore()
        }
        g.strokeStyle = 'rgba(30, 12, 10, 0.88)'
        g.lineWidth = 0.022
        g.beginPath()
        this.lids(g, 1 - shut)
        g.stroke()
        // Fine gracefully winged upper lashes curving smoothly along the upper lid
        const h = 0.62 * Math.max(0.04, 1 - shut)
        g.strokeStyle = 'rgba(20, 8, 8, 0.62)'
        g.lineWidth = 0.0065
        g.lineCap = 'round'
        for (let i = -8; i <= 8; i++) {
          const t = (i + 8) / 16
          const u = 0.12 + 0.76 * t
          const x = (1 - u) * (1 - u) * (-0.94) + u * u * 0.94
          const y = 2 * (1 - u) * u * (-1.3 * h)
          const sweep = (t - 0.42) * 1.45
          const len = 0.045 + 0.055 * Math.sin(t * Math.PI)
          g.beginPath()
          g.moveTo(x, y)
          g.quadraticCurveTo(x + sweep * len * 0.65, y - len * 0.45, x + sweep * len * 1.25, y - len * 0.92)
          g.stroke()
        }
      },
      lids (g, open) {
        const h = 0.62 * Math.max(0.02, open)
        g.moveTo(-0.94, 0)
        g.quadraticCurveTo(0, -1.3 * h, 0.94, 0)
        g.quadraticCurveTo(0, 1.3 * h, -0.94, 0)
        g.closePath()
      }
    },
    {
      name: 'peacock',
      anchor: [0, -0.05],
      under (g, s) {
        backdrop(g, '5, 28, 26')
        glow(g, 0, -0.05, 0.82, '28, 128, 110', 0.24)
        const spread = 0.14 + 0.86 * smooth(s.u)
        const f = getBaked('feather', paintFeather)
        const n = 21
        for (let k = 0; k < n; k++) {
          const mid = (n - 1) / 2
          const a = (k - mid) / mid * 1.32 * spread
          const len = 1.06 - 0.11 * Math.abs(a)
          g.save()
          g.translate(0, 0.92)
          g.rotate(a)
          if (f) {
            // Outer ring plume (leave center quill framing the eye anchor!)
            const scale = k === mid ? len * 0.98 : len
            const w = f.c.width / f.sc * scale
            const h = f.c.height / f.sc * scale
            const ox = -f.cx / f.sc * scale
            const oy = -f.footY / f.sc * scale
            g.drawImage(f.c, ox, oy, w, h)
            if (k % 2 === 0 && k !== mid) {
              const sc2 = len * 0.62
              g.drawImage(f.c, -f.cx / f.sc * sc2, -f.footY / f.sc * sc2, f.c.width / f.sc * sc2, f.c.height / f.sc * sc2)
            }
          }
          g.restore()
        }
        // Subtle iridescent sheen ripple across the fanned plumes
        if (s.p > 0.02) {
          g.save()
          g.globalCompositeOperation = 'lighter'
          glow(g, 0, -0.05, 0.72, '80, 220, 200', 0.22 * s.p)
          g.restore()
        }
      }
    },
    {
      name: 'butterfly',
      anchor: [-0.45, -0.3],
      under (g, s) {
        const img = getBaked('butterfly', paintButterfly)
        if (img) {
          g.drawImage(img, -1, -1, 2, 2)
          // Subtle living iridescent wing shimmer on reveal / events
          const shine = Math.max(bump(s.u, 0.35, 1), s.p)
          if (shine > 0.01) {
            g.save()
            g.globalCompositeOperation = 'lighter'
            glow(g, -0.45, -0.30, 0.42, '255, 196, 112', 0.22 * shine)
            glow(g, 0.45, -0.30, 0.42, '120, 210, 255', 0.22 * shine)
            g.restore()
          }
        } else {
          backdrop(g, '24, 14, 34')
        }
        // Gently waving club-tipped antennae
        const wave = 0.055 * Math.sin(s.t * 2.8)
        g.strokeStyle = '#180c0a'
        g.lineWidth = 0.013
        g.lineCap = 'round'
        g.beginPath()
        g.moveTo(-0.012, -0.36)
        g.quadraticCurveTo(-0.11, -0.60, -0.22 + wave, -0.76)
        g.moveTo(0.012, -0.36)
        g.quadraticCurveTo(0.11, -0.60, 0.22 - wave, -0.76)
        g.stroke()
        g.fillStyle = '#241410'
        g.beginPath()
        g.arc(-0.22 + wave, -0.76, 0.018, 0, TAU)
        g.arc(0.22 - wave, -0.76, 0.018, 0, TAU)
        g.fill()
      }
    },
    {
      name: 'galaxy',
      anchor: [0.42, 0.22],
      under (g, s) {
        const img = getBaked('galaxy', paintGalaxy)
        if (img) {
          g.save()
          g.rotate(s.t * 0.03)
          g.drawImage(img, -1, -1, 2, 2)
          g.restore()
        } else {
          backdrop(g, '1, 1, 6')
        }
        // Radiant supernova flare on reveal and events
        const nova = Math.max(bump(s.u, 0.45, 1), s.p)
        if (nova > 0.01) {
          g.save()
          g.globalCompositeOperation = 'lighter'
          const [x, y] = [-0.36, -0.28]
          glow(g, x, y, 0.34 * nova, s.p > 0 ? '255, 248, 232' : '255, 224, 172', 0.9 * nova)
          g.strokeStyle = `rgba(255, 252, 240, ${(0.9 * nova).toFixed(3)})`
          g.lineWidth = 0.008
          const sp = 0.34 * nova
          g.beginPath()
          g.moveTo(x - sp, y)
          g.lineTo(x + sp, y)
          g.moveTo(x, y - sp)
          g.lineTo(x, y + sp)
          g.stroke()
          g.restore()
        }
      }
    }
  ]
  const K = SCENES.length

  function create (canvas) {
    const useCpu = !!(F && F.hasDoc())
    const out = canvas.getContext('2d', useCpu ? { alpha: false } : undefined)
    const layer = document.createElement('canvas')
    const g = layer.getContext('2d', { willReadFrequently: true })
    const bloom = useCpu ? new F.Bloom(4) : null
    const vig = useCpu ? new F.Vignette(0.42, 0.48, '0, 0, 4') : null
    const mark = {}
    let z = 0
    let surge = 0
    let pulse = 0
    let hue = 200
    let marks = []
    let view = null
    let clicks = 0

    return {
      draw (synth, dt = 1 / 60) {
        const w = canvas.width
        const h = canvas.height
        if (w < 4 || h < 4) return
        if (layer.width !== w || layer.height !== h) {
          layer.width = w
          layer.height = h
        }
        const L = synth.level
        const t = synth.t
        const n = Math.floor(z)
        const f = z - n
        for (const e of synth.since(mark)) {
          if (e.kind === 3) surge = 1
          hue = e.kind === 2 ? CLASS_HUE[e.cls] ?? 200 : e.kind === 3 ? 50 : e.kind === 5 ? 300 : 180
          pulse = 1
          marks.push({ level: n, x: (Math.random() - 0.5) * 0.72, y: (Math.random() - 0.5) * 0.72, hue, t })
        }
        marks = marks.filter(m => t - m.t < 6)
        const was = surge
        surge *= Math.exp(-dt / 2)
        pulse = Math.max(0, pulse - dt / 1.2)
        z += (dt * (0.05 + 0.12 * Math.min(1, L.bass) + 0.1 * L.busy) + 0.35 * 2 * (was - surge)) * (1 - 0.92 * L.idle)
        z %= K

        g.setTransform(1, 0, 0, 1, 0, 0)
        g.fillStyle = '#03050c'
        g.fillRect(0, 0, w, h)

        const base = 0.5 * Math.min(w, h) * 0.96
        const anchor = k => SCENES[((k % K) + K) % K].anchor
        const e = smooth(f)
        const S1 = base * Math.pow(R, 1 - f)
        const c = anchor(n + 1)
        const at = { [n + 1]: [S1, -S1 * c[0] * (1 - e), -S1 * c[1] * (1 - e)] }
        at[n + 2] = [S1 * R, at[n + 1][1] - S1 * R * anchor(n + 2)[0], at[n + 1][2] - S1 * R * anchor(n + 2)[1]]
        at[n] = [S1 / R, at[n + 1][1] + S1 * c[0], at[n + 1][2] + S1 * c[1]]
        const a0 = anchor(n)
        at[n - 1] = [S1 / R / R, at[n][1] + at[n][0] * a0[0], at[n][2] + at[n][0] * a0[1]]

        // Continuous seamless hypnotic camera roll (exactly 1 turn per full K-scene cycle)
        const rot = z * TAU / K
        const co = Math.cos(rot)
        const si = Math.sin(rot)
        const cx = w * 0.5
        const cy = h * 0.5
        view = { level: n, S: at[n][0], ox: at[n][1], oy: at[n][2], cx, cy, rot, t }

        const alpha = { [n - 1]: 1 - smooth(f / 0.6), [n]: 1, [n + 1]: 1, [n + 2]: smooth((f - 0.32) / 0.68) }
        const role = k => k - n
        const levels = [n + 2, n + 1, n, n - 1].filter(k => alpha[k] > 0.01 && at[k][0] > 2)
        const state = k => ({ t, u: role(k) <= 0 ? 1 : role(k) === 1 ? f : 0, p: role(k) === 0 ? pulse : 0, hue, px: at[k][0] })
        const put = k => {
          const [S, lx, ly] = at[k]
          // Rotate local camera offset around pane centre
          const rx = cx + lx * co - ly * si
          const ry = cy + lx * si + ly * co
          g.setTransform(S * co, S * si, -S * si, S * co, rx, ry)
          g.globalAlpha = alpha[k]
        }

        for (const k of levels) {
          put(k)
          SCENES[((k % K) + K) % K].under(g, state(k))
        }
        for (const k of levels.slice().reverse()) {
          const sc = SCENES[((k % K) + K) % K]
          put(k)
          if (sc.over) sc.over(g, state(k))
          for (const m of marks) {
            if (((m.level - k) % K + K) % K !== 0) continue
            const age = (t - m.t) / 6
            const a = (1 - age) * (1 - age)
            g.strokeStyle = m.white ? `rgba(255, 255, 255, ${a.toFixed(3)})` : `hsla(${m.hue}, 96%, 68%, ${a.toFixed(3)})`
            g.lineWidth = 0.014
            g.beginPath()
            g.arc(m.x, m.y, 0.04 + 0.32 * age, 0, TAU)
            g.stroke()
          }
        }
        g.globalAlpha = 1
        g.setTransform(1, 0, 0, 1, 0, 0)
        if (useCpu) {
          bloom.apply(g, layer, w, h, { threshold: 2, strength: 0.44, tight: 0.45, wide: 0.62 })
          vig.draw(g, w, h)
        }
        out.drawImage(layer, 0, 0)
      },

      pointer (kind, x, y) {
        if (kind !== 'down' || !view) return
        const { level, S, ox, oy, cx, cy, rot, t } = view
        const dx = x - cx
        const dy = y - cy
        const co = Math.cos(-rot)
        const si = Math.sin(-rot)
        const lx = dx * co - dy * si
        const ly = dx * si + dy * co
        marks.push({ level, x: (lx - ox) / S, y: (ly - oy) / S, hue: 0, white: true, t })
        pulse = 1
        clicks++
      },

      probe () {
        return { clicks, rings: marks.length }
      }
    }
  }

  if (typeof module === 'object' && module.exports) module.exports = { SCENES, R }
  else (root.VizCanvas = root.VizCanvas || {}).zoom = create
})(this)
