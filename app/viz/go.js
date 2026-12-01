'use strict'
// Go mode (decision 0015): a 13 by 13 board on which every event of the
// pane's signal places a stone, black and white in turn, by the rules of
// Go: a group with no liberty is captured, a move that leaves its own
// group none is suicide and refused, and a single stone just captured
// may not be retaken at once (ko). The move is picked by the event: a
// prompt opens on a big point away from the stones, a tool call answers
// near the last move and rings in its class's colour, a stop hunts for
// captures, a subagent plays two moves. Neither side fills its own eye,
// so groups with two live. When neither side has a move, or the board
// is nearly full, it is counted and cleared. While the agent idles the
// board shades the territory each side holds. A click on a point plays
// it for the side to move, if the rules allow. That is the watch view.
// When the page has a game against the computer (app/go-engine.js) the
// pane opens in the play view instead: the game's board of 9, 13 or 19
// lines, a preview stone under the pointer on a legal point, the last
// move ringed, the status in a corner, and a click sends the user's
// move. The agent's events then ring the board's edge.

;(function (root) {
  const N = 13
  const EMPTY = 0
  const BLACK = 1
  const WHITE = 2
  const CLASS_HUE = [200, 120, 40, 0, 280, 320]
  // The star points of each board size.
  const STARS = {
    9: [[2, 2], [2, 6], [6, 2], [6, 6], [4, 4]],
    13: [[3, 3], [3, 9], [9, 3], [9, 9], [6, 6]],
    19: [3, 9, 15].flatMap(a => [3, 9, 15].map(b => [a, b]))
  }

  // A fixed pseudo-random value in [0, 1) of the integer n.
  function hash (n) {
    let x = Math.imul(n + 0x9e3779b9, 0x85ebca6b)
    x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35)
    x ^= x >>> 13
    return (x >>> 0) / 4294967296
  }

  // The board and its rules, apart from drawing. Points are y * n + x.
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

    // The group at i: its stones and its liberties.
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

    // Play color at i. The stones it captures, or null for an illegal
    // move: the point taken, the ko point, or suicide.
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

    // An empty point every neighbour of which is color's: an eye, or
    // the start of one, that color should not fill.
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

  // The move color plays for an event of kind, or -1 for a pass: every
  // legal move but its own eyes scored, the best taken. last: the last
  // move's point or -1.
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

  // Area score: stones plus empty regions reached by one colour only,
  // of at most max points. Each point's owner, 0 for none.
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

  // env.go, when the page has a game against the computer: state() its
  // newest state, play(x, y) the user's move. With it the pane opens in
  // the play view, without it in the watch view alone.
  function create (canvas, env) {
    const api = env && env.go
    // Drawn on a canvas of the CPU, then blitted to the pane: under
    // swiftshader the pane's canvas rasterizes paths and gradients in
    // software GL, several times slower.
    const out = canvas.getContext('2d')
    const layer = document.createElement('canvas')
    const g = layer.getContext('2d', { willReadFrequently: true })
    const wood = document.createElement('canvas')
    const wg = wood.getContext('2d', { willReadFrequently: true })
    const mark = {}
    const board = new Board(N)
    let color = BLACK
    let last = -1
    let passes = 0
    let dirty = true
    let owner = new Int8Array(N * N)
    // Animations: stones placed and taken, and the board's sweep away.
    let placed = []
    let fallen = []
    let ending = 0
    let moving = ''
    let cw = 0
    let ch = 0
    let geo = null
    // The signal's clock at the last frame, and the moves clicked.
    let tick = 0
    let clicks = 0
    // The play view: the game's state as last painted, its board's
    // geometry and wood, the point under the pointer, and the agent's
    // events as rings about the board.
    let view = api ? 'play' : 'watch'
    let pwood = null
    let pgeo = null
    let ptable = null
    let ptableKey = ''
    let painted = null
    let hover = -1
    let rings = []
    let gust = 0
    const petals = Array.from({ length: 18 }, (_, i) => ({
      x: hash(i * 11 + 1),
      y: hash(i * 11 + 2),
      vx: 0.015 + 0.025 * hash(i * 11 + 3),
      vy: 0.008 + 0.018 * hash(i * 11 + 4),
      ang: hash(i * 11 + 5) * Math.PI * 2,
      spin: (hash(i * 11 + 6) - 0.5) * 1.4,
      sz: 3 + 3.5 * hash(i * 11 + 7),
      cls: i % 6,
      tint: 0
    }))
    // The play board's top, below the page's bar, or 0 for 30 px of
    // text size 1.
    let inset = 0

    function move (kind, cls, t) {
      if (ending) return
      const i = choose(board, color, kind, last)
      if (i < 0) passes++
      else place(i, board.play(i, color), kind === 2 ? CLASS_HUE[cls] ?? 200 : null, t, cls)
      turn(t)
    }

    // Color's stone at i, which took the stones taken.
    function place (i, taken, hue, t, cls) {
      passes = 0
      placed.push({ i, color, t, hue, cls })
      for (const s of taken) fallen.push({ i: s, color: 3 - color, t })
      last = i
      dirty = true
    }

    // The other side to move, the board counted when it is done.
    function turn (t) {
      color = 3 - color
      let stones = 0
      for (const c of board.cells) if (c) stones++
      if (passes >= 2 || stones > N * N * 0.8) ending = t
    }

    // The board's geometry for a w by h pane.
    function layout (w, h) {
      const size = Math.floor(Math.min(w, h) * 0.96)
      const step = size / (N + 0.6)
      return { size, step, x: Math.floor((w - size) / 2), y: Math.floor((h - size) / 2), m: step * 0.8, sprites: sprites(step) }
    }

    // The sprites of a board of step px: for a stone of radius R a
    // shadow and a black and a white body on canvases of half side
    // HALF * R about their centres, and two soft discs for territory. A
    // stone of another radius scales its sprite, so a frame makes no
    // gradient.
    const HALF = 1.4
    function sprites (step) {
      const R = step * 0.47
      const half = Math.ceil(HALF * R) + 1
      const make = (h, draw) => {
        const c = document.createElement('canvas')
        c.width = c.height = 2 * h
        draw(c.getContext('2d'))
        return c
      }
      const body = (top, bottom) => make(half, c => {
        const grad = c.createRadialGradient(half - R * 0.35, half - R * 0.35, R * 0.1, half, half, R)
        grad.addColorStop(0, top)
        grad.addColorStop(1, bottom)
        c.fillStyle = grad
        c.beginPath()
        c.arc(half, half, R, 0, Math.PI * 2)
        c.fill()
      })
      // A disc of the territory's colour with a soft edge.
      const dh = Math.ceil(step * 0.24) + 1
      const disc = (rgb, alpha) => make(dh, c => {
        const grad = c.createRadialGradient(dh, dh, 0, dh, dh, dh)
        grad.addColorStop(0, `rgba(${rgb}, ${alpha})`)
        grad.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.85})`)
        grad.addColorStop(1, `rgba(${rgb}, 0)`)
        c.fillStyle = grad
        c.fillRect(0, 0, 2 * dh, 2 * dh)
      })
      return {
        R,
        half,
        dh,
        // Dark, down and right of the stone by 0.12 R, gone by 1.25 R.
        shadow: make(half, c => {
          const o = half + 0.12 * R
          const grad = c.createRadialGradient(o, o, 0, o, o, 1.25 * R)
          grad.addColorStop(0, 'rgba(0, 0, 0, 0.35)')
          grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)')
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
          c.fillStyle = grad
          c.fillRect(0, 0, 2 * half, 2 * half)
        }),
        [BLACK]: body('#666', '#080808'),
        [WHITE]: body('#fff', '#b8b4aa'),
        dark: disc('10, 10, 10', 0.75),
        light: disc('250, 250, 245', 0.85)
      }
    }

    // A sprite canvas of half side d, centred at x, y.
    function stamp (c, sprite, x, y, d, alpha) {
      c.globalAlpha = alpha
      c.drawImage(sprite, x - d, y - d, 2 * d, 2 * d)
      c.globalAlpha = 1
    }

    // The sprites of the board shown.
    const spritesNow = () => (view === 'play' && pgeo ? pgeo : geo).sprites

    // The shadow of a stone of radius r.
    function cast (c, x, y, r, alpha) {
      const sp = spritesNow()
      stamp(c, sp.shadow, x, y, sp.half * r / sp.R, alpha)
    }

    function body (c, x, y, r, color, alpha) {
      const sp = spritesNow()
      stamp(c, sp[color], x, y, sp.half * r / sp.R, alpha)
    }

    function stone (c, x, y, r, color, alpha) {
      cast(c, x, y, r, alpha)
      body(c, x, y, r, color, alpha)
    }

    // The wood and an n by n grid with its star points on c, a canvas
    // of side size.
    function grid (c, size, step, m, n, stars) {
      const wg = c.getContext('2d')
      c.width = c.height = size
      const grad = wg.createLinearGradient(0, 0, size, size)
      grad.addColorStop(0, '#d9a85c')
      grad.addColorStop(1, '#b9823e')
      wg.fillStyle = grad
      wg.fillRect(0, 0, size, size)
      // Grain: each line's spacing, phase and alpha come from a seeded
      // hash, so a repaint is the same wood, and one slow arc bends all.
      wg.lineWidth = 1
      const gap = size / 25
      const arc = size * 0.05
      for (let k = 0; k < 26; k++) {
        const y0 = k * gap + (hash(3 * k + 1) - 0.5) * gap * 0.7
        const phase = hash(3 * k + 2) * Math.PI * 2
        wg.strokeStyle = `rgba(120, 70, 20, ${(0.07 + 0.2 * hash(3 * k + 3)).toFixed(3)})`
        wg.beginPath()
        for (let x = 0; x <= size; x += 8) {
          const y = y0 + arc * (Math.sin(Math.PI * x / size) - 0.5) + 6 * Math.sin(x / 60 + phase) + 3 * Math.sin(x / 17 + 2 * phase)
          if (x) wg.lineTo(x, y)
          else wg.moveTo(x, y)
        }
        wg.stroke()
      }
      wg.strokeStyle = '#2a1a08'
      wg.lineWidth = Math.max(1, step / 22)
      wg.beginPath()
      for (let k = 0; k < n; k++) {
        const p = Math.round(m + k * step) + 0.5
        wg.moveTo(m, p)
        wg.lineTo(m + (n - 1) * step, p)
        wg.moveTo(p, m)
        wg.lineTo(p, m + (n - 1) * step)
      }
      wg.stroke()
      wg.fillStyle = '#2a1a08'
      for (const [a, b] of stars) {
        wg.beginPath()
        wg.arc(Math.round(m + a * step) + 0.5, Math.round(m + b * step) + 0.5, Math.max(1.5, step / 9), 0, Math.PI * 2)
        wg.fill()
      }
      return wg
    }

    // The wood, the grid and the stones, redrawn when a move lands.
    function paint () {
      const { size, step, m } = geo
      grid(wood, size, step, m, N, STARS[N])
      const fresh = new Set(moving ? moving.split(',').map(Number) : [])
      // Every shadow first, so none falls on a neighbour's body.
      for (const draw of [cast, body]) {
        for (let i = 0; i < N * N; i++) {
          if (!board.cells[i] || fresh.has(i)) continue
          draw(wg, m + (i % N) * step, m + Math.floor(i / N) * step, step * 0.47, board.cells[i], 1)
        }
      }
      // A region larger than a quarter of the board is open ground, not
      // yet anyone's.
      owner = territory(board, N * N / 4)
      dirty = false
    }

    // The play board of side n in a w by h pane, zoomed out slightly so
    // the tatami table, bowls and drifting petals frame the goban from
    // above, below the top bar and above the caption.
    function playLayout (w, h, n, t) {
      const top = inset || Math.round(30 * t)
      const bottom = Math.round(20 * t)
      const room = Math.max(8, h - top - bottom)
      const scale = w >= 360 ? 0.82 : 0.88
      const size = Math.max(8, Math.floor(Math.min(w, room) * scale))
      const step = size / (n + 0.6)
      return { n, w, h, t, top, size, step, x: Math.floor((w - size) / 2), y: top + Math.floor((room - size) / 2), m: step * 0.8, sprites: sprites(step) }
    }

    // Cached overhead tatami surround and goban drop shadow, repainted
    // only on resize or board size change.
    function paintTable (w, h, geo) {
      if (typeof document === 'undefined') return null
      const key = `${w},${h},${geo.x},${geo.y},${geo.size}`
      if (ptable && ptableKey === key) return ptable
      if (!ptable) ptable = document.createElement('canvas')
      ptable.width = w
      ptable.height = h
      const tg = ptable.getContext('2d')
      const base = tg.createLinearGradient(0, 0, w, h)
      base.addColorStop(0, '#2a261c')
      base.addColorStop(0.5, '#242117')
      base.addColorStop(1, '#1c1912')
      tg.fillStyle = base
      tg.fillRect(0, 0, w, h)
      // Fine woven tatami rush lines.
      tg.strokeStyle = 'rgba(180, 168, 126, 0.045)'
      tg.lineWidth = 1
      tg.beginPath()
      for (let y = 2; y < h; y += 4) {
        tg.moveTo(0, y + 0.5)
        tg.lineTo(w, y + 0.5)
      }
      tg.stroke()
      // Subtle woven mat border bands.
      tg.fillStyle = 'rgba(18, 28, 22, 0.42)'
      tg.fillRect(0, 0, w, 10)
      tg.fillRect(0, h - 10, w, 10)
      // Drop shadow under the raised goban.
      tg.fillStyle = 'rgba(0, 0, 0, 0.45)'
      tg.fillRect(geo.x + 6, geo.y + 8, geo.size, geo.size)
      tg.fillStyle = 'rgba(0, 0, 0, 0.22)'
      tg.fillRect(geo.x + 11, geo.y + 13, geo.size, geo.size)
      ptableKey = key
      return ptable
    }

    // A wooden stone bowl (goke) on the side of the board, with a lid
    // showing up to 12 captured stones.
    function drawBowl (cx, cy, r, stoneColor, captured) {
      g.fillStyle = 'rgba(0, 0, 0, 0.38)'
      g.beginPath()
      g.arc(cx + r * 0.14, cy + r * 0.16, r * 1.04, 0, Math.PI * 2)
      g.fill()
      const rim = g.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r)
      rim.addColorStop(0, stoneColor === BLACK ? '#5a3a22' : '#8a5d36')
      rim.addColorStop(0.75, stoneColor === BLACK ? '#3a2212' : '#5e3b1e')
      rim.addColorStop(1, '#221308')
      g.fillStyle = rim
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = stoneColor === BLACK ? '#1a1a1c' : '#e6e2d8'
      g.beginPath()
      g.arc(cx, cy, r * 0.68, 0, Math.PI * 2)
      g.fill()
      // Captured stones resting on the bowl's lid.
      const shown = Math.min(12, captured || 0)
      const capColor = 3 - stoneColor
      for (let i = 0; i < shown; i++) {
        const ang = i * 2.39996
        const rad = r * 0.46 * Math.sqrt((i + 0.5) / 12)
        g.fillStyle = capColor === BLACK ? '#141416' : '#f0ece2'
        g.beginPath()
        g.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, Math.max(2, r * 0.16), 0, Math.PI * 2)
        g.fill()
      }
    }

    // Porcelain teacup beside the board with rising steam driven by
    // agent activity.
    function drawTea (cx, cy, r, t, activity) {
      g.fillStyle = 'rgba(0, 0, 0, 0.32)'
      g.beginPath()
      g.arc(cx + r * 0.15, cy + r * 0.18, r * 1.05, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#c8c2b2'
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#5c7244'
      g.beginPath()
      g.arc(cx, cy, r * 0.76, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = `rgba(235, 240, 232, ${0.14 + 0.18 * activity})`
      g.lineWidth = Math.max(1, r * 0.12)
      g.lineCap = 'round'
      for (let k = 0; k < 3; k++) {
        const phase = t * (0.9 + 1.4 * activity) + k * 2.1
        const ox = (k - 1) * r * 0.32
        g.beginPath()
        for (let s = 0; s <= 12; s++) {
          const u = s / 12
          const sx = cx + ox + Math.sin(phase + u * 4.5) * r * (0.22 + 0.25 * activity) * u
          const sy = cy - u * r * (1.8 + 1.1 * activity)
          if (s) g.lineTo(sx, sy)
          else g.moveTo(sx, sy)
        }
        g.stroke()
      }
    }

    // The play board's wood, grid and stones for state st.
    function paintPlay (st) {
      const { size, step, m, n } = pgeo
      if (!pwood) {
        pwood = document.createElement('canvas')
        pwood.getContext('2d', { willReadFrequently: true })
      }
      const c = grid(pwood, size, step, m, n, STARS[n] || [])
      for (const draw of [cast, body]) {
        for (let i = 0; i < n * n; i++) {
          if (st.board[i]) draw(c, m + (i % n) * step, m + Math.floor(i / n) * step, step * 0.47, st.board[i], 1)
        }
      }
      painted = st
    }

    // The point of the play board at canvas (x, y), or -1.
    function pointAt (x, y) {
      if (!pgeo) return -1
      const { step, m, n } = pgeo
      const gx = Math.round((x - pgeo.x - m) / step)
      const gy = Math.round((y - pgeo.y - m) / step)
      if (gx < 0 || gy < 0 || gx >= n || gy >= n) return -1
      if (Math.hypot(x - pgeo.x - m - gx * step, y - pgeo.y - m - gy * step) > step / 2) return -1
      return gy * n + gx
    }

    // The user's turn in state st: legal moves may be played.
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
      const tbl = paintTable(w, h, pgeo)
      if (tbl) g.drawImage(tbl, 0, 0)
      else {
        g.fillStyle = '#242117'
        g.fillRect(0, 0, w, h)
      }
      // Ambient paper-lantern warmth that deepens at idle and brightens
      // as the agent works.
      const glow = g.createRadialGradient(w * 0.14, h * 0.18, 10, w * 0.14, h * 0.18, Math.max(w, h) * 0.85)
      glow.addColorStop(0, `rgba(255, ${Math.round(205 + 30 * activity)}, ${Math.round(130 + 45 * activity)}, ${0.12 + 0.1 * activity})`)
      glow.addColorStop(1, `rgba(8, 10, 16, ${0.28 * L.idle})`)
      g.fillStyle = glow
      g.fillRect(0, 0, w, h)

      // Side props on the tatami when the pane has horizontal margin.
      const margin = pgeo.x
      if (margin >= 40) {
        const br = Math.min(margin * 0.36, size * 0.11, 34)
        const lx = margin * 0.5
        const rx = pgeo.x + size + margin * 0.5
        drawBowl(lx, pgeo.y + size * 0.25, br, BLACK, st.captures.black)
        drawBowl(rx, pgeo.y + size * 0.72, br, WHITE, st.captures.white)
        drawTea(lx, pgeo.y + size * 0.76, br * 0.62, t, activity)
      }

      // Drifting petals along the tatami margins, sped up by agent
      // activity and tool-call gusts.
      const vc = typeof window !== 'undefined' && window.VizColor
      const breeze = 0.6 + 2.2 * activity + 2.6 * gust
      for (const p of petals) {
        p.x += p.vx * breeze * dt
        p.y += (p.vy * breeze + 0.012 * Math.sin(t * 1.4 + p.ang)) * dt
        p.ang += p.spin * (0.5 + activity) * dt
        if (p.x > 1.05) { p.x = -0.05; p.y = hash(Math.floor(t * 100) + p.cls * 31) }
        if (p.y > 1.05) p.y = -0.05
        if (p.y < -0.05) p.y = 1.05
        const px = p.x * w
        const py = p.y * h
        // Keep the board itself clear so reading the position is easy.
        const onBoard = px > pgeo.x - 4 && px < pgeo.x + size + 4 && py > pgeo.y - 4 && py < pgeo.y + size + 4
        if (onBoard) continue
        const alpha = 0.28 + 0.28 * activity
        g.save()
        g.translate(px, py)
        g.rotate(p.ang)
        g.fillStyle = p.tint > 0 && vc ? vc.classRgba(p.cls, alpha) : `rgba(246, 206, 214, ${alpha})`
        if (p.tint > 0) p.tint = Math.max(0, p.tint - dt * 0.25)
        g.beginPath()
        g.ellipse(0, 0, p.sz, p.sz * 0.48, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }

      g.drawImage(pwood, pgeo.x, pgeo.y)

      // Subtle animated warmth flowing along the kaya wood grain in
      // response to agent progress, never obscuring the stones.
      if (activity > 0.04) {
        g.save()
        g.beginPath()
        g.rect(pgeo.x, pgeo.y, size, size)
        g.clip()
        g.strokeStyle = `rgba(255, 224, 150, ${(0.045 * activity).toFixed(3)})`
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

      const at = i => [pgeo.x + m + (i % n) * step, pgeo.y + m + Math.floor(i / n) * step]
      // The agent's events, as soft rings about the board in the tool
      // class's colour.
      rings = rings.filter(r => t - r.t < 1.2)
      for (const r of rings) {
        const u = (t - r.t) / 1.2
        const a = 0.42 * (1 - u) * (1 - u)
        g.strokeStyle = vc ? vc.classRgba(r.cls, a) : `hsla(${CLASS_HUE[r.cls] ?? 200}, 95%, 60%, ${a})`
        g.lineWidth = Math.max(1, step / 11)
        const d = 3 + u * step * 0.55
        g.strokeRect(pgeo.x - d, pgeo.y - d, size + 2 * d, size + 2 * d)
      }
      if (st.last) {
        const [x, y] = at(st.last[1] * n + st.last[0])
        g.strokeStyle = st.board[st.last[1] * n + st.last[0]] === BLACK ? 'rgba(255, 255, 255, 0.85)' : 'rgba(0, 0, 0, 0.75)'
        g.lineWidth = Math.max(1, step / 14)
        g.beginPath()
        g.arc(x, y, step * 0.22, 0, Math.PI * 2)
        g.stroke()
      }
      if (open(st) && hover >= 0 && hover < n * n && st.legal[hover]) {
        const [x, y] = at(hover)
        body(g, x, y, step * 0.47, st.humanColor, 0.45)
      }
      // The status: whose turn, the captures, the result.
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
      g.fillStyle = 'rgba(0, 0, 0, 0.5)'
      g.fillRect(w - 8 - 30 * fs * 0.62, h - 24 * ts - 2 * fs, 30 * fs * 0.62 + 4, 2 * fs + 6)
      g.fillStyle = 'rgba(225, 255, 235, 0.85)'
      g.fillText(line, w - 8, h - 24 * ts - fs)
      g.fillStyle = 'rgba(200, 255, 220, 0.6)'
      g.fillText(caps, w - 8, h - 24 * ts)
      g.textAlign = 'left'
      if (st.over) {
        g.fillStyle = 'rgba(0, 0, 0, 0.35)'
        g.fillRect(pgeo.x, pgeo.y, size, size)
        g.font = `bold ${Math.round(fs * 2)}px "DejaVu Sans Mono", monospace`
        g.textAlign = 'center'
        g.fillStyle = 'rgba(255, 255, 240, 0.92)'
        g.fillText(st.over.text, pgeo.x + size / 2, pgeo.y + size / 2)
        g.textAlign = 'left'
      }
      out.drawImage(layer, 0, 0)
    }

    return {
      draw (synth, dt) {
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
        // Every frame drains the events, so the watch view does not
        // replay those heard in the play view.
        if (view === 'play') {
          for (const e of synth.since(mark)) {
            rings.push({ t, cls: e.cls })
            gust = Math.min(1, gust + 0.35)
            for (const p of petals) if (p.cls === (e.cls % 6)) p.tint = 1
          }
          drawPlay(synth, w, h, dt || 1 / 60)
          return
        }
        for (const e of synth.since(mark)) {
          move(e.kind, e.cls, t)
          if (e.kind === 5) move(e.kind, e.cls, t)
        }
        if (ending && t - ending > 4) {
          board.clear()
          ending = 0
          last = -1
          passes = 0
          color = BLACK
          placed = []
          fallen = []
          dirty = true
        }
        // A placed stone settles in 0.3 s, then joins the painted board.
        // A tool call's ring spreads for 1.2 s.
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
        g.fillStyle = `rgb(${10 + 14 * L.busy}, ${8 + 8 * L.busy}, 6)`
        g.fillRect(0, 0, w, h)
        g.drawImage(wood, geo.x, geo.y)
        // The lamp dims while the agent idles.
        if (L.idle > 0.02) {
          g.fillStyle = `rgba(0, 0, 0, ${0.35 * L.idle})`
          g.fillRect(geo.x, geo.y, size, size)
        }
        const at = i => [geo.x + m + (i % N) * step, geo.y + m + Math.floor(i / N) * step]

        // Territory, as small soft discs, fading in while idle or counting.
        const fade = Math.max(L.idle, ending ? Math.min(1, (t - ending) / 0.8) : 0)
        if (fade > 0.02) {
          const sp = geo.sprites
          for (let i = 0; i < N * N; i++) {
            if (!owner[i] || board.cells[i]) continue
            const [x, y] = at(i)
            stamp(g, owner[i] === BLACK ? sp.dark : sp.light, x, y, sp.dh, fade)
          }
        }
        // A captured stone falls in: slow at first, then faster.
        for (const f of fallen) {
          const [x, y] = at(f.i)
          const u = (t - f.t) / 0.8
          stone(g, x, y + u * u * step * 0.6, step * 0.47 * (1 + 0.3 * u), f.color, 1 - u)
        }
        const vc = typeof window !== 'undefined' && window.VizColor
        for (const p of placed) {
          const [x, y] = at(p.i)
          const a = Math.min(1, (t - p.t) / 0.3)
          // A placed stone settles in by an ease-out from 1.4 r to r.
          if (t - p.t < 0.3 && board.cells[p.i] === p.color) stone(g, x, y, step * 0.47 * (1.4 - 0.4 * (1 - Math.pow(1 - a, 3))), p.color, a)
          if (p.hue !== null) {
            // The tool ring spreads by an ease-out, thins as it grows and
            // fades by the square of what is left.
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
          g.strokeStyle = board.cells[last] === BLACK ? 'rgba(255, 255, 255, 0.8)' : 'rgba(0, 0, 0, 0.7)'
          g.lineWidth = Math.max(1, step / 14)
          g.beginPath()
          g.arc(x, y, step * (0.2 + 0.04 * Math.sin(t * 4)), 0, Math.PI * 2)
          g.stroke()
        }
        if (ending) {
          g.fillStyle = `rgba(0, 0, 0, ${Math.max(0, (t - ending - 3) / 1)})`
          g.fillRect(geo.x, geo.y, size, size)
        }
        out.drawImage(layer, 0, 0)
      },

      // A click within half a step of a point plays it, if it is legal.
      // In the play view the pointer's point shows a preview stone, and a
      // click on a legal point sends the user's move.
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

      // The view, 'play' or 'watch', set when v names one the pane has.
      view (v) {
        if (v === 'watch' || (v === 'play' && api)) {
          if (v !== view) dirty = true
          view = v
          hover = -1
        }
        return view
      },

      // The play board's top in canvas pixels, below the page's bar.
      inset (top) {
        inset = Math.max(0, Math.round(Number(top) || 0))
      },

      // For the live checks: the canvas point of board point (x, y) in
      // the view shown.
      where (x, y) {
        const q = view === 'play' ? pgeo : geo
        return q ? [q.x + q.m + x * q.step, q.y + q.m + y * q.step] : null
      },

      // For the live checks: the view, its board's side, the stones on
      // the board shown and the clicks played.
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
