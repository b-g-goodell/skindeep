'use strict'
// Fern mode (decision 0015): an enchanted moonlit night garden of fern
// fronds, one a turn. A prompt sends up a fiddlehead, which unrolls
// along its spiral as the turn works, pinna by pinna from the foot, and
// opens at the stop. A tool call lights the pinna behind the coil in its
// class's colour and looses glowing spores. An output event runs sap
// light up the rachis, a subagent sprouts a small frond, compaction
// withers the older half, and idle curls fronds under moonlight with
// drifting mist and blooming fireflies.

;(function (root) {
  const F = root.VizFinish
  const SPECIES = [
    [[0, 0, 0, 0.16, 0, 0, 0.01], [0.85, 0.04, -0.04, 0.85, 0, 1.6, 0.85], [0.2, -0.26, 0.23, 0.22, 0, 1.6, 0.07], [-0.15, 0.28, 0.26, 0.24, 0, 0.44, 0.07]],
    [[0, 0, 0, 0.25, 0, -0.4, 0.02], [0.95, 0.005, -0.005, 0.93, -0.002, 0.5, 0.84], [0.035, -0.2, 0.16, 0.04, -0.09, 0.02, 0.07], [-0.04, 0.2, 0.16, 0.04, 0.083, 0.12, 0.07]],
    [[0, 0, 0, 0.25, 0, -0.14, 0.02], [0.85, 0.02, -0.02, 0.83, 0, 1, 0.84], [0.09, -0.28, 0.3, 0.11, 0, 0.6, 0.07], [-0.09, 0.28, 0.3, 0.09, 0, 0.7, 0.07]],
    [[0, 0, 0, 0.25, 0, -0.4, 0.02], [0.95, 0.002, -0.002, 0.93, -0.002, 0.5, 0.84], [0.035, -0.11, 0.27, 0.01, -0.05, 0.005, 0.07], [-0.04, 0.11, 0.27, 0.01, 0.047, 0.06, 0.07]]
  ]

  function unit (maps) {
    const m = maps.map(r => r.slice())
    const g = m[1]
    const s = (g[0] + g[3]) / 2
    const r = (g[1] - g[2]) / 2
    g[0] = g[3] = s
    g[1] = r
    g[2] = -r
    const det = (1 - s) * (1 - s) + r * r
    const tx = ((1 - s) * g[4] + r * g[5]) / det
    const ty = (-r * g[4] + (1 - s) * g[5]) / det
    const by = m[0][5] / (1 - m[0][3])
    const L = Math.hypot(tx, ty - by)
    const co = (ty - by) / L
    const si = tx / L
    return m.map(([a, b, c, d, e, f, p]) => {
      const ra = co * a - si * c
      const rb = co * b - si * d
      const rc = si * a + co * c
      const rd = si * b + co * d
      const ux = b * by + e
      const uy = d * by + f - by
      return [ra * co - rb * si, ra * si + rb * co, rc * co - rd * si, rc * si + rd * co, (co * ux - si * uy) / L, (si * ux + co * uy) / L, p]
    })
  }
  const UNIT = SPECIES.map(unit)

  function iterate (maps, cum, n, p, out) {
    let x = p.x
    let y = p.y
    for (let i = 0; i < n; i++) {
      const u = Math.random()
      let k = 0
      while (k < 3 && u > cum[k]) k++
      const m = maps[k]
      const nx = m[0] * x + m[1] * y + m[4]
      y = m[2] * x + m[3] * y + m[5]
      x = nx
      if (!(Math.abs(x) < 1e3 && Math.abs(y) < 1e3)) {
        x = 0
        y = 0
      }
      out(x, y, k, i)
    }
    p.x = x
    p.y = y
  }

  const CLASS_HUE = [200, 120, 40, 0, 280, 320]
  const NN = 44
  const NS = 24
  const NP = 9
  const MAXF = 6
  const MAXB = 3
  const STIPE = 0.28

  function smooth (x) {
    const t = Math.max(0, Math.min(1, x))
    return t * t * (3 - 2 * t)
  }

  function hsl (h, s, l) {
    h = ((h % 360) + 360) % 360
    const f = n => {
      const k = (n + h / 30) % 12
      return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    }
    return [f(0), f(8), f(4)]
  }

  function strand (x, y, a, len, c, T, bend, sway, P, n) {
    let k = 0
    P[k++] = x
    P[k++] = y
    P[k++] = a
    P[k++] = 0
    const ub = 1 - Math.min(0.6, 1.6 * (1 - c))
    let s0 = 0
    for (let i = 1; i <= n; i++) {
      const u = i / n
      const s = u <= ub ? c * u / ub : c + (1 - c) * (u - ub) / (1 - ub)
      const ds = s - s0
      const mid = (s + s0) / 2
      a += (bend + sway(mid)) * ds
      if (mid > c) a += T * 2 * Math.PI * 2.5 * Math.pow((mid - c) / (1 - c), 1.5) * ds / (1 - c)
      x += len * ds * Math.sin(a)
      y -= len * ds * Math.cos(a)
      P[k++] = x
      P[k++] = y
      P[k++] = a
      P[k++] = s
      s0 = s
    }
    return n + 1
  }

  const still = () => 0

  const LV = 8
  let table = null
  function tableOf (C) {
    if (table) return table
    table = new Float32Array(360 * LV * 3)
    for (let h = 0; h < 360; h++) {
      for (let c = 0; c < LV; c++) {
        const v = C.oklch(0.74, 0.155 * c / (LV - 1), h)
        for (let k = 0; k < 3; k++) table[3 * (h * LV + c) + k] = v[k] / 255
      }
    }
    return table
  }

  // Build one seamless scrolling mist ribbon sprite (width = 2*w for smooth tiling)
  function buildMist (w, h, seed, tint, alpha) {
    if (!F || !F.hasDoc()) return null
    const buf = F.makeCanvas(w, h, true)
    const g = buf.g
    let s = seed >>> 0
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
    for (let i = 0; i < 18; i++) {
      const cx = rnd() * w
      const cy = h * (0.45 + 0.45 * rnd())
      const rx = w * (0.12 + 0.18 * rnd())
      const ry = h * (0.28 + 0.35 * rnd())
      for (const ox of [-w, 0, w]) {
        g.save()
        g.translate(cx + ox, cy)
        g.scale(1, ry / rx)
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx)
        gr.addColorStop(0, `rgba(${tint}, ${(alpha * (0.5 + 0.5 * rnd())).toFixed(3)})`)
        gr.addColorStop(0.55, `rgba(${tint}, ${(alpha * 0.25).toFixed(3)})`)
        gr.addColorStop(1, `rgba(${tint}, 0)`)
        g.fillStyle = gr
        g.fillRect(-rx, -rx, rx * 2, rx * 2)
        g.restore()
      }
    }
    return buf.c
  }

  // Separable 3-tap blur pass in-place on Float32Array (sw x sh) via scratch tmp.
  function blur3 (src, tmp, sw, sh) {
    for (let y = 0; y < sh; y++) {
      const row = y * sw
      tmp[row] = (src[row] * 3 + src[row + 1]) * 0.25
      for (let x = 1; x < sw - 1; x++) tmp[row + x] = (src[row + x - 1] + src[row + x] * 2 + src[row + x + 1]) * 0.25
      tmp[row + sw - 1] = (src[row + sw - 2] + src[row + sw - 1] * 3) * 0.25
    }
    for (let x = 0; x < sw; x++) {
      src[x] = (tmp[x] * 3 + tmp[x + sw]) * 0.25
      for (let y = 1; y < sh - 1; y++) {
        const at = y * sw + x
        src[at] = (tmp[at - sw] + tmp[at] * 2 + tmp[at + sw]) * 0.25
      }
      const last = (sh - 1) * sw + x
      src[last] = (tmp[last - sw] + tmp[last] * 3) * 0.25
    }
  }

  function create (canvas) {
    const useCpu = !!(F && F.hasDoc())
    const out = canvas.getContext('2d', useCpu ? { alpha: false } : undefined)
    const buf = document.createElement('canvas')
    const bg = buf.getContext('2d', { willReadFrequently: true })
    let layer = null
    let mistFar = null
    let mistNear = null
    const mark = {}
    const tab = root.VizColor ? tableOf(root.VizColor) : null
    const paint = tab
      ? (h, sat) => {
        const i = 3 * ((Math.round(((h % 360) + 360) % 360) % 360) * LV + Math.round(Math.max(0, Math.min(1, sat / 0.9)) * (LV - 1)))
        return [tab[i], tab[i + 1], tab[i + 2]]
      }
      : (h, sat) => hsl(h, sat, 0.5)
    const AMBER = tab ? 75 : 40
    const P = new Float64Array(4 * (NN + 1))
    const Q = new Float64Array(4 * (NP + 1))
    let img = null
    let px = null
    let R = null
    let G = null
    let B = null
    // Quarter-res HDR bloom buffers (linear radiance blur before tone map)
    let br = null
    let bgg = null
    let bb = null
    let btmp = null
    let hw = 0
    let hh = 0
    let base = null
    let bw = 0
    let bh = 0
    let cw = 0
    let ch = 0
    let t = 0
    let gust = 0
    let wake = 0
    let hue = 360 * Math.random()
    let ripe = 0
    let clicks = 0
    let grown = 0
    const fronds = []
    const spores = []
    let gain = 1
    const flies = Array.from({ length: 48 }, () => ({
      x: Math.random(),
      y: 0.2 + 0.7 * Math.random(),
      ph: 6.3 * Math.random(),
      v: 0.38 + 0.95 * Math.random(),
      warm: Math.random() < 0.72
    }))

    function line (x0, y0, x1, y1, r, g, b) {
      const dx = x1 - x0
      const dy = y1 - y0
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))))
      const sx = dx / n
      const sy = dy / n
      const wide = Math.abs(dx) >= Math.abs(dy)
      let x = x0
      let y = y0
      for (let i = 0; i < n; i++) {
        const ix = wide ? x | 0 : Math.floor(x - 0.5)
        const iy = wide ? Math.floor(y - 0.5) : y | 0
        const f = wide ? y - 0.5 - iy : x - 0.5 - ix
        const nx = wide ? ix : ix + 1
        const ny = wide ? iy + 1 : iy
        if (ix >= 0 && iy >= 0 && ix < bw && iy < bh) {
          const at = iy * bw + ix
          const k = (1 - f) * gain
          R[at] += r * k
          G[at] += g * k
          B[at] += b * k
        }
        if (nx >= 0 && ny >= 0 && nx < bw && ny < bh) {
          const at = ny * bw + nx
          const k = f * gain
          R[at] += r * k
          G[at] += g * k
          B[at] += b * k
        }
        x += sx
        y += sy
      }
    }

    function glow (x, y, rad, r, g, b) {
      const x0 = Math.max(0, Math.floor(x - rad))
      const x1 = Math.min(bw - 1, Math.ceil(x + rad))
      const y0 = Math.max(0, Math.floor(y - rad))
      const y1 = Math.min(bh - 1, Math.ceil(y + rad))
      const k = 1 / (rad * rad)
      for (let iy = y0; iy <= y1; iy++) {
        for (let ix = x0; ix <= x1; ix++) {
          const d = ((ix - x) * (ix - x) + (iy - y) * (iy - y)) * k
          if (d >= 1) continue
          const w = (1 - d) * (1 - d) * gain
          const at = iy * bw + ix
          R[at] += r * w
          G[at] += g * w
          B[at] += b * w
        }
      }
    }

    function place () {
      let best = 0.5
      let far = -1
      for (let k = 0; k < 24; k++) {
        const x = 0.18 + 0.64 * Math.random()
        let d = 1
        for (const f of fronds) if (!f.wither && !f.baby) d = Math.min(d, Math.abs(f.x - x))
        if (d > far) {
          far = d
          best = x
        }
      }
      return best
    }

    function sprout (opts) {
      const x = opts.x ?? place()
      hue = (hue + 67 + 40 * Math.random()) % 360
      const side = x < 0.5 ? -1 : 1
      const f = { x, scale: 0.8 + 0.2 * Math.random(), hue, open: 0, rise: 0, ph: 6.3 * Math.random(), side, lean: side * (0.05 + 0.15 * Math.random()), tint: new Float32Array(NS), thue: new Float32Array(NS), wither: 0, shy: 0, sap: [], born: t, baby: false, parent: null, puff: null, goal: 0, next: 0, ...opts }
      fronds.push(f)
      const kin = fronds.filter(q => !q.wither && q.baby === f.baby)
      if (kin.length > (f.baby ? MAXB : MAXF)) kin[0].wither = 0.001
      return f
    }
    for (let i = 0; i < 4; i++) {
      const f = sprout({ x: 0.18 + 0.64 * (i + 0.3 * Math.random()) / 3.3 })
      f.open = 0.9 + 0.1 * Math.random()
      f.rise = 1
    }
    const first = sprout({})
    first.open = 0.2
    first.rise = 1

    function active () {
      for (let i = fronds.length - 1; i >= 0; i--) if (!fronds[i].wither && !fronds[i].baby) return fronds[i]
      return sprout({})
    }

    function react (e) {
      const f = active()
      if (e.kind === 3) {
        f.goal = 1
        sprout({})
        wake = 1
      } else if (e.kind === 2) {
        const j = Math.min(NS - 1, Math.max(f.next, Math.floor(0.9 * NS * f.open)))
        f.next = j + 1
        const h = CLASS_HUE[e.cls] ?? 200
        f.tint[j] = 1
        f.thue[j] = h
        f.puff = { j, h }
      } else if (e.kind === 4) {
        gust = 1
        f.goal = 1
      } else if (e.kind === 5) {
        sprout({ x: f.x - f.side * 0.045, baby: true, parent: f, scale: 0.3 + 0.1 * Math.random(), hue: f.hue + 40, side: -f.side, lean: -f.side * 0.3 })
      } else if (e.kind === 6) {
        const live = fronds.filter(q => !q.wither && q !== f)
        for (const q of live.slice(0, Math.ceil(live.length / 2))) q.wither = 0.001
      } else {
        f.sap.push(t)
        if (f.sap.length > 6) f.sap.shift()
        f.open = Math.min(1, f.open + 0.01)
      }
    }

    // 3-tier moonlit forest backdrop: starfield, full moon + atmospheric halo,
    // slanting volumetric moonbeams, and 3 depth tiers of chaos-game ferns.
    function backdrop () {
      base = new Uint8ClampedArray(3 * bw * bh)
      const shFar = new Float32Array(bw * bh)
      const shMid = new Float32Array(bw * bh)
      const shNear = new Float32Array(bw * bh)
      const p = { x: 0, y: 0 }
      let seed = 88127
      const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }

      for (let k = 0; k < 30; k++) {
        const maps = UNIT[k % 4]
        let acc = 0
        const cum = maps.map(m => (acc += m[6]))
        for (let j = 0; j < 4; j++) cum[j] /= acc
        const tier = k % 3 // 0 far, 1 mid, 2 near
        const target = tier === 0 ? shFar : tier === 1 ? shMid : shNear
        const hh = bh * (tier === 0 ? 0.24 + 0.16 * rnd() : tier === 1 ? 0.34 + 0.22 * rnd() : 0.44 + 0.26 * rnd())
        const fx = bw * (k + 0.15 + 0.7 * rnd()) / 30
        const fy = bh * (tier === 0 ? 0.84 : tier === 1 ? 0.94 : 1.04)
        const mir = rnd() < 0.5 ? -1 : 1
        const tilt = 0.30 * (rnd() - 0.5)
        const co = Math.cos(tilt)
        const si = Math.sin(tilt)
        const w = tier === 0 ? 0.32 : tier === 1 ? 0.55 : 0.85
        iterate(maps, cum, Math.round(hh * 185), p, (x, y) => {
          const ix = (fx + (mir * x * co - y * si) * hh) | 0
          const iy = (fy - (mir * x * si + y * co) * hh) | 0
          if (ix >= 0 && iy >= 0 && ix < bw && iy < bh) target[iy * bw + ix] += w
        })
      }

      // Moon center & radius
      const mx = bw * 0.79
      const my = bh * 0.16
      const mr = Math.min(bw, bh) * 0.055

      for (let iy = 0; iy < bh; iy++) {
        const ny = iy / bh
        const mist = smooth((ny - 0.48) / 0.52)
        const v = ny - 0.5
        for (let ix = 0; ix < bw; ix++) {
          const nx = ix / bw
          const at = iy * bw + ix
          const u = nx - 0.5
          const vig = 1 - 0.52 * Math.min(1, 1.9 * (u * u + v * v))

          // Deep indigo-to-pine twilight sky gradient
          let r = 4 + 6 * (1 - ny) * (1 - ny) + 12 * mist
          let g = 9 + 11 * ny + 26 * mist
          let b = 22 + 16 * (1 - ny * 0.4) + 34 * mist

          // Soft moon disc + multi-ring lunar aureole
          const md = Math.hypot(ix - mx, iy - my)
          const halo1 = Math.exp(-md / (mr * 3.8))
          const halo2 = Math.exp(-md / (mr * 11.5))
          const disc = smooth((mr * 1.12 - md) / Math.max(1.5, mr * 0.25))
          r += 165 * disc + 46 * halo1 + 14 * halo2
          g += 182 * disc + 62 * halo1 + 22 * halo2
          b += 205 * disc + 82 * halo1 + 36 * halo2

          // Slanting diagonal moonbeams filtering from upper right
          const bx = (nx - 0.78) + (ny - 0.16) * 0.52
          const b1 = Math.exp(-Math.pow((bx + 0.06) / 0.075, 2))
          const b2 = Math.exp(-Math.pow((bx + 0.24) / 0.095, 2))
          const b3 = Math.exp(-Math.pow((bx - 0.11) / 0.065, 2))
          const beam = (b1 * 0.8 + b2 * 0.65 + b3 * 0.5) * smooth((ny - 0.08) / 0.3) * (1 - 0.45 * ny)
          r += 12 * beam
          g += 22 * beam
          b += 30 * beam

          // 3 depth tiers of chaos-game silhouettes (aerial perspective!)
          const d0 = shFar[at] / (shFar[at] + 2.2)
          const d1 = shMid[at] / (shMid[at] + 2.0)
          const d2 = shNear[at] / (shNear[at] + 1.8)
          r = r * (1 - 0.55 * d0) + 15 * d0
          g = g * (1 - 0.45 * d0) + 34 * d0
          b = b * (1 - 0.35 * d0) + 46 * d0
          r = r * (1 - 0.68 * d1) + 12 * d1
          g = g * (1 - 0.55 * d1) + 38 * d1
          b = b * (1 - 0.50 * d1) + 44 * d1
          r = r * (1 - 0.80 * d2) + 8 * d2
          g = g * (1 - 0.70 * d2) + 32 * d2
          b = b * (1 - 0.72 * d2) + 34 * d2

          base[3 * at] = Math.min(255, r * vig)
          base[3 * at + 1] = Math.min(255, g * vig)
          base[3 * at + 2] = Math.min(255, b * vig)
        }
      }

      // Subtle pinpoint stars in the upper moonlit canopy
      for (let k = 0; k < 56; k++) {
        const sx = Math.floor(rnd() * bw)
        const sy = Math.floor(rnd() * bh * 0.58)
        const at = sy * bw + sx
        if (shNear[at] > 0.3 || shMid[at] > 0.5) continue
        if (Math.hypot(sx - mx, sy - my) < mr * 1.4) continue
        const mag = 45 + 135 * Math.pow(rnd(), 2.2)
        const o = 3 * at
        base[o] = Math.min(255, base[o] + mag * 0.88)
        base[o + 1] = Math.min(255, base[o + 1] + mag * 0.95)
        base[o + 2] = Math.min(255, base[o + 2] + mag)
      }
    }

    function frond (f, L, idle, rank) {
      const S = bh / 380
      const H = bh * f.scale * (0.3 + 0.7 * smooth(f.rise)) * (1 - 0.4 * smooth(f.wither))
      const bx = f.x * bw
      const by = bh * 1.01 + bh * 0.5 * smooth(f.wither)
      const open = f.open * (1 - 0.5 * idle) * (1 - 0.8 * f.shy) * (1 - f.wither)
      const c = STIPE + (1 - STIPE) * open
      const T = f.side * (0.35 + 2.2 * (1 - open))
      const w0 = (0.12 + 0.35 * gust + 0.15 * L.treble) * (1 - 0.7 * idle)
      const ph = 1.3 * t + f.ph
      const n = strand(bx, by, f.lean + 0.06 * w0 * Math.sin(ph), H, c, T, f.side * 0.35, s => w0 * f.side * Math.sin(ph - 3.5 * s), P, NN)
      const drift = f.hue + 8 * Math.sin(0.15 * t + f.ph) * (1 - 0.8 * idle)
      const sat = (0.9 - 0.55 * idle) * (1 - 0.6 * f.wither)
      const fresh = Math.max(0, 1 - (t - f.born) / 4)
      const lum = (0.28 + 0.72 * rank) * (1 - 0.32 * idle) * (1 - 0.7 * smooth(f.wither)) * (1 + 0.75 * fresh + 0.4 * wake * rank)
      const amp = 0.56 * lum
      const tone = h => {
        const m = ((h % 360) + 360) % 360
        return m + (((AMBER - m + 540) % 360) - 180) * f.wither
      }
      const band = u => tone(drift + 44 * (u - 0.5))

      // Tapered glowing rachis: wider warm-cored stem at foot, delicate silk at tip.
      for (let i = 1; i < n; i++) {
        const u = P[4 * i + 3]
        const v = paint(band(u), sat)
        const k = (1.75 - 0.6 * u) * amp
        const x0 = P[4 * i - 4]
        const y0 = P[4 * i - 3]
        const x1 = P[4 * i]
        const y1 = P[4 * i + 1]
        line(x0, y0, x1, y1, v[0] * k, v[1] * k, v[2] * k)
        if (u < 0.72) {
          const w2 = (1 - u / 0.72) * 0.75 * k
          line(x0 + 1, y0, x1 + 1, y1, v[0] * w2, v[1] * w2, v[2] * w2)
          if (u < 0.38) line(x0 - 1, y0, x1 - 1, y1, v[0] * w2 * 0.6, v[1] * w2 * 0.6, v[2] * w2 * 0.6)
        }
      }

      const flutter = 0.05 + 0.15 * L.treble + 0.2 * gust
      let i = 1
      for (let j = 0; j < NS; j++) {
        const s = STIPE + (1 - STIPE) * (j + 0.5) / NS
        while (i < n - 1 && P[4 * i + 3] < s) i++
        const s0 = P[4 * i - 1]
        const s1 = P[4 * i + 3]
        const u = s1 > s0 ? Math.min(1, (s - s0) / (s1 - s0)) : 1
        const x = P[4 * i - 4] + (P[4 * i] - P[4 * i - 4]) * u
        const y = P[4 * i - 3] + (P[4 * i + 1] - P[4 * i - 3]) * u
        const a = P[4 * i - 2] + (P[4 * i + 2] - P[4 * i - 2]) * u
        const cp = smooth((c - s) / 0.18 + 0.1)
        const b = (s - STIPE) / (1 - STIPE)
        const lp = H * 0.25 * Math.min(1, 0.45 + 3 * b) * Math.pow(1 - b, 0.85) * (0.2 + 0.8 * cp)
        if (lp < 1) continue
        let v
        let k = amp
        if (f.tint[j] > 0.02) {
          v = hsl(f.thue[j], 1, 0.58)
          k = Math.max(amp, 0.62) * (0.85 + 1.25 * f.tint[j])
        } else v = paint(band(s), sat)
        const r = v[0] * k
        const g = v[1] * k
        const bb2 = v[2] * k
        for (let side = -1; side <= 1; side += 2) {
          const ang = a + side * (0.2 + 0.85 * cp) * (1 - 0.15 * b) + flutter * Math.sin(2.7 * t + 9 * s + side + f.ph)
          const m = strand(x, y, ang, lp, 0.15 + 0.85 * cp, -side * (0.25 + 1.2 * (1 - cp)), side * 0.25 * cp, still, Q, NP)
          for (let q = 1; q < m; q++) line(Q[4 * q - 4], Q[4 * q - 3], Q[4 * q], Q[4 * q + 1], r, g, bb2)
          if (cp < 0.35 || lp < 5) continue
          // Translucent botanical leaf-surface glow dabs along mid-pinna
          if (lp > 10) {
            const midQ = (m >> 1) * 4
            glow(Q[midQ], Q[midQ + 1], Math.min(12, lp * 0.26), r * 0.16, g * 0.16, bb2 * 0.16)
          }
          // Fuller pinnule comb along each pinna
          for (let q = 1; q < m - 1; q++) {
            const pl = lp * 0.19 * (1 - 0.78 * q / m) * cp
            for (let sd = -1; sd <= 1; sd += 2) {
              const aa = Q[4 * q + 2] + sd * 0.72
              line(Q[4 * q], Q[4 * q + 1], Q[4 * q] + pl * Math.sin(aa), Q[4 * q + 1] - pl * Math.cos(aa), 0.62 * r, 0.62 * g, 0.62 * bb2)
            }
          }
        }
        if (f.puff && f.puff.j === j) {
          const h = hsl(f.puff.h, 1, 0.64)
          for (let q = 0; q < 28; q++) spores.push({ x, y, vx: S * 52 * (Math.random() - 0.5), vy: S * (-16 - 42 * Math.random()), c: h, t, ph: Math.random() * 6.28 })
          f.puff = null
        }
      }
      for (const s0 of f.sap) {
        const u = (t - s0) / 1.2
        if (u > 1) continue
        const at = Math.min(n - 1, Math.floor(u * (n - 1)))
        const v = hsl(drift + 140, 0.65, 0.74)
        glow(P[4 * at], P[4 * at + 1], 4.8 * S + 2.2, 1.6 * v[0], 1.6 * v[1], 1.6 * v[2])
      }
      if (open < 0.9) {
        const v = hsl(drift + 95, sat, 0.66)
        const k = 0.65 * (1 - open) * lum
        glow(P[4 * n - 4], P[4 * n - 3], 12 * S + 2.5, v[0] * k, v[1] * k, v[2] * k)
      }
    }

    return {
      draw (synth, dt) {
        const w = canvas.width
        const h = canvas.height
        if (w < 4 || h < 4) return
        if (w !== cw || h !== ch) {
          cw = w
          ch = h
          const k = Math.max(1, Math.sqrt(w * h / 170000))
          bw = buf.width = Math.max(1, Math.round(w / k))
          bh = buf.height = Math.max(1, Math.round(h / k))
          img = bg.createImageData(bw, bh)
          px = new Uint32Array(img.data.buffer)
          R = new Float32Array(bw * bh)
          G = new Float32Array(bw * bh)
          B = new Float32Array(bw * bh)
          hw = Math.max(4, bw >> 2)
          hh = Math.max(4, bh >> 2)
          br = new Float32Array(hw * hh)
          bgg = new Float32Array(hw * hh)
          bb = new Float32Array(hw * hh)
          btmp = new Float32Array(hw * hh)
          backdrop()
          if (useCpu) {
            layer = F.ensureCanvas(layer, w, h, true)
            const mh = Math.max(40, Math.round(h * 0.34))
            mistFar = buildMist(w, mh, 1021, '135, 195, 205', 0.085)
            mistNear = buildMist(w, mh, 4099, '165, 225, 212', 0.10)
          }
        }
        for (const e of synth.since(mark)) react(e)
        const L = synth.level
        const idle = L.idle
        const bass = Math.min(1, L.bass)
        t += dt
        gust *= Math.exp(-dt / 1.8)
        wake *= Math.exp(-dt / 1.5)

        const f = active()
        f.rise = Math.min(1, f.rise + dt / 2.5)
        const was = f.open
        f.open = Math.min(1, f.open + dt * (0.004 + 0.04 * bass + 0.02 * L.busy) * (1 - idle))
        grown += f.open - was
        if (f.open > 0.97) {
          ripe += dt * bass
          if (ripe > 4) {
            ripe = 0
            sprout({})
          }
        }
        for (const q of fronds) {
          if (q.goal && q.open < 1) {
            grown += Math.min(1 - q.open, dt * 0.5)
            q.open = Math.min(1, q.open + dt * 0.5)
          }
          if (q.baby) {
            q.rise = Math.min(1, q.rise + dt / 2)
            q.open = Math.min(1, q.open + dt * 0.1 * (1 - 0.8 * idle))
            if (!q.wither && q.parent.wither) q.wither = 0.001
          }
          if (q.wither) q.wither = Math.min(1, q.wither + dt / 5)
          q.shy *= Math.exp(-dt / 2.5)
          for (let j = 0; j < NS; j++) if (q.tint[j] > 0.3) q.tint[j] = Math.max(0.3, q.tint[j] * Math.exp(-dt / 3))
        }
        for (let i = fronds.length - 1; i >= 0; i--) if (fronds[i].wither >= 1) fronds.splice(i, 1)

        const tau = 0.06 + 0.5 * idle
        const fade = Math.exp(-dt / tau)
        gain = (1 - fade) / (1 - Math.exp(-1 / 60 / tau))
        for (let i = 0; i < R.length; i++) {
          R[i] *= fade
          G[i] *= fade
          B[i] *= fade
        }
        fronds.forEach((q, i) => frond(q, L, idle, (i + 1) / fronds.length))
        const S = bh / 380
        for (let i = spores.length - 1; i >= 0; i--) {
          const p = spores[i]
          const age = t - p.t
          if (age > 5) {
            spores.splice(i, 1)
            continue
          }
          p.vy += 6 * S * dt
          p.x += (p.vx + 14 * S * Math.sin(1.3 * t + i)) * dt
          p.y += p.vy * dt
          const tw = 0.65 + 0.35 * Math.sin(t * 7 + (p.ph || i))
          const a = 0.58 * (1 - age / 5) * tw
          glow(p.x, p.y, 2.6 * S + 1.2, p.c[0] * a, p.c[1] * a, p.c[2] * a)
        }
        if (spores.length > 400) spores.splice(0, spores.length - 400)

        // Blooming fireflies: gentle even at work, lush lantern-swarm at idle
        for (const q of flies) {
          const pulse = Math.pow(Math.max(0, Math.sin(1.6 * q.v * t + q.ph)), 1.6)
          const a = (0.10 + 0.68 * idle) * pulse
          if (a < 0.02) continue
          const fx = (q.x + 0.055 * Math.sin(0.24 * t * q.v + q.ph)) * bw
          const fy = (q.y + 0.042 * Math.sin(0.32 * t + 2 * q.ph)) * bh
          const fr = q.warm ? a : 0.72 * a
          const fg = q.warm ? 0.94 * a : a
          const fb = q.warm ? 0.42 * a : 0.78 * a
          glow(fx, fy, 4.4 * S + 1.6, fr * 0.45, fg * 0.45, fb * 0.45)
          glow(fx, fy, 1.8 * S + 0.9, fr * 1.15, fg * 1.15, fb * 1.15)
        }

        // Quarter-res separable HDR bloom on R/G/B prior to tone mapping
        br.fill(0)
        bgg.fill(0)
        bb.fill(0)
        const sx = hw / bw
        const sy = hh / bh
        for (let y = 0; y < bh; y++) {
          const hy = Math.min(hh - 1, (y * sy) | 0) * hw
          const row = y * bw
          for (let x = 0; x < bw; x++) {
            const at = row + x
            const r = R[at]
            const g = G[at]
            const b = B[at]
            if (r + g + b < 0.02) continue
            const hi = hy + Math.min(hw - 1, (x * sx) | 0)
            br[hi] += r
            bgg[hi] += g
            bb[hi] += b
          }
        }
        const norm = (hw * hh) / (bw * bh)
        for (let i = 0; i < br.length; i++) {
          br[i] *= norm
          bgg[i] *= norm
          bb[i] *= norm
        }
        blur3(br, btmp, hw, hh)
        blur3(br, btmp, hw, hh)
        blur3(bgg, btmp, hw, hh)
        blur3(bgg, btmp, hw, hh)
        blur3(bb, btmp, hw, hh)
        blur3(bb, btmp, hw, hh)

        const K = 0.56
        const BLOOM = 0.58
        for (let y = 0; y < bh; y++) {
          const fy = y * sy
          const y0 = Math.min(hh - 2, fy | 0)
          const wy = fy - y0
          const r0 = y0 * hw
          const r1 = r0 + hw
          const row = y * bw
          for (let x = 0; x < bw; x++) {
            const fx = x * sx
            const x0 = Math.min(hw - 2, fx | 0)
            const wx = fx - x0
            const w00 = (1 - wx) * (1 - wy)
            const w10 = wx * (1 - wy)
            const w01 = (1 - wx) * wy
            const w11 = wx * wy
            const i00 = r0 + x0
            const i10 = i00 + 1
            const i01 = r1 + x0
            const i11 = i01 + 1
            const at = row + x
            const r = R[at] + BLOOM * (br[i00] * w00 + br[i10] * w10 + br[i01] * w01 + br[i11] * w11)
            const g = G[at] + BLOOM * (bgg[i00] * w00 + bgg[i10] * w10 + bgg[i01] * w01 + bgg[i11] * w11)
            const b = B[at] + BLOOM * (bb[i00] * w00 + bb[i10] * w10 + bb[i01] * w01 + bb[i11] * w11)
            const o = 3 * at
            px[at] = 0xff000000 | (Math.min(255, base[o + 2] + 255 * b / (b + K)) << 16) | (Math.min(255, base[o + 1] + 255 * g / (g + K)) << 8) | Math.min(255, base[o] + 255 * r / (r + K))
          }
        }
        bg.putImageData(img, 0, 0)

        if (useCpu && layer) {
          const lg = layer.g
          lg.imageSmoothingEnabled = true
          lg.globalCompositeOperation = 'source-over'
          lg.globalAlpha = 1
          lg.drawImage(buf, 0, 0, w, h)
          // Twin cached scrolling ground-mist layers drifting across the forest floor
          if (mistFar && mistNear) {
            const my = h - mistFar.height
            const ox1 = ((t * (10 + 12 * gust)) % w)
            const ox2 = ((t * (18 + 20 * gust)) % w)
            lg.globalAlpha = 0.65 + 0.25 * idle
            lg.drawImage(mistFar, ox1 - w, my)
            lg.drawImage(mistFar, ox1, my)
            lg.globalAlpha = 0.72 + 0.22 * idle
            lg.drawImage(mistNear, w - ox2, my + Math.round(mistNear.height * 0.14))
            lg.drawImage(mistNear, -ox2, my + Math.round(mistNear.height * 0.14))
            lg.globalAlpha = 1
          }
          out.drawImage(layer.c, 0, 0)
        } else {
          out.imageSmoothingEnabled = true
          out.drawImage(buf, 0, 0, w, h)
        }
      },

      pointer (kind, x, y) {
        if (kind !== 'down' || !cw) return
        clicks++
        for (const f of fronds) if (Math.abs(f.x * cw - x) < cw * 0.2) f.shy = 1
        const S = bh / 380
        const c = hsl(48, 1, 0.65)
        for (let k = 0; k < 30; k++) spores.push({ x: x * bw / cw, y: y * bh / ch, vx: S * 70 * (Math.random() - 0.5), vy: S * (-20 - 50 * Math.random()), c, t, ph: Math.random() * 6.28 })
      },

      probe () {
        let light = 0
        if (R) for (let i = 0; i < R.length; i++) light += R[i] + G[i] + B[i]
        return { clicks, grown, fronds: fronds.length, light }
      }
    }
  }

  if (typeof module === 'object' && module.exports) module.exports = { SPECIES, UNIT, iterate, strand }
  else (root.VizCanvas = root.VizCanvas || {}).fern = create
})(this)
