'use strict'
// Go mode (decision 0015): a tactile Kyoto tatami room and kaya-wood
// goban with Nachiguro slate and Hamaguri clamshell stones, lathe-turned
// wooden goke bowls, steaming stoneware matcha cup, warm shoji lantern
// light, and notched drifting sakura petals in both Play and Watch views.

;(function (root) {
  const N = 13
  const EMPTY = 0
  const BLACK = 1
  const WHITE = 2
  const CLASS_HUE = [200, 120, 40, 0, 280, 320]
  const STARS = {
    9: [[2, 2], [2, 6], [6, 2], [6, 6], [4, 4]],
    13: [[3, 3], [3, 9], [9, 3], [9, 9], [6, 6]],
    19: [3, 9, 15].flatMap(a => [3, 9, 15].map(b => [a, b]))
  }

  function hash (n) {
    let x = Math.imul(n + 0x9e3779b9, 0x85ebca6b)
    x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35)
    x ^= x >>> 13
    return (x >>> 0) / 4294967296
  }

  class Board {
    constructor (n = N) {
      this.n = n
      this.cells = new Int8Array(n * n)
      this.ko = -1
      this.adj = Array.from({ length: n * n }, (_, i) => {
        const x = i % n
        const y = (i - x) / n
        const out = []
        if (x > 0) out.push(i - 1)
        if (x < n - 1) out.push(i + 1)
        if (y > 0) out.push(i - n)
        if (y < n - 1) out.push(i + n)
        return out
      })
    }

    group (i) {
      const c = this.cells[i]
      const stones = [i]
      const seen = new Set(stones)
      const libs = new Set()
      for (let k = 0; k < stones.length; k++) {
        for (const j of this.adj[stones[k]]) {
          if (this.cells[j] === EMPTY) libs.add(j)
          else if (this.cells[j] === c && !seen.has(j)) {
            seen.add(j)
            stones.push(j)
          }
        }
      }
      return { stones, libs }
    }

    play (i, color) {
      if (this.cells[i] !== EMPTY || i === this.ko) return null
      const other = 3 - color
      this.cells[i] = color
      const taken = []
      for (const j of this.adj[i]) {
        if (this.cells[j] !== other) continue
        const g = this.group(j)
        if (g.libs.size === 0) {
          for (const s of g.stones) {
            this.cells[s] = EMPTY
            taken.push(s)
          }
        }
      }
      const own = this.group(i)
      if (own.libs.size === 0) {
        this.cells[i] = EMPTY
        return null
      }
      this.ko = taken.length === 1 && own.stones.length === 1 && own.libs.size === 1 ? taken[0] : -1
      return taken
    }

    eye (i, color) {
      return this.cells[i] === EMPTY && this.adj[i].every(j => this.cells[j] === color)
    }

    copy () {
      const b = Object.create(Board.prototype)
      Object.assign(b, this, { cells: Int8Array.from(this.cells) })
      return b
    }

    clear () {
      this.cells.fill(EMPTY)
      this.ko = -1
    }
  }

  function choose (board, color, kind, last, rand = Math.random) {
    const n = board.n
    let best = -1
    let top = -Infinity
    let stones = 0
    for (const c of board.cells) if (c) stones++
    for (let i = 0; i < n * n; i++) {
      if (board.cells[i] !== EMPTY || board.eye(i, color)) continue
      const b = board.copy()
      const taken = b.play(i, color)
      if (!taken) continue
      const x = i % n
      const y = (i - x) / n
      const line = Math.min(x, y, n - 1 - x, n - 1 - y)
      const own = b.group(i)
      let s = rand() * 6 + 40 * taken.length
      if (own.libs.size === 1 && !taken.length) s -= 30
      else if (own.libs.size === 2) s -= 4
      for (const j of board.adj[i]) {
        const c = board.cells[j]
        if (c === color && board.group(j).libs.size === 1) s += 18
        if (c === 3 - color) {
          const l = b.cells[j] ? b.group(j).libs.size : 0
          s += l === 1 ? 12 : 2
        }
      }
      if (stones < n) s += line === 2 || line === 3 ? 8 : line < 1 ? -10 : 0
      else if (line === 0) s -= 3
      let near = 0
      if (last >= 0) {
        const lx = last % n
        near = Math.max(Math.abs(lx - x), Math.abs((last - lx) / n - y))
      }
      if (kind === 3) {
        let far = 9
        for (let j = 0; j < n * n; j++) {
          if (board.cells[j]) far = Math.min(far, Math.max(Math.abs(j % n - x), Math.abs(Math.floor(j / n) - y)))
        }
        s += 3 * Math.min(far, 4) + (line >= 2 ? 4 : 0)
      } else if (kind === 4) {
        s += 30 * taken.length
      } else if (last >= 0) {
        s += Math.max(0, 8 - 3 * near)
      }
      if (s > top) {
        top = s
        best = i
      }
    }
    return best
  }

  function territory (board, max = Infinity) {
    const n = board.n
    const own = new Int8Array(n * n)
    const seen = new Uint8Array(n * n)
    for (let i = 0; i < n * n; i++) {
      if (board.cells[i]) {
        own[i] = board.cells[i]
        continue
      }
      if (seen[i]) continue
      const region = [i]
      seen[i] = 1
      let touch = 0
      for (let k = 0; k < region.length; k++) {
        for (const j of board.adj[region[k]]) {
          const c = board.cells[j]
          if (c) touch |= c
          else if (!seen[j]) {
            seen[j] = 1
            region.push(j)
          }
        }
      }
      if ((touch === BLACK || touch === WHITE) && region.length <= max) for (const j of region) own[j] = touch
    }
    return own
  }

  function create (canvas, env) {
    const api = env && env.go
    const out = canvas.getContext('2d', { alpha: false })
    const layer = document.createElement('canvas')
    const g = layer.getContext('2d', { willReadFrequently: true })
    // Watch view: separate cached kaya woodBase from composited wood+stones
    const woodBase = document.createElement('canvas')
    const wood = document.createElement('canvas')
    const wg = wood.getContext('2d', { willReadFrequently: true })
    // Play view: separate cached kaya pwoodBase from composited pwood+stones
    let pwoodBase = null
    let pwoodBaseKey = ''
    let pwood = null
    let pgeo = null
    let ptable = null
    let ptableKey = ''
    let wtable = null
    let wtableKey = ''

    const mark = {}
    const board = new Board(N)
    let color = BLACK
    let last = -1
    let passes = 0
    let dirty = true
    let owner = new Int8Array(N * N)
    let placed = []
    let fallen = []
    let ending = 0
    let moving = ''
    let cw = 0
    let ch = 0
    let geo = null
    let tick = 0
    let clicks = 0
    let watchCapB = 0
    let watchCapW = 0
    let view = api ? 'play' : 'watch'
    let painted = null
    let hover = -1
    let rings = []
    let gust = 0
    const petals = Array.from({ length: 22 }, (_, i) => ({
      x: hash(i * 11 + 1),
      y: hash(i * 11 + 2),
      vx: 0.014 + 0.022 * hash(i * 11 + 3),
      vy: 0.009 + 0.016 * hash(i * 11 + 4),
      ang: hash(i * 11 + 5) * Math.PI * 2,
      spin: (hash(i * 11 + 6) - 0.5) * 1.4,
      sz: 3.6 + 3.6 * hash(i * 11 + 7),
      cls: i % 6,
      tint: 0
    }))
    let inset = 0

    function move (kind, cls, t) {
      if (ending) return
      const i = choose(board, color, kind, last)
      if (i < 0) passes++
      else place(i, board.play(i, color), kind === 2 ? CLASS_HUE[cls] ?? 200 : null, t, cls)
      turn(t)
    }

    function place (i, taken, hue, t, cls) {
      passes = 0
      placed.push({ i, color, t, hue, cls })
      if (taken.length) {
        if (color === BLACK) watchCapB += taken.length
        else watchCapW += taken.length
      }
      for (const s of taken) fallen.push({ i: s, color: 3 - color, t })
      last = i
      dirty = true
    }

    function turn (t) {
      color = 3 - color
      let stones = 0
      for (const c of board.cells) if (c) stones++
      if (passes >= 2 || stones > N * N * 0.8) ending = t
    }

    function layout (w, h) {
      const scale = w >= 420 ? 0.86 : 0.94
      const size = Math.floor(Math.min(w, h) * scale)
      const step = size / (N + 0.7)
      return { size, step, x: Math.floor((w - size) / 2), y: Math.floor((h - size) / 2), m: step * 0.85, sprites: sprites(step) }
    }

    // Photorealistic Nachiguro slate and Hamaguri clamshell stone sprites on CPU canvases.
    const HALF = 1.48
    function sprites (step) {
      const R = step * 0.472
      const half = Math.ceil(HALF * R) + 2
      const make = (h, draw) => {
        const c = document.createElement('canvas')
        c.width = c.height = 2 * h
        draw(c.getContext('2d', { willReadFrequently: true }))
        return c
      }
      // Nachiguro slate: silky matte obsidian with cool slate sheen & warm kaya rim bounce
      const blackStone = make(half, c => {
        c.save()
        c.beginPath()
        c.arc(half, half, R, 0, Math.PI * 2)
        c.clip()
        const gr = c.createRadialGradient(half - R * 0.34, half - R * 0.36, R * 0.05, half, half, R * 1.06)
        gr.addColorStop(0, '#5a6068')
        gr.addColorStop(0.22, '#2d3036')
        gr.addColorStop(0.62, '#121317')
        gr.addColorStop(1, '#060608')
        c.fillStyle = gr
        c.fillRect(0, 0, 2 * half, 2 * half)
        // Soft specular satin highlight upper-left
        const sp = c.createRadialGradient(half - R * 0.36, half - R * 0.38, 0, half - R * 0.34, half - R * 0.36, R * 0.42)
        sp.addColorStop(0, 'rgba(215, 226, 238, 0.34)')
        sp.addColorStop(0.5, 'rgba(180, 195, 210, 0.08)')
        sp.addColorStop(1, 'rgba(180, 195, 210, 0)')
        c.fillStyle = sp
        c.fillRect(0, 0, 2 * half, 2 * half)
        // Warm golden kaya wood bounce rim on lower-right curve
        const rim = c.createRadialGradient(half - R * 0.12, half - R * 0.14, R * 0.72, half, half, R)
        rim.addColorStop(0, 'rgba(220, 165, 85, 0)')
        rim.addColorStop(0.84, 'rgba(220, 165, 85, 0.06)')
        rim.addColorStop(1, 'rgba(235, 178, 96, 0.28)')
        c.fillStyle = rim
        c.fillRect(0, 0, 2 * half, 2 * half)
        c.restore()
      })
      // Hamaguri clamshell: warm ivory-pearl with subtle curved shell striations & specular gloss
      const whiteStone = make(half, c => {
        c.save()
        c.beginPath()
        c.arc(half, half, R, 0, Math.PI * 2)
        c.clip()
        const gr = c.createRadialGradient(half - R * 0.34, half - R * 0.36, R * 0.04, half, half, R * 1.08)
        gr.addColorStop(0, '#ffffff')
        gr.addColorStop(0.32, '#f6f1e6')
        gr.addColorStop(0.74, '#ddd4c2')
        gr.addColorStop(1, '#afa491')
        c.fillStyle = gr
        c.fillRect(0, 0, 2 * half, 2 * half)
        // Delicate curved Hamaguri shell grain lines
        c.strokeStyle = 'rgba(155, 140, 118, 0.16)'
        c.lineWidth = Math.max(0.6, R * 0.045)
        for (let k = -4; k <= 4; k++) {
          c.beginPath()
          c.arc(half + R * 0.9, half - R * 0.7, R * (1.05 + k * 0.16), 0, Math.PI * 2)
          c.stroke()
        }
        // Pearl gloss catchlight
        const sp = c.createRadialGradient(half - R * 0.34, half - R * 0.38, 0, half - R * 0.32, half - R * 0.36, R * 0.36)
        sp.addColorStop(0, 'rgba(255, 255, 255, 0.78)')
        sp.addColorStop(0.55, 'rgba(255, 252, 245, 0.16)')
        sp.addColorStop(1, 'rgba(255, 255, 255, 0)')
        c.fillStyle = sp
        c.fillRect(0, 0, 2 * half, 2 * half)
        // Warm kaya bounce along bottom-right edge
        const rim = c.createRadialGradient(half - R * 0.12, half - R * 0.12, R * 0.74, half, half, R)
        rim.addColorStop(0, 'rgba(218, 162, 82, 0)')
        rim.addColorStop(0.86, 'rgba(218, 162, 82, 0.10)')
        rim.addColorStop(1, 'rgba(175, 122, 54, 0.32)')
        c.fillStyle = rim
        c.fillRect(0, 0, 2 * half, 2 * half)
        c.restore()
      })
      const dh = Math.ceil(step * 0.25) + 1
      const disc = (rgb, alpha) => make(dh, c => {
        const grad = c.createRadialGradient(dh, dh, 0, dh, dh, dh)
        grad.addColorStop(0, `rgba(${rgb}, ${alpha})`)
        grad.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.8})`)
        grad.addColorStop(1, `rgba(${rgb}, 0)`)
        c.fillStyle = grad
        c.fillRect(0, 0, 2 * dh, 2 * dh)
      })
      return {
        R,
        half,
        dh,
        // Contact AO + soft directional cast shadow
        shadow: make(half, c => {
          const ao = c.createRadialGradient(half, half, R * 0.68, half, half, R * 1.12)
          ao.addColorStop(0, 'rgba(18, 10, 2, 0.42)')
          ao.addColorStop(1, 'rgba(18, 10, 2, 0)')
          c.fillStyle = ao
          c.fillRect(0, 0, 2 * half, 2 * half)
          const ox = half + 0.18 * R
          const oy = half + 0.20 * R
          const grad = c.createRadialGradient(ox, oy, R * 0.15, ox, oy, 1.24 * R)
          grad.addColorStop(0, 'rgba(16, 9, 2, 0.36)')
          grad.addColorStop(0.65, 'rgba(16, 9, 2, 0.22)')
          grad.addColorStop(1, 'rgba(16, 9, 2, 0)')
          c.fillStyle = grad
          c.fillRect(0, 0, 2 * half, 2 * half)
        }),
        [BLACK]: blackStone,
        [WHITE]: whiteStone,
        dark: disc('14, 12, 10', 0.72),
        light: disc('252, 248, 238', 0.86)
      }
    }

    function stamp (c, sprite, x, y, d, alpha) {
      c.globalAlpha = alpha
      c.drawImage(sprite, x - d, y - d, 2 * d, 2 * d)
      c.globalAlpha = 1
    }

    const spritesNow = () => (view === 'play' && pgeo ? pgeo : geo).sprites

    function cast (c, x, y, r, alpha, lift) {
      const sp = spritesNow()
      const off = (lift || 0) * r * 0.65
      stamp(c, sp.shadow, x + off, y + off * 1.15, sp.half * (r / sp.R) * (1 + 0.14 * (lift || 0)), alpha * (1 - 0.3 * (lift || 0)))
    }

    function body (c, x, y, r, color, alpha) {
      const sp = spritesNow()
      stamp(c, sp[color], x, y, sp.half * r / sp.R, alpha)
    }

    function stone (c, x, y, r, color, alpha, lift) {
      cast(c, x, y, r, alpha, lift)
      body(c, x, y, r, color, alpha)
    }

    // Master-crafted kaya wood goban painted ONCE per size into c.
    function paintKaya (c, size, step, m, n, stars) {
      const g2 = c.getContext('2d', { willReadFrequently: true })
      c.width = c.height = size
      // Rich honey-amber kaya base gradient lit from upper-left
      const grad = g2.createLinearGradient(0, 0, size, size)
      grad.addColorStop(0, '#e5b96b')
      grad.addColorStop(0.45, '#d5a14d')
      grad.addColorStop(0.85, '#c18938')
      grad.addColorStop(1, '#ae752b')
      g2.fillStyle = grad
      g2.fillRect(0, 0, size, size)

      // 160 fine multi-scale kaya wood-grain fibers + 2 warm organic knots
      const k1x = size * 0.24
      const k1y = size * 0.32
      const k2x = size * 0.78
      const k2y = size * 0.74
      for (let k = 0; k < 160; k++) {
        const u = k / 160
        const y0 = u * size + (hash(3 * k + 1) - 0.5) * (size / 90)
        const phase = hash(3 * k + 2) * Math.PI * 2
        const bold = k % 7 === 0
        const dark = hash(3 * k + 5) < 0.62
        const a = bold ? (0.09 + 0.11 * hash(3 * k + 3)) : (0.025 + 0.055 * hash(3 * k + 3))
        g2.strokeStyle = dark ? `rgba(112, 62, 14, ${a.toFixed(3)})` : `rgba(255, 224, 152, ${(a * 0.7).toFixed(3)})`
        g2.lineWidth = bold ? 1.35 : 0.85
        g2.beginPath()
        for (let x = 0; x <= size; x += 8) {
          const d1 = Math.hypot(x - k1x, y0 - k1y)
          const d2 = Math.hypot(x - k2x, y0 - k2y)
          const bend1 = 10 * Math.exp(-(d1 * d1) / (size * size * 0.012)) * (y0 < k1y ? -1 : 1)
          const bend2 = 8 * Math.exp(-(d2 * d2) / (size * size * 0.010)) * (y0 < k2y ? -1 : 1)
          const y = y0 + size * 0.024 * Math.sin(Math.PI * x / size) + 3.8 * Math.sin(x / 68 + phase) + 1.5 * Math.sin(x / 19 + 2 * phase) + bend1 + bend2
          if (x) g2.lineTo(x, y)
          else g2.moveTo(x, y)
        }
        g2.stroke()
      }

      // Subtle warm satin lacquer reflection from top-left shoji lantern
      const sheen = g2.createRadialGradient(size * 0.18, size * 0.16, size * 0.04, size * 0.34, size * 0.32, size * 0.88)
      sheen.addColorStop(0, 'rgba(255, 242, 206, 0.22)')
      sheen.addColorStop(0.5, 'rgba(255, 232, 180, 0.05)')
      sheen.addColorStop(1, 'rgba(48, 24, 4, 0.16)')
      g2.fillStyle = sheen
      g2.fillRect(0, 0, size, size)

      // Bevelled edge chamfers and dark board thickness rim
      const bev = Math.max(2, Math.round(size * 0.008))
      g2.fillStyle = 'rgba(255, 234, 186, 0.36)'
      g2.fillRect(0, 0, size, bev)
      g2.fillRect(0, 0, bev, size)
      g2.fillStyle = 'rgba(72, 38, 10, 0.56)'
      g2.fillRect(0, size - bev, size, bev)
      g2.fillRect(size - bev, 0, bev, size)
      g2.strokeStyle = 'rgba(46, 22, 6, 0.55)'
      g2.lineWidth = 1
      g2.strokeRect(0.5, 0.5, size - 1, size - 1)

      // Crisp sumi-ink grid lines and star points
      const lw = Math.max(1, step / 24)
      g2.strokeStyle = 'rgba(30, 17, 6, 0.88)'
      g2.lineWidth = lw
      g2.beginPath()
      for (let k = 0; k < n; k++) {
        const p = Math.round(m + k * step) + 0.5
        g2.moveTo(m, p)
        g2.lineTo(m + (n - 1) * step, p)
        g2.moveTo(p, m)
        g2.lineTo(p, m + (n - 1) * step)
      }
      g2.stroke()
      // Subtle outer frame weight
      g2.strokeStyle = 'rgba(28, 15, 5, 0.94)'
      g2.lineWidth = lw * 1.4
      g2.strokeRect(Math.round(m) + 0.5, Math.round(m) + 0.5, Math.round((n - 1) * step), Math.round((n - 1) * step))

      g2.fillStyle = '#1c1005'
      const sr = Math.max(1.8, step / 8.8)
      for (const [a, b] of stars) {
        g2.beginPath()
        g2.arc(Math.round(m + a * step) + 0.5, Math.round(m + b * step) + 0.5, sr, 0, Math.PI * 2)
        g2.fill()
      }
    }

    let watchWoodKey = ''
    function paint () {
      const { size, step, m } = geo
      const key = `${size}:${N}`
      if (watchWoodKey !== key) {
        paintKaya(woodBase, size, step, m, N, STARS[N])
        wood.width = wood.height = size
        watchWoodKey = key
      }
      wg.drawImage(woodBase, 0, 0)
      const fresh = new Set(moving ? moving.split(',').map(Number) : [])
      for (const draw of [cast, body]) {
        for (let i = 0; i < N * N; i++) {
          if (!board.cells[i] || fresh.has(i)) continue
          draw(wg, m + (i % N) * step, m + Math.floor(i / N) * step, step * 0.472, board.cells[i], 1)
        }
      }
      owner = territory(board, N * N / 4)
      dirty = false
    }

    function playLayout (w, h, n, t) {
      const top = inset || Math.round(30 * t)
      const bottom = Math.round(20 * t)
      const room = Math.max(8, h - top - bottom)
      const scale = w >= 360 ? 0.82 : 0.88
      const size = Math.max(8, Math.floor(Math.min(w, room) * scale))
      const step = size / (n + 0.7)
      return { n, w, h, t, top, size, step, x: Math.floor((w - size) / 2), y: top + Math.floor((room - size) / 2), m: step * 0.85, sprites: sprites(step) }
    }

    // Cached Kyoto woven igusa tatami mat + patterned silk heri border + raised goban shadow
    function buildTable (target, w, h, g0) {
      target.width = w
      target.height = h
      const tg = target.getContext('2d', { willReadFrequently: true })
      const base = tg.createLinearGradient(0, 0, w, h)
      base.addColorStop(0, '#363223')
      base.addColorStop(0.5, '#2b281c')
      base.addColorStop(1, '#1e1c13')
      tg.fillStyle = base
      tg.fillRect(0, 0, w, h)

      // Woven tatami rush warp and weft texture
      for (let y = 0; y < h; y += 3) {
        const a = 0.03 + 0.03 * hash(y * 13 + 7)
        tg.fillStyle = y % 6 === 0 ? `rgba(205, 194, 146, ${a.toFixed(3)})` : `rgba(14, 12, 8, ${(a * 1.1).toFixed(3)})`
        tg.fillRect(0, y, w, 1)
      }
      tg.fillStyle = 'rgba(20, 18, 12, 0.06)'
      for (let x = 0; x < w; x += 26) tg.fillRect(x, 0, 1, h)

      // Silk brocade heri borders top & bottom with subtle gold diamond weave
      const band = Math.max(10, Math.round(Math.min(w, h) * 0.024))
      for (const by of [0, h - band]) {
        tg.fillStyle = '#14231d'
        tg.fillRect(0, by, w, band)
        tg.strokeStyle = 'rgba(182, 152, 84, 0.22)'
        tg.lineWidth = 1
        tg.beginPath()
        for (let x = 0; x < w + band; x += band) {
          tg.moveTo(x, by + band * 0.5)
          tg.lineTo(x + band * 0.5, by + 2)
          tg.lineTo(x + band, by + band * 0.5)
          tg.lineTo(x + band * 0.5, by + band - 2)
          tg.closePath()
        }
        tg.stroke()
        tg.fillStyle = 'rgba(220, 192, 120, 0.16)'
        tg.fillRect(0, by === 0 ? band - 1 : by, w, 1)
      }

      // Layered realistic raised goban thickness & soft shadow on tatami
      const depth = Math.max(6, Math.round(g0.size * 0.018))
      tg.fillStyle = 'rgba(0, 0, 0, 0.16)'
      tg.fillRect(g0.x + depth * 2.1, g0.y + depth * 2.4, g0.size, g0.size)
      tg.fillStyle = 'rgba(0, 0, 0, 0.28)'
      tg.fillRect(g0.x + depth * 1.3, g0.y + depth * 1.5, g0.size, g0.size)
      tg.fillStyle = 'rgba(0, 0, 0, 0.52)'
      tg.fillRect(g0.x + depth * 0.65, g0.y + depth * 0.85, g0.size, g0.size)
      // Visible dark polished walnut-kaya underside edge of the raised table
      tg.fillStyle = '#5a3514'
      tg.fillRect(g0.x + 2, g0.y + g0.size, g0.size - 1, Math.max(3, Math.round(depth * 0.55)))
      tg.fillStyle = '#47280d'
      tg.fillRect(g0.x + g0.size, g0.y + 2, Math.max(3, Math.round(depth * 0.45)), g0.size + Math.max(3, Math.round(depth * 0.55)) - 2)
      return target
    }

    function getTable (isPlay, w, h, g0) {
      if (typeof document === 'undefined') return null
      const key = `${w},${h},${g0.x},${g0.y},${g0.size}`
      if (isPlay) {
        if (ptable && ptableKey === key) return ptable
        if (!ptable) ptable = document.createElement('canvas')
        ptableKey = key
        return buildTable(ptable, w, h, g0)
      }
      if (wtable && wtableKey === key) return wtable
      if (!wtable) wtable = document.createElement('canvas')
      wtableKey = key
      return buildTable(wtable, w, h, g0)
    }

    // Lathe-turned wooden goke bowl with glossy stones on its upturned lid
    function drawBowl (cx, cy, r, stoneColor, captured) {
      // Soft cast shadow
      const sh = g.createRadialGradient(cx + r * 0.16, cy + r * 0.2, r * 0.2, cx + r * 0.16, cy + r * 0.2, r * 1.24)
      sh.addColorStop(0, 'rgba(0, 0, 0, 0.52)')
      sh.addColorStop(0.7, 'rgba(0, 0, 0, 0.22)')
      sh.addColorStop(1, 'rgba(0, 0, 0, 0)')
      g.fillStyle = sh
      g.beginPath()
      g.arc(cx + r * 0.16, cy + r * 0.2, r * 1.24, 0, Math.PI * 2)
      g.fill()

      // Turned hardwood body (keyaki / rosewood)
      const rim = g.createRadialGradient(cx - r * 0.3, cy - r * 0.32, r * 0.08, cx, cy, r)
      rim.addColorStop(0, stoneColor === BLACK ? '#7e4f2d' : '#a87242')
      rim.addColorStop(0.58, stoneColor === BLACK ? '#4d2b14' : '#734723')
      rim.addColorStop(0.88, '#2d180a')
      rim.addColorStop(1, '#1a0e06')
      g.fillStyle = rim
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.fill()

      // Concentric lathe grain rings
      g.strokeStyle = 'rgba(255, 215, 165, 0.09)'
      g.lineWidth = 1
      for (const f of [0.88, 0.78]) {
        g.beginPath()
        g.arc(cx, cy, r * f, 0, Math.PI * 2)
        g.stroke()
      }

      // Recessed bowl mouth showing stones inside
      const inner = g.createRadialGradient(cx - r * 0.15, cy - r * 0.15, r * 0.05, cx, cy, r * 0.68)
      if (stoneColor === BLACK) {
        inner.addColorStop(0, '#2a2d33')
        inner.addColorStop(0.7, '#121316')
        inner.addColorStop(1, '#070709')
      } else {
        inner.addColorStop(0, '#faf6ec')
        inner.addColorStop(0.7, '#dad2c2')
        inner.addColorStop(1, '#9d9280')
      }
      g.fillStyle = inner
      g.beginPath()
      g.arc(cx, cy, r * 0.68, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(0, 0, 0, 0.45)'
      g.lineWidth = 1.2
      g.stroke()

      // Captured opponent stones resting inside the upturned bowl/lid
      const shown = Math.min(12, captured || 0)
      const capColor = 3 - stoneColor
      const sr = Math.max(2.4, r * 0.18)
      for (let i = 0; i < shown; i++) {
        const ang = i * 2.39996
        const rad = r * 0.44 * Math.sqrt((i + 0.5) / 12)
        const sx = cx + Math.cos(ang) * rad
        const sy = cy + Math.sin(ang) * rad
        const sg = g.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, sr * 0.1, sx, sy, sr)
        if (capColor === BLACK) {
          sg.addColorStop(0, '#4f545c')
          sg.addColorStop(1, '#09090b')
        } else {
          sg.addColorStop(0, '#ffffff')
          sg.addColorStop(1, '#b8ae9c')
        }
        g.fillStyle = sg
        g.beginPath()
        g.arc(sx, sy, sr, 0, Math.PI * 2)
        g.fill()
      }
    }

    // Glazed celadon-stoneware matcha cup with frothy crema and curling steam
    function drawTea (cx, cy, r, t, activity) {
      const sh = g.createRadialGradient(cx + r * 0.18, cy + r * 0.22, r * 0.15, cx + r * 0.18, cy + r * 0.22, r * 1.25)
      sh.addColorStop(0, 'rgba(0, 0, 0, 0.46)')
      sh.addColorStop(1, 'rgba(0, 0, 0, 0)')
      g.fillStyle = sh
      g.beginPath()
      g.arc(cx + r * 0.18, cy + r * 0.22, r * 1.25, 0, Math.PI * 2)
      g.fill()

      const cup = g.createRadialGradient(cx - r * 0.32, cy - r * 0.34, r * 0.08, cx, cy, r)
      cup.addColorStop(0, '#e3ded2')
      cup.addColorStop(0.7, '#b5ae9e')
      cup.addColorStop(1, '#6c6558')
      g.fillStyle = cup
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.fill()

      const tea = g.createRadialGradient(cx - r * 0.18, cy - r * 0.2, r * 0.05, cx, cy, r * 0.78)
      tea.addColorStop(0, '#86a45e')
      tea.addColorStop(0.65, '#59743c')
      tea.addColorStop(1, '#314422')
      g.fillStyle = tea
      g.beginPath()
      g.arc(cx, cy, r * 0.76, 0, Math.PI * 2)
      g.fill()
      // Subtle specular meniscus on the tea surface
      g.strokeStyle = 'rgba(240, 250, 224, 0.28)'
      g.lineWidth = Math.max(0.8, r * 0.07)
      g.beginPath()
      g.arc(cx, cy, r * 0.56, Math.PI * 1.1, Math.PI * 1.65)
      g.stroke()

      // Softly curling rising steam wisps
      g.lineCap = 'round'
      for (let k = 0; k < 3; k++) {
        const phase = t * (0.85 + 1.3 * activity) + k * 2.1
        const ox = (k - 1) * r * 0.28
        g.strokeStyle = `rgba(242, 245, 236, ${(0.11 + 0.15 * activity).toFixed(3)})`
        g.lineWidth = Math.max(1.2, r * 0.16)
        g.beginPath()
        for (let s = 0; s <= 12; s++) {
          const u = s / 12
          const sx = cx + ox + Math.sin(phase + u * 4.2) * r * (0.24 + 0.28 * activity) * u
          const sy = cy - u * r * (2.1 + 1.2 * activity)
          if (s) g.lineTo(sx, sy)
          else g.moveTo(sx, sy)
        }
        g.stroke()
      }
    }

    // Authentic heart-notched sakura petal silhouette with blush gradient
    function drawPetals (w, h, g0, dt, t, activity) {
      const vc = typeof window !== 'undefined' && window.VizColor
      const breeze = 0.55 + 2.1 * activity + 2.5 * gust
      for (const p of petals) {
        p.x += p.vx * breeze * dt
        p.y += (p.vy * breeze + 0.011 * Math.sin(t * 1.35 + p.ang)) * dt
        p.ang += p.spin * (0.5 + activity) * dt
        if (p.x > 1.05) { p.x = -0.05; p.y = hash(Math.floor(t * 100) + p.cls * 31) }
        if (p.y > 1.05) p.y = -0.05
        if (p.y < -0.05) p.y = 1.05
        const px = p.x * w
        const py = p.y * h
        const onBoard = px > g0.x - 4 && px < g0.x + g0.size + 4 && py > g0.y - 4 && py < g0.y + g0.size + 4
        if (onBoard) continue
        const alpha = 0.34 + 0.32 * activity
        const sz = p.sz
        g.save()
        g.translate(px, py)
        g.rotate(p.ang)
        g.fillStyle = p.tint > 0 && vc ? vc.classRgba(p.cls, alpha) : `rgba(250, 212, 222, ${alpha.toFixed(3)})`
        if (p.tint > 0) p.tint = Math.max(0, p.tint - dt * 0.25)
        // Two-lobe notched cherry blossom petal
        g.beginPath()
        g.moveTo(-sz, 0)
        g.bezierCurveTo(-sz * 0.5, -sz * 0.72, sz * 0.55, -sz * 0.65, sz, -sz * 0.16)
        g.lineTo(sz * 0.68, 0)
        g.lineTo(sz, sz * 0.16)
        g.bezierCurveTo(sz * 0.55, sz * 0.65, -sz * 0.5, sz * 0.72, -sz, 0)
        g.closePath()
        g.fill()
        g.restore()
      }
    }

    // Shoji paper-lantern warm pool that narrows & warms intimately on idle
    function drawLantern (w, h, activity, idle) {
      const lx = w * 0.16
      const ly = h * 0.16
      const rad = Math.max(w, h) * (0.96 - 0.26 * idle)
      const glow = g.createRadialGradient(lx, ly, 12, lx, ly, rad)
      glow.addColorStop(0, `rgba(255, ${Math.round(212 + 24 * activity - 26 * idle)}, ${Math.round(138 + 38 * activity - 44 * idle)}, ${(0.16 + 0.10 * activity).toFixed(3)})`)
      glow.addColorStop(0.55, `rgba(255, 192, 118, ${(0.04 + 0.04 * activity).toFixed(3)})`)
      glow.addColorStop(1, `rgba(10, 8, 12, ${(0.18 + 0.34 * idle).toFixed(3)})`)
      g.fillStyle = glow
      g.fillRect(0, 0, w, h)
    }

    function paintPlay (st) {
      const { size, step, m, n } = pgeo
      const key = `${size}:${n}`
      if (!pwoodBase) pwoodBase = document.createElement('canvas')
      if (pwoodBaseKey !== key) {
        paintKaya(pwoodBase, size, step, m, n, STARS[n] || [])
        pwoodBaseKey = key
      }
      if (!pwood) pwood = document.createElement('canvas')
      if (pwood.width !== size || pwood.height !== size) pwood.width = pwood.height = size
      const c = pwood.getContext('2d', { willReadFrequently: true })
      c.drawImage(pwoodBase, 0, 0)
      for (const draw of [cast, body]) {
        for (let i = 0; i < n * n; i++) {
          if (st.board[i]) draw(c, m + (i % n) * step, m + Math.floor(i / n) * step, step * 0.472, st.board[i], 1)
        }
      }
      painted = st
    }

    function pointAt (x, y) {
      if (!pgeo) return -1
      const { step, m, n } = pgeo
      const gx = Math.round((x - pgeo.x - m) / step)
      const gy = Math.round((y - pgeo.y - m) / step)
      if (gx < 0 || gy < 0 || gx >= n || gy >= n) return -1
      if (Math.hypot(x - pgeo.x - m - gx * step, y - pgeo.y - m - gy * step) > step / 2) return -1
      return gy * n + gx
    }

    const open = st => st && !st.over && !st.thinking && st.toMove === st.humanColor

    function drawPlay (synth, w, h, dt) {
      const t = synth.t
      const st = api.state()
      const L = synth.level
      const V = synth.vis || L
      const activity = Math.min(1, 0.5 * L.busy + 0.5 * V.bass + 0.4 * V.treble)
      gust = Math.max(0, gust - dt * 0.7)
      if (!st || !st.size) {
        g.fillStyle = `rgb(${18 + 10 * L.busy}, ${16 + 8 * L.busy}, 12)`
        g.fillRect(0, 0, w, h)
        out.drawImage(layer, 0, 0)
        return
      }
      const ts = env && env.text ? env.text() : 1
      if (!pgeo || pgeo.w !== w || pgeo.h !== h || pgeo.n !== st.size || pgeo.t !== ts || pgeo.top !== (inset || Math.round(30 * ts))) {
        pgeo = playLayout(w, h, st.size, ts)
        painted = null
      }
      if (painted !== st) paintPlay(st)
      const { step, m, size, n } = pgeo
      const tbl = getTable(true, w, h, pgeo)
      if (tbl) g.drawImage(tbl, 0, 0)
      else {
        g.fillStyle = '#242117'
        g.fillRect(0, 0, w, h)
      }

      const margin = pgeo.x
      if (margin >= 44) {
        const br = Math.min(margin * 0.36, size * 0.115, 36)
        const lx = margin * 0.5
        const rx = pgeo.x + size + margin * 0.5
        drawBowl(lx, pgeo.y + size * 0.25, br, BLACK, st.captures.black)
        drawBowl(rx, pgeo.y + size * 0.72, br, WHITE, st.captures.white)
        drawTea(lx, pgeo.y + size * 0.76, br * 0.64, t, activity)
      }
      drawPetals(w, h, pgeo, dt, t, activity)
      g.drawImage(pwood, pgeo.x, pgeo.y)

      if (activity > 0.04) {
        g.save()
        g.beginPath()
        g.rect(pgeo.x, pgeo.y, size, size)
        g.clip()
        g.strokeStyle = `rgba(255, 224, 150, ${(0.04 * activity).toFixed(3)})`
        g.lineWidth = Math.max(1.5, step * 0.14)
        for (let k = 0; k < 5; k++) {
          const y0 = pgeo.y + (k + 0.5) * size / 5
          const drift = t * (0.8 + 1.8 * activity) + k * 1.3
          g.beginPath()
          for (let x = 0; x <= size; x += 16) {
            const y = y0 + 5 * Math.sin(x / 55 + drift) + 2.5 * Math.sin(x / 23 - drift * 0.6)
            if (x) g.lineTo(pgeo.x + x, y)
            else g.moveTo(pgeo.x + x, y)
          }
          g.stroke()
        }
        g.restore()
      }

      const vc = typeof window !== 'undefined' && window.VizColor
      const at = i => [pgeo.x + m + (i % n) * step, pgeo.y + m + Math.floor(i / n) * step]
      rings = rings.filter(r => t - r.t < 1.2)
      for (const r of rings) {
        const u = (t - r.t) / 1.2
        const a = 0.44 * (1 - u) * (1 - u)
        g.strokeStyle = vc ? vc.classRgba(r.cls, a) : `hsla(${CLASS_HUE[r.cls] ?? 200}, 95%, 60%, ${a})`
        g.lineWidth = Math.max(1, step / 11)
        const d = 3 + u * step * 0.55
        g.strokeRect(pgeo.x - d, pgeo.y - d, size + 2 * d, size + 2 * d)
      }
      if (st.last) {
        const [x, y] = at(st.last[1] * n + st.last[0])
        g.strokeStyle = st.board[st.last[1] * n + st.last[0]] === BLACK ? 'rgba(255, 248, 232, 0.88)' : 'rgba(28, 18, 10, 0.78)'
        g.lineWidth = Math.max(1.2, step / 14)
        g.beginPath()
        g.arc(x, y, step * 0.22, 0, Math.PI * 2)
        g.stroke()
      }
      if (open(st) && hover >= 0 && hover < n * n && st.legal[hover]) {
        const [x, y] = at(hover)
        body(g, x, y, step * 0.472, st.humanColor, 0.46)
      }
      drawLantern(w, h, activity, L.idle)

      const you = st.humanColor === BLACK ? 'black' : 'white'
      let line = st.over
        ? `${st.over.text}  ${st.over.winner === st.humanColor ? 'you win' : st.over.winner ? 'you lose' : 'draw'}`
        : st.thinking ? 'thinking...' : st.toMove === st.humanColor ? `your move (${you})` : 'waiting'
      if (!st.over && st.lastPass) line += '  (pass)'
      const caps = `captures B ${st.captures.black}  W ${st.captures.white}`
      const fs = Math.round(11 * ts)
      g.font = `${fs}px "DejaVu Sans Mono", monospace`
      g.textAlign = 'right'
      g.textBaseline = 'alphabetic'
      g.fillStyle = 'rgba(10, 12, 10, 0.62)'
      g.fillRect(w - 8 - 30 * fs * 0.62, h - 24 * ts - 2 * fs, 30 * fs * 0.62 + 4, 2 * fs + 6)
      g.fillStyle = 'rgba(232, 255, 238, 0.90)'
      g.fillText(line, w - 8, h - 24 * ts - fs)
      g.fillStyle = 'rgba(205, 245, 220, 0.68)'
      g.fillText(caps, w - 8, h - 24 * ts)
      g.textAlign = 'left'
      if (st.over) {
        g.fillStyle = 'rgba(0, 0, 0, 0.35)'
        g.fillRect(pgeo.x, pgeo.y, size, size)
        g.font = `bold ${Math.round(fs * 2)}px "DejaVu Sans Mono", monospace`
        g.textAlign = 'center'
        g.fillStyle = 'rgba(255, 255, 240, 0.94)'
        g.fillText(st.over.text, pgeo.x + size / 2, pgeo.y + size / 2)
        g.textAlign = 'left'
      }
      out.drawImage(layer, 0, 0)
    }

    return {
      draw (synth, dt = 1 / 60) {
        const w = canvas.width
        const h = canvas.height
        if (w < 8 || h < 8) return
        const t = synth.t
        tick = t
        if (w !== cw || h !== ch) {
          cw = w
          ch = h
          layer.width = w
          layer.height = h
          geo = layout(w, h)
          dirty = true
        }
        if (view === 'play') {
          for (const e of synth.since(mark)) {
            rings.push({ t, cls: e.cls })
            gust = Math.min(1, gust + 0.35)
            for (const p of petals) if (p.cls === (e.cls % 6)) p.tint = 1
          }
          drawPlay(synth, w, h, dt)
          return
        }
        gust = Math.max(0, gust - dt * 0.7)
        for (const e of synth.since(mark)) {
          move(e.kind, e.cls, t)
          if (e.kind === 5) move(e.kind, e.cls, t)
          gust = Math.min(1, gust + 0.25)
          for (const p of petals) if (p.cls === (e.cls % 6)) p.tint = 1
        }
        if (ending && t - ending > 4) {
          board.clear()
          ending = 0
          last = -1
          passes = 0
          color = BLACK
          watchCapB = 0
          watchCapW = 0
          placed = []
          fallen = []
          dirty = true
        }
        placed = placed.filter(p => t - p.t < (p.hue === null ? 0.3 : 1.2))
        const now = placed.filter(p => t - p.t < 0.3).map(p => p.i).join()
        if (now !== moving) {
          moving = now
          dirty = true
        }
        fallen = fallen.filter(f => t - f.t < 0.8)
        if (dirty) paint()

        const { step, m, size } = geo
        const L = synth.level
        const V = synth.vis || L
        const activity = Math.min(1, 0.5 * L.busy + 0.5 * V.bass + 0.4 * V.treble)
        const tbl = getTable(false, w, h, geo)
        if (tbl) g.drawImage(tbl, 0, 0)
        else {
          g.fillStyle = '#242117'
          g.fillRect(0, 0, w, h)
        }
        const margin = geo.x
        if (margin >= 44) {
          const br = Math.min(margin * 0.36, size * 0.115, 36)
          const lx = margin * 0.5
          const rx = geo.x + size + margin * 0.5
          drawBowl(lx, geo.y + size * 0.25, br, BLACK, watchCapB)
          drawBowl(rx, geo.y + size * 0.72, br, WHITE, watchCapW)
          drawTea(lx, geo.y + size * 0.76, br * 0.64, t, activity)
        }
        drawPetals(w, h, geo, dt, t, activity)
        g.drawImage(wood, geo.x, geo.y)

        const at = i => [geo.x + m + (i % N) * step, geo.y + m + Math.floor(i / N) * step]
        const fade = Math.max(L.idle, ending ? Math.min(1, (t - ending) / 0.8) : 0)
        if (fade > 0.02) {
          const sp = geo.sprites
          for (let i = 0; i < N * N; i++) {
            if (!owner[i] || board.cells[i]) continue
            const [x, y] = at(i)
            stamp(g, owner[i] === BLACK ? sp.dark : sp.light, x, y, sp.dh, fade)
          }
        }
        for (const f of fallen) {
          const [x, y] = at(f.i)
          const u = (t - f.t) / 0.8
          stone(g, x, y + u * u * step * 0.55, step * 0.472 * (1 + 0.28 * u), f.color, 1 - u, u * 0.9)
        }
        const vc = typeof window !== 'undefined' && window.VizColor
        for (const p of placed) {
          const [x, y] = at(p.i)
          const a = Math.min(1, (t - p.t) / 0.3)
          if (t - p.t < 0.3 && board.cells[p.i] === p.color) {
            const ease = 1 - Math.pow(1 - a, 3)
            stone(g, x, y, step * 0.472 * (1.35 - 0.35 * ease), p.color, a, 1 - ease)
          }
          if (p.hue !== null) {
            const u = Math.min(1, (t - p.t) / 1.2)
            const e = 1 - Math.pow(1 - u, 3)
            const ra = (1 - u) * (1 - u)
            g.strokeStyle = vc ? vc.classRgba(p.cls, ra) : `hsla(${p.hue}, 95%, 60%, ${ra})`
            g.lineWidth = Math.max(1, Math.max(2, step / 8) * (1 - 0.7 * e))
            g.beginPath()
            g.arc(x, y, step * (0.5 + 0.96 * e), 0, Math.PI * 2)
            g.stroke()
          }
        }
        if (last >= 0 && board.cells[last]) {
          const [x, y] = at(last)
          g.strokeStyle = board.cells[last] === BLACK ? 'rgba(255, 248, 232, 0.86)' : 'rgba(28, 18, 10, 0.76)'
          g.lineWidth = Math.max(1.2, step / 14)
          g.beginPath()
          g.arc(x, y, step * (0.2 + 0.035 * Math.sin(t * 4)), 0, Math.PI * 2)
          g.stroke()
        }
        drawLantern(w, h, activity, L.idle)
        if (ending) {
          g.fillStyle = `rgba(0, 0, 0, ${Math.max(0, (t - ending - 3) / 1)})`
          g.fillRect(geo.x, geo.y, size, size)
        }
        out.drawImage(layer, 0, 0)
      },

      pointer (kind, x, y) {
        if (view === 'play') {
          hover = pointAt(x, y)
          const st = api.state()
          if (kind !== 'down' || hover < 0 || !open(st) || !st.legal[hover]) return
          clicks++
          api.play(hover % st.size, Math.floor(hover / st.size))
          return
        }
        if (kind !== 'down' || !geo || ending) return
        const { step, m } = geo
        const gx = Math.round((x - geo.x - m) / step)
        const gy = Math.round((y - geo.y - m) / step)
        if (gx < 0 || gy < 0 || gx >= N || gy >= N) return
        if (Math.hypot(x - geo.x - m - gx * step, y - geo.y - m - gy * step) > step / 2) return
        const i = gy * N + gx
        const taken = board.play(i, color)
        if (!taken) return
        clicks++
        place(i, taken, null, tick)
        turn(tick)
      },

      view (v) {
        if (v === 'watch' || (v === 'play' && api)) {
          if (v !== view) dirty = true
          view = v
          hover = -1
        }
        return view
      },

      inset (top) {
        inset = Math.max(0, Math.round(Number(top) || 0))
      },

      where (x, y) {
        const q = view === 'play' ? pgeo : geo
        return q ? [q.x + q.m + x * q.step, q.y + q.m + y * q.step] : null
      },

      probe () {
        let stones = 0
        if (view === 'play') {
          const st = api.state()
          if (st && st.board) for (const c of st.board) if (c) stones++
          return { clicks, stones, view, size: st ? st.size : 0 }
        }
        for (const c of board.cells) if (c) stones++
        return { clicks, stones, view, size: N }
      }
    }
  }

  if (typeof module === 'object' && module.exports) module.exports = { Board, choose, territory, BLACK, WHITE, EMPTY }
  else (root.VizCanvas = root.VizCanvas || {}).go = create
})(this)
