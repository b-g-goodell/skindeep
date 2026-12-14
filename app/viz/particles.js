'use strict'
// Local attraction and repulsion form bioluminescent cellular colonies
// (chromatic) and iridescent woven silk streams (filaments).
// Inspired by Fluoddity's emergent particles, with an independent simulation.
;(function (root) {
  const COLORS = ['#ff4d7d', '#ffb147', '#c9f55b', '#44ebb4', '#52b8ff', '#bf7aff']
  const SILK_COLORS = ['#ff5478', '#ffaa3e', '#b6f25c', '#36e6c6', '#4ea3ff', '#c578ff']
  const SILK_CORE = ['#ffd8e2', '#ffecd2', '#eeffd4', '#d4fff7', '#d8ecff', '#f0dfff']
  const parseRgb = list => list.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)))
  const RGB = parseRgb(COLORS)
  const SILK_RGB = parseRgb(SILK_COLORS)
  const KINDS = COLORS.length
  const RANGE = 0.105
  const RANGE2 = RANGE * RANGE
  const INV_RANGE = 1 / RANGE
  const wrap = (x, n) => ((x % n) + n) % n
  const delta = (x, n) => x - Math.round(x / n) * n

  // Precomputed species attraction matrix: self attracts, next kind
  // chases, previous kind yields slightly, distant kinds repel.
  const ATTR = new Float32Array(KINDS * KINDS)
  for (let a = 0; a < KINDS; a++) {
    for (let b = 0; b < KINDS; b++) {
      const diff = (b - a + KINDS) % KINDS
      ATTR[a * KINDS + b] = diff === 0 ? 0.32 : diff === 1 ? 0.21 : diff === 5 ? -0.08 : -0.16
    }
  }

  function limit (p) {
    const speed = Math.hypot(p.vx, p.vy)
    if (speed > 0.35) {
      p.vx *= 0.35 / speed
      p.vy *= 0.35 / speed
    }
  }

  function world (aspect0, filaments, random = Math.random, count = 1200) {
    let aspect = aspect0
    const p = Array.from({ length: count }, (_, i) => ({ x: random() * aspect, y: random(), vx: 0, vy: 0, kind: i % KINDS }))
    let clock = 0
    let pulse = 0
    let pointer = null
    const ax = new Float32Array(count)
    const ay = new Float32Array(count)
    const next = new Int32Array(count)
    // Nearest bonded same-kind neighbour (j > i) recorded during step for
    // cellular membrane bridges and gossamer silk cross-threads.
    const linkTo = new Int32Array(count)
    linkTo.fill(-1)
    const ny = Math.floor(1 / RANGE)
    let nx = Math.max(3, Math.floor(aspect / RANGE))
    let heads = new Int32Array(nx * ny)

    function step (dt, energy) {
      const h = Math.min(1 / 60, Math.max(0, dt))
      clock += h
      pulse *= Math.exp(-h / 2)
      heads.fill(-1)
      const invAsp = 1 / aspect
      const halfAsp = aspect * 0.5
      const sxScale = invAsp * nx
      for (let i = 0; i < count; i++) {
        const a = p[i]
        let cx = (a.x * sxScale) | 0
        let cy = (a.y * ny) | 0
        if (cx >= nx) cx = nx - 1
        if (cy >= ny) cy = ny - 1
        const cell = cy * nx + cx
        next[i] = heads[cell]
        heads[cell] = i
      }
      const linkLim2 = (RANGE * (filaments ? 0.44 : 0.38)) ** 2
      const t1 = clock * 0.12
      const t1b = t1 * 0.7
      const u1 = clock * 0.17 + 1.3
      const u1b = u1 * 0.8
      const pxScale1 = invAsp * Math.PI * 4
      const pxScale2 = invAsp * Math.PI * 6
      const pyScale1 = Math.PI * 4
      const pyScale2 = Math.PI * 6
      const hasPtr = pointer !== null
      const ptrX = hasPtr ? pointer.x : 0
      const ptrY = hasPtr ? pointer.y : 0

      for (let i = 0; i < count; i++) {
        const a = p[i]
        const ax0 = a.x
        const ay0 = a.y
        const ak = a.kind
        const attrRow = ak * KINDS
        const cx = (ax0 * sxScale) | 0
        const cy = (ay0 * ny) | 0
        let fx = 0
        let fy = 0
        let bestLink = -1
        let bestD2 = linkLim2

        for (let sy = -1; sy <= 1; sy++) {
          let gy = cy + sy
          if (gy < 0) gy += ny
          else if (gy >= ny) gy -= ny
          const row = gy * nx
          for (let sx = -1; sx <= 1; sx++) {
            let gx = cx + sx
            if (gx < 0) gx += nx
            else if (gx >= nx) gx -= nx
            let j = heads[row + gx]
            while (j !== -1) {
              if (i !== j) {
                const b = p[j]
                let x = b.x - ax0
                if (x > halfAsp) x -= aspect
                else if (x < -halfAsp) x += aspect
                let y = b.y - ay0
                if (y > 0.5) y -= 1
                else if (y < -0.5) y += 1
                const d2 = x * x + y * y
                if (d2 > 1e-12 && d2 < RANGE2) {
                  const d = Math.sqrt(d2)
                  const r = d * INV_RANGE
                  const bk = b.kind
                  const attraction = ATTR[attrRow + bk]
                  const f = r < 0.22 ? (r / 0.22 - 1) * 2.4 : attraction * (1 - Math.abs(2 * (r - 0.22) / 0.78 - 1))
                  const invD = f / d
                  fx += x * invD
                  fy += y * invD
                  if (bk === ak) {
                    if (filaments) {
                      fx += 0.7 * (b.vx - a.vx)
                      fy += 0.7 * (b.vy - a.vy)
                    }
                    if (j > i && d2 < bestD2) {
                      bestD2 = d2
                      bestLink = j
                    }
                  }
                }
              }
              j = next[j]
            }
          }
        }
        linkTo[i] = bestLink
        if (filaments) {
          // A slowly changing incompressible flow carries the strands.
          const x = ax0 * pxScale1
          const y = ay0 * pyScale1
          fx += 0.6 * Math.sin(y + t1) * Math.cos(x - t1b)
          fy -= 0.6 * Math.cos(y + t1) * Math.sin(x - t1b) * invAsp
          // A second octave at 1.5 times the frequency, which still wraps,
          // at 0.4 of the amplitude, with its own drift.
          const x2 = ax0 * pxScale2
          const y2 = ay0 * pyScale2
          fx += 0.24 * Math.sin(y2 - u1) * Math.cos(x2 + u1b)
          fy -= 0.24 * Math.cos(y2 - u1) * Math.sin(x2 + u1b) * invAsp
        }
        if (hasPtr) {
          let x = ax0 - ptrX
          if (x > halfAsp) x -= aspect
          else if (x < -halfAsp) x += aspect
          let y = ay0 - ptrY
          if (y > 0.5) y -= 1
          else if (y < -0.5) y += 1
          const d2 = x * x + y * y
          if (d2 > 1e-10 && d2 < 0.0484) {
            const d = Math.sqrt(d2)
            const f = (1 - d / 0.22) * 5 / d
            fx += f * x
            fy += f * y
          }
        }
        ax[i] = fx
        ay[i] = fy
      }
      const drive = 0.35 + 0.65 * energy + 0.3 * pulse
      const damp = Math.exp(-h * 7)
      const hd = h * drive
      for (let i = 0; i < count; i++) {
        const a = p[i]
        let vx = (a.vx + ax[i] * hd) * damp
        let vy = (a.vy + ay[i] * hd) * damp
        const sp2 = vx * vx + vy * vy
        if (sp2 > 0.1225) {
          const s = 0.35 / Math.sqrt(sp2)
          vx *= s
          vy *= s
        }
        a.vx = vx
        a.vy = vy
        let nx0 = a.x + vx * h
        if (nx0 < 0) nx0 += aspect
        else if (nx0 >= aspect) nx0 -= aspect
        if (nx0 < 0 || nx0 >= aspect) nx0 = wrap(nx0, aspect)
        let ny0 = a.y + vy * h
        if (ny0 < 0) ny0 += 1
        else if (ny0 >= 1) ny0 -= 1
        if (ny0 < 0 || ny0 >= 1) ny0 = wrap(ny0, 1)
        a.x = nx0
        a.y = ny0
      }
    }
    return {
      p,
      linkTo,
      step,
      excite () { pulse = Math.min(2, pulse + 0.5) },
      // The pane's aspect changed: keep each particle's place as a
      // fraction of the width, and the counts.
      rescale (nextAsp) {
        const k = nextAsp / aspect
        for (const a of p) a.x = wrap(a.x * k, nextAsp)
        if (pointer) pointer.x = wrap(pointer.x * k, nextAsp)
        aspect = nextAsp
        nx = Math.max(3, Math.floor(aspect / RANGE))
        heads = new Int32Array(nx * ny)
      },
      point (x, y) { pointer = x === null ? null : { x, y } },
      poke (x, y) {
        for (const a of p) {
          const dx = delta(a.x - x, aspect)
          const dy = delta(a.y - y, 1)
          const d = Math.hypot(dx, dy)
          if (d <= 1e-5 || d >= 0.22) continue
          const kick = 0.12 * (1 - d / 0.22)
          a.vx += kick * dx / d
          a.vy += kick * dy / d
          limit(a)
        }
      }
    }
  }

  // Fallback velocity trail duration for headless rendering.
  const TRAIL = 0.08

  function create (canvas, env, filaments = false) {
    const hasDoc = typeof document !== 'undefined' && typeof document.createElement === 'function'
    const Finish = root.VizFinish || null
    const out = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d')
    const cpu = c => c.getContext('2d', { willReadFrequently: true })
    const layer = hasDoc ? document.createElement('canvas') : null
    const lg = layer ? cpu(layer) : out
    const bgBuf = hasDoc ? document.createElement('canvas') : null
    const bgg = bgBuf ? cpu(bgBuf) : null
    const trailBuf = hasDoc ? document.createElement('canvas') : null
    const tg = trailBuf ? cpu(trailBuf) : null
    const colBuf = hasDoc && !filaments ? document.createElement('canvas') : null
    const cg = colBuf ? cpu(colBuf) : null
    const bloom = hasDoc && Finish ? new Finish.Bloom(4) : null
    const vignette = hasDoc && Finish ? new Finish.Vignette(0.38, 0.56, '2, 4, 10') : null

    let sim = null
    let width = 0
    let height = 0
    let activity = 0
    let presses = 0
    let clock = 0
    const fadeAcc = { t: 0 }
    let owed = 0
    let startX = null
    let startY = null
    let cellSp = null
    let cellSpSize = 0
    let sparkSp = null
    const ripples = []
    const kindFlash = new Float32Array(KINDS)
    const mark = {}
    const palette = filaments ? SILK_COLORS : COLORS
    const rgbList = filaments ? SILK_RGB : RGB

    function buildBg (w, h) {
      if (!bgBuf) return
      bgBuf.width = w
      bgBuf.height = h
      const gr = bgg.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62)
      if (filaments) {
        gr.addColorStop(0, '#070a16')
        gr.addColorStop(0.55, '#04060f')
        gr.addColorStop(1, '#020308')
      } else {
        gr.addColorStop(0, '#080e1d')
        gr.addColorStop(0.52, '#050814')
        gr.addColorStop(1, '#020309')
      }
      bgg.fillStyle = gr
      bgg.fillRect(0, 0, w, h)
    }

    // Pre-render exact-size bioluminescent organelle cell sprites for chromatic
    // so every drawImage is an unscaled 1:1 integer CPU blit (3x faster).
    function getCellSprites (sz) {
      const S = Math.max(10, Math.min(36, Math.round(sz)))
      if (cellSp && cellSpSize === S) return cellSp
      cellSpSize = S
      const c0 = S * 0.5
      cellSp = rgbList.map(([r, g, b]) => {
        const c = document.createElement('canvas')
        c.width = c.height = S
        const k = cpu(c)
        // Outer translucent bioluminescent aura.
        const aura = k.createRadialGradient(c0, c0, 0, c0, c0, c0)
        aura.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.44)`)
        aura.addColorStop(0.36, `rgba(${r}, ${g}, ${b}, 0.22)`)
        aura.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, 0.06)`)
        aura.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
        k.fillStyle = aura
        k.fillRect(0, 0, S, S)
        // Translucent jewel cell membrane ring.
        k.strokeStyle = `rgba(${Math.min(255, r + 50)}, ${Math.min(255, g + 50)}, ${Math.min(255, b + 50)}, 0.72)`
        k.lineWidth = Math.max(1, S * 0.06)
        k.beginPath()
        k.arc(c0, c0, c0 * 0.38, 0, Math.PI * 2)
        k.stroke()
        // Luminous off-centre pearlescent nucleus.
        const off = S * 0.04
        const nuc = k.createRadialGradient(c0 - off, c0 - off, 0, c0, c0, c0 * 0.26)
        nuc.addColorStop(0, 'rgba(255, 255, 255, 0.94)')
        nuc.addColorStop(0.45, `rgba(${Math.min(255, r + 95)}, ${Math.min(255, g + 95)}, ${Math.min(255, b + 95)}, 0.78)`)
        nuc.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
        k.fillStyle = nuc
        k.beginPath()
        k.arc(c0, c0, c0 * 0.26, 0, Math.PI * 2)
        k.fill()
        return c
      })
      return cellSp
    }

    // Pre-render tiny incandescent pearl-tipped leading spark sprites for filaments.
    function getSparkSprites () {
      if (sparkSp) return sparkSp
      const S = 20
      const c0 = S * 0.5
      sparkSp = rgbList.map(([r, g, b]) => {
        const c = document.createElement('canvas')
        c.width = c.height = S
        const k = cpu(c)
        const gr = k.createRadialGradient(c0, c0, 0, c0, c0, c0)
        gr.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
        gr.addColorStop(0.24, `rgba(${Math.min(255, r + 90)}, ${Math.min(255, g + 90)}, ${Math.min(255, b + 90)}, 0.65)`)
        gr.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.2)`)
        gr.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
        k.fillStyle = gr
        k.fillRect(0, 0, S, S)
        return c
      })
      return sparkSp
    }

    function sized () {
      const w = canvas.width
      const h = canvas.height
      if (w < 4 || h < 4) return false
      if (w !== width || h !== height) {
        width = w
        height = h
        if (sim) sim.rescale(w / h)
        else sim = world(w / h, filaments)
        if (!startX || startX.length !== sim.p.length) {
          startX = new Float32Array(sim.p.length)
          startY = new Float32Array(sim.p.length)
        }
        if (hasDoc) {
          layer.width = w
          layer.height = h
          trailBuf.width = w
          trailBuf.height = h
          tg.fillStyle = '#000'
          tg.fillRect(0, 0, w, h)
          if (colBuf) {
            colBuf.width = Math.max(16, Math.round(w / 5))
            colBuf.height = Math.max(16, Math.round(h / 5))
          }
          buildBg(w, h)
        } else {
          out.fillStyle = '#000'
          out.fillRect(0, 0, w, h)
        }
      }
      return true
    }

    return {
      draw (synth, dt) {
        if (!sized()) return
        const w = width
        const h = height
        const span = Math.min(0.1, Math.max(0, dt))
        clock += span
        for (const e of synth.since(mark)) {
          if (e.kind !== 1) {
            sim.excite()
            const cls = e.cls >= 0 && e.cls < KINDS ? e.cls | 0 : (e.kind % KINDS)
            kindFlash[cls] = Math.min(1, kindFlash[cls] + 0.85)
          }
        }
        const flashDecay = Math.exp(-span * 2.4)
        for (let k = 0; k < KINDS; k++) kindFlash[k] *= flashDecay

        const level = synth.level
        const V = synth.vis || level
        const bass = V.bass ?? level.bass
        const treble = V.treble ?? level.treble ?? 0
        const idle = level.idle ?? 0
        const target = Math.min(1, 0.7 * bass + 0.3 * level.busy) * (1 - 0.5 * idle)
        activity += (target - activity) * (1 - Math.exp(-span * 2))

        const pts = sim.p
        const nPts = pts.length
        if (filaments && hasDoc) {
          for (let i = 0; i < nPts; i++) {
            startX[i] = pts[i].x
            startY[i] = pts[i].y
          }
        }
        let left = span
        while (left > 0) {
          const step = Math.min(left, 1 / 60)
          sim.step(step, activity)
          left -= step
        }

        const r = Math.max(0.85, h / 480)

        // Headless fallback (no document, e.g. node unit tests).
        if (!hasDoc) {
          owed += span
          const rate = (filaments ? 2.5 : 7) * (1 - 0.4 * idle)
          const owe = 1 - Math.exp(-rate * owed)
          out.globalCompositeOperation = 'source-over'
          out.globalAlpha = 1
          if (!filaments || owe >= 0.1) {
            out.fillStyle = `rgba(0, 0, 0, ${owe})`
            out.fillRect(0, 0, w, h)
            owed = 0
          }
          out.globalCompositeOperation = 'screen'
          out.globalAlpha = Math.min(0.95, 0.8 + 0.12 * treble) * (1 - 0.3 * idle)
          out.lineWidth = 2 * r
          out.lineCap = 'round'
          const reach = 12 * r
          for (let kind = 0; kind < KINDS; kind++) {
            out.fillStyle = palette[kind]
            out.strokeStyle = palette[kind]
            out.beginPath()
            if (filaments) {
              for (const p of pts) if (p.kind === kind) {
                let dx = p.vx * h * TRAIL
                let dy = p.vy * h * TRAIL
                const len = Math.hypot(dx, dy)
                if (len > reach) { dx *= reach / len; dy *= reach / len }
                out.moveTo(p.x * h, p.y * h)
                out.lineTo(p.x * h - dx, p.y * h - dy)
              }
              out.stroke()
            } else {
              for (const p of pts) if (p.kind === kind) {
                out.moveTo(p.x * h + r, p.y * h)
                out.arc(p.x * h, p.y * h, r, 0, Math.PI * 2)
              }
              out.fill()
            }
          }
          out.globalAlpha = 1
          out.globalCompositeOperation = 'source-over'
          return
        }

        // Ghost-free stepped persistence fade on additive/screen trail layer.
        const tau = (filaments ? 0.68 : 0.16) / (1 - 0.42 * idle)
        const minStep = filaments ? 0.035 : 0.035
        const fade = Finish ? Finish.fadeAlpha(fadeAcc, span, tau, minStep) : (1 - Math.exp(-span / tau))
        if (fade > 0) {
          tg.globalCompositeOperation = 'source-over'
          tg.globalAlpha = 1
          tg.fillStyle = `rgba(0, 0, 0, ${fade.toFixed(5)})`
          tg.fillRect(0, 0, w, h)
        }

        const links = sim.linkTo
        const asp = w / h

        if (filaments) {
          // 1. Delicate gossamer cross-filaments weaving aligned neighbours.
          tg.globalCompositeOperation = 'lighter'
          tg.lineCap = 'round'
          tg.lineWidth = Math.max(0.6, 0.72 * r)
          const wrapLim = 0.25
          for (let kind = 0; kind < KINDS; kind++) {
            const fl = kindFlash[kind]
            tg.strokeStyle = SILK_COLORS[kind]
            tg.globalAlpha = (0.14 + 0.1 * fl) * (1 - 0.28 * idle)
            tg.beginPath()
            for (let i = 0; i < nPts; i++) {
              const j = links[i]
              if (j < 0) continue
              const a = pts[i]
              if (a.kind !== kind) continue
              const b = pts[j]
              if (Math.abs(b.x - a.x) > wrapLim || Math.abs(b.y - a.y) > wrapLim) continue
              tg.moveTo(a.x * h, a.y * h)
              tg.lineTo(b.x * h, b.y * h)
            }
            tg.stroke()
          }

          // 2. Continuous liquid silk ribbon strokes (outer sheen + spun-glass core).
          const tailExt = 0.024
          const maxLen = 18 * r
          for (let kind = 0; kind < KINDS; kind++) {
            const fl = kindFlash[kind]
            const baseA = Math.min(0.95, 0.74 + 0.14 * treble + 0.16 * fl) * (1 - 0.25 * idle)
            tg.beginPath()
            for (let i = 0; i < nPts; i++) {
              const a = pts[i]
              if (a.kind !== kind) continue
              const x1 = a.x * h
              const y1 = a.y * h
              let dx = (a.x - startX[i])
              let dy = (a.y - startY[i])
              let x0
              let y0
              if (Math.abs(dx) > wrapLim || Math.abs(dy) > wrapLim) {
                // Just wrapped across torus edge: trace short velocity tail.
                x0 = x1 - a.vx * h * 0.025
                y0 = y1 - a.vy * h * 0.025
              } else {
                x0 = startX[i] * h - a.vx * h * tailExt
                y0 = startY[i] * h - a.vy * h * tailExt
              }
              const sdx = x1 - x0
              const sdy = y1 - y0
              const sl = Math.hypot(sdx, sdy)
              if (sl > maxLen) {
                const k = maxLen / sl
                x0 = x1 - sdx * k
                y0 = y1 - sdy * k
              } else if (sl < 0.7) {
                x0 = x1 - 0.7
              }
              tg.moveTo(x0, y0)
              tg.lineTo(x1, y1)
            }
            // Outer liquid silk ribbon.
            tg.globalCompositeOperation = 'lighter'
            tg.strokeStyle = SILK_COLORS[kind]
            tg.lineWidth = (2.6 + 0.6 * fl) * r
            tg.globalAlpha = 0.44 * baseA
            tg.stroke()
            // Crisp spun-glass incandescent filament spine.
            tg.globalCompositeOperation = 'screen'
            tg.strokeStyle = SILK_CORE[kind]
            tg.lineWidth = Math.max(0.75, 0.92 * r)
            tg.globalAlpha = 0.88 * baseA
            tg.stroke()
          }

          // 3. Incandescent leading pearl sparks on energetic silk strands.
          const sp = getSparkSprites()
          tg.globalCompositeOperation = 'lighter'
          const spBase = (7.2 + 2.2 * treble) * r
          for (let i = 0; i < nPts; i++) {
            const a = pts[i]
            const spd = Math.hypot(a.vx, a.vy)
            if (spd < 0.09) continue
            const s = spBase * (0.65 + 1.45 * spd)
            tg.globalAlpha = Math.min(0.85, (spd - 0.07) * 2.4) * (1 - 0.25 * idle)
            tg.drawImage(sp[a.kind], a.x * h - s * 0.5, a.y * h - s * 0.5, s, s)
          }
        } else {
          // CHROMATIC: Bioluminescent multicellular colonies.
          // 1. Soft 1/5-res translucent cellular membrane body wash.
          const cw = colBuf.width
          const ch = colBuf.height
          const cScale = ch
          cg.globalCompositeOperation = 'source-over'
          cg.globalAlpha = 1
          cg.clearRect(0, 0, cw, ch)
          cg.globalCompositeOperation = 'lighter'
          const blobR = Math.max(2.6, ch * 0.036)
          for (let kind = 0; kind < KINDS; kind++) {
            const [cr, cbG, cbB] = RGB[kind]
            cg.fillStyle = `rgba(${cr}, ${cbG}, ${cbB}, ${(0.11 + 0.05 * kindFlash[kind]).toFixed(3)})`
            cg.beginPath()
            for (let i = 0; i < nPts; i++) {
              const a = pts[i]
              if (a.kind !== kind) continue
              const cx0 = a.x * cScale
              const cy0 = a.y * cScale
              cg.moveTo(cx0 + blobR, cy0)
              cg.arc(cx0, cy0, blobR, 0, Math.PI * 2)
            }
            cg.fill()
          }

          // 2. Inter-cellular cytoplasmic bridges linking bonded neighbours.
          tg.globalCompositeOperation = 'lighter'
          tg.lineCap = 'round'
          tg.lineWidth = Math.max(0.7, 0.85 * r)
          const wrapLim = 0.25
          for (let kind = 0; kind < KINDS; kind++) {
            const fl = kindFlash[kind]
            tg.strokeStyle = COLORS[kind]
            tg.globalAlpha = (0.28 + 0.16 * fl) * (1 - 0.25 * idle)
            tg.beginPath()
            for (let i = 0; i < nPts; i++) {
              const j = links[i]
              if (j < 0) continue
              const a = pts[i]
              if (a.kind !== kind) continue
              const b = pts[j]
              if (Math.abs(b.x - a.x) > wrapLim || Math.abs(b.y - a.y) > wrapLim) continue
              tg.moveTo(a.x * h, a.y * h)
              tg.lineTo(b.x * h, b.y * h)
            }
            tg.stroke()
          }

          // 3. Unscaled 1:1 pre-rendered multi-ring organelle sprites (keeps jewel
          //    chroma vivid without white blowout and runs 3x faster on CPU canvas).
          const sp = getCellSprites(12.5 * r)
          const halfSp = cellSpSize * 0.5
          tg.globalCompositeOperation = 'lighter'
          const idleDim = 1 - 0.26 * idle
          for (let i = 0; i < nPts; i++) {
            const a = pts[i]
            const spd = Math.sqrt(a.vx * a.vx + a.vy * a.vy)
            const fl = kindFlash[a.kind]
            tg.globalAlpha = Math.min(0.76, 0.42 + 0.78 * spd + 0.2 * fl) * idleDim
            tg.drawImage(sp[a.kind], (a.x * h - halfSp + 0.5) | 0, (a.y * h - halfSp + 0.5) | 0)
          }
        }
        tg.globalAlpha = 1
        tg.globalCompositeOperation = 'source-over'

        // Composite onto CPU layer: dark-field ground + colony wash + trails + ripples + bloom + vignette.
        lg.globalCompositeOperation = 'source-over'
        lg.globalAlpha = 1
        lg.imageSmoothingEnabled = true
        lg.drawImage(bgBuf, 0, 0)

        if (!filaments && colBuf) {
          lg.globalCompositeOperation = 'screen'
          lg.globalAlpha = (0.46 + 0.16 * activity) * (1 - 0.25 * idle)
          lg.drawImage(colBuf, 0, 0, w, h)
          lg.globalAlpha = 1
          lg.globalCompositeOperation = 'source-over'
        }

        lg.globalCompositeOperation = 'screen'
        lg.globalAlpha = 1
        lg.drawImage(trailBuf, 0, 0)
        lg.globalCompositeOperation = 'source-over'

        // Subtle bioluminescent interaction wave on click/poke.
        if (ripples.length) {
          lg.globalCompositeOperation = 'lighter'
          for (let i = ripples.length - 1; i >= 0; i--) {
            const rp = ripples[i]
            const age = clock - rp.t
            if (age > 0.85) {
              ripples.splice(i, 1)
              continue
            }
            const u = age / 0.85
            const rad = (0.03 + 0.19 * (1 - (1 - u) * (1 - u))) * h
            const a = (1 - u) * (1 - u) * 0.45
            lg.strokeStyle = filaments ? `rgba(196, 228, 255, ${a.toFixed(3)})` : `rgba(116, 240, 224, ${a.toFixed(3)})`
            lg.lineWidth = Math.max(1, 2.2 * (1 - u) * r)
            lg.beginPath()
            lg.arc(rp.x * asp * h, rp.y * h, rad, 0, Math.PI * 2)
            lg.stroke()
          }
          lg.globalCompositeOperation = 'source-over'
        }

        if (bloom) {
          bloom.apply(lg, trailBuf, w, h, {
            threshold: 1,
            strength: (filaments ? 0.52 : 0.36) + 0.12 * treble,
            wide: filaments ? 0.72 : 0.62,
            tight: filaments ? 0.52 : 0.42
          })
        }
        if (vignette) vignette.draw(lg, w, h)

        out.drawImage(layer, 0, 0)
      },
      probe () { return { presses, particles: sim ? sim.p.length : 0 } },
      pointer (kind, x, y, down) {
        if (!sized()) return
        if (kind === 'down' && down) {
          presses++
          sim.poke(x / height, y / height)
          if (hasDoc) {
            if (ripples.length >= 6) ripples.shift()
            ripples.push({ x: x / width, y: y / height, t: clock })
          }
        }
        if (kind === 'up' || !down) sim.point(null)
        else sim.point(x / height, y / height)
      }
    }
  }

  if (typeof module === 'object' && module.exports) module.exports = { world, create }
  else {
    const modes = root.VizCanvas = root.VizCanvas || {}
    modes.chromatic = (canvas, env) => create(canvas, env, false)
    modes.filaments = (canvas, env) => create(canvas, env, true)
  }
})(this)
