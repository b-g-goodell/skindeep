'use strict'
// Gravity mode (decision 0015): bodies under Newtonian attraction, G = 1,
// softened at short range, stepped by leapfrog in the frame of their
// centre of mass, so the view never drifts. Bodies that touch merge,
// keeping mass and momentum. Dust is massless and only falls. Includes
// cached multi-temperature deep-space starfield, 64px lit planet sprites,
// dual ion/dust comet tails, breathing diffraction-spiked stars, 24-step
// orbital preview on drag, gravitational waves (waves.js), and optical bloom.

;(function (root) {
  const F = root.VizFinish
  const CLASS_HUE = [200, 120, 40, 0, 280, 320]
  const SOFT = 9
  const H = 0.25
  const MAX_BODIES = 28
  const MAX_DUST = 360
  const VIEW = 240
  const W = typeof module === 'object' && module.exports ? require('./waves') : root.VizWaves
  const C = 11.5
  const PAIR_M = 64
  const PAIR_SEP = 22
  const PAIR_R = 170

  function step (bodies, h) {
    accel(bodies)
    for (const b of bodies) {
      b.vx += b.ax * h / 2
      b.vy += b.ay * h / 2
      b.x += b.vx * h
      b.y += b.vy * h
    }
    accel(bodies)
    for (const b of bodies) {
      b.vx += b.ax * h / 2
      b.vy += b.ay * h / 2
    }
    const merged = []
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]
        const b = bodies[j]
        const dx = a.x - b.x
        const dy = a.y - b.y
        if (dx * dx + dy * dy > (a.r + b.r) * (a.r + b.r)) continue
        const m = a.m + b.m
        const big = a.m >= b.m ? a : b
        a.x = (a.x * a.m + b.x * b.m) / m
        a.y = (a.y * a.m + b.y * b.m) / m
        a.vx = (a.vx * a.m + b.vx * b.m) / m
        a.vy = (a.vy * a.m + b.vy * b.m) / m
        a.hue = big.hue
        a.star = a.star || b.star
        a.m = m
        a.r = radius(m, a.star)
        bodies.splice(j, 1)
        merged.push({ x: a.x, y: a.y, m: Math.min(a.m, b.m) })
        j--
      }
    }
    return merged
  }

  function accel (bodies) {
    for (const a of bodies) {
      a.ax = 0
      a.ay = 0
    }
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d2 = dx * dx + dy * dy + SOFT
        const f = 1 / (d2 * Math.sqrt(d2))
        a.ax += dx * f * b.m
        a.ay += dy * f * b.m
        b.ax -= dx * f * a.m
        b.ay -= dy * f * a.m
      }
    }
  }

  function radius (m, star) {
    return star ? 4 + 1.1 * Math.cbrt(m) : 1.2 + 1.3 * Math.cbrt(m)
  }

  function centre (bodies) {
    let m = 0
    let px = 0
    let py = 0
    let x = 0
    let y = 0
    for (const b of bodies) {
      m += b.m
      px += b.m * b.vx
      py += b.m * b.vy
      x += b.m * b.x
      y += b.m * b.y
    }
    if (!m) return [0, 0, 0]
    for (const b of bodies) {
      b.vx -= px / m
      b.vy -= py / m
      b.x -= x / m
      b.y -= y / m
    }
    return [-x / m, -y / m, 0]
  }

  // Paint a cached deep-space starfield & soft diagonal Milky Way nebula band.
  function paintStars (c, w, h) {
    c.width = w
    c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })
    g.clearRect(0, 0, w, h)
    let s = 42197
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
    // Soft diagonal galactic band
    g.save()
    g.translate(w * 0.5, h * 0.5)
    g.rotate(-0.42)
    const band = g.createLinearGradient(0, -h * 0.34, 0, h * 0.34)
    band.addColorStop(0, 'rgba(30, 48, 86, 0)')
    band.addColorStop(0.35, 'rgba(42, 62, 108, 0.055)')
    band.addColorStop(0.5, 'rgba(72, 82, 128, 0.08)')
    band.addColorStop(0.65, 'rgba(42, 62, 108, 0.05)')
    band.addColorStop(1, 'rgba(30, 48, 86, 0)')
    g.fillStyle = band
    g.fillRect(-w, -h * 0.36, w * 2, h * 0.72)
    g.restore()

    // Realistic spectral O-B-A-F-G-K-M star colours
    const specs = [
      [165, 202, 255], [202, 224, 255], [244, 248, 255],
      [255, 246, 224], [255, 222, 176], [255, 188, 138]
    ]
    const n = Math.min(340, Math.max(90, Math.round(w * h / 2200)))
    for (let k = 0; k < n; k++) {
      // Cluster 40% loosely near the diagonal galactic plane
      let x, y
      if (k < n * 0.4) {
        const u = (rnd() - 0.5) * 1.15
        const v = (rnd() + rnd() + rnd() - 1.5) * 0.22
        const co = Math.cos(-0.42)
        const si = Math.sin(-0.42)
        x = w * (0.5 + u * co - v * si)
        y = h * (0.5 + u * si + v * co)
      } else {
        x = rnd() * w
        y = rnd() * h
      }
      if (x < 0 || x >= w || y < 0 || y >= h) continue
      const mag = Math.pow(rnd(), 2.6)
      const rgb = specs[Math.floor(rnd() * specs.length)]
      const a = 0.16 + 0.58 * mag
      const r = 0.55 + 1.15 * mag
      g.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
      if (mag > 0.72) {
        const gr = g.createRadialGradient(x, y, 0, x, y, r * 4.2)
        gr.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(a * 0.45).toFixed(3)})`)
        gr.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`)
        g.fillStyle = gr
        g.fillRect(x - r * 4.2, y - r * 4.2, r * 8.4, r * 8.4)
      }
    }
  }

  function create (canvas, env) {
    const useCpu = !!(F && F.hasDoc())
    const out = canvas.getContext('2d', useCpu ? { alpha: false } : undefined)
    const layer = document.createElement('canvas')
    const g = layer.getContext('2d', { willReadFrequently: true })
    const trails = document.createElement('canvas')
    const tg = trails.getContext('2d', { willReadFrequently: true })
    const stars = document.createElement('canvas')
    const bloom = useCpu ? new F.Bloom(4) : null
    const mark = {}
    let bodies = []
    let dust = []
    let flares = []
    let clock = 0
    let cw = 0
    let ch = 0
    let view = null
    let aim = null
    let thrown = 0
    let made = 0
    let owed = 0
    const field = new W.Field(C)
    const watch = new W.Watch(field, false)
    const grid = document.createElement('canvas')
    const gg = grid.getContext('2d', { willReadFrequently: true })
    let img = null
    let hs = null
    let vig = new Float32Array(0)
    let vs = null
    const hv = [0, 0]
    const sgrid = document.createElement('canvas')
    const sg = sgrid.getContext('2d', { willReadFrequently: true })
    let simg = null
    let sbuf = null

    function grain (x, y, vx, vy, hue) {
      const z = 1 + ((Math.imul(++made, 2654435761) >>> 16) & 255) / 255
      return { x, y, vx, vy, hue, z }
    }

    function body (x, y, vx, vy, m, hue, star) {
      const b = { x, y, vx, vy, m, hue, star: !!star, r: radius(m, star), ax: 0, ay: 0 }
      bodies.push(b)
      return b
    }

    function sun () {
      return bodies.reduce((s, b) => !s || b.m > s.m ? b : s, null)
    }

    function planet (hue, m) {
      const s = sun()
      const r = 50 + Math.random() * 160
      const a = Math.random() * Math.PI * 2
      const v = Math.sqrt(s.m / r) * (0.85 + Math.random() * 0.3) * (Math.random() < 0.15 ? -1 : 1)
      body(s.x + r * Math.cos(a), s.y + r * Math.sin(a), s.vx - v * Math.sin(a), s.vy + v * Math.cos(a), m, hue)
    }

    function seed () {
      bodies = []
      dust = []
      field.reset()
      body(0, 0, 0, 0, 900, 48, true)
      body(60, 0, 0, Math.sqrt(900 / 60), 2 + Math.random() * 3, 200)
      const a = Math.random() * Math.PI * 2
      const V = Math.sqrt((900 + 2 * PAIR_M) / PAIR_R)
      const v = Math.sqrt(2 * PAIR_M * PAIR_SEP * PAIR_SEP / (PAIR_SEP * PAIR_SEP + SOFT) ** 1.5) / 2
      const [c, si] = [Math.cos(a), Math.sin(a)]
      for (const [k, hue] of [[1, 15], [-1, 30]]) {
        body(PAIR_R * c + k * PAIR_SEP / 2 * c, PAIR_R * si + k * PAIR_SEP / 2 * si, -(V + k * v) * si, (V + k * v) * c, PAIR_M, hue, true)
      }
      for (let k = 0; k < 160; k++) {
        const r = 90 + Math.random() * 35
        const a = Math.random() * Math.PI * 2
        const v = Math.sqrt(900 / r)
        dust.push(grain(r * Math.cos(a), r * Math.sin(a), -v * Math.sin(a), v * Math.cos(a), 40))
      }
      centre(bodies)
    }

    function react (e) {
      const s = sun()
      if (e.kind === 2) {
        planet(CLASS_HUE[e.cls] ?? 200, 1 + Math.random() * 6)
      } else if (e.kind === 3) {
        const a = Math.random() * Math.PI * 2
        const r = VIEW * 1.3
        const miss = (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 40)
        const v = Math.sqrt(2 * s.m / r) * 1.05
        const b = body(s.x + r * Math.cos(a), s.y + r * Math.sin(a), 0, 0, 0.5, 190)
        const dx = s.x - b.x
        const dy = s.y - b.y
        const d = Math.hypot(dx, dy)
        b.vx = s.vx + v * (dx / d - miss / d * dy / d)
        b.vy = s.vy + v * (dy / d + miss / d * dx / d)
        b.comet = true
        flares.push({ x: s.x, y: s.y, t: clock, r: s.r })
      } else if (e.kind === 4) {
        s.m *= 1.12
        s.r = radius(s.m, s.star)
        flares.push({ x: s.x, y: s.y, t: clock, r: s.r })
      } else if (e.kind === 5) {
        if (bodies.filter(b => b.star).length < 5) {
          const a = Math.random() * Math.PI * 2
          const r = 150 + Math.random() * 60
          const m = 150 + Math.random() * 200
          const v = Math.sqrt(s.m / r) * 0.9
          body(s.x + r * Math.cos(a), s.y + r * Math.sin(a), s.vx - v * Math.sin(a), s.vy + v * Math.cos(a), m, 15, true)
        } else planet(300, 8)
      } else if (e.kind === 6) {
        for (const b of bodies) {
          b.vx *= 0.6
          b.vy *= 0.6
        }
      } else {
        const p = bodies[Math.floor(Math.random() * bodies.length)]
        for (let k = 0; k < 14; k++) {
          const a = k / 14 * Math.PI * 2
          const v = 0.3 + Math.random() * 0.5
          dust.push(grain(p.x + (p.r + 3) * Math.cos(a), p.y + (p.r + 3) * Math.sin(a), p.vx + v * Math.cos(a), p.vy + v * Math.sin(a), p.hue))
        }
      }
      trim()
    }

    function trim () {
      while (bodies.length > MAX_BODIES) bodies.splice(bodies.indexOf(bodies.filter(b => !b.star).reduce((a, b) => a.m < b.m ? a : b)), 1)
      if (dust.length > MAX_DUST) dust.splice(0, dust.length - MAX_DUST)
      recentre()
    }

    function recentre () {
      const [dx, dy] = centre(bodies)
      field.shift(dx, dy, 0)
    }

    // The moon a drag a throws, in the frame of the last view: its place
    // under the press, and the velocity of the sun sn plus the drag's, or
    // for a click a circular orbit about sn.
    function fling (a, sn) {
      const { s, cx, cy } = view
      const px = (a.x0 - cx) / s
      const py = (a.y0 - cy) / s
      const dx = (a.x1 - a.x0) / s
      const dy = (a.y1 - a.y0) / s
      let vx = sn ? sn.vx : 0
      let vy = sn ? sn.vy : 0
      if (Math.hypot(dx, dy) * s < 5 && sn) {
        const rx = px - sn.x
        const ry = py - sn.y
        const r = Math.max(sn.r + 4, Math.hypot(rx, ry))
        const v = Math.sqrt(sn.m / r)
        vx -= v * ry / r
        vy += v * rx / r
      } else {
        vx += dx * 0.02
        vy += dy * 0.02
      }
      return [px, py, vx, vy]
    }

    function fall (h) {
      for (const d of dust) {
        let ax = 0
        let ay = 0
        for (const b of bodies) {
          const dx = b.x - d.x
          const dy = b.y - d.y
          const d2 = dx * dx + dy * dy + SOFT
          const f = b.m / (d2 * Math.sqrt(d2))
          ax += dx * f
          ay += dy * f
        }
        d.vx += ax * h
        d.vy += ay * h
        d.x += d.vx * h
        d.y += d.vy * h
      }
    }

    function drawWaves (w, h, s, cx, cy, dim, isSmoke) {
      const cell = Math.max(8, Math.round(Math.min(w, h) / 32))
      const gw = Math.ceil(w / cell) + 1
      const gh = Math.ceil(h / cell) + 1
      if (grid.width !== gw || grid.height !== gh || !img) {
        grid.width = gw
        grid.height = gh
        img = gg.createImageData(gw, gh)
        hs = new Float32Array(gw * gh)
        vs = new Float32Array(gw * gh)
      }
      const px = img.data
      if (vig.length !== gw * gh) {
        vig = new Float32Array(gw * gh)
        for (let j = 0; j < gh; j++) {
          for (let i = 0; i < gw; i++) {
            const u = i / (gw - 1) - 0.5
            const t = j / (gh - 1) - 0.5
            vig[j * gw + i] = 1 - 0.56 * Math.min(1, 2 * (u * u + t * t))
          }
        }
      }
      const traces = [...field.traces.values()]
      const k = 0.44 * dim
      const blur = 1.5 * cell / s / C
      for (let j = 0; j < gh; j++) {
        const y = (j * cell - cy) / s
        for (let i = 0; i < gw; i++) {
          const x = (i * cell - cx) / s
          let hp = 0
          for (const tr of traces) if (field.wave(tr, clock, x, y, 0, hv, null, blur)) hp += hv[0]
          hs[j * gw + i] = hp
        }
      }
      W.shown(hs, gw, gh, vs)
      if (isSmoke) {
        drawSmoke(gw, gh, cell, dim)
        return
      }
      for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
          const v = vs[j * gw + i] * k
          const o = 4 * (j * gw + i)
          const f = vig[j * gw + i]
          if (v >= 0) {
            px[o] = 5 * f + 62 * v
            px[o + 1] = 8 * f + 158 * v
            px[o + 2] = 18 * f + 255 * v
          } else {
            px[o] = 5 * f - 255 * v
            px[o + 1] = 8 * f - 152 * v
            px[o + 2] = 18 * f - 64 * v
          }
          px[o + 3] = 255
        }
      }
      gg.putImageData(img, 0, 0)
      g.imageSmoothingEnabled = true
      g.drawImage(grid, 0, 0, gw, gh, -cell / 2, -cell / 2, gw * cell, gh * cell)
    }

    function drawSmoke (gw, gh, cell, dim) {
      const tw = (gw - 1) * W.SUB + 1
      const th = (gh - 1) * W.SUB + 1
      if (sgrid.width !== tw || sgrid.height !== th || !simg) {
        sgrid.width = tw
        sgrid.height = th
        simg = sg.createImageData(tw, th)
        sbuf = new Float32Array(2 * gw * gh)
      }
      W.smoke(vs, gw, gh, clock, simg.data, 0.16 * dim, sbuf)
      sg.putImageData(simg, 0, 0)
      g.imageSmoothingEnabled = true
      const d = cell / W.SUB
      g.drawImage(sgrid, 0, 0, tw, th, -d / 2, -d / 2, tw * d, th * d)
    }

    // Star corona + 4-point optical diffraction spike sprite (128x128 CPU canvas)
    const glows = new Map()
    function glowOf (hue) {
      let c = glows.get(hue)
      if (c) return c
      c = document.createElement('canvas')
      c.width = c.height = 128
      const sgl = c.getContext('2d', { willReadFrequently: true })
      const mid = 64
      const glow = sgl.createRadialGradient(mid, mid, 2, mid, mid, mid)
      glow.addColorStop(0, '#ffffff')
      glow.addColorStop(0.14, `hsla(${hue}, 100%, 92%, 1)`)
      glow.addColorStop(0.32, `hsla(${hue}, 100%, 66%, 0.46)`)
      glow.addColorStop(0.64, `hsla(${hue}, 96%, 54%, 0.12)`)
      glow.addColorStop(1, `hsla(${hue}, 90%, 45%, 0)`)
      sgl.fillStyle = glow
      sgl.fillRect(0, 0, 128, 128)
      // Delicate 4-point diffraction spikes
      sgl.globalCompositeOperation = 'lighter'
      for (const ang of [0, Math.PI / 2]) {
        sgl.save()
        sgl.translate(mid, mid)
        sgl.rotate(ang)
        const sp = sgl.createLinearGradient(-mid, 0, mid, 0)
        sp.addColorStop(0, `hsla(${hue}, 90%, 75%, 0)`)
        sp.addColorStop(0.36, `hsla(${hue}, 95%, 80%, 0.24)`)
        sp.addColorStop(0.5, 'rgba(255, 252, 244, 0.78)')
        sp.addColorStop(0.64, `hsla(${hue}, 95%, 80%, 0.24)`)
        sp.addColorStop(1, `hsla(${hue}, 90%, 75%, 0)`)
        sgl.fillStyle = sp
        sgl.fillRect(-mid, -1.2, 128, 2.4)
        sgl.restore()
      }
      glows.set(hue, c)
      return c
    }

    // 64px shaded 3D planet / icy comet sprite lit from +x with atmospheric crescent
    const discs = new Map()
    function planetOf (hue, comet) {
      const key = hue + (comet ? 'c' : '')
      let c = discs.get(key)
      if (c) return c
      c = document.createElement('canvas')
      c.width = c.height = 64
      const pg = c.getContext('2d', { willReadFrequently: true })
      const sat = comet ? 42 : 76
      const lit = comet ? 86 : 60
      pg.save()
      pg.beginPath()
      pg.arc(32, 32, 30, 0, Math.PI * 2)
      pg.clip()
      const shade = pg.createRadialGradient(46, 32, 2, 30, 32, 33)
      shade.addColorStop(0, `hsl(${hue}, ${Math.max(15, sat - 28)}%, ${Math.min(98, lit + 28)}%)`)
      shade.addColorStop(0.38, `hsl(${hue}, ${sat}%, ${lit}%)`)
      shade.addColorStop(0.76, `hsl(${hue}, ${sat}%, ${Math.max(12, lit - 34)}%)`)
      shade.addColorStop(1, `hsl(${hue}, ${sat}%, 6%)`)
      pg.fillStyle = shade
      pg.fillRect(0, 0, 64, 64)
      // Subtle atmospheric Fresnel limb glow on the sunward (+x) hemisphere
      const limb = pg.createRadialGradient(26, 32, 22, 32, 32, 30)
      limb.addColorStop(0, `hsla(${hue}, 95%, 84%, 0)`)
      limb.addColorStop(0.84, `hsla(${hue}, 95%, 84%, 0.14)`)
      limb.addColorStop(1, `hsla(${hue}, 100%, 88%, 0.68)`)
      pg.fillStyle = limb
      pg.fillRect(28, 0, 36, 64)
      pg.restore()
      discs.set(key, c)
      return c
    }

    // The simulation a frame on: the session's events, then the steps
    // of dt s at the activity's pace, the mergers they bring, the losses
    // past the view, and the seed again when too few bodies are left.
    function advance (synth, dt) {
      for (const e of synth.since(mark)) react(e)
      const L = synth.level
      const speed = (6 + 30 * Math.min(1, L.bass) + 14 * L.busy + 10 * L.treble) * (1 - 0.9 * L.idle)
      let left = Math.min(speed * dt, 60 * H)
      const bursts = []
      while (left > 0) {
        const hh = Math.min(H, left)
        for (const m of step(bodies, hh)) bursts.push(m)
        fall(hh)
        left -= hh
        clock += hh
        watch.sample(clock, field.sample(clock, bodies))
      }
      if (bursts.length) recentre()
      for (const m of bursts) flares.push({ x: m.x, y: m.y, t: clock, r: 6 + 2 * Math.cbrt(m.m) })
      bodies = bodies.filter(b => b.star || Math.hypot(b.x, b.y) < VIEW * 4)
      dust = dust.filter(d => Math.hypot(d.x, d.y) < VIEW * 2 && bodies.every(b => (b.x - d.x) ** 2 + (b.y - d.y) ** 2 > b.r * b.r))
      if (bodies.length < 2) seed()
    }

    // The ion and dust tails of each comet, away from the sun sn, at
    // scale s, dimmed by dim.
    function drawTails (sn, w, s, dim) {
      g.save()
      g.globalCompositeOperation = 'lighter'
      for (const b of bodies) {
        if (!b.comet || !sn) continue
        const dx = b.x - sn.x
        const dy = b.y - sn.y
        const dist = Math.max(18, Math.hypot(dx, dy))
        const ux = dx / dist
        const uy = dy / dist
        const power = Math.min(1.4, Math.pow(95 / dist, 1.35))
        const tailLen = Math.min(w * 0.26, (28 + 68 * power) * s)
        // Straight electric-cyan ion tail
        const ig = g.createLinearGradient(b.sx, b.sy, b.sx + ux * tailLen, b.sy + uy * tailLen)
        ig.addColorStop(0, `rgba(145, 232, 255, ${(0.72 * dim).toFixed(3)})`)
        ig.addColorStop(0.45, `rgba(76, 175, 255, ${(0.28 * dim).toFixed(3)})`)
        ig.addColorStop(1, 'rgba(40, 120, 255, 0)')
        g.strokeStyle = ig
        g.lineWidth = Math.max(2, b.r * s * 2.2)
        g.lineCap = 'round'
        g.beginPath()
        g.moveTo(b.sx, b.sy)
        g.lineTo(b.sx + ux * tailLen, b.sy + uy * tailLen)
        g.stroke()
        // Curved warm dust tail lagging behind orbital velocity
        const dlen = tailLen * 0.78
        const mx = b.sx + ux * dlen * 0.55 - b.vx * s * 2.2
        const my = b.sy + uy * dlen * 0.55 - b.vy * s * 2.2
        const ex = b.sx + ux * dlen - b.vx * s * 5.2
        const ey = b.sy + uy * dlen - b.vy * s * 5.2
        const dg = g.createLinearGradient(b.sx, b.sy, ex, ey)
        dg.addColorStop(0, `rgba(255, 224, 168, ${(0.52 * dim).toFixed(3)})`)
        dg.addColorStop(1, 'rgba(255, 190, 120, 0)')
        g.strokeStyle = dg
        g.lineWidth = Math.max(2.6, b.r * s * 3.0)
        g.beginPath()
        g.moveTo(b.sx, b.sy)
        g.quadraticCurveTo(mx, my, ex, ey)
        g.stroke()
      }
      g.restore()
    }

    // The stars and the planets at scale s, dimmed by dim, each planet
    // lit from the sun sn.
    function drawBodies (sn, s, dim) {
      for (const b of bodies) {
        const r = Math.max(2, b.r * s * (b.star ? 1 : 1.45))
        if (b.star) {
          const breathe = 1 + 0.055 * Math.sin(clock * 0.35 + b.hue)
          const sr = r * 4.0 * breathe
          g.globalCompositeOperation = 'lighter'
          g.globalAlpha = dim
          g.drawImage(glowOf(b.hue), b.sx - sr, b.sy - sr, sr * 2, sr * 2)
          g.globalAlpha = 1
          g.globalCompositeOperation = 'source-over'
          g.fillStyle = `hsl(${b.hue}, 100%, ${Math.round(92 * dim)}%)`
          g.beginPath()
          g.arc(b.sx, b.sy, r * 0.85, 0, Math.PI * 2)
          g.fill()
          continue
        }
        if (r >= 2.8 && b !== sn) {
          g.save()
          g.translate(b.sx, b.sy)
          g.rotate(Math.atan2(sn.sy - b.sy, sn.sx - b.sx))
          g.globalAlpha = dim
          g.drawImage(planetOf(b.hue, b.comet), -r, -r, 2 * r, 2 * r)
          g.restore()
          continue
        }
        g.fillStyle = `hsl(${b.hue}, ${b.comet ? 42 : 80}%, ${(b.comet ? 86 : 64) * dim}%)`
        g.beginPath()
        g.arc(b.sx, b.sy, r, 0, Math.PI * 2)
        g.fill()
      }
    }

    // The rings of the mergers of the last 25 units of clock.
    function drawFlares (s, cx, cy) {
      flares = flares.filter(f => clock - f.t < 25)
      g.globalCompositeOperation = 'lighter'
      for (const f of flares) {
        const u = (clock - f.t) / 25
        const a = (1 - u) * (1 - u)
        const rad = (f.r + 75 * (1 - (1 - u) ** 3)) * s
        g.strokeStyle = `rgba(255, 224, 152, ${(a * 0.35).toFixed(3)})`
        g.lineWidth = 3.5 + 4 * (1 - u)
        g.beginPath()
        g.arc(cx + f.x * s, cy + f.y * s, rad, 0, Math.PI * 2)
        g.stroke()
        g.strokeStyle = `rgba(255, 245, 214, ${a.toFixed(3)})`
        g.lineWidth = 0.7 + 1.4 * (1 - u)
        g.stroke()
      }
      g.globalCompositeOperation = 'source-over'
    }

    // The drag's line and the path the moon it throws would take.
    function drawAim (sn, s, cx, cy) {
      let [tx, ty, tvx, tvy] = fling(aim, sn)
      g.strokeStyle = 'rgba(255, 238, 185, 0.55)'
      g.lineWidth = 1.4
      g.setLineDash([4, 4])
      g.beginPath()
      g.moveTo(aim.x0, aim.y0)
      g.lineTo(aim.x1, aim.y1)
      g.stroke()
      g.setLineDash([])
      // 24-step leapfrog ballistic preview curve in current gravity field
      g.beginPath()
      g.moveTo(cx + tx * s, cy + ty * s)
      for (let k = 0; k < 28; k++) {
        let ax = 0
        let ay = 0
        for (const b of bodies) {
          const bx = b.x - tx
          const by = b.y - ty
          const d2 = bx * bx + by * by + SOFT
          const ff = b.m / (d2 * Math.sqrt(d2))
          ax += bx * ff
          ay += by * ff
        }
        tvx += ax * 0.9
        tvy += ay * 0.9
        tx += tvx * 0.9
        ty += tvy * 0.9
        g.lineTo(cx + tx * s, cy + ty * s)
      }
      g.strokeStyle = 'rgba(170, 230, 255, 0.65)'
      g.lineWidth = 1.5
      g.stroke()
    }

    seed()
    return {
      draw (synth, dt = 1 / 60) {
        const w = canvas.width
        const h = canvas.height
        if (w < 4 || h < 4) return
        if (w !== cw || h !== ch) {
          cw = w
          ch = h
          layer.width = trails.width = w
          layer.height = trails.height = h
          tg.fillStyle = '#000'
          tg.fillRect(0, 0, w, h)
          paintStars(stars, w, h)
        }
        advance(synth, dt)
        const L = synth.level

        const s = Math.min(w, h) / (2 * VIEW)
        const cx = w / 2
        const cy = h / 2
        view = { s, cx, cy }
        owed -= 60 * dt * Math.log(1 - (0.036 + 0.16 * L.idle))
        if (1 - Math.exp(-owed) >= 0.09) {
          tg.fillStyle = `rgba(0, 0, 0, ${1 - Math.exp(-owed)})`
          tg.fillRect(0, 0, w, h)
          owed = 0
        }
        const dim = 1 - 0.42 * L.idle
        const lots = new Map()
        for (const d of dust) {
          const l = lots.get(d.hue)
          if (l) l.push(d)
          else lots.set(d.hue, [d])
        }
        for (const [hue, list] of lots) {
          tg.fillStyle = `hsla(${hue}, 74%, 76%, ${0.78 * dim})`
          for (const d of list) tg.fillRect(cx + d.x * s, cy + d.y * s, d.z, d.z)
        }
        tg.lineCap = 'round'
        for (const b of bodies) {
          const x = cx + b.x * s
          const y = cy + b.y * s
          if (b.sx !== undefined && !b.star) {
            const spd = Math.hypot(b.vx, b.vy)
            const boost = Math.min(1, spd / 6.5)
            tg.strokeStyle = `hsla(${b.hue}, ${b.comet ? 48 : 88}%, ${Math.round((b.comet ? 84 : 58) + 18 * boost)}%, ${Math.min(1, (0.72 + 0.28 * boost) * dim).toFixed(3)})`
            tg.lineWidth = Math.max(1.1, Math.min(3.2, b.r * s * (0.7 + 0.35 * boost)))
            tg.beginPath()
            tg.moveTo(b.sx, b.sy)
            tg.lineTo(x, y)
            tg.stroke()
          }
          b.sx = x
          b.sy = y
        }

        const isSmoke = env && env.waves && env.waves() === 'smoke'
        drawWaves(w, h, s, cx, cy, dim, isSmoke)
        // Blend deep-space starfield subtly over background (subdued in smoke mode to keep neutral ratio)
        g.globalCompositeOperation = 'lighter'
        g.globalAlpha = isSmoke ? 0.26 * dim : 0.85 * dim
        g.drawImage(stars, 0, 0)
        g.globalAlpha = 1
        g.drawImage(trails, 0, 0)
        g.globalCompositeOperation = 'source-over'

        // Dual ion & dust comet tails streaming away from the primary star
        const sn = sun()
        drawTails(sn, w, s, dim)

        // Render stars (breathing corona + diffraction spikes) and lit 3D planets
        drawBodies(sn, s, dim)

        // Luminous merger/event shockwave flares
        drawFlares(s, cx, cy)

        // Interactive 24-step predicted orbital arc while dragging a flung moon
        if (aim) drawAim(sn, s, cx, cy)

        if (useCpu && !isSmoke) {
          bloom.apply(g, layer, w, h, { threshold: 1, strength: 0.44, tight: 0.45, wide: 0.65 })
        }
        W.label(g, w, env && env.text ? env.text() : 1)
        out.drawImage(layer, 0, 0)
      },

      pointer (kind, x, y, down) {
        if (kind === 'down') aim = { x0: x, y0: y, x1: x, y1: y }
        else if (aim && down) Object.assign(aim, { x1: x, y1: y })
        if (kind !== 'up' || !aim || !view) return
        const [px, py, vx, vy] = fling(aim, sun())
        aim = null
        body(px, py, vx, vy, 2 + Math.random() * 3, 55)
        thrown++
        trim()
      },

      probe () {
        return { thrown, bodies: bodies.length, sources: field.traces.size, pair: watch.report() }
      }
    }
  }

  if (typeof module === 'object' && module.exports) module.exports = { step, centre, quadrupole: W.quadrupole, C }
  else (root.VizCanvas = root.VizCanvas || {}).gravity = create
})(this)
