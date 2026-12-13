'use strict'
/*
  Two render effects of Advanced Visualization Studio (AVS), ported to
  Canvas2D for the visualization (decision 0015): the Superscope, running
  three examples of its built-in list, and the Dot Plane. Ported from the
  BSD-licensed AVS source as the vis_avs port keeps it,
  https://codeberg.org/exo-cortex/vis_avs at commit
  1cee1f3d4f783b830538c3e4d2082a2c59521dee: avs/vis_avs/e_superscope.h
  (the examples), e_superscope.cpp, e_dotplane.cpp, e_dotplane.h and
  matrix.cpp. The audio they read is the visualization's synthetic signal.

  LICENSE
  -------
Copyright 2005 Nullsoft, Inc.
All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

  * Redistributions of source code must retain the above copyright notice,
    this list of conditions and the following disclaimer.

  * Redistributions in binary form must reproduce the above copyright notice,
    this list of conditions and the following disclaimer in the documentation
    and/or other materials provided with the distribution.

  * Neither the name of Nullsoft nor the names of its contributors may be used to
    endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR
IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER
IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT
OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/

window.VizCanvas = window.VizCanvas || {}

;(function (reg) {
  const F = window.VizFinish
  const PI = Math.PI

  // EEL's rand(x): an integer from 0 below x.
  function rand (x) {
    return Math.floor(Math.random() * Math.max(1, Math.floor(x)))
  }

  // The audio value AVS gives the Superscope at i in [0, 1]: the
  // waveform, linearly interpolated, in [-1, 1].
  function wave (samples, i) {
    const p = Math.max(0, Math.min(1, i)) * (samples.length - 1)
    const k = Math.min(samples.length - 2, Math.floor(p))
    return samples[k] + (samples[k + 1] - samples[k]) * (p - k)
  }

  // The spectrum the Dot Plane reads per column, 0 to 255: the
  // synthesiser's log-spaced bands stretched across the columns.
  function spectrum (bands, x, cols) {
    const p = x * (bands.length - 1) / (cols - 1)
    const k = Math.min(bands.length - 2, Math.floor(p))
    const b = bands[k] + (bands[k + 1] - bands[k]) * (p - k)
    return Math.min(255, Math.floor(255 * Math.log10(1 + 30 * b) / 1.2))
  }

  // ---- Superscope ------------------------------------------------------

  // Examples of the Superscope's built-in list, translated from EEL. Each
  // keeps its variables in s, as EEL keeps them across frames.
  const EXAMPLES = {
    // "Spiral"
    spiral: {
      init (s) { s.n = 800 },
      frame (s) { s.t = s.t - 0.05 },
      point (s) {
        const d = s.i + s.v * 0.2
        const r = s.t + s.i * PI * 4
        s.x = Math.cos(r) * d
        s.y = Math.sin(r) * d
      }
    },
    // "Rotating Bow Thing"
    bow: {
      init (s) { s.n = 80; s.t = 0.0 },
      frame (s) { s.t = s.t + 0.01 },
      point (s) {
        const r = s.i * PI * 2
        const d = Math.sin(r * 3) + s.v * 0.5
        s.x = Math.cos(s.t + r) * d
        s.y = Math.sin(s.t - r) * d
      }
    },
    // "Spiral Graph Fun"
    graph: {
      init (s) { s.n = 100; s.t = 0 },
      frame (s) { s.t = s.t + 0.01 },
      beat (s) { s.n = 80 + rand(120.0) },
      point (s) {
        const r = s.i * PI * 128 + s.t
        s.x = Math.cos(r / 64) * 0.7 + Math.sin(r) * 0.3
        s.y = Math.sin(r / 64) * 0.7 + Math.cos(r) * 0.3
      }
    }
  }

  // One Superscope of an effect list: its example and its colours, which
  // it fades through, 64 frames from one to the next.
  function scope (example, colors, glowW, coreW) {
    const ex = EXAMPLES[example]
    const s = { n: 100, t: 0, r: 0, i: 0, v: 0, x: 0, y: 0, w: 0, h: 0, b: 0 }
    let fresh = true
    let pos = 0
    let ptsX = new Float32Array(256)
    let ptsY = new Float32Array(256)
    let valid = new Uint8Array(256)
    return {
      step (w, h, samples, beat) {
        pos = (pos + 1) % (colors.length * 64)
        s.w = w
        s.h = h
        s.b = beat ? 1 : 0
        if (fresh) {
          ex.init(s)
          fresh = false
        }
        if (ex.frame) ex.frame(s)
        if (beat && ex.beat) ex.beat(s)
        const n = Math.min(4096, Math.floor(s.n))
        if (n < 2) return 0
        if (ptsX.length < n) {
          ptsX = new Float32Array(n)
          ptsY = new Float32Array(n)
          valid = new Uint8Array(n)
        }
        // Aspect-preserving square viewport so spirals and roses stay true circles.
        const cx = w * 0.5
        const cy = h * 0.5
        const rad = Math.min(w, h) * 0.47
        for (let k = 0; k < n; k++) {
          s.i = k / (n - 1)
          s.v = wave(samples, s.i)
          ex.point(s)
          const x = cx + s.x * rad
          const y = cy + s.y * rad
          if (isFinite(x) && isFinite(y)) {
            ptsX[k] = x
            ptsY[k] = y
            valid[k] = 1
          } else {
            valid[k] = 0
          }
        }
        return n
      },
      paint (g, n, pulse, scale) {
        if (n < 2) return
        const p = Math.floor(pos / 64)
        const f = pos & 63
        const c1 = colors[p]
        const c2 = colors[(p + 1) % colors.length]
        const r = Math.floor((((c1 >> 16) & 255) * (63 - f) + ((c2 >> 16) & 255) * f) / 64)
        const gr = Math.floor((((c1 >> 8) & 255) * (63 - f) + ((c2 >> 8) & 255) * f) / 64)
        const b = Math.floor(((c1 & 255) * (63 - f) + (c2 & 255) * f) / 64)

        const trace = () => {
          g.beginPath()
          let pen = false
          for (let k = 0; k < n; k++) {
            if (!valid[k]) {
              pen = false
              continue
            }
            if (pen) g.lineTo(ptsX[k], ptsY[k])
            else {
              g.moveTo(ptsX[k], ptsY[k])
              pen = true
            }
          }
          g.stroke()
        }

        // Pass 1: wide translucent luminous halo
        g.strokeStyle = `rgba(${r}, ${gr}, ${b}, 0.30)`
        g.lineWidth = glowW * scale * (1 + 0.42 * pulse)
        trace()
        // Pass 2: crisp jewel-toned filament core
        const hr = Math.min(255, r + 52)
        const hg = Math.min(255, gr + 52)
        const hb = Math.min(255, b + 52)
        g.strokeStyle = `rgba(${hr}, ${hg}, ${hb}, 0.92)`
        g.lineWidth = coreW * scale * (1 + 0.30 * pulse)
        trace()
      }
    }
  }

  // The effect list of the superscope mode: half-res zoom-rotate optical
  // tunnel feedback, three luminous scopes on CPU offscreen layer, and bloom.
  function superscope (canvas) {
    const useCpu = !!(F && F.hasDoc())
    const out = canvas.getContext('2d', useCpu ? { alpha: false } : undefined)
    const list = [
      scope('graph', [0x4876ff, 0xa256ff, 0x26ded4], 4.2, 1.35),
      scope('bow', [0xff8424, 0xff366e, 0xffdc36], 5.0, 1.65),
      scope('spiral', [0xeef8ff, 0x82e6ff, 0xffe296], 4.4, 1.45)
    ]
    const STEP = 1 / 60
    let acc = 0
    let beats = -1
    let pulse = 0
    let layer = null
    let sharp = null
    let fbA = null
    let fbB = null
    const bloom = useCpu ? new F.Bloom(4) : null
    const vig = useCpu ? new F.Vignette(0.36, 0.56, '3, 4, 14') : null
    let lastN = [0, 0, 0]

    return {
      draw (synth, dt = 1 / 60) {
        const w = canvas.width
        const h = canvas.height
        if (w < 4 || h < 4) return
        acc = Math.min(acc + dt, 0.1)
        pulse *= Math.exp(-dt * 7)

        if (!useCpu) {
          out.fillStyle = '#040612'
          out.fillRect(0, 0, w, h)
          return
        }

        const fw = Math.max(8, w >> 1)
        const fh = Math.max(8, h >> 1)
        const resized = !layer || layer.w !== w || layer.h !== h
        layer = F.ensureCanvas(layer, w, h, true)
        sharp = F.ensureCanvas(sharp, w, h, true)
        fbA = F.ensureCanvas(fbA, fw, fh, true)
        fbB = F.ensureCanvas(fbB, fw, fh, true)
        if (resized) {
          fbA.g.fillStyle = '#040614'
          fbA.g.fillRect(0, 0, fw, fh)
          fbB.g.fillStyle = '#040614'
          fbB.g.fillRect(0, 0, fw, fh)
        }

        const sg = sharp.g
        const scale = Math.max(0.75, Math.min(w, h) / 420)
        let stepped = false
        while (acc >= STEP) {
          acc -= STEP
          stepped = true
          const beat = beats >= 0 && synth.beats !== beats
          beats = synth.beats
          if (beat) pulse = 1

          // Zoom-rotate AVS Dynamic Movement tunnel pass at half-res
          const bg = fbB.g
          bg.globalCompositeOperation = 'source-over'
          bg.globalAlpha = 1
          bg.fillStyle = '#040614'
          bg.fillRect(0, 0, fw, fh)
          bg.save()
          bg.translate(fw * 0.5, fh * 0.5)
          bg.rotate(0.0042 + 0.004 * synth.level.treble)
          const z = 1.016 + 0.012 * synth.level.bass
          bg.scale(z, z)
          bg.globalAlpha = 0.87
          bg.imageSmoothingEnabled = true
          bg.drawImage(fbA.c, -fw * 0.5, -fh * 0.5)
          bg.restore()
          // Swap ping-pong buffers
          const tmp = fbA
          fbA = fbB
          fbB = tmp

          for (let i = 0; i < list.length; i++) lastN[i] = list[i].step(w, h, synth.samples, beat)
        }

        if (stepped) {
          sg.clearRect(0, 0, w, h)
          sg.globalCompositeOperation = 'lighter'
          sg.lineJoin = 'round'
          sg.lineCap = 'round'
          for (let i = 0; i < list.length; i++) list[i].paint(sg, lastN[i], pulse, scale)
          sg.globalCompositeOperation = 'source-over'

          // Stamp fresh glowing scopes into the feedback tunnel
          fbA.g.globalCompositeOperation = 'lighter'
          fbA.g.globalAlpha = 0.72
          fbA.g.drawImage(sharp.c, 0, 0, fw, fh)
          fbA.g.globalAlpha = 1
          fbA.g.globalCompositeOperation = 'source-over'
        }

        const g = layer.g
        // Deep midnight-indigo ground + glowing tunnel + razor-sharp active scopes
        g.globalCompositeOperation = 'source-over'
        g.globalAlpha = 1
        g.imageSmoothingEnabled = true
        g.drawImage(fbA.c, 0, 0, w, h)
        g.globalCompositeOperation = 'lighter'
        g.drawImage(sharp.c, 0, 0)
        g.globalCompositeOperation = 'source-over'
        bloom.apply(g, sharp.c, w, h, { strength: 0.56, tight: 0.5, wide: 0.65 })
        vig.draw(g, w, h)
        out.drawImage(layer.c, 0, 0)
      }
    }
  }

  // ---- Dot Plane -------------------------------------------------------

  const GRID = 64

  function rotate (m, axis, deg) {
    const d = deg * 3.141592653589 / 180
    m.fill(0)
    m[((axis - 1) << 2) + axis - 1] = m[15] = 1
    const m1 = axis % 3
    const m2 = (m1 + 1) % 3
    const c = Math.cos(d)
    const s = Math.sin(d)
    m[(m1 << 2) + m1] = c
    m[(m1 << 2) + m2] = s
    m[(m2 << 2) + m2] = c
    m[(m2 << 2) + m1] = -s
  }

  function translate (m, x, y, z) {
    m.fill(0)
    m[0] = m[5] = m[10] = m[15] = 1
    m[3] = x
    m[7] = y
    m[11] = z
  }

  function multiply (dest, src) {
    const t = Float32Array.from(dest)
    for (let i = 0; i < 16; i += 4) {
      for (let j = 0; j < 4; j++) dest[i + j] = src[i] * t[j] + src[i + 1] * t[4 + j] + src[i + 2] * t[8 + j] + src[i + 3] * t[12 + j]
    }
  }

  // The default colours of the Dot Plane, low to high, as 0xRRGGBB.
  const PLANE_COLORS = [0x1c6b18, 0xff0a23, 0x2a1d74, 0x9036d9, 0x6b88ff]

  function colorMap () {
    const map = new Uint32Array(64)
    for (let t = 0; t < 4; t++) {
      const c1 = PLANE_COLORS[t]
      const c2 = PLANE_COLORS[t + 1]
      const ch = (c, sh) => (c >> sh) & 255
      let r = ch(c1, 0) << 16
      let g = ch(c1, 8) << 16
      let b = ch(c1, 16) << 16
      const dr = Math.trunc(((ch(c2, 0) - ch(c1, 0)) << 16) / 16)
      const dg = Math.trunc(((ch(c2, 8) - ch(c1, 8)) << 16) / 16)
      const db = Math.trunc(((ch(c2, 16) - ch(c1, 16)) << 16) / 16)
      for (let x = 0; x < 16; x++) {
        map[t * 16 + x] = (r >> 16) | ((g >> 16) << 8) | ((b >> 16) << 16)
        r += dr
        g += dg
        b += db
      }
    }
    return map
  }

  function dotplane (canvas) {
    const useCpu = !!(F && F.hasDoc())
    const out = canvas.getContext('2d', useCpu ? { alpha: false } : undefined)
    let layer = null
    let bgCache = null
    let buf = null
    let img = null
    let px = null
    const bloom = useCpu ? new F.Bloom(4) : null
    const vig = useCpu ? new F.Vignette(0.38, 0.56, '2, 3, 10') : null
    const height = new Float32Array(GRID * GRID)
    const delta = new Float32Array(GRID * GRID)
    const color = new Uint32Array(GRID * GRID)
    const map = colorMap()
    const transform = new Float32Array(16)
    const t2 = new Float32Array(16)
    const line = new Float32Array(GRID)
    const ridgeX = new Float32Array(GRID)
    const ridgeY = new Float32Array(GRID)
    const ridgeOk = new Uint8Array(GRID)
    let rotation = 0
    const SPEED = 6
    const ANGLE = -20
    const STEP = 1 / 30
    let acc = STEP
    let cw = 0
    let ch = 0

    function frame (bands) {
      line.set(height.subarray(0, GRID))
      for (let y = 0, row = (GRID - 2) * GRID; y < GRID; y++, row -= GRID) {
        const next = row + GRID
        if (y === GRID - 1) {
          for (let x = 0; x < GRID; x++) {
            const a = spectrum(bands, x, GRID)
            height[next + x] = a
            color[next + x] = map[Math.min(a >> 2, 63)]
            delta[next + x] = (a - line[x]) / 90
          }
        } else {
          for (let x = 0; x < GRID; x++) {
            let hgt = height[row + x] + delta[row + x]
            if (hgt < 0) hgt = 0
            height[next + x] = hgt
            delta[next + x] = delta[row + x] - 0.15 * (hgt / 255)
            color[next + x] = color[row + x]
          }
        }
      }
    }

    // Additive saturating pixel write in ABGR Uint32 format
    function addPx (idx, r, g, b) {
      const cur = px[idx]
      const nr = (cur & 255) + r
      const ng = ((cur >> 8) & 255) + g
      const nb = ((cur >> 16) & 255) + b
      px[idx] = 0xff000000 | ((nb > 255 ? 255 : nb) << 16) | ((ng > 255 ? 255 : ng) << 8) | (nr > 255 ? 255 : nr)
    }

    function project (px3, py3, pz3, m, zoom, hw, hh) {
      const ox = px3 * m[0] + py3 * m[1] + pz3 * m[2] + m[3]
      const oy = px3 * m[4] + py3 * m[5] + pz3 * m[6] + m[7]
      const oz = px3 * m[8] + py3 * m[9] + pz3 * m[10] + m[11]
      if (oz <= 1) return null
      const z = zoom / oz
      return [ox * z + hw, oy * z + hh, oz]
    }

    function paintBackdrop (g, w, h) {
      const gr = g.createRadialGradient(w * 0.5, h * 0.54, Math.min(w, h) * 0.04, w * 0.5, h * 0.52, Math.hypot(w, h) * 0.62)
      gr.addColorStop(0, '#0c1530')
      gr.addColorStop(0.45, '#060a1c')
      gr.addColorStop(1, '#020309')
      g.fillStyle = gr
      g.fillRect(0, 0, w, h)
      // Subtle horizon glow band
      const hz = g.createLinearGradient(0, h * 0.34, 0, h * 0.72)
      hz.addColorStop(0, 'rgba(56, 98, 210, 0)')
      hz.addColorStop(0.5, 'rgba(66, 118, 235, 0.075)')
      hz.addColorStop(1, 'rgba(56, 98, 210, 0)')
      g.fillStyle = hz
      g.fillRect(0, h * 0.34, w, h * 0.38)
    }

    function plot (w, h) {
      // Fast packed persistence decay (~0.74x per step) for silky luminous trails
      for (let i = 0; i < px.length; i++) {
        const v = px[i]
        if (v === 0xff000000) continue
        const r = ((v & 255) * 188) >> 8
        const gr = (((v >> 8) & 255) * 188) >> 8
        const b = (((v >> 16) & 255) * 194) >> 8
        px[i] = 0xff000000 | (b << 16) | (gr << 8) | r
      }
      rotate(transform, 2, rotation)
      rotate(t2, 1, ANGLE)
      multiply(transform, t2)
      translate(t2, 0, -20, 400)
      multiply(transform, t2)
      const m = transform
      const zoom = Math.min(w * 460 / 640, h * 460 / 480)
      const hw = w >> 1
      const hh = h >> 1

      for (let y = 0; y < GRID; y++) {
        const start = (rotation < 90 || rotation > 270) ? GRID - y - 1 : y
        let step = 350 / GRID
        let cy = -(GRID * 0.5) * step
        const cx = (start - GRID * 0.5) * step
        let at = start * GRID
        let dir = 1
        if (rotation < 180) {
          dir = -1
          step = -step
          cy = -cy + step
          at += GRID - 1
        }
        for (let x = 0; x < GRID; x++) {
          const hVal = height[at]
          const vy = 64 - hVal
          const ox = cy * m[0] + vy * m[1] + cx * m[2] + m[3]
          const oy = cy * m[4] + vy * m[5] + cx * m[6] + m[7]
          const oz = cy * m[8] + vy * m[9] + cx * m[10] + m[11]
          if (oz > 1) {
            const z = zoom / oz
            const sx = Math.trunc(ox * z) + hw
            const sy = Math.trunc(oy * z) + hh
            if (sy >= 1 && sy < h - 1 && sx >= 1 && sx < w - 1) {
              const c = color[at]
              // Lift luminance with height and atmospheric depth clarity
              const depth = Math.max(0.28, Math.min(1.25, 440 / oz))
              const lift = 0.78 + (hVal / 255) * 0.85
              const gain = depth * lift
              const br = Math.min(255, Math.round(((c >> 16) & 255) * gain + (hVal > 90 ? 48 : 16)))
              const bg = Math.min(255, Math.round(((c >> 8) & 255) * gain + (hVal > 90 ? 44 : 18)))
              const bb = Math.min(255, Math.round((c & 255) * gain + (hVal > 90 ? 58 : 26)))
              const idx = sy * w + sx
              // Core pixel (brighter near camera)
              addPx(idx, br, bg, bb)
              // Depth-sized glowing additive cross splat
              const arm = oz < 430 ? 0.52 : 0.28
              const ar = Math.round(br * arm)
              const ag = Math.round(bg * arm)
              const ab = Math.round(bb * arm)
              addPx(idx - 1, ar, ag, ab)
              addPx(idx + 1, ar, ag, ab)
              addPx(idx - w, ar, ag, ab)
              addPx(idx + w, ar, ag, ab)
            }
          }
          cy += step
          at += dir
        }
      }
    }

    // Draw subtle 3D zero-level reference grid + luminous front crest polyline
    function drawGridAndCrest (g, w, h) {
      const m = transform
      const zoom = Math.min(w * 460 / 640, h * 460 / 480)
      const hw = w * 0.5
      const hh = h * 0.5
      const half = 175

      // Subtle holographic base coordinate grid at y = 64
      g.strokeStyle = 'rgba(92, 162, 255, 0.22)'
      g.lineWidth = 1
      g.beginPath()
      for (let i = 0; i <= 8; i++) {
        const t = -half + (350 * i) / 8
        const a = project(t, 64, -half, m, zoom, hw, hh)
        const b = project(t, 64, half, m, zoom, hw, hh)
        if (a && b) {
          g.moveTo(a[0], a[1])
          g.lineTo(b[0], b[1])
        }
        const c = project(-half, 64, t, m, zoom, hw, hh)
        const d = project(half, 64, t, m, zoom, hw, hh)
        if (c && d) {
          g.moveTo(c[0], c[1])
          g.lineTo(d[0], d[1])
        }
      }
      g.stroke()

      // Leading active spectrum ridge at row 0
      const step = 350 / GRID
      const cx0 = -(GRID * 0.5) * step
      for (let x = 0; x < GRID; x++) {
        const cy0 = (x - GRID * 0.5) * step
        const p = project(cy0, 64 - height[x], cx0, m, zoom, hw, hh)
        if (p) {
          ridgeX[x] = p[0]
          ridgeY[x] = p[1]
          ridgeOk[x] = 1
        } else {
          ridgeOk[x] = 0
        }
      }
      g.globalCompositeOperation = 'lighter'
      g.lineJoin = 'round'
      g.strokeStyle = 'rgba(130, 210, 255, 0.32)'
      g.lineWidth = 3.2
      g.beginPath()
      let pen = false
      for (let x = 0; x < GRID; x++) {
        if (!ridgeOk[x]) { pen = false; continue }
        if (pen) g.lineTo(ridgeX[x], ridgeY[x])
        else { g.moveTo(ridgeX[x], ridgeY[x]); pen = true }
      }
      g.stroke()
      g.strokeStyle = 'rgba(218, 242, 255, 0.78)'
      g.lineWidth = 1.1
      g.stroke()
      g.globalCompositeOperation = 'source-over'
    }

    return {
      draw (synth, dt = 1 / 60) {
        const W = canvas.width
        const H = canvas.height
        if (W < 4 || H < 4) return
        if (!useCpu) return

        // Adaptive crisp buffer up to 240,000 px
        const k = Math.max(1, Math.sqrt((W * H) / 240000))
        const w = Math.max(1, Math.round(W / k))
        const h = Math.max(1, Math.round(H / k))
        if (W !== cw || H !== ch || !img || img.width !== w || img.height !== h) {
          cw = W
          ch = H
          layer = F.ensureCanvas(layer, W, H, true)
          bgCache = F.ensureCanvas(bgCache, W, H, true)
          buf = F.ensureCanvas(buf, w, h, true)
          paintBackdrop(bgCache.g, W, H)
          img = buf.g.createImageData(w, h)
          px = new Uint32Array(img.data.buffer)
          px.fill(0xff000000)
        }

        acc = Math.min(acc + dt, 0.2)
        if (acc < STEP) return
        while (acc >= STEP) {
          acc -= STEP
          frame(synth.bands)
          rotation += SPEED / 5
          if (rotation >= 360) rotation -= 360
          if (rotation < 0) rotation += 360
        }
        plot(w, h)
        buf.g.putImageData(img, 0, 0)

        const g = layer.g
        g.globalCompositeOperation = 'source-over'
        g.globalAlpha = 1
        g.drawImage(bgCache.c, 0, 0)
        drawGridAndCrest(g, W, H)
        g.globalCompositeOperation = 'lighter'
        g.imageSmoothingEnabled = true
        g.drawImage(buf.c, 0, 0, W, H)
        g.globalCompositeOperation = 'source-over'
        bloom.apply(g, buf.c, W, H, { strength: 0.78, tight: 0.5, wide: 0.75 })
        vig.draw(g, W, H)
        out.drawImage(layer.c, 0, 0)
      },

      // For the tests: the plane's turn, in degrees.
      probe () {
        return { rotation }
      }
    }
  }

  reg.superscope = superscope
  reg.dotplane = dotplane
})(window.VizCanvas)
