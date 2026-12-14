'use strict'
// Home aquarium mode, the drawing: a page of a naturalist's sketchbook,
// sepia and indigo pen with transparent watercolour on cream cold-press
// paper, the water a pale wash that fades to bare paper at its edges.
// The simulation is aquarium.js: this file draws its animals where it
// puts them each frame, and its setting (HARDSCAPE, GEAR, PLANTS) once,
// into cached sprites that are drawn again only when the pane's size or
// the data changes. A plant sways as its sprite is laid down in strips.
//
// The page is the tank seen through its front glass: x across, z up,
// and the depth y only orders the layers, scales an animal from 0.85
// at the back glass to 1.1 at the front, fades the far ones a little
// toward the wash, and sets a thing on the bed lower on the band of
// sand the nearer it stands. The tank's width fits the pane, its shape
// kept, on bare paper. The signal, the clock and the pointer: see
// create.

;(function (root) {
  const node = typeof module === 'object' && module.exports
  const A = node ? require('./aquarium') : root.VizAquarium
  const F = node ? require('./flock') : root.VizFlock
  const E = node ? require('./aquarium-eco') : root.VizAquariumEco
  const TAU = Math.PI * 2
  const PAPER = '#f5eddb'
  const SEPIA = '#4a3322'
  const INDIGO = '#28325a'
  // The hue of each class of tool call, as Bait ball's.
  const CLASS_HUE = [200, 120, 40, 0, 280, 320]
  const rng = F.rng
  const TANK = A.TANK
  const lerp = (a, b, u) => a + (b - a) * u
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v

  // The page, in its own units: K of them a centimetre, the tank's
  // water from X0 across, its surface at rest at WL, z = 0 at Z0 against
  // the back glass, and the bed's sand seen from a little above, a band
  // BAND deep from the back glass to the front.
  const K = 960 / TANK.w
  const X0 = 20
  const LW = 1000
  const WL = 36
  const BAND = 56
  const Z0 = WL + TANK.h * K
  const FLOOR = Z0 + BAND
  const LH = Math.ceil(FLOOR + 24)
  const LIGHT = { x: X0 + 420, y: -40 }
  // Where an animal passes behind or before the setting, by its depth.
  const CUTS = [21, 13.5, 6.5]
  const X = x => X0 + x * K
  const cmx = px => (px - X0) / K
  // The bed's top on the page at px: against the back glass, and at
  // depth yd.
  const GB = px => Z0 - K * A.bed(cmx(px))
  const floorAt = (px, yd) => GB(px) + BAND * (1 - yd / TANK.d)
  // A point of the water on the page: PX, PY, and the scale PK and the
  // ink's strength PA of an animal there.
  let PX = 0
  let PY = 0
  let PK = 1
  let PA = 1
  function project (x, yd, z) {
    const b = A.bed(x)
    const u = clamp((z - b) / (TANK.h - b), 0, 1.2)
    const d = clamp(yd / TANK.d, 0, 1)
    PX = X(x)
    PY = Z0 - K * z + BAND * (1 - d) * (1 - Math.min(1, u))
    PK = 1.1 - 0.25 * d
    PA = yd > CUTS[0] ? 1 - 0.22 * (yd - CUTS[0]) / (TANK.d - CUTS[0]) : 1
  }
  // The point of the water at the front glass under a point of the page.
  function unproject (px, py) {
    const x = clamp(cmx(px), 0, TANK.w)
    const b = A.bed(x)
    const z = (Z0 + BAND - py + BAND * b / (TANK.h - b)) / (K + BAND / (TANK.h - b))
    return { x, z }
  }

  // The drawing's state: the context drawn into, the time, the scale of
  // the page on the pane, the strength of all ink and wash, the finest
  // pen, the bed under what is being drawn, and the surface now.
  let g = null
  let t = 0
  let SC = 1
  let AM = 1
  let PEN = 0.4
  let GY = GB
  let SY = WL
  const pen = v => (v < PEN ? PEN : v)

  // ---------- drawing primitives ----------
  function sm (p, closed) {
    const n = p.length
    if (closed) {
      g.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2)
      for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }
      g.closePath()
    } else {
      g.moveTo(p[0][0], p[0][1])
      for (let i = 1; i < n - 1; i++) { const a = p[i], b = p[i + 1]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }
      g.lineTo(p[n - 1][0], p[n - 1][1])
    }
  }
  function line (p, closed) {
    g.moveTo(p[0][0], p[0][1])
    for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1])
    if (closed) g.closePath()
  }
  // A transparent wash, a little off register with its ink, pooled at the edge.
  function wash (p, col, a, o) {
    o = o || {}
    g.save()
    g.globalCompositeOperation = o.over ? 'source-over' : 'multiply'
    g.translate(o.dx === undefined ? 0.9 : o.dx, o.dy === undefined ? 0.7 : o.dy)
    g.beginPath()
    if (o.straight) line(p, true); else sm(p, true)
    g.globalAlpha = AM * (a); g.fillStyle = col; g.fill()
    const e = o.edge === undefined ? 1.1 : o.edge
    if (e) { g.globalAlpha = AM * (a * 0.5); g.strokeStyle = col; g.lineWidth = pen(e); g.lineJoin = 'round'; g.stroke() }
    g.restore()
  }
  // Paper kept back under a thing, so it reads against what lies behind.
  function reserve (p, a, halo, straight) {
    g.save(); g.beginPath()
    if (straight) line(p, true); else sm(p, true)
    g.globalAlpha = AM * (a); g.fillStyle = PAPER; g.fill()
    if (halo) { g.strokeStyle = PAPER; g.lineWidth = pen(halo); g.lineJoin = 'round'; g.stroke() }
    g.restore()
  }
  // A pen line: slight wobble, and stretches where the nib pressed harder.
  function ink (p, w, col, o) {
    o = o || {}
    const R = o.R, j = o.j === undefined ? 0.5 : o.j
    const q = R && j ? p.map(v => [v[0] + (R() - 0.5) * j, v[1] + (R() - 0.5) * j]) : p
    const a = o.a === undefined ? 0.9 : o.a
    g.save(); g.strokeStyle = col || SEPIA; g.lineCap = 'round'; g.lineJoin = 'round'
    g.globalAlpha = AM * (a)
    g.beginPath()
    if (o.straight) line(q, o.closed); else sm(q, o.closed)
    g.lineWidth = pen(w * 0.7); g.stroke()
    if (R && !o.plain) {
      const m = o.long || 1; g.setLineDash([(6 + R() * 22) * m, (5 + R() * 18) * m, (4 + R() * 14) * m, (8 + R() * 24) * m]); g.lineDashOffset = R() * 40
      g.lineWidth = pen(w * (o.long ? 1.15 : 1.45)); g.globalAlpha = AM * (a * 0.75); g.stroke()
    }
    g.restore()
  }
  function blob (cx, cy, rx, ry, n, R, irr, rot) {
    const p = [], c = Math.cos(rot || 0), s = Math.sin(rot || 0)
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, k = 1 + (R ? (R() - 0.5) * (irr || 0) : 0)
      const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k
      p.push([cx + x * c - y * s, cy + x * s + y * c])
    }
    return p
  }
  function dot (x, y, r, col, a) { g.globalAlpha = AM * (a); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalAlpha = AM}
  function ring (x, y, r, col, a, w) { g.globalAlpha = AM * (a); g.strokeStyle = col; g.lineWidth = pen(w); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.globalAlpha = AM}
  function ribbon (sp, wf) {
    const L = [], Rr = [], n = sp.length
    for (let i = 0; i < n; i++) {
      const a = sp[Math.max(0, i - 1)], b = sp[Math.min(n - 1, i + 1)]
      let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d
      const w = wf(i, i / (n - 1))
      L.push([sp[i][0] + nx * w, sp[i][1] + ny * w]); Rr.push([sp[i][0] - nx * w, sp[i][1] - ny * w])
    }
    return { L, Rr, out: L.concat(Rr.slice().reverse()) }
  }
  // A leaf blade along an axis function, widest at pk.
  function blade (ax, u0, u1, w, pk, n, ruf) {
    const e = Math.log(0.5) / Math.log(pk), L = [], Rr = [], mid = []
    for (let i = 0; i <= n; i++) {
      const v = i / n, u = u0 + (u1 - u0) * v, a = ax(u), b = ax(u + 0.01)
      let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d
      const h = w * Math.sin(Math.PI * Math.pow(v, e))
      const h1 = ruf ? h * (1 + ruf * Math.sin(v * 26 + w)) : h, h2 = ruf ? h * (1 + ruf * Math.sin(v * 23 + 2 + w)) : h
      mid.push(a); L.push([a[0] + nx * h1, a[1] + ny * h1]); Rr.push([a[0] - nx * h2, a[1] - ny * h2])
    }
    return { L, Rr, mid, out: L.concat(Rr.slice().reverse()) }
  }
  function leafPath (x, y, a, l, w) {
    const tx = x + Math.cos(a) * l, ty = y + Math.sin(a) * l
    const mx = (x + tx) / 2, my = (y + ty) / 2, nx = -Math.sin(a) * w, ny = Math.cos(a) * w
    g.moveTo(x, y); g.quadraticCurveTo(mx + nx, my + ny, tx, ty); g.quadraticCurveTo(mx - nx, my - ny, x, y)
  }
  function swy (ph, y, amp) { return Math.sin(t * 0.8 + ph + y * 0.011) * amp }
  // Fins: a fan of rays from a root line. Direction f: 0 straight back, positive down.
  function fan (ax, ay, bx, by, f0, f1, rf, n, wv, rag) {
    const roots = [], tips = []
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = lerp(ax, bx, u), y = lerp(ay, by, u)
      const f = lerp(f0, f1, u) + (wv ? 0.07 * Math.sin(t * 2.3 + u * 5 + wv) : 0)
      let r = rf(u) * (wv ? 1 + 0.06 * Math.sin(t * 3.1 + u * 9 + wv) : 1)
      if (rag) r *= 1 + rag * (Math.sin(i * 1.7 + (wv || 0)) * 0.6 + Math.sin(i * 4.3) * 0.4)
      roots.push([x, y]); tips.push([x - Math.cos(f) * r, y + Math.sin(f) * r])
    }
    return { roots, tips }
  }
  function drawFan (F, col, a, o) {
    o = o || {}
    const n = F.roots.length, rev = F.tips.slice().reverse(), poly = [F.roots[0]].concat(rev, [F.roots[n - 1]]), ic = o.inkc || INDIGO
    const band = q => F.roots.map((r, i) => { const v = q + 0.07 * Math.sin(i * 1.9 + q * 9); return [lerp(r[0], F.tips[i][0], v), lerp(r[1], F.tips[i][1], v)] }).concat(rev)
    if (o.res) reserve(poly, o.res, 1.6)
    wash(poly, col, a)
    if (o.col2) { wash(band(0.42), o.col2, a * 0.4, { edge: 0, dx: 0.4, dy: 0.3 }); wash(band(0.76), o.col2, a * 0.35, { edge: 0, dx: 0.4, dy: 0.3 }) }
    if (o.folds) for (let i = 1; i < n - 2; i += 3) wash([F.roots[i], F.tips[i], F.tips[i + 1], F.roots[i + 1]], o.col2 || col, a * 0.32, { straight: true, edge: 0, dx: 0, dy: 0 })
    g.save(); g.strokeStyle = ic; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.5); g.lineCap = 'round'; g.beginPath()
    for (let i = 0; i < n; i++) { const q = i % 3 ? 0.25 : 0.08; g.moveTo(lerp(F.roots[i][0], F.tips[i][0], q), lerp(F.roots[i][1], F.tips[i][1], q)); g.lineTo(F.tips[i][0], F.tips[i][1]) }
    g.stroke(); g.restore()
    ink(F.tips, o.w || 0.6, ic, { R: o.R, a: 0.85, j: 0.3 })
    ink([F.roots[0], F.tips[0]], (o.w || 0.6) * 0.8, ic, { straight: true, a: 0.7 }); ink([F.roots[n - 1], F.tips[n - 1]], (o.w || 0.6) * 0.8, ic, { straight: true, a: 0.7 })
  }
  function eye (x, y, r) {
    dot(x, y, r, PAPER, 1); ring(x, y, r, '#1a1820', 0.9, r * 0.3)
    dot(x + r * 0.08, y, r * 0.7, '#141218', 1); dot(x - r * 0.18, y - r * 0.28, r * 0.2, '#ffffff', 0.95)
  }
  function begin (f, ox, oy, er) { g.save(); g.translate(f.x, f.y); g.scale(f.dir, 1); g.rotate(f.rot + (er || 0)) }
  function bodyOf (prof, X, s, hy) { return prof.map(q => [X(q[0]), -q[1] * s * hy]).concat(prof.map(q => [X(q[0]), q[2] * s * hy]).reverse()) }
  function shadow (x, y, rx, ry) { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = AM * (0.16); g.fillStyle = '#5a5278'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); g.restore() }

  // ---------- plants ----------
  function vallisneria (p, seed) {
    const R = rng(seed), greens = ['#8db866', '#6fa35a', '#a9cc7c', '#7fb070']
    for (let k = 0; k < p.n; k++) {
      const bx = clamp(p.x + (R() - 0.5) * p.spread, X0 + 6, X0 + 950), by = GY(bx) + 3
      const len = p.h * (0.6 + 0.7 * R()), top = WL + 3 + R() * 7, vert = by - top
      const lean = (R() - 0.35) * 46, w = 3 + R() * 2.2, ph = R() * 6, col = greens[k % 4]
      const N = 22, sp = []
      for (let i = 0; i <= N; i++) {
        const d = len * i / N
        if (d < vert) { const u = d / vert; sp.push([bx + lean * u * u + swy(ph, d, 7 * u), by - d]) } else { const e = d - vert; sp.push([bx + lean + swy(ph, vert, 7) + e, top + Math.sin(e * 0.05 + ph + t * 0.9) * 1.3]) }
      }
      const rb = ribbon(sp, i => w * Math.min(1, (N - i) / 3 + 0.12))
      wash(rb.out, col, 0.42, { edge: 0.8 })
      ink(rb.L, 0.55, '#4f6a3a', { a: 0.55 })
      ink(sp, 0.35, '#4f6a3a', { a: 0.3 })
    }
  }
  function rotala (p, seed) {
    const R = rng(seed), B = [[], [], [], []], stems = [], nodes = []
    for (let k = 0; k < p.n; k++) {
      const bx = p.x + (R() - 0.5) * p.spread, by = GY(bx) + 2, hh = p.h * (0.55 + 0.45 * R())
      const lean = (R() - 0.5) * 44, ph = R() * 6, n = Math.floor(hh / 6), st = []
      for (let i = 0; i <= n; i++) {
        const u = i / n, x = bx + lean * u + Math.sin(u * 3 + ph) * 6 + swy(ph, i * 6, 9 * u * u), y = by - i * 6
        st.push([x, y])
        if (i > 2) {
          const b = u < 0.42 ? 0 : u < 0.66 ? 1 : u < 0.84 ? 2 : 3, tip = Math.min(1, (n - i) / 4 + 0.35)
          const l = (7 + 3.5 * Math.sin(u * 3.1)) * tip, up = 0.25 + 0.55 * u + (R() - 0.5) * 0.3
          if (i % 2) B[b].push([x, y, Math.PI + up, l, 2.3], [x, y, -up, l, 2.3])
          else B[b].push([x, y, -Math.PI / 2 - 0.55, l * 0.62, 2], [x, y, -Math.PI / 2 + 0.55, l * 0.62, 2])
          if (i % 3 === 0) nodes.push([x, y])
        }
      }
      stems.push(st)
    }
    for (const st of stems) ink(st, 0.6, '#7a6a44', { a: 0.55 })
    const cols = ['#86b660', '#b9c064', '#eaa070', '#e2587c']
    g.save(); g.translate(0.7, 0.5)
    for (let b = 0; b < 4; b++) { g.beginPath(); for (const l of B[b]) leafPath(l[0], l[1], l[2], l[3], l[4]); g.globalAlpha = AM * (0.72); g.fillStyle = cols[b]; g.fill() }
    g.restore()
    const ics = ['#4a6a34', '#6a6a34', '#9a5a3a', '#8a2a48']
    g.save(); g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.55)
    for (let b = 0; b < 4; b++) { g.strokeStyle = ics[b]; g.beginPath(); for (const l of B[b]) leafPath(l[0], l[1], l[2], l[3], l[4]); g.stroke() }
    g.restore()
    return nodes
  }
  function pearls (nodes, n) {
    const R = rng(91)
    for (let i = 0; i < n; i++) {
      const nd = nodes[Math.floor(R() * nodes.length)]
      let x = nd[0] + (R() - 0.5) * 8, y = nd[1] - 2
      const r = 0.9 + R() * 0.9
      if (i % 3 === 0) { const d = (t * 14 + i * 41) % 90; y -= d; x += Math.sin(d * 0.2 + i) * 2 }
      if (y < SY + 2) continue
      dot(x, y, r, '#ffffff', 0.9); ring(x, y, r, INDIGO, 0.6, 0.35)
    }
  }
  function hornwort (p, seed) {
    const R = rng(seed)
    for (let k = 0; k < p.n; k++) {
      const x0 = p.x - p.spread - 45 + R() * 60 + Math.sin(t * 0.3 + k) * 4, y0 = p.y - 24 + k * 15 + R() * 6
      const len = p.h * (0.6 + 0.43 * R()), ph = R() * 6, sp = [], n = Math.floor(len / 6)
      g.save(); g.strokeStyle = '#4d7d4a'; g.lineWidth = pen(0.55); g.globalAlpha = AM * (0.6); g.lineCap = 'round'; g.beginPath()
      for (let i = 0; i <= n; i++) {
        const d = i * 6, x = x0 + d, y = y0 + Math.sin(d * 0.022 + ph) * 9 + Math.sin(t * 0.7 + ph + d * 0.03) * 1.5 + d * d * 0.00012
        sp.push([x, y])
        const l = 8 * Math.min(1, (n - i) / 5 + 0.3) * Math.min(1, i / 2 + 0.4)
        for (let q = 0; q < 6; q++) { const a = (q - 2.5) * 0.52 + Math.sin(i * 1.7 + q) * 0.12; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l * (q % 2 ? 0.75 : 1), y + Math.sin(a) * l) }
      }
      g.stroke(); g.restore()
      wash(ribbon(sp, (i, u) => 7 * Math.sin(Math.PI * (0.08 + 0.9 * u))).out, '#a3cc8a', 0.3, { edge: 0 })
      ink(sp, 0.6, '#4f6a3a', { a: 0.6 })
    }
  }
  function swordLeaf (bx, by, L, a, bend, w, k, front) {
    const aa = a + 0.02 * Math.sin(t * 0.7 + k * 1.3)
    const ax = u => { const th = aa + bend * u * u; return [bx + L * u * Math.sin(th), by - L * u * Math.cos(th)] }
    const B = blade(ax, 0.24, 1, w, 0.42, 14, 0.05), R = rng(300 + k)
    if (front) reserve(B.out, 0.7, 0)
    wash(B.out, front ? '#62a04a' : '#84b464', front ? 0.62 : 0.46)
    wash(B.mid.concat(B.Rr.slice().reverse()), '#3f7a40', front ? 0.28 : 0.18, { edge: 0 })
    ink([ax(0), ax(0.12), ax(0.25)], 1.5, '#5a6a38', { a: 0.75 })
    ink(B.out, 0.7, '#46502c', { closed: true, R, a: front ? 0.85 : 0.6, j: 0.6 })
    ink(B.mid, 0.6, '#46502c', { a: 0.7 })
    g.save(); g.strokeStyle = '#46502c'; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.4); g.beginPath()
    for (const side of [B.L, B.Rr]) for (const q of [0.45, 0.78]) { for (let i = 1; i < B.mid.length - 1; i++) { const x = lerp(B.mid[i][0], side[i][0], q), y = lerp(B.mid[i][1], side[i][1], q); if (i === 1) g.moveTo(x, y); else g.lineTo(x, y) } }
    g.stroke(); g.restore()
  }
  const SWORD = [[-1.25, -0.5, 0.62, 13], [1.2, 0.5, 0.6, 13], [-0.95, -0.45, 0.75, 15], [0.92, 0.45, 0.78, 15], [-0.68, -0.4, 0.85, 16], [0.66, 0.4, 0.88, 16], [-0.45, -0.38, 0.95, 17], [0.42, 0.35, 0.97, 17], [-0.28, -0.3, 0.9, 15], [0.22, 0.28, 0.9, 15], [-0.05, 0.1, 0.5, 9], [-0.13, -0.35, 1.0, 17], [0.03, 0.2, 1.0, 16], [-0.07, -0.25, 1.0, 16]]
  function crypt (p, seed) {
    const R = rng(seed), bx = p.x, by = GY(p.x) + 6
    const cols = ['#8f5e3a', '#7d6b3c', '#9a5236', '#6f7040']
    const order = []
    for (let k = 0; k < p.n; k++) order.push([((k + 0.5) / p.n * 2.5 - 1.25 + (R() - 0.5) * 0.15) * p.fan, 0.55 + 0.45 * R(), k])
    order.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))
    for (const o of order) {
      const a = o[0] + 0.03 * Math.sin(t * 0.9 + o[2]), L = p.h * o[1] * (1.15 - Math.abs(o[0]) * 0.25), bend = a * 0.5
      const ax = u => { const th = a + bend * u * u; return [bx + L * u * Math.sin(th), by - L * u * Math.cos(th)] }
      const B = blade(ax, 0.3, 1, 7 + L * 0.035, 0.45, 12, 0.16)
      reserve(B.out, 0.45, 0)
      wash(B.out, cols[o[2] % 4], 0.62)
      wash(B.mid.concat(B.Rr.slice().reverse()), '#5a2f2a', 0.22, { edge: 0 })
      ink([ax(0), ax(0.15), ax(0.31)], 1.1, '#6a4a30', { a: 0.75 })
      ink(B.out, 0.6, '#4a2f20', { closed: true, R, a: 0.75, j: 0.5 })
      ink(B.mid, 0.5, '#4a2f20', { a: 0.7 })
    }
  }
  function javaFern (p, seed) {
    const R = rng(seed), bx = p.x, by = p.y
    // rhizome and its brown root hairs
    ink([[bx - 26, by + 6], [bx - 8, by - 1], [bx + 14, by - 6], [bx + 30, by - 8]], 3, '#3f4a28', { a: 0.8 })
    g.save(); g.strokeStyle = '#5a3e26'; g.lineWidth = pen(0.35); g.globalAlpha = AM * (0.6); g.beginPath()
    for (let i = 0; i < 26; i++) { const x = bx - 26 + R() * 56, y = by + 4 - (x - bx) * 0.25; g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 8, y + 6, x + (R() - 0.5) * 12, y + 8 + R() * 10) }
    g.stroke(); g.restore()
    const order = []
    for (let k = 0; k < p.n; k++) order.push([((k + 0.5) / p.n * 2.1 - 1.05 + (R() - 0.5) * 0.12) * p.fan, 0.5 + 0.5 * R(), k, R()])
    order.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))
    for (const o of order) {
      const a = o[0] + 0.03 * Math.sin(t * 0.8 + o[2] * 2), L = p.h * o[1] * (1 - Math.abs(o[0]) * 0.2), bend = a * 0.7 + (o[3] - 0.5) * 0.3
      const x0 = bx - 20 + (o[2] / p.n) * 44, y0 = by + 2 - (x0 - bx) * 0.25
      const ax = u => { const th = a + bend * u * u; return [x0 + L * u * Math.sin(th), y0 - L * u * Math.cos(th)] }
      const B = blade(ax, 0.12, 1, 6.5, 0.4, 14, 0.07)
      reserve(B.out, 0.5, 0)
      wash(B.out, o[2] % 3 ? '#5f9c48' : '#7aae4e', 0.66)
      wash(B.mid.concat(B.Rr.slice().reverse()), '#2f6a3a', 0.25, { edge: 0 })
      ink([ax(0), ax(0.07), ax(0.14)], 0.9, '#3a4a28', { a: 0.8 })
      ink(B.out, 0.6, '#324226', { closed: true, R, a: 0.8, j: 0.5 })
      ink(B.mid, 0.6, '#324226', { a: 0.8 })
      if (o[2] % 2 === 0) { for (let i = 4; i < 13; i++) for (const sd of [B.L, B.Rr]) dot(lerp(B.mid[i][0], sd[i][0], 0.55), lerp(B.mid[i][1], sd[i][1], 0.55), 0.75, '#4a2c18', 0.8) }
    }
  }
  function anubias (p, seed) {
    const R = rng(seed), bx = p.x, by = p.y
    ink([[bx - 18, by + 2], [bx, by - 2], [bx + 18, by + 3]], 3.4, '#3a5230', { a: 0.85 })
    const order = []
    for (let k = 0; k < p.n; k++) order.push([((k + 0.5) / p.n * 2.6 - 1.3 + (R() - 0.5) * 0.15) * p.fan, 0.7 + 0.3 * R(), k])
    order.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))
    for (const o of order) {
      const a = o[0] + 0.02 * Math.sin(t * 0.7 + o[2]), L = p.h * o[1], bend = a * 0.45
      const x0 = bx + o[0] * 9
      const ax = u => { const th = a + bend * u * u; return [x0 + L * u * Math.sin(th), by - L * u * Math.cos(th)] }
      const B = blade(ax, 0.42, 1, 9.5, 0.45, 12)
      reserve(B.out, 0.8, 0)
      wash(B.out, '#2f6e3c', 0.78)
      wash(B.mid.concat(B.Rr.slice().reverse()), '#17402a', 0.3, { edge: 0 })
      // the gloss: paper left dry
      const hl = []
      for (let i = 3; i < 9; i++) hl.push([lerp(B.mid[i][0], B.L[i][0], 0.5), lerp(B.mid[i][1], B.L[i][1], 0.5)])
      g.save(); g.strokeStyle = PAPER; g.lineWidth = pen(1.6); g.lineCap = 'round'; g.globalAlpha = AM * (0.6); g.beginPath(); sm(hl); g.stroke(); g.restore()
      ink([ax(0), ax(0.2), ax(0.43)], 1.2, '#3a5230', { a: 0.85 })
      ink(B.out, 0.7, '#1c3322', { closed: true, R, a: 0.85, j: 0.4 })
      ink(B.mid, 0.55, '#1c3322', { a: 0.8 })
      g.save(); g.strokeStyle = '#1c3322'; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.45); g.beginPath()
      for (let i = 2; i < 10; i += 2) { g.moveTo(B.mid[i][0], B.mid[i][1]); g.lineTo(B.L[i + 2][0], B.L[i + 2][1]); g.moveTo(B.mid[i][0], B.mid[i][1]); g.lineTo(B.Rr[i + 2][0], B.Rr[i + 2][1]) }
      g.stroke(); g.restore()
    }
    // a small cream spathe
    const sx = bx + 6, f = blade(u => [sx + u * 5, by - 4 - u * 20], 0.5, 1, 2.6, 0.5, 6)
    ink([[sx, by - 2], [sx + 2, by - 12]], 0.7, '#3a5230'); reserve(f.out, 1, 0); wash(f.out, '#e9e2b8', 0.6); ink(f.out, 0.45, SEPIA, { closed: true, a: 0.7 })
  }
  function rootHairs (pts, col, len) {
    g.save(); g.strokeStyle = col; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.6); g.beginPath()
    for (let i = 1; i < pts.length; i++) { const l = len * (1 - 0.5 * i / pts.length), sgn = i % 2 ? 1 : -1; g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i][0] + sgn * l, pts[i][1] + l * 0.5) }
    g.stroke(); g.restore()
  }
  function frogbit (p, seed) {
    const R = rng(seed), wy = WL
    for (let k = 0; k < p.n; k++) {
      const cx = p.x0 + (p.x1 - p.x0) * (k + 0.5) / p.n + (R() - 0.5) * 10 + Math.sin(t * 0.4 + k) * 1.5
      const nr = 3 + Math.floor(R() * 2)
      for (let i = 0; i < nr; i++) {
        const len = p.roots * (0.55 + 0.75 * R()), x0 = cx + (i - nr / 2) * 4, ph = R() * 6, pts = []
        for (let d = 0; d <= len; d += 3) pts.push([x0 + Math.sin(d * 0.04 + ph) * 3 + swy(ph, d, 5 * d / len), wy + 2 + d])
        ink(pts, 0.6, '#5a6040', { a: 0.8 }); rootHairs(pts, '#5a6040', 3.6)
      }
      const nl = 3 + Math.floor(R() * 3)
      for (let i = 0; i < nl; i++) {
        const e = blob(cx + (i - (nl - 1) / 2) * 6.2 + (R() - 0.5) * 2, wy - 0.8 - (i % 2) * 2.2 - R() * 1.2, 5 + R() * 2.6, 2.6 + R() * 1.3, 10, R, 0.12, (R() - 0.5) * 0.5)
        reserve(e, 0.9, 0); wash(e, i % 2 ? '#8cc45c' : '#a2d06c', 0.75); ink(e, 0.5, '#48683a', { closed: true, R, a: 0.8, j: 0.3 })
      }
    }
  }
  function lettuce (p, seed) {
    const R = rng(seed), wy = WL
    for (let k = 0; k < p.n; k++) {
      const cx = p.x0 + (p.x1 - p.x0) * (k + 0.5) / p.n + (R() - 0.5) * 12 + Math.sin(t * 0.35 + k * 2) * 1.5
      for (let i = 0; i < 9; i++) {
        const len = p.roots * (0.45 + 0.7 * R()), x0 = cx + (i - 4) * 2.2, ph = R() * 6, pts = []
        for (let d = 0; d <= len; d += 3) pts.push([x0 + (i - 4) * d * 0.035 + Math.sin(d * 0.05 + ph) * 2.5 + swy(ph, d, 5 * d / len), wy + 2 + d])
        ink(pts, 0.5, '#5c5a48', { a: 0.5 }); rootHairs(pts, '#5c5a48', 3)
      }
      const order = [-1.15, 1.15, -0.75, 0.8, -0.38, 0.42, 0.02]
      for (let i = 0; i < order.length; i++) {
        const a = order[i] + (R() - 0.5) * 0.1, L = 17 + R() * 8 - Math.abs(a) * 3
        const ax = u => [cx + a * 3 + L * u * Math.sin(a * (1 + 0.3 * u)), wy + 1 - L * u * Math.cos(a)]
        const B = blade(ax, 0, 1, 6.5, 0.72, 8)
        reserve(B.out, 0.95, 0); wash(B.out, i % 2 ? '#a9d08a' : '#bcd99a', 0.75)
        ink(B.out, 0.5, '#4f6e40', { closed: true, R, a: 0.8, j: 0.3 })
        g.save(); g.strokeStyle = '#4f6e40'; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.5); g.beginPath()
        for (const q of [-0.5, 0, 0.5]) { g.moveTo(B.mid[0][0], B.mid[0][1]); g.lineTo(B.mid[7][0] + (B.L[6][0] - B.mid[6][0]) * q, B.mid[7][1] + (B.L[6][1] - B.mid[6][1]) * q) }
        g.stroke(); g.restore()
      }
    }
  }
  function duckweed (p, seed) {
    const R = rng(seed), wy = WL
    for (let k = 0; k < p.n; k++) {
      const x = p.x0 + (p.x1 - p.x0) * R() + Math.sin(t * 0.5 + k) * 1.2, y = wy - 0.3 + (R() - 0.5) * 1.2, rx = 2 + R() * 1.6
      g.save(); g.strokeStyle = '#6e7350'; g.globalAlpha = AM * (0.5); g.lineWidth = pen(0.3); g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + (R() - 0.5) * 2, y + 4 + R() * 5); g.stroke(); g.restore()
      const e = blob(x, y, rx, 1.1, 7, null)
      reserve(e, 0.9, 0); wash(e, k % 3 ? '#9ccb60' : '#7fb24e', 0.8, { edge: 0.5 }); ink(e, 0.35, '#48683a', { closed: true, a: 0.7 })
    }
  }
  // The sword's leaves by its count: the back of the rosette, and the
  // three that stand in front.
  function sword (p, front) {
    const by = GY(p.x) + 4, R = rng(377), back = [], nb = Math.max(0, Math.round(p.n) - 3)
    for (let i = 0; i < nb; i++) {
      if (nb <= 11) back.push(SWORD[Math.min(10, Math.floor((i + 0.5) * 11 / nb))])
      else if (i < 11) back.push(SWORD[i])
      else { const a = (R() - 0.5) * 2.3; back.push([a, a * 0.42, 0.6 + 0.35 * R(), 13 + 3 * R()]) }
    }
    const list = front ? SWORD.slice(11) : back
    list.forEach((l, k) => swordLeaf(p.x, by, p.h * l[2], l[0] * p.fan, l[1] * p.fan, l[3] * p.h / 250, front ? 11 + k : k, front))
  }
  // The lotus's pads under water: across, by the spread, up, by the
  // height, radius at a height of 380, turn, colour. Past five, two lie
  // on the surface.
  const PADS = [[0, 1, 27, -0.15, 0], [0.95, 0.6, 25, 0.2, 1], [-0.6, 0.62, 19, -0.3, 0], [0.42, 0.44, 16, 0.1, 2], [0.66, 0.26, 12, 0.4, 2]]
  function lotus (p, afloat) {
    const bx = p.x, by = GY(p.x) + 3, R = rng(350), n = Math.round(p.n), sc = p.h / 380
    const cols = ['#b5533a', '#a8482f', '#9a7a42']
    const stalk = (x, y, k) => ink([[bx + (k - 3) * 1.2, by], [bx + (x - bx) * 0.12 + (k % 2 ? 7 : -7), lerp(by, y, 0.4)], [bx + (x - bx) * 0.55, lerp(by, y, 0.78)], [x, y]], 0.7, '#9a5a44', { a: 0.55 })
    const top = Math.min(2, Math.max(0, n - 5))
    for (let k = 0; k < top; k++) {
      const x = bx + (k ? 0.48 : -0.37) * p.spread, y = WL + 1.5
      if (!afloat) { stalk(x, y, k + 5); continue }
      const e = blob(x, y, 27 * sc + 4, 3.2, 12, null)
      reserve(e, 0.8, 0); wash(e, '#a04a32', 0.7); ink(e, 0.6, '#5a2a1e', { closed: true, R, a: 0.8 })
    }
    if (afloat) {
      if (A.LOOK.flower) flower(bx + 0.06 * p.spread, WL + 1)
      return
    }
    const pads = []
    for (let k = 0; k < Math.min(n, 5); k++) pads.push(PADS[k])
    for (let k = 7; k < n; k++) pads.push([(R() - 0.5) * 2.2, 0.2 + 0.6 * R(), 12 + 10 * R(), (R() - 0.5) * 0.6, k % 3])
    pads.forEach((q, k) => {
      const x = bx + q[0] * p.spread, y = by - q[1] * p.h, r = q[2] * sc + 3, rot = q[3]
      stalk(x, y, k)
      const c = Math.cos(rot), s = Math.sin(rot), pts = [], notch = 1.2 + k
      for (let i = 0; i <= 14; i++) { const a = notch + 0.2 + (TAU - 0.4) * i / 14, rr = r * (1 + 0.05 * Math.sin(a * 5 + k)), px = Math.cos(a) * rr, py = Math.sin(a) * rr * 0.55; pts.push([x + px * c - py * s, y + px * s + py * c]) }
      pts.push([x, y])
      reserve(pts, 0.55, 0, true)
      wash(pts, cols[q[4]], 0.6, { straight: true })
      g.save(); g.beginPath(); line(pts, true); g.clip(); g.globalCompositeOperation = 'multiply'
      for (let i = 0; i < 7; i++) { const a = R() * TAU, d = R() * r * 0.8; g.globalAlpha = 0.3; g.fillStyle = '#6a2238'; g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55, 2 + R() * 4, 1.2 + R() * 2.2, R() * 3, 0, TAU); g.fill() }
      g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#6a2a22'; g.lineWidth = pen(0.35); g.globalAlpha = 0.5; g.beginPath()
      for (let i = 1; i < 14; i += 2) { g.moveTo(x, y); g.lineTo(pts[i][0], pts[i][1]) }
      g.stroke(); g.restore()
      ink(pts, 0.7, '#5a2a1e', { closed: true, straight: false, R, a: 0.8, j: 0.4 })
    })
    const bl = blob(bx, by + 1, 7, 5, 8, R, 0.3)
    wash(bl, '#7a4a2a', 0.7); ink(bl, 0.7, SEPIA, { closed: true, R })
  }
  // The carpet's blades: [x, y, height, lean, , wash, half width].
  function sagBlade (q) {
    const x = q[0], y = q[1], h = q[2], lean = q[3], w = q[6]
    const tx = x + lean, ty = y - h
    g.moveTo(x - w, y); g.quadraticCurveTo(x - w + lean * 0.2, y - h * 0.6, tx, ty); g.quadraticCurveTo(x + w + lean * 0.35, y - h * 0.5, x + w, y)
  }
  function sag (list) {
    const cols = ['#86b25c', '#668f48']
    for (let b = 0; b < 2; b++) {
      g.save(); g.globalAlpha = 0.74; g.fillStyle = cols[b]; g.translate(0.6, 0.4); g.beginPath()
      for (const q of list) if (q[5] === b) sagBlade(q)
      g.fill(); g.restore()
    }
    g.save(); g.strokeStyle = '#3f5a2c'; g.lineWidth = pen(0.4); g.globalAlpha = 0.7; g.beginPath()
    for (const q of list) sagBlade(q)
    g.stroke(); g.restore()
  }
  function pothos (p, seed) {
    const R = rng(seed), x = p.x
    const at = q => q.map(v => [x + v[0], v[1]])
    // the vine and one leaf hang over the rim
    ink(at([[32, -2], [18, 3], [4, 7], [-4, 12]]), 2.2, '#6a7a3a', { a: 0.9 })
    const lf = at([[28, 8], [22, 4], [14, 6], [10, 14], [14, 24], [22, 30], [27, 22], [31, 14]])
    reserve(lf, 0.9, 0); wash(lf, '#6aa64a', 0.75); wash(at([[22, 6], [14, 8], [11, 15], [16, 24], [22, 28]]), '#d8d67a', 0.5, { edge: 0 })
    ink(lf, 0.7, '#35502a', { closed: true, R }); ink(at([[27, 9], [21, 17], [21, 29]]), 0.5, '#35502a', { a: 0.7 })
    for (let k = 0; k < 4; k++) {
      const x0 = x - 7 + k * 4, len = p.h * (0.5 + 0.55 * R()) + 30, ph = R() * 6, pts = []
      for (let d = 0; d <= len; d += 6) pts.push([x0 + (k - 2) * d * 0.03 + Math.sin(d * 0.03 + ph) * 5 + swy(ph, d, 3 * d / len), 8 + d])
      const draw = (q, w) => { g.save(); g.lineCap = 'round'; g.strokeStyle = '#7a6a4e'; g.globalAlpha = 0.75; g.lineWidth = pen(w + 0.9); g.beginPath(); sm(q); g.stroke(); g.strokeStyle = '#fbf6e8'; g.globalAlpha = 1; g.lineWidth = pen(w); g.beginPath(); sm(q); g.stroke(); g.restore() }
      for (let i = 3; i < pts.length - 1; i += 3) { const sg = (i + k) % 2 ? 1 : -1, l = 5 + R() * 8; draw([pts[i], [pts[i][0] + sg * l * 0.8, pts[i][1] + l * 0.3], [pts[i][0] + sg * l * 1.1, pts[i][1] + l * 1.1], [pts[i][0] + sg * l * 0.9, pts[i][1] + l * 2]], 0.35) }
      draw(pts, 1.6 - k * 0.12)
    }
  }

  // ---------- animals ----------
  function scales (X, s, u0, u1, inkc) {
    g.strokeStyle = inkc; g.lineWidth = pen(0.25); g.globalAlpha = AM * (0.4); g.beginPath()
    let row = 0
    for (let y = -0.15 * s; y < 0.15 * s; y += 0.034 * s, row++) for (let x = X(u1) + (row % 2) * 0.02 * s; x < X(u0); x += 0.042 * s) { g.moveTo(x + 0.018 * s * Math.cos(1.1), y - 0.018 * s * Math.sin(1.1)); g.arc(x, y, 0.018 * s, -1.1, 1.1) }
    g.stroke(); g.globalAlpha = AM
  }
  function betta (f, k) {
    const s = f.s, red = f.variant.indexOf('red') === 0, fl = f.flare || 0, flare = fl > 0.5, R = rng(100 + k), ph = k * 1.7 + 1
    begin(f, flare ? Math.sin(t * 6) * 0.9 : Math.sin(t * 0.5) * 1.5, flare ? Math.sin(t * 4.3) * 0.8 : Math.sin(t * 0.9) * 2)
    const cb = red ? '#c62a22' : '#2a55ac', cf = red ? '#e24a32' : '#2a9cc6', cf2 = red ? '#a01428' : '#2436a6', inkc = red ? '#5a181a' : '#1a2452'
    const X = u => (0.45 - u) * s
    const prof = [[0, 0.012, 0.02], [0.045, 0.066, 0.06], [0.14, 0.12, 0.112], [0.3, 0.152, 0.15], [0.5, 0.126, 0.13], [0.66, 0.086, 0.09], [0.8, 0.06, 0.06]]
    const body = bodyOf(prof, X, s, 1), sp = 0.84 + 0.2 * fl
    const o = { res: 0.75, col2: cf2, inkc, R, folds: 1 }
    const cau = red
      ? fan(X(0.78), -0.06 * s, X(0.78), 0.06 * s, -0.62 * sp, 1.32 * sp, u => s * (0.64 + 0.5 * u - 0.55 * (u - 0.6) * (u - 0.6)), 28, ph, 0.09)
      : fan(X(0.78), -0.06 * s, X(0.78), 0.06 * s, -1.52 * sp, 1.52 * sp, u => s * 0.64, 30, ph, 0.04)
    const dor = red
      ? fan(X(0.42), -0.135 * s, X(0.72), -0.085 * s, -1.8, -0.5, u => s * (0.3 + 0.42 * u) * sp, 16, ph + 2, 0.06)
      : fan(X(0.34), -0.142 * s, X(0.74), -0.08 * s, -1.95, -0.8, u => s * (0.36 + 0.24 * u) * sp, 18, ph + 2, 0.04)
    const anal = red
      ? fan(X(0.36), 0.135 * s, X(0.76), 0.075 * s, 1.55, 0.6, u => s * (0.36 + 0.52 * u) * sp, 20, ph + 4, 0.06)
      : fan(X(0.32), 0.137 * s, X(0.76), 0.075 * s, 1.95, 0.9, u => s * (0.42 + 0.2 * u) * sp, 20, ph + 4, 0.04)
    drawFan(cau, cf, 0.62, o); drawFan(dor, cf, 0.62, o); drawFan(anal, cf, 0.62, o)
    const va = flare ? 1.4 : 1.15, vl = (flare ? 0.5 : 0.62) * s
    const vent = blade(u => [X(0.2) - Math.cos(va + 0.2 * u) * vl * u, 0.11 * s + Math.sin(va) * vl * u + Math.sin(t * 2 + u * 3) * 0.6], 0, 1, 0.06 * s, 0.3, 8)
    reserve(vent.out, 0.7, 1.2); wash(vent.out, red ? '#b81a2a' : '#3a4ac0', 0.7); ink(vent.out, 0.5, inkc, { closed: true, a: 0.8 })
    reserve(body, 0.95, 2.6)
    wash(body, cb, 0.78)
    wash(prof.map(q => [X(q[0]), -q[1] * s]).concat(prof.map(q => [X(q[0]), -q[1] * s * 0.2]).reverse()), red ? '#7a1420' : '#18306e', 0.4, { edge: 0 })
    if (!red) wash(blob(X(0.45), 0.02 * s, 0.2 * s, 0.07 * s, 9, R, 0.3), '#3ac0c4', 0.5, { edge: 0 })
    g.save(); g.beginPath(); sm(body, true); g.clip(); scales(X, s, 0.2, 0.8, inkc); g.restore()
    ink(body, 0.9, inkc, { closed: true, R, j: 0.4 })
    // head: eye, upturned mouth
    eye(X(0.075), -0.028 * s, 0.036 * s)
    ink([[X(0.005), 0.0], [X(0.03), 0.022 * s]], 0.6, inkc, { straight: true })
    if (flare) {
      // the gill covers stand out and the dark beard drops below the throat
      const beard = [[X(0.03), 0.05 * s], [X(0.04), 0.17 * s], [X(0.1), 0.25 * s], [X(0.17), 0.22 * s], [X(0.17), 0.1 * s], [X(0.1), 0.09 * s]]
      reserve(beard, 0.9, 1.5); wash(beard, '#2e0a12', 0.9); ink(beard, 0.8, '#22080e', { closed: true, R })
      const op = [[X(0.135), -0.2 * s], [X(0.2), -0.15 * s], [X(0.245), -0.02 * s], [X(0.22), 0.13 * s], [X(0.15), 0.23 * s], [X(0.165), 0.1 * s], [X(0.185), 0.0], [X(0.15), -0.1 * s]]
      reserve(op, 0.95, 1.5); wash(op, '#8a1020', 0.85); wash([[X(0.165), -0.13 * s], [X(0.215), -0.03 * s], [X(0.19), 0.12 * s], [X(0.19), 0]], '#2a0810', 0.55, { edge: 0 })
      g.save(); g.strokeStyle = '#2a0810'; g.lineWidth = pen(0.35); g.globalAlpha = AM * (0.7); g.beginPath()
      for (let i = 0; i < 7; i++) { const v = i / 6, yy = lerp(-0.15, 0.17, v) * s; g.moveTo(X(0.165), yy * 0.75); g.lineTo(X(0.2 + 0.04 * Math.sin(v * Math.PI)), yy) }
      g.stroke(); g.restore()
      ink(op, 1.0, '#3a0a12', { closed: true, R })
    } else {
      ink([[X(0.145), -0.09 * s], [X(0.18), 0], [X(0.15), 0.1 * s]], 0.7, inkc)
    }
    const pec = fan(X(0.2), -0.01 * s, X(0.2), 0.05 * s, flare ? -0.5 : 0.1, flare ? 0.9 : 1.1, u => s * 0.2, 6, ph + 6)
    drawFan(pec, red ? '#e88a6a' : '#7ab4d8', 0.4, { res: 0.55, inkc })
    g.restore()
  }
  const GUP = {
    'orange-delta': { b: '#c2bfa2', r: '#ee8a2c', t: '#f27a1e', t2: '#d24418' },
    'blue-grass': { b: '#b4c2c8', r: '#7aa6d8', t: '#8fc0ea', t2: '#4f86cc', dots: 1 },
    'yellow-cobra': { b: '#cdbb62', r: '#d8b93a', t: '#f4d23c', t2: '#e0a820', cobra: 1 },
    'red-tuxedo': { b: '#cfc8ae', r: '#1e2030', t: '#da2a2c', t2: '#a01424' },
    'female-grey': { b: '#bdb9a2', r: '#b3b09c', t: '#cfccb6', t2: null, fem: 1 },
    'purple-moscow': { b: '#4d3490', r: '#3c2678', t: '#6a3fb4', t2: '#3a2380' }
  }
  function guppy (f, k) {
    const s = f.s, R = rng(200 + k), ph = k * 2.3
    if (f.variant === 'fry') {
      begin(f, Math.sin(t * 1.3 + ph) * 2, Math.cos(t * 1.7 + ph) * 1.2)
      const b = [[0.5 * s, 0], [0.3 * s, -0.14 * s], [-0.1 * s, -0.1 * s], [-0.5 * s, -0.03 * s], [-0.5 * s, 0.03 * s], [-0.1 * s, 0.12 * s], [0.3 * s, 0.15 * s]]
      const tl = fan(-0.5 * s, -0.03 * s, -0.5 * s, 0.03 * s, -0.6, 0.6, u => s * 0.34, 4, ph)
      drawFan(tl, '#cfccb6', 0.4, { res: 0.6, w: 0.35 })
      reserve(b, 0.95, 1.2); wash(b, '#c9c4a0', 0.6); dot(0.12 * s, 0.05 * s, 0.07 * s, '#e0b040', 0.6)
      ink(b, 0.45, INDIGO, { closed: true }); dot(0.32 * s, -0.02 * s, 0.085 * s, '#141218', 1); dot(0.3 * s, -0.04 * s, 0.03 * s, '#fff', 1)
      g.restore(); return
    }
    const q = GUP[f.variant] || GUP['female-grey'], fem = !!q.fem, flee = f.pose === 'fleeing'
    begin(f, flee ? Math.sin(t * 2.2 + ph) * 2.5 : Math.sin(t * 0.8) * 1.5, Math.cos(t * 1.9 + ph) * 1.6)
    const X = u => (0.5 - u) * s
    const prof = fem
      ? [[0, 0.01, 0.035], [0.06, 0.09, 0.09], [0.25, 0.16, 0.2], [0.5, 0.16, 0.25], [0.75, 0.1, 0.13], [1, 0.075, 0.075]]
      : [[0, 0.01, 0.035], [0.06, 0.09, 0.085], [0.25, 0.15, 0.17], [0.5, 0.145, 0.165], [0.75, 0.095, 0.1], [1, 0.075, 0.075]]
    const body = bodyOf(prof, X, s, 1)
    const wag = (flee ? 0.3 : 0.14) * Math.sin(f.wag)
    if (flee) { g.save(); g.strokeStyle = '#6a6a78'; g.lineWidth = pen(0.4); g.globalAlpha = AM * (0.35); g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 3; i++) { const y = (i - 1) * 0.16 * s, x = X(1) - (fem ? 0.5 : 0.9) * s - R() * 3; g.moveTo(x, y); g.lineTo(x - (0.25 + R() * 0.3) * s, y + (i - 1)) } g.stroke(); g.restore() }
    const tail = fan(X(0.99), -0.07 * s, X(0.99), 0.07 * s, -0.72 + wag, 0.72 + wag, u => s * (fem ? 0.3 + 0.12 * Math.sin(u * Math.PI) : 0.66 + 0.1 * Math.sin(u * Math.PI)), 10, ph, 0.03)
    drawFan(tail, q.t, fem ? 0.35 : 0.7, { res: 0.75, col2: q.t2, R, inkc: fem ? '#5a5a66' : INDIGO })
    if (q.dots) for (let i = 0; i < 26; i++) { const a = Math.floor(R() * 10), u = 0.25 + R() * 0.7; dot(lerp(tail.roots[a][0], tail.tips[a][0], u), lerp(tail.roots[a][1], tail.tips[a][1], u), 0.45, '#1c2a5a', 0.75) }
    if (q.cobra) { g.save(); g.strokeStyle = '#3a2a14'; g.lineWidth = pen(0.55); g.globalAlpha = AM * (0.75); g.beginPath(); for (let j = 0; j < 4; j++) { const u = 0.28 + j * 0.2; for (let a = 0; a < 10; a += 2) { g.moveTo(lerp(tail.roots[a][0], tail.tips[a][0], u), lerp(tail.roots[a][1], tail.tips[a][1], u)); g.lineTo(lerp(tail.roots[a + 1][0], tail.tips[a + 1][0], u + 0.06), lerp(tail.roots[a + 1][1], tail.tips[a + 1][1], u + 0.06)) } } g.stroke(); g.restore() }
    const dor = fan(X(0.48), -0.145 * s, X(0.68), -0.11 * s, -1.05 + wag * 0.5, -0.4 + wag * 0.5, u => s * (fem ? 0.15 : 0.24 + 0.2 * u), 5, ph + 1)
    drawFan(dor, q.t, fem ? 0.35 : 0.7, { res: 0.7, R })
    if (fem) drawFan(fan(X(0.6), 0.22 * s, X(0.7), 0.15 * s, 1.2, 0.6, u => s * 0.13, 3, ph), q.t, 0.35, { res: 0.6 })
    else ink([[X(0.5), 0.16 * s], [X(0.6), 0.23 * s], [X(0.68), 0.28 * s]], 0.6, INDIGO)
    reserve(body, 0.95, 2.2)
    wash(body, q.b, 0.7)
    const rear = [[X(0.42), -0.2 * s], [X(0.6), -0.2 * s], [X(1), -0.1 * s], [X(1), 0.1 * s], [X(0.6), 0.2 * s], [X(0.45), 0.2 * s], [X(0.5), 0]]
    g.save(); g.beginPath(); sm(body, true); g.clip()
    wash(rear, q.r, fem ? 0.2 : 0.8, { edge: 0 })
    wash([[X(0), -0.02 * s], [X(0.3), -0.2 * s], [X(1), -0.09 * s], [X(1), -0.03 * s], [X(0.3), -0.08 * s]], '#4a4a3a', 0.3, { edge: 0 })
    if (fem) { dot(X(0.32), 0.13 * s, 0.09 * s, '#ffffff', 0.55); dot(X(0.62), 0.13 * s, 0.055 * s, '#3a2a2a', 0.6) } else dot(X(0.28), 0.08 * s, 0.07 * s, '#ffffff', 0.5)
    if (q.cobra) { g.strokeStyle = '#3a2a14'; g.lineWidth = pen(0.6); g.globalAlpha = AM * (0.7); g.beginPath(); for (let i = 0; i < 6; i++) { const x = X(0.4 + i * 0.1); g.moveTo(x, -0.14 * s); g.quadraticCurveTo(x - 1.2, 0, x, 0.14 * s) } g.stroke() }
    g.restore()
    ink(body, 0.7, INDIGO, { closed: true, R, j: 0.3 })
    eye(X(0.1), -0.03 * s, 0.05 * s)
    ink([[X(0.2), -0.09 * s], [X(0.23), 0.01 * s], [X(0.2), 0.11 * s]], 0.4, INDIGO, { a: 0.7 })
    g.restore()
  }
  function cory (f, k) {
    const s = f.s, v = f.variant, R = rng(400 + k), py = v === 'pygmy', dash = f.pose === 'dash-to-surface'
    let ox = 0, oy = 0
    if (f.pose === 'hovering') { ox = Math.sin(t * 1.1 + k) * 2; oy = Math.cos(t * 1.7 + k) * 1.5 } else if (dash) { const d = Math.sin(t * 1.4) * 5; ox = d * 0.6; oy = -d * 0.8 } else if (f.pose === 'sifting') oy = Math.abs(Math.sin(t * 3 + k)) * 0.8
    begin(f, ox, oy)
    const X = u => (0.46 - u) * s, hy = py ? 0.72 : 1
    const prof = [[0, 0.0, 0.09], [0.05, 0.1, 0.13], [0.16, 0.2, 0.155], [0.32, 0.245, 0.165], [0.52, 0.2, 0.15], [0.68, 0.12, 0.11], [0.78, 0.075, 0.07]]
    const body = bodyOf(prof, X, s, hy)
    const col = v === 'panda' ? '#ecd2b2' : v === 'bronze' ? '#a08e52' : '#d2d2c2', fc = v === 'panda' ? '#e6d8c0' : v === 'bronze' ? '#b8a878' : '#d8d8cc'
    if (!dash && f.pose !== 'hovering') shadow(0, 0.2 * s, 0.5 * s, 0.05 * s)
    if (dash) { g.save(); g.strokeStyle = '#6a6a78'; g.lineWidth = pen(0.4); g.globalAlpha = AM * (0.4); g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(X(1.15), (i - 1) * 0.12 * s); g.lineTo(X(1.5 + R() * 0.2), (i - 1) * 0.14 * s) } g.stroke(); g.restore() }
    const wag = 0.16 * Math.sin(t * (dash ? 12 : 3) + k), fo = { res: 0.8, R, inkc: SEPIA }
    const lobe = u => s * (0.2 + 0.13 * Math.sin(u * Math.PI))
    drawFan(fan(X(0.77), -0.055 * s * hy, X(0.77), 0, -0.8 + wag, -0.15 + wag, lobe, 4, 0), fc, 0.5, fo)
    drawFan(fan(X(0.77), 0, X(0.77), 0.055 * s * hy, 0.15 + wag, 0.8 + wag, lobe, 4, 0), fc, 0.5, fo)
    const dor = fan(X(0.3), -0.24 * s * hy, X(0.52), -0.2 * s * hy, -1.5, -0.6, u => s * (0.3 - 0.14 * u) * (py ? 0.75 : 1), 5, k + 1)
    drawFan(dor, v === 'panda' ? '#2a2628' : fc, v === 'panda' ? 0.8 : 0.5, fo)
    reserve(body, 0.96, 2.2)
    wash(body, col, 0.75)
    g.save(); g.beginPath(); sm(body, true); g.clip()
    if (v === 'panda') {
      wash([[X(0.09), -0.3 * s], [X(0.19), -0.3 * s], [X(0.17), 0.05 * s], [X(0.09), 0.04 * s]], '#1e1a1c', 0.85, { edge: 0, straight: true })
      wash(blob(X(0.7), 0, 0.07 * s, 0.13 * s, 8, R, 0.2), '#1e1a1c', 0.85, { edge: 0 })
      wash([[X(0.2), 0.05 * s], [X(0.7), 0.04 * s], [X(0.7), 0.2 * s], [X(0.2), 0.2 * s]], '#f0b8a0', 0.3, { edge: 0 })
    } else if (v === 'bronze') {
      wash(blob(X(0.4), -0.06 * s, 0.24 * s, 0.1 * s, 9, R, 0.3), '#4f7a5c', 0.5, { edge: 0 })
      wash([[X(0), -0.02 * s], [X(0.3), -0.3 * s], [X(0.8), -0.1 * s], [X(0.6), -0.1 * s], [X(0.3), -0.16 * s]], '#4a3a20', 0.4, { edge: 0 })
      wash([[X(0.05), 0.09 * s], [X(0.7), 0.06 * s], [X(0.7), 0.2 * s], [X(0.05), 0.2 * s]], '#f2c4b0', 0.5, { edge: 0 })
    } else {
      g.strokeStyle = '#1e1a1c'; g.lineWidth = pen(0.05 * s); g.globalAlpha = AM * (0.85); g.beginPath(); g.moveTo(X(0.04), -0.01 * s); g.lineTo(X(0.8), 0); g.stroke()
      wash([[X(0), -0.02 * s], [X(0.3), -0.2 * s], [X(0.8), -0.07 * s], [X(0.3), -0.09 * s]], '#6a6a50', 0.4, { edge: 0 })
    }
    if (!py) {
      g.strokeStyle = SEPIA; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.5); g.beginPath()
      for (let u = 0.24; u < 0.76; u += 0.062) { g.moveTo(X(u) + 0.02 * s, -0.2 * s); g.lineTo(X(u) - 0.025 * s, -0.01 * s); g.lineTo(X(u) + 0.02 * s, 0.16 * s) }
      g.stroke()
    }
    g.restore()
    ink(body, 0.8, SEPIA, { closed: true, R, j: 0.35 })
    // adipose fin, pectoral, ventral
    ink([[X(0.62), -0.14 * s * hy], [X(0.69), -0.2 * s * hy], [X(0.7), -0.11 * s * hy]], 0.5, SEPIA, { straight: true })
    drawFan(fan(X(0.2), 0.09 * s * hy, X(0.24), 0.14 * s * hy, 0.35 + wag, 1.1 + wag, u => s * 0.2, 3, 0), fc, 0.5, fo)
    drawFan(fan(X(0.45), 0.15 * s * hy, X(0.5), 0.15 * s * hy, 0.7, 1.3, u => s * 0.13, 3, 0), fc, 0.5, fo)
    eye(X(0.13), -0.065 * s * hy, (py ? 0.06 : 0.048) * s)
    // barbels
    const bw = Math.sin(t * 5 + k) * 0.02 * s
    for (let i = 0; i < 3; i++) ink([[X(0.015) - i * 0.02 * s, 0.1 * s * hy], [X(-0.03) - i * 0.03 * s + bw, 0.16 * s * hy], [X(-0.02) - i * 0.05 * s + bw, (0.22 + i * 0.01) * s * hy]], 0.45, SEPIA)
    if (f.pose === 'sifting') for (let i = 0; i < 12; i++) dot(X(-0.05) + (R() - 0.6) * 0.4 * s, (0.2 + R() * 0.12) * s - ((t * 3 + i) % 3) * 0.6, 0.3 + R() * 0.3, '#8a6a3a', 0.5)
    g.restore()
  }
  function pleco (f, k) {
    const s = f.s, v = f.variant, clown = v === 'clown', juv = v.indexOf('juvenile') > 0, R = rng(500 + k)
    begin(f, 0, Math.sin(t * 1.2 + k) * 0.3)
    const X = u => (0.46 - u) * s
    const prof = [[0, 0.0, 0.07], [0.05, 0.075, 0.085], [0.18, 0.145, 0.09], [0.33, 0.17, 0.09], [0.55, 0.115, 0.08], [0.72, 0.07, 0.06], [0.8, 0.055, 0.05]]
    const body = bodyOf(prof, X, s, 1), col = clown ? '#eaa244' : '#74603f', fc = clown ? '#e8aa58' : '#8a7550'
    const inkc = '#33241a', fo = { res: 0.85, R, inkc, col2: clown ? '#4a2c18' : '#4a3a26' }
    const wag = 0.08 * Math.sin(t * 1.6 + k)
    drawFan(fan(X(0.79), -0.05 * s, X(0.79), 0.05 * s, -0.8 + wag, 0.7 + wag, u => s * (0.24 + 0.12 * u), 8, k), fc, 0.65, fo)
    drawFan(fan(X(0.3), -0.165 * s, X(0.52), -0.115 * s, -1.4, -0.4, u => s * (0.32 - 0.1 * u), 7, k + 1), fc, 0.65, fo)
    drawFan(fan(X(0.45), 0.08 * s, X(0.5), 0.08 * s, 0.25, 0.8, u => s * 0.17, 4, 0), fc, 0.65, fo)
    reserve(body, 0.97, 2.2)
    wash(body, col, 0.82)
    g.save(); g.beginPath(); sm(body, true); g.clip()
    if (clown) {
      for (let i = 0; i < 7; i++) { const u = 0.02 + i * 0.125, w = 0.045 * s; wash([[X(u) + 2, -0.2 * s], [X(u) - w + 2, -0.2 * s], [X(u) - w - 2, 0.12 * s], [X(u) - 2, 0.12 * s]], '#3a2416', 0.85, { edge: 0 }) }
    } else {
      wash([[X(0), -0.01 * s], [X(0.33), -0.2 * s], [X(0.8), -0.07 * s], [X(0.33), -0.07 * s]], '#3a2c1c', 0.45, { edge: 0 })
      for (let i = 0; i < (juv ? 26 : 60); i++) dot(X(0.03 + R() * 0.77), (R() - 0.6) * 0.26 * s, (juv ? 0.5 : 0.75) + R() * 0.4, '#f0e2bc', 0.8)
      g.strokeStyle = inkc; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.4); g.beginPath(); for (let u = 0.36; u < 0.8; u += 0.05) { g.moveTo(X(u), -0.12 * s); g.lineTo(X(u) - 0.02 * s, 0.07 * s) } g.stroke()
    }
    g.restore()
    ink(body, 0.9, inkc, { closed: true, R, j: 0.35 })
    drawFan(fan(X(0.19), 0.06 * s, X(0.25), 0.09 * s, 0.1, 0.75, u => s * (0.3 - 0.06 * u), 5, 0), fc, 0.65, fo)
    // sucker mouth under the snout
    const mo = blob(X(0.07), 0.098 * s, 0.075 * s, 0.035 * s, 8, null)
    reserve(mo, 0.95, 0); wash(mo, '#d0a48c', 0.7); ink(mo, 0.6, inkc, { closed: true }); ink([[X(0.02), 0.1 * s], [X(0.12), 0.1 * s]], 0.4, inkc, { straight: true, a: 0.6 })
    eye(X(0.2), -0.1 * s, 0.032 * s)
    if (!clown) {
      // the bristles: fleshy tentacles on the snout, forked on a grown male
      const nb = juv ? 5 : 11
      for (let i = 0; i < nb; i++) {
        const u = i / (nb - 1), bx = X(0.0 + u * 0.15), by = -(0.01 + u * 0.115) * s, a = -0.2 - u * 1.2 + Math.sin(t * 1.5 + i) * 0.06, l = (juv ? 0.07 : 0.11 + 0.07 * Math.sin(i * 2.1)) * s
        const tx = bx + Math.cos(a) * l, ty = by + Math.sin(a) * l
        ink([[bx, by], [lerp(bx, tx, 0.5) + 0.6, lerp(by, ty, 0.5)], [tx, ty]], juv ? 0.6 : 1.0, '#5a4630', { a: 0.9 })
        if (!juv && i % 2 === 0) ink([[lerp(bx, tx, 0.55), lerp(by, ty, 0.55)], [tx + Math.cos(a + 0.9) * l * 0.4, ty + Math.sin(a + 0.9) * l * 0.4]], 0.8, '#5a4630', { straight: true })
      }
    }
    g.restore()
  }
  const SHELL = { gold: ['#ecbc3c', '#b87a1e', '#f2deb0'], blue: ['#8196ba', '#44587e', '#444a60'], ivory: ['#f0e8d2', '#c8b690', '#f5e8cf'] }
  function mystery (f, k) {
    const s = f.s, c = SHELL[f.variant] || SHELL.gold, R = rng(600 + k), para = f.pose === 'parasnailing'
    begin(f, para ? Math.sin(t * 0.45) * 4 : 0, para ? Math.sin(t * 0.6) * 5 : 0, para ? Math.sin(t * 0.7) * 0.18 : 0)
    const wv = para ? 1.3 : 1, fl = Math.sin(t * 1.4 + k) * 0.02 * s
    if (f.pose === 'crawling') shadow(0, 0.46 * s, 0.6 * s, 0.05 * s)
    const foot = [[-0.5 * s * wv, 0.4 * s], [-0.3 * s * wv, 0.28 * s], [0.2 * s, 0.25 * s], [0.5 * s * wv, 0.28 * s + fl], [0.7 * s * wv, 0.4 * s - fl], [0.3 * s * wv, 0.45 * s + (para ? 0.04 * s : 0)], [-0.3 * s * wv, 0.45 * s]]
    const tw = Math.sin(t * 1.1 + k) * 0.06 * s
    const ten = [[[0.52 * s, 0.3 * s], [0.8 * s, 0.12 * s + tw], [1.1 * s, -0.08 * s + tw * 2]], [[0.56 * s, 0.33 * s], [0.9 * s, 0.25 * s - tw], [1.2 * s, 0.22 * s - tw * 2]]]
    for (const q of ten) { g.save(); g.strokeStyle = PAPER; g.lineWidth = pen(1.4); g.beginPath(); sm(q); g.stroke(); g.restore(); ink(q, 0.55, f.variant === 'blue' ? '#2a2e40' : '#7a5a30', { a: 0.9 }) }
    ink([[0.62 * s, 0.38 * s], [0.74 * s, 0.46 * s]], 0.6, '#7a5a30', { straight: true }); ink([[0.58 * s, 0.4 * s], [0.66 * s, 0.5 * s]], 0.6, '#7a5a30', { straight: true })
    reserve(foot, 0.95, 2); wash(foot, c[2], 0.75); ink(foot, 0.7, f.variant === 'blue' ? '#22263a' : '#7a5a30', { closed: true, R, j: 0.3 })
    dot(0.55 * s, 0.3 * s, 0.022 * s, '#141218', 1)
    // siphon tucked beside the head
    const sp1 = blob(-0.33 * s, -0.42 * s, 0.17 * s, 0.15 * s, 8, R, 0.08), sp2 = blob(-0.43 * s, -0.54 * s, 0.075 * s, 0.065 * s, 7, null)
    const sh = blob(-0.03 * s, -0.08 * s, 0.44 * s, 0.42 * s, 12, R, 0.05)
    reserve(sp2, 0.97, 1.5); wash(sp2, c[1], 0.7); ink(sp2, 0.6, SEPIA, { closed: true })
    reserve(sp1, 0.97, 1.5); wash(sp1, c[0], 0.75); wash(blob(-0.3 * s, -0.36 * s, 0.1 * s, 0.07 * s, 6, null), c[1], 0.4, { edge: 0 }); ink(sp1, 0.7, SEPIA, { closed: true, R, j: 0.3 })
    reserve(sh, 0.97, 2); wash(sh, c[0], 0.78)
    wash([[-0.4 * s, 0.1 * s], [-0.1 * s, 0.3 * s], [0.25 * s, 0.25 * s], [0.4 * s, 0], [0.2 * s, 0.14 * s], [-0.1 * s, 0.16 * s]], c[1], 0.5, { edge: 0 })
    reserve(blob(-0.14 * s, -0.27 * s, 0.13 * s, 0.07 * s, 7, null, 0, -0.5), 0.6, 0)
    ink(sh, 0.9, SEPIA, { closed: true, R, j: 0.35 })
    g.save(); g.strokeStyle = SEPIA; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.45); g.beginPath()
    for (let i = 0; i < 4; i++) g.ellipse(0.18 * s - i * 0.11 * s, -0.06 * s, 0.2 * s, 0.4 * s, 0.25, -1.2 - i * 0.05, 1.1)
    g.stroke(); g.restore()
    ink([[0.36 * s, -0.24 * s], [0.44 * s, 0.02 * s], [0.3 * s, 0.24 * s]], 1.1, SEPIA)
    if (para) { g.save(); g.strokeStyle = INDIGO; g.lineCap = 'round'; g.lineWidth = pen(0.8); g.globalAlpha = AM * (0.75); g.beginPath(); for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.22 * s, y = (-0.62 - 0.1 * Math.cos((i - 2) * 0.8)) * s; g.moveTo(x, y); g.lineTo(x + Math.sin(t * 3 + i) * 0.02 * s, y - (0.3 + 0.12 * (i % 2)) * s) } g.stroke(); g.restore() }
    g.restore()
  }
  function ramshorn (f, k) {
    const s = f.s, R = rng(650 + k), v = f.variant
    const col = v === 'red' ? '#b0452c' : v === 'pink' ? '#e6a79c' : '#84592f', bc = v === 'brown' ? '#5a4634' : '#cf4a3a'
    begin(f)
    const tw = Math.sin(t * 1.3 + k) * 0.05 * s
    ink([[0.42 * s, 0.3 * s], [0.75 * s, 0.1 * s + tw]], 0.4, bc, { straight: true }); ink([[0.46 * s, 0.34 * s], [0.85 * s, 0.3 * s - tw]], 0.4, bc, { straight: true })
    const foot = [[-0.35 * s, 0.42 * s], [0, 0.3 * s], [0.5 * s, 0.3 * s], [0.62 * s, 0.42 * s], [0.1 * s, 0.46 * s]]
    reserve(foot, 0.95, 1.2); wash(foot, bc, 0.7); ink(foot, 0.45, SEPIA, { closed: true })
    const sh = blob(0, -0.08 * s, 0.48 * s, 0.46 * s, 10, null)
    reserve(sh, 0.97, 1.5); wash(sh, col, 0.8); reserve(blob(-0.12 * s, -0.25 * s, 0.14 * s, 0.07 * s, 6, null, 0, -0.5), 0.5, 0)
    ink(sh, 0.6, SEPIA, { closed: true, R, j: 0.2 })
    const spi = []
    for (let i = 0; i <= 26; i++) { const a = 0.9 + i * 0.5, r = 0.46 * s * (1 - i / 30); spi.push([Math.cos(a) * r * 0.98 - 0.02 * s * (i / 26), -0.08 * s + Math.sin(a) * r * 0.96]) }
    ink(spi, 0.5, SEPIA, { a: 0.85 })
    g.restore()
  }
  function spike (f, k) {
    const s = f.s, R = rng(680 + k)
    begin(f)
    shadow(0, 0.15 * s, 0.55 * s, 0.035 * s)
    // sand pushed up ahead
    for (let i = 0; i < 16; i++) dot(0.5 * s + R() * 0.2 * s, (0.06 + R() * 0.14) * s, 0.35 + R() * 0.4, '#8a6a3a', 0.55)
    ink([[0.46 * s, 0.2 * s], [0.6 * s, 0.1 * s], [0.72 * s, 0.2 * s]], 0.5, SEPIA, { a: 0.6 })
    const foot = [[0.12 * s, 0.1 * s], [0.4 * s, 0.07 * s], [0.56 * s, 0.13 * s], [0.5 * s, 0.2 * s], [0.14 * s, 0.2 * s]]
    reserve(foot, 0.95, 1.2); wash(foot, '#55505a', 0.8); ink(foot, 0.5, '#1a181c', { closed: true })
    const tw = Math.sin(t * 1.2 + k) * 0.02 * s
    ink([[0.52 * s, 0.11 * s], [0.62 * s, 0.03 * s + tw]], 0.45, '#1a181c', { straight: true }); ink([[0.54 * s, 0.13 * s], [0.66 * s, 0.1 * s - tw]], 0.45, '#1a181c', { straight: true })
    const cone = [[-0.62 * s, -0.02 * s], [-0.62 * s, -0.02 * s], [-0.2 * s, -0.08 * s], [0.28 * s, -0.145 * s], [0.4 * s, -0.06 * s], [0.38 * s, 0.1 * s], [0.26 * s, 0.14 * s], [-0.2 * s, 0.055 * s]]
    reserve(cone, 0.97, 2); wash(cone, '#1e1b1e', 0.9); wash(cone, '#2a1e18', 0.5, { edge: 0 })
    g.save(); g.beginPath(); sm(cone, true); g.clip()
    g.strokeStyle = '#d8ccb0'; g.lineWidth = pen(0.35); g.globalAlpha = AM * (0.6); g.beginPath()
    for (let i = 0; i < 10; i++) { const x = -0.54 * s + i * 0.088 * s; g.moveTo(x + 0.03 * s, -0.2 * s); g.quadraticCurveTo(x + 0.05 * s, 0, x - 0.02 * s, 0.2 * s) }
    g.stroke()
    g.lineWidth = pen(1.1); g.globalAlpha = AM * (0.4); g.beginPath(); g.moveTo(-0.5 * s, -0.035 * s); g.lineTo(0.25 * s, -0.105 * s); g.stroke()
    dot(-0.58 * s, -0.02 * s, 0.05 * s, '#cfc4a8', 0.7)
    g.restore()
    ink(cone, 0.8, '#141214', { closed: true, R, j: 0.25 })
    g.restore()
  }
  function shrimp (f, k) {
    const s = f.s, v = f.variant, R = rng(700 + k), molt = v === 'molt', amano = v === 'amano', blue = v === 'blue-dream', swim = f.pose === 'swimming'
    const col = amano ? '#b4b29c' : blue ? '#2448ac' : '#dc3228', inkc = molt ? '#8c8c94' : amano ? '#5a5444' : blue ? '#141e4c' : '#7a1616'
    const a = molt ? 0 : amano ? 0.45 : 0.82, ia = molt ? 0.55 : 0.9, lw = Math.max(0.35, s * 0.028)
    begin(f, swim ? Math.sin(t * 1.5) * 3 : 0, swim ? Math.cos(t * 2.1) * 2 : 0)
    if (f.pose === 'in-cholla') { g.beginPath(); g.rect(-0.12 * s, -s, 2 * s, 2 * s); g.clip() }
    const pw = Math.sin(t * 6 + k) * 0.03 * s
    // feelers
    const an = [[[0.4 * s, -0.03 * s], [0.8 * s, -0.3 * s + pw], [0.55 * s, -0.75 * s + pw * 2]], [[0.42 * s, 0], [0.95 * s, -0.1 * s - pw], [1.25 * s, 0.18 * s - pw * 2]], [[0.42 * s, -0.01 * s], [0.6 * s, -0.12 * s], [0.72 * s, -0.1 * s]], [[0.42 * s, 0.01 * s], [0.62 * s, 0.0], [0.74 * s, 0.05 * s]]]
    for (const q of an) ink(q, lw * 0.9, inkc, { a: ia * 0.85 })
    // walking legs and swimmerets
    g.save(); g.strokeStyle = inkc; g.lineWidth = pen(lw); g.globalAlpha = AM * (ia * 0.85); g.lineCap = 'round'; g.beginPath()
    for (let i = 0; i < 5; i++) { const x = 0.32 * s - i * 0.075 * s, w = Math.sin(t * (swim ? 9 : 4) + i * 1.3 + k) * 0.035 * s; g.moveTo(x, 0.07 * s); g.lineTo(x + 0.05 * s + w * 0.5, 0.17 * s); g.lineTo(x + 0.01 * s + w, (swim ? 0.22 : 0.29) * s) }
    g.stroke(); g.restore()
    // abdomen: six plates along a curl
    const curl = f.flick ? 0.36 : swim ? 0.1 : molt ? 0.26 : 0.2
    let px = -0.02 * s, py = -0.015 * s, th = 0.05
    const segs = []
    for (let i = 0; i < 6; i++) { th += curl; px -= Math.cos(th) * 0.082 * s; py += Math.sin(th) * 0.082 * s; segs.push([px, py, th]) }
    const tf = fan(px - Math.cos(th) * 0.03 * s, py + Math.sin(th) * 0.03 * s - 0.02 * s, px - Math.cos(th) * 0.03 * s, py + Math.sin(th) * 0.03 * s + 0.02 * s, th - 0.5, th + 0.5, u => s * 0.13, 3, 0)
    if (molt) reserve(tf.roots.concat(tf.tips.slice().reverse()), 0.6, 0, true); else drawFan(tf, col, a, { res: 0.8, inkc, w: lw })
    if (molt) ink(tf.tips, lw, inkc, { a: ia })
    g.save(); g.strokeStyle = inkc; g.lineWidth = pen(lw * 0.8); g.globalAlpha = AM * (ia * 0.7); g.beginPath()
    for (let i = 0; i < 5; i++) { const q = segs[i], w = Math.sin(t * (swim ? 12 : 3) + i) * 0.02 * s; g.moveTo(q[0] + Math.sin(q[2]) * 0.07 * s, q[1] + Math.cos(q[2]) * 0.07 * s); g.lineTo(q[0] + Math.sin(q[2]) * 0.15 * s - 0.03 * s + w, q[1] + Math.cos(q[2]) * 0.15 * s) }
    g.stroke(); g.restore()
    for (let i = 5; i >= 0; i--) {
      const q = segs[i], e = blob(q[0], q[1], 0.07 * s, (0.105 - 0.011 * i) * s, 8, null, 0, -q[2])
      reserve(e, molt ? 0.6 : 0.9, molt ? 0 : 1.2); if (!molt) wash(e, col, a, { edge: 0.5, dx: 0.3, dy: 0.3 }); ink(e, lw, inkc, { closed: true, a: ia })
    }
    if (v === 'cherry-berried') for (let i = 0; i < 8; i++) { const q = segs[1 + (i % 3)]; dot(q[0] + (R() - 0.5) * 0.08 * s + Math.sin(q[2]) * 0.1 * s, q[1] + Math.cos(q[2]) * 0.11 * s + (R() - 0.5) * 0.04 * s, 0.03 * s, '#f0c828', 0.95) }
    const car = [[0.42 * s, -0.03 * s], [0.3 * s, -0.115 * s], [0.1 * s, -0.135 * s], [-0.04 * s, -0.1 * s], [-0.06 * s, 0.03 * s], [0.05 * s, 0.09 * s], [0.3 * s, 0.075 * s], [0.4 * s, 0.03 * s]]
    reserve(car, molt ? 0.6 : 0.92, molt ? 0 : 1.2); if (!molt) wash(car, col, a, { edge: 0.5, dx: 0.3, dy: 0.3 })
    if (v === 'cherry-berried') wash(blob(0.1 * s, -0.07 * s, 0.09 * s, 0.04 * s, 6, null), '#f0c828', 0.8, { edge: 0 })
    if (!molt && !amano) reserve(blob(0.15 * s, -0.08 * s, 0.1 * s, 0.022 * s, 6, null, 0, -0.1), 0.45, 0)
    ink(car, lw * 1.1, inkc, { closed: true, a: ia })
    ink([[0.38 * s, -0.05 * s], [0.56 * s, -0.085 * s]], lw, inkc, { straight: true, a: ia })
    if (amano) { for (let i = 0; i < 6; i++) { const q = segs[i]; dot(q[0], q[1] - 0.01 * s, 0.022 * s, '#8a4a3a', 0.85); dot(q[0], q[1] + 0.045 * s, 0.018 * s, '#8a4a3a', 0.8) } for (let i = 0; i < 4; i++) dot(0.05 * s + i * 0.08 * s, -0.01 * s, 0.02 * s, '#8a4a3a', 0.8); ink(segs.map(q => [q[0], q[1] - 0.085 * s]), 0.5, '#d8c890', { a: 0.9 }) }
    if (!molt) { ink([[0.36 * s, -0.045 * s], [0.42 * s, -0.075 * s]], lw, inkc, { straight: true }); dot(0.425 * s, -0.08 * s, Math.max(0.5, 0.032 * s), '#141218', 1) } else ring(0.425 * s, -0.08 * s, 0.03 * s, inkc, 0.6, 0.3)
    if (f.carry) { const pl = blob(0.52 * s, 0.14 * s, 0.085 * s, 0.07 * s, 7, R, 0.2); reserve(pl, 1, 1); wash(pl, '#7a4a22', 0.9); ink(pl, 0.5, SEPIA, { closed: true }); ink([[0.34 * s, 0.07 * s], [0.44 * s, 0.1 * s], [0.5 * s, 0.09 * s]], lw, inkc) }
    g.restore()
  }
  function scud (f, k) {
    const s = f.s, side = f.pose !== 'curled'
    begin(f, side ? Math.sin(t * 1.2) * 3 : 0, side ? Math.cos(t * 1.6) * 1.5 : 0, Math.sin(t * 4 + k * 1.9) * (side ? 0.3 : 0.12))
    const a1 = side ? -2.5 : -3.7, r = 0.42 * s, arc = [], out = []
    for (let i = 0; i <= 8; i++) { const a = lerp(0.5, a1, i / 8); arc.push([Math.cos(a) * r, Math.sin(a) * r]); out.push([Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3]) }
    g.save(); g.lineCap = 'round'; g.strokeStyle = PAPER; g.lineWidth = pen(0.46 * s); g.beginPath(); sm(arc); g.stroke()
    g.globalCompositeOperation = 'multiply'; g.strokeStyle = '#a3a188'; g.globalAlpha = AM * (0.85); g.lineWidth = pen(0.3 * s); g.beginPath(); sm(arc); g.stroke(); g.restore()
    ink(out, 0.4, '#4a463a', { a: 0.9 })
    g.save(); g.strokeStyle = '#4a463a'; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.8); g.beginPath()
    for (let i = 1; i < 8; i++) { g.moveTo(out[i][0], out[i][1]); g.lineTo(arc[i][0] * 0.75, arc[i][1] * 0.75) }
    for (let i = 2; i < 7; i++) { g.moveTo(arc[i][0] * 0.7, arc[i][1] * 0.7); g.lineTo(arc[i][0] * 0.25 + 0.5, arc[i][1] * 0.25 + 0.8) }
    g.moveTo(arc[0][0], arc[0][1]); g.lineTo(arc[0][0] + 0.45 * s, arc[0][1] + 0.1 * s); g.moveTo(arc[0][0], arc[0][1]); g.lineTo(arc[0][0] + 0.3 * s, arc[0][1] + 0.3 * s)
    g.stroke(); g.restore()
    dot(arc[0][0] * 1.05, arc[0][1] * 0.8, 0.35, '#141218', 1)
    g.restore()
  }

  // ---------- caches: paper, washes, hardscape, glass film, soil section, grain ----------
  function cr (p, per) {
    const o = [], f = (a, b, c, d, u) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u)
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)]
      for (let j = 0; j < per; j++) { const u = j / per; o.push([f(p0[0], p1[0], p2[0], p3[0], u), f(p0[1], p1[1], p2[1], p3[1], u), i + u]) }
    }
    const l = p[p.length - 1]; o.push([l[0], l[1], p.length - 1]); return o
  }
  function limb (sp, w, seed) {
    const R = rng(seed), d = cr(sp, 6)
    const wa = q => { const i = Math.min(w.length - 2, Math.floor(q)); return lerp(w[i], w[i + 1], q - i) / 2 }
    const rb = ribbon(d, i => wa(d[i][2]) * (1 + 0.1 * Math.sin(i * 1.3 + seed)) + 0.4)
    reserve(rb.out, 0.97, 0)
    wash(rb.out, '#b5824f', 0.78)
    wash(rb.L.concat(d.slice().reverse()), '#5e3a20', 0.45, { edge: 0 })
    for (let i = 0; i < 9; i++) { const k = Math.floor(R() * (d.length - 2)) + 1; wash(blob(d[k][0], d[k][1], 5 + R() * 9, 2 + R() * 3, 7, R, 0.5, Math.atan2(d[k + 1][1] - d[k][1], d[k + 1][0] - d[k][0])), R() < 0.5 ? '#6a4426' : '#d0a070', 0.3, { edge: 0 }) }
    for (const q of [0.14, 0.34, 0.58, 0.8]) ink(d.map((p, i) => [lerp(rb.Rr[i][0], rb.L[i][0], q + 0.06 * Math.sin(i * 0.9 + q * 20)), lerp(rb.Rr[i][1], rb.L[i][1], q + 0.06 * Math.sin(i * 0.9 + q * 20))]), 0.5, '#4a2e1a', { R, a: 0.45, j: 0.6 })
    for (let i = 0; i < 3; i++) { const k = Math.floor((0.2 + 0.25 * i + R() * 0.1) * d.length), wk = wa(d[k][2]); if (wk > 5) { const e = blob(d[k][0], d[k][1], wk * 0.45, wk * 0.3, 8, R, 0.2, R() * 3); wash(e, '#4a2c18', 0.5); ink(e, 0.5, SEPIA, { closed: true, a: 0.7 }) } }
    ink(rb.L, 1.2, SEPIA, { R, j: 0.8 }); ink(rb.Rr, 1.0, SEPIA, { R, j: 0.8 })
    ink([rb.L[d.length - 1], rb.Rr[d.length - 1]], 0.9, SEPIA, { straight: true })
    ink([rb.L[0], rb.Rr[0]], 0.9, SEPIA, { straight: true })
  }
  function stone (h, seed) {
    const R = rng(seed), p = blob(h.x, h.y, h.rx, h.ry, 13, R, 0.22), fl = h.y + h.ry * 0.6
    for (const q of p) if (q[1] > fl) q[1] = fl + (q[1] - fl) * 0.25
    shadow(h.x + h.rx * 0.1, fl + 2, h.rx * 1.1, h.ry * 0.16)
    reserve(p, 0.98, 0)
    wash(p, '#bcb3a4', 0.82)
    g.save(); g.beginPath(); sm(p, true); g.clip()
    g.filter = 'blur(' + (2.5 * SC) + 'px)'
    wash(blob(h.x + h.rx * 0.25, h.y + h.ry * 0.4, h.rx * 0.9, h.ry * 0.62, 9, R, 0.35), '#66647a', 0.5, { edge: 0 })
    wash(blob(h.x - h.rx * 0.3, h.y + h.ry * 0.1, h.rx * 0.4, h.ry * 0.3, 8, R, 0.5), '#c89a66', 0.4, { edge: 0 })
    reserve(blob(h.x - h.rx * 0.3, h.y - h.ry * 0.55, h.rx * 0.4, h.ry * 0.18, 8, R, 0.4, -0.2), 0.6, 0)
    g.filter = 'none'
    g.strokeStyle = SEPIA; g.lineWidth = pen(0.35); g.globalAlpha = AM * (0.45); g.beginPath()
    for (let i = 0; i < h.rx * 0.9; i += 2.6) { const x = h.x + h.rx * 0.15 + i, y = h.y + h.ry * 0.75 - i * 0.2; g.moveTo(x, y); g.lineTo(x + h.ry * 0.3, y - h.ry * (0.35 + 0.25 * R())) }
    g.stroke()
    for (let i = 0; i < 40; i++) dot(h.x + (R() - 0.5) * h.rx * 1.6, h.y - h.ry * (0.5 + R() * 0.5), 0.5 + R() * 0.9, '#6f9a45', 0.4)
    g.restore()
    ink([[h.x - h.rx * 0.5, h.y - h.ry * 0.6], [h.x - h.rx * 0.2, h.y - h.ry * 0.1], [h.x - h.rx * 0.35, h.y + h.ry * 0.4]], 0.5, SEPIA, { R, a: 0.6 })
    ink([[h.x + h.rx * 0.1, h.y - h.ry * 0.8], [h.x + h.rx * 0.3, h.y - h.ry * 0.3], [h.x + h.rx * 0.7, h.y - h.ry * 0.1]], 0.5, SEPIA, { R, a: 0.5 })
    ink(p, 1.2, SEPIA, { closed: true, R, j: 0.8 })
  }
  function cholla (h) {
    const R = rng(31), L = h.len, r = h.r
    g.save(); g.translate(h.x, h.y); g.rotate(h.rot)
    shadow(0, r + 1, L * 0.55, 3)
    const b = [[-L / 2, -r], [0, -r - 0.6], [L / 2, -r], [L / 2 + 3, 0], [L / 2, r], [0, r + 0.6], [-L / 2, r], [-L / 2 - 3, 0]]
    reserve(b, 0.98, 0); wash(b, '#cfaa74', 0.82); wash([[-L / 2, 2], [L / 2, 2], [L / 2, r], [-L / 2, r]], '#8a5e34', 0.4, { edge: 0 })
    for (let row = -1; row <= 1; row++) for (let c = 0; c < 6; c++) {
      const x = -L / 2 + 8 + c * 11 + (row ? 5.5 : 0), y = row * r * 0.56
      if (x > L / 2 - 8) continue
      const e = blob(x, y, 3.7, 2 - Math.abs(row) * 0.5, 8, R, 0.25)
      wash(e, '#2e1c10', 0.85, { dx: 0.2, dy: 0.2 }); ink(e, 0.5, SEPIA, { closed: true, a: 0.8 })
    }
    const end = blob(L / 2 + 0.5, 0, 3.6, r * 0.82, 10, null)
    wash(end, '#2e1c10', 0.85, { dx: 0, dy: 0 }); ink(end, 0.7, SEPIA, { closed: true })
    ink(b, 1.0, SEPIA, { closed: true, R, j: 0.6 })
    g.restore()
  }
  function litter (h, seed) {
    const R = rng(seed), L = h.len
    g.save(); g.translate(h.x, h.y); g.rotate(h.rot)
    shadow(0, 3, L * 0.5, 2.5)
    const B = blade(u => [(u - 0.5) * L, Math.sin(u * 3.4) * 2.2], 0, 1, L * 0.2, 0.38, 12, 0.08)
    reserve(B.out, 0.98, 0); wash(B.out, '#ab7640', 0.8)
    wash(B.mid.concat(B.L.slice().reverse()), '#6a3e1e', 0.4, { edge: 0 })
    for (let i = 0; i < 5; i++) wash(blob((R() - 0.5) * L * 0.7, (R() - 0.5) * 6, 2 + R() * 3, 1 + R() * 2, 6, R, 0.5), '#4a2a14', 0.35, { edge: 0 })
    ink([[-L / 2 - 5, 1], [-L / 2, 0]], 0.9, SEPIA, { straight: true })
    ink(B.mid, 0.6, SEPIA, { a: 0.8 })
    g.strokeStyle = SEPIA; g.lineWidth = pen(0.3); g.globalAlpha = AM * (0.55); g.beginPath()
    for (let i = 2; i < 11; i++) { g.moveTo(B.mid[i][0], B.mid[i][1]); g.lineTo(B.L[i + 1][0], B.L[i + 1][1]); g.moveTo(B.mid[i][0], B.mid[i][1]); g.lineTo(B.Rr[i + 1][0], B.Rr[i + 1][1]) }
    g.stroke(); g.globalAlpha = AM
    ink(B.out, 0.8, SEPIA, { closed: true, R, j: 0.7 })
    g.restore()
  }
  // An alder cone on the sand.
  function cone (h, seed) {
    const R = rng(seed), b = blob(h.x, h.y, 4.4, 3.3, 9, R, 0.25)
    shadow(h.x, h.y + 3, 5, 1.6)
    reserve(b, 0.98, 0); wash(b, '#5a3a22', 0.85); wash(blob(h.x + 1, h.y + 1, 2.6, 1.8, 7, R, 0.3), '#2e1c10', 0.5, { edge: 0 })
    g.strokeStyle = SEPIA; g.lineWidth = pen(0.4); g.globalAlpha = AM * 0.7; g.beginPath()
    for (let i = -2; i <= 2; i++) { g.moveTo(h.x + i * 1.6 - 1.2, h.y - 2); g.quadraticCurveTo(h.x + i * 1.6 + 0.6, h.y, h.x + i * 1.6 - 1.2, h.y + 2) }
    g.stroke(); g.globalAlpha = AM
    ink(b, 0.7, SEPIA, { closed: true, R })
    ink([[h.x - 4, h.y - 1], [h.x - 7.5, h.y - 2.5]], 0.8, SEPIA, { straight: true })
  }
  // The lotus's night flower, on its stalk above the water at (x, y).
  function flower (x, y) {
    ink([[x, y + 2], [x + 1.5, y - 8], [x, y - 15]], 1.4, '#7a8a4a', { a: 0.9 })
    const cx = x, cy = y - 16
    for (const i of [-3, 3, -2, 2, -1, 1, 0]) {
      const a = -Math.PI / 2 + i * 0.37, l = 18 - Math.abs(i) * 1.6, w = 4.4, c = Math.cos(a), s = Math.sin(a)
      const m = [cx + c * l * 0.5, cy + s * l * 0.5], tip = [cx + c * l, cy + s * l]
      const pt = [[cx, cy], [m[0] - s * w, m[1] + c * w], tip, [m[0] + s * w, m[1] - c * w]]
      reserve(pt, 0.97, 0); wash(pt, '#fdf6f0', 0.9); wash([m, [m[0] - s * w * 0.6, m[1] + c * w * 0.6], tip, [m[0] + s * w * 0.6, m[1] - c * w * 0.6]], '#f0aebc', 0.4, { edge: 0 })
      ink(pt, 0.5, '#8a5a5a', { closed: true, a: 0.8 })
    }
    dot(cx, cy - 2.5, 2.3, '#e8c040', 0.95)
  }
  // The houseplant's vine along the rim from x1 leftward, n leaves on it.
  function vine (x1, len, n, seed) {
    const R = rng(seed), y0 = WL - 23, yv = d => y0 + Math.sin(d * 0.045) * 3.5 + d / len * 5, pts = []
    for (let d = 0; d <= len; d += 14) pts.push([x1 - d, yv(d)])
    if (pts.length > 1) ink(pts, 1.8, '#6a7a3a', { a: 0.9 })
    const heart = [[0, 0], [4, -7], [12, -8.5], [19, -4.5], [23.5, 0], [19, 5], [12, 8.5], [4, 7]]
    for (let k = 0; k < n; k++) {
      const d = (k + 0.7) / n * len, a = (k % 2 ? 2.0 : -2.5) + (R() - 0.5) * 0.5, s = (0.7 + 0.35 * R()) * (1 - 0.3 * d / len), c = Math.cos(a), sn = Math.sin(a)
      const tr = q => q.map(v => [x1 - d + (v[0] * c - v[1] * sn) * s, yv(d) + (v[0] * sn + v[1] * c) * s])
      const lf = tr(heart)
      reserve(lf, 0.92, 0); wash(lf, '#6aa64a', 0.75); wash(tr([[5, -4], [12, -6], [17, -2], [12, 1], [5, 0]]), '#d8d67a', 0.5, { edge: 0 })
      ink(lf, 0.7, '#35502a', { closed: true, R }); ink(tr([[1, 0], [12, 0.5], [22, 0]]), 0.5, '#35502a', { a: 0.7 })
    }
  }
  function moss (p, seed) {
    const R = rng(seed), r = p.r
    const mb = blob(p.x, p.y, r * 1.05, r * 0.72, 14, R, 0.45); reserve(mb, 0.7, 0); wash(mb, '#86b04a', 0.7)
    wash(blob(p.x + r * 0.1, p.y + r * 0.15, r * 0.8, r * 0.5, 12, R, 0.5), '#4f7e36', 0.45)
    wash(blob(p.x - r * 0.3, p.y - r * 0.2, r * 0.4, r * 0.25, 9, R, 0.5), '#b4cc5e', 0.4, { edge: 0 })
    g.save(); g.strokeStyle = '#3c6628'; g.lineWidth = pen(0.4); g.globalAlpha = AM * (0.6); g.lineCap = 'round'; g.beginPath()
    for (let i = 0; i < r * 9; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * r, x = p.x + Math.cos(a) * d * 1.05, y = p.y + Math.sin(a) * d * 0.75, b = R() * TAU, l = 2.5 + R() * 4
      g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * l, y + Math.sin(b) * l, x + Math.cos(b + 0.9) * l * 1.6, y + Math.sin(b + 0.9) * l * 1.6)
    }
    for (let i = 0; i < 9; i++) { const x = p.x + (R() - 0.5) * r * 1.6, y = p.y + r * 0.5; g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 6, y + 6, x + (R() - 0.5) * 8, y + 8 + R() * 10) }
    g.stroke(); g.restore()
  }
  function marimo (p) {
    const R = rng(41), b = blob(p.x, p.y, p.r, p.r * 0.96, 12, R, 0.06)
    shadow(p.x, p.y + p.r, p.r, 2.5)
    reserve(b, 0.98, 0); wash(b, '#5a9442', 0.85)
    wash(blob(p.x + 3, p.y + 4, p.r * 0.75, p.r * 0.6, 9, R, 0.2), '#2c5e2e', 0.4, { edge: 0 })
    reserve(blob(p.x - 5, p.y - 6, 4.5, 2.5, 7, null, 0, -0.6), 0.45, 0)
    g.save(); g.strokeStyle = '#2c4e24'; g.lineWidth = pen(0.35); g.globalAlpha = AM * (0.65); g.beginPath()
    for (let i = 0; i < 150; i++) { const a = R() * TAU, d = (i < 70 ? 1 : Math.sqrt(R())) * p.r, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.96, l = 1.2 + R() * 2; g.moveTo(x, y); g.lineTo(x + Math.cos(a + (R() - 0.5)) * l, y + Math.sin(a + (R() - 0.5)) * l) }
    g.stroke(); g.restore()
  }
  function sponge (h) {
    const R = rng(51), x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, y0 = h.y - h.h / 2, y1 = h.y + h.h / 2, gy = GY(h.x) + 6
    const base = [[x0 - 2, y1 - 1], [x1 + 2, y1 - 1], [x1 + 6, gy], [x0 - 6, gy]]
    shadow(h.x, gy, h.w * 0.8, 3)
    reserve(base, 0.98, 0, true); wash(base, '#3c404c', 0.85, { straight: true }); ink(base, 0.8, '#161822', { closed: true, straight: true, R })
    // lift tube and air line
    const ty = WL + 5
    g.save(); g.globalAlpha = AM * (0.45); g.fillStyle = PAPER; g.fillRect(h.x - 4.5, ty, 9, y0 - ty); g.restore()
    wash([[h.x - 4.5, ty], [h.x - 1, ty], [h.x - 1, y0], [h.x - 4.5, y0]], '#9fc0c0', 0.3, { straight: true, edge: 0 })
    ink([[h.x - 4.5, ty], [h.x - 4.8, lerp(ty, y0, 0.5)], [h.x - 4.5, y0]], 1.0, INDIGO, { a: 0.7 }); ink([[h.x + 4.5, ty], [h.x + 4.8, lerp(ty, y0, 0.5)], [h.x + 4.5, y0]], 1.0, INDIGO, { a: 0.7 })
    ink(blob(h.x, ty, 4.5, 1.4, 8, null), 0.6, INDIGO, { closed: true, a: 0.75 })
    ink([[h.x + 9, 0], [h.x + 8, 60], [h.x + 9.5, 200], [h.x + 8, 330], [h.x + 7, y0 - 6], [h.x + 3, y0 - 2]], 0.7, '#3a4a5a', { R, a: 0.7 })
    const cap = [[h.x - 8, y0 - 5], [h.x + 8, y0 - 5], [h.x + 9, y0 + 1], [h.x - 9, y0 + 1]]
    reserve(cap, 0.98, 0, true); wash(cap, '#3c404c', 0.85, { straight: true }); ink(cap, 0.7, '#161822', { closed: true, straight: true })
    const sp = [[x0, y0 + 4], [x0 + 4, y0], [h.x, y0 - 0.5], [x1 - 4, y0], [x1, y0 + 4], [x1 + 0.6, h.y], [x1, y1 - 4], [x1 - 4, y1], [h.x, y1 + 0.5], [x0 + 4, y1], [x0, y1 - 4], [x0 - 0.6, h.y]]
    reserve(sp, 0.98, 0); wash(sp, '#2e3240', 0.86)
    wash([[h.x + 2, y0], [x1, y0], [x1, y1], [h.x + 2, y1]], '#12141e', 0.45, { edge: 0 })
    reserve([[x0 + 4, y0 + 6], [x0 + 9, y0 + 6], [x0 + 9, y1 - 6], [x0 + 4, y1 - 6]], 0.22, 0)
    for (let y = y0 + 7; y < y1 - 3; y += 7) ink([[x0 + 0.5, y], [h.x, y + 1.2], [x1 - 0.5, y]], 0.7, '#0e1018', { R, a: 0.75 })
    for (let i = 0; i < 170; i++) dot(x0 + 2 + R() * (h.w - 4), y0 + 2 + R() * (h.h - 4), 0.3 + R() * 0.5, i % 4 ? '#0e1018' : '#c8c0a8', i % 4 ? 0.6 : 0.4)
    for (let i = 0; i < 30; i++) dot(x0 + R() * h.w, y0 + R() * 14, 0.5 + R() * 0.8, '#6a4a2a', 0.5)
    ink(sp, 1.1, '#161822', { closed: true, R, j: 0.6 })
  }
  function thermometer (h) {
    const R = rng(61), x = h.x, y = h.y, yb = h.y + h.h
    const cup = blob(x + 1, y - 2, 6.5, 3.6, 9, null)
    wash(cup, '#3c404c', 0.8); ink(cup, 0.7, '#161822', { closed: true })
    const tube = [[x - 3, y + 3], [x, y], [x + 3, y + 3], [x + 3.2, yb - 4], [x, yb], [x - 3.2, yb - 4]]
    reserve(tube, 0.9, 0); wash(tube, '#cfe2de', 0.45)
    g.save(); g.strokeStyle = '#cc2a2a'; g.lineCap = 'round'; g.lineWidth = pen(1.3); g.globalAlpha = AM * (0.9); g.beginPath(); g.moveTo(x - 0.6, yb - 6); g.lineTo(x - 0.6, y + h.h * 0.42); g.stroke(); g.restore()
    dot(x - 0.3, yb - 5, 2, '#cc2a2a', 0.9)
    g.save(); g.strokeStyle = INDIGO; g.lineWidth = pen(0.35); g.globalAlpha = AM * (0.8); g.beginPath()
    for (let i = 0; i < 12; i++) { const ty = y + 9 + i * 4.2; g.moveTo(x + 0.6, ty); g.lineTo(x + (i % 4 === 0 ? 2.9 : 2), ty) }
    g.stroke(); g.restore()
    ink(tube, 0.8, INDIGO, { closed: true, R, j: 0.3 })
  }
  function eggs (h) {
    const R = rng(71), b = blob(h.x, h.y, 10, 6.5, 14, R, 0.25, 0.25)
    reserve(b, 0.98, 0); wash(b, '#f7c0c4', 0.9); wash(blob(h.x + 2, h.y + 2, 7, 4, 9, R, 0.3, 0.25), '#e08a98', 0.35, { edge: 0 })
    g.save(); g.beginPath(); sm(b, true); g.clip()
    for (let i = 0; i < 60; i++) { const x = h.x + (R() - 0.5) * 20, y = h.y + (R() - 0.5) * 14; ring(x, y, 1.0, '#b4526a', 0.45, 0.3); dot(x - 0.3, y - 0.3, 0.3, '#fff', 0.8) }
    g.restore()
    ink(b, 0.7, '#8a3a4c', { closed: true, R, j: 0.4 })
  }
  function bubbles (d) {
    const span = d.y0 - d.y1 - 6
    for (let i = 0; i < 11; i++) {
      const y = d.y0 - ((t * 62 + i * 33.7) % span), x = d.x + Math.sin(y * 0.21 + i * 2) * 2.1, r = 1.2 + (i % 4) * 0.45
      dot(x, y, r, '#ffffff', 0.85); ring(x, y, r, INDIGO, 0.7, 0.4); dot(x - r * 0.3, y - r * 0.3, r * 0.25, INDIGO, 0.3)
    }
  }
  function ripples (d) {
    const wy = SY
    g.save(); g.strokeStyle = '#3c6a7c'; g.lineWidth = pen(0.6); g.lineCap = 'round'
    for (let i = 0; i < 3; i++) {
      const ph = ((t * 0.55 + i / 3) % 1), rx = 6 + ph * 30
      g.globalAlpha = AM * (0.7 * (1 - ph)); g.beginPath(); g.ellipse(d.x, wy, rx, 1.2 + ph * 2.2, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke()
      g.beginPath(); g.ellipse(d.x, wy + 1, rx * 0.9, 1 + ph * 1.6, 0, 0.1, Math.PI - 0.1); g.stroke()
    }
    g.globalAlpha = AM
    for (let i = 0; i < 4; i++) { const ph = ((t * 0.9 + i * 0.27) % 1), x = d.x + (i - 1.5) * 5, y = wy - 2 - Math.sin(ph * Math.PI) * 7; ring(x, y, 1 + (i % 2) * 0.5, INDIGO, 0.6 * (1 - ph * 0.6), 0.4) }
    g.restore()
  }

  // ---------- the caches: the page, the setting's sprites ----------
  function offscreen (pw, ph) {
    const c = document.createElement('canvas')
    c.width = Math.max(1, pw)
    c.height = Math.max(1, ph)
    return [c, c.getContext('2d', { willReadFrequently: true })]
  }
  function pageCanvas () {
    const k = offscreen(Math.round(LW * SC), Math.round(LH * SC))
    k[1].scale(SC, SC)
    return k
  }
  // A sprite: what fn draws within a box of the page, on a transparent
  // canvas at the pane's scale, its corner on a whole pixel.
  function sprite (x0, y0, x1, y1, fn) {
    const sc = SC
    x0 = Math.floor(x0 * sc) / sc
    y0 = Math.floor(y0 * sc) / sc
    const pw = Math.max(1, Math.ceil((x1 - x0) * sc))
    const ph = Math.max(1, Math.ceil((y1 - y0) * sc))
    const k = offscreen(pw, ph)
    const keep = g
    g = k[1]
    g.setTransform(sc, 0, 0, sc, -Math.round(x0 * sc), -Math.round(y0 * sc))
    fn()
    g = keep
    return { c: k[0], x: x0, y: y0, w: pw / sc, h: ph / sc, pw, ph }
  }
  const setOf = yd => (yd > CUTS[0] ? 0 : yd > CUTS[1] ? 1 : yd > CUTS[2] ? 2 : 3)

  // The page for a pane of cw by ch: the paper with the washes laid on,
  // a dry strip of it for a water change, the bed in section, the grain.
  function build (cw, ch) {
    const sc = Math.min(cw / LW, ch / LH)
    SC = sc; PEN = 0.5 / sc; AM = 1; t = 0; SY = WL; GY = GB
    const ox = Math.round((cw - LW * sc) / 2), oy = Math.round((ch - LH * sc) / 2)
    const C = { cw, ch, sc, ox, oy }
    const keep = g, R = rng(7), yb = FLOOR + 3
    const blur = r => 'blur(' + (r * sc) + 'px)'
    // the wash's ragged edge
    const mp = []
    for (let x = 20; x <= 940; x += 46) mp.push([X0 + x, WL - 10])
    const nTop = mp.length
    for (let y = WL + 26; y <= yb - 28; y += 36) mp.push([X0 + 950 - R() * 13, y])
    for (let x = 930; x >= 30; x -= 36) mp.push([X0 + x, yb - 1 - R() * 5])
    for (let y = yb - 34; y >= WL + 26; y -= 36) mp.push([X0 + 10 + R() * 13, y])
    const mk = pageCanvas(), mask = mk[0]
    g = mk[1]
    g.filter = blur(2.2); g.fillStyle = '#000'; g.beginPath(); sm(mp, true); g.fill(); g.filter = 'none'
    g.globalCompositeOperation = 'destination-out'
    let gr = g.createLinearGradient(X0, 0, X0 + 100, 0); gr.addColorStop(0, 'rgba(0,0,0,0.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, X0 + 100, LH)
    gr = g.createLinearGradient(LW - X0, 0, LW - X0 - 100, 0); gr.addColorStop(0, 'rgba(0,0,0,0.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(LW - X0 - 100, 0, X0 + 100, LH)
    const applyMask = () => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.drawImage(mask, 0, 0); g.restore() }
    // the water's shape in one colour, for the stain and the haze
    const tintOf = col => { const k = pageCanvas(); g = k[1]; g.beginPath(); g.moveTo(0, WL); g.lineTo(LW, WL); for (let x = LW; x >= 0; x -= 8) g.lineTo(x, GB(x) + 1); g.closePath(); g.fillStyle = col; g.fill(); applyMask(); return k[0] }
    C.amber = tintOf('#c4964a')
    C.haze = tintOf('#ece8d6')

    // --- the washes: water and the top of the sand ---
    const lk = pageCanvas(), Lc = lk[0]
    g = lk[1]
    g.save(); g.beginPath(); g.moveTo(0, WL); g.lineTo(LW, WL); for (let x = LW; x >= 0; x -= 8) g.lineTo(x, GB(x) + 1); g.closePath(); g.clip()
    gr = g.createLinearGradient(0, WL, 0, Z0 + 20); gr.addColorStop(0, '#e2f0e6'); gr.addColorStop(0.4, '#c2dfd6'); gr.addColorStop(1, '#86bab6'); g.fillStyle = gr; g.fillRect(0, 0, LW, LH)
    for (let i = 0; i < 50; i++) {
      const x = R() * LW, y = WL + R() * (Z0 - WL), r = 40 + R() * 110, dark = R() < 0.55
      const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, dark ? 'rgba(70,140,146,0.2)' : 'rgba(0,0,0,0.2)'); rg.addColorStop(1, dark ? 'rgba(70,140,146,0)' : 'rgba(0,0,0,0)')
      g.globalCompositeOperation = dark ? 'source-over' : 'destination-out'; g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    g.globalCompositeOperation = 'source-over'
    // far plants, wet in wet
    g.filter = blur(2.5); g.lineCap = 'round'
    for (let i = 0; i < 64; i++) {
      const x = R() * LW, y0 = GB(x), hh = 80 + R() * 270, lean = (R() - 0.5) * 50
      g.strokeStyle = R() < 0.6 ? 'rgba(86,150,110,0.28)' : 'rgba(60,124,130,0.25)'; g.lineWidth = 4 + R() * 10
      g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + lean * 0.2, y0 - hh * 0.6, x + lean, y0 - hh); g.stroke()
    }
    // a middle distance of leafy stems, still soft
    g.filter = blur(1.1)
    for (let i = 0; i < 22; i++) {
      const x = X0 + 230 + R() * 560, y0 = GB(x), hh = 105 + R() * 170, lean = (R() - 0.5) * 36, col = R() < 0.5 ? 'rgba(70,138,104,0.3)' : 'rgba(96,150,96,0.26)'
      g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + lean * 0.2, y0 - hh * 0.6, x + lean, y0 - hh); g.stroke()
      g.lineWidth = 3; g.beginPath()
      for (let d = 14; d < hh; d += 9) { const u = d / hh, px = x + lean * u * u, py = y0 - d, sg = (d / 9) % 2 < 1 ? 1 : -1, l = 9 * (1 - u * 0.5); g.moveTo(px, py); g.lineTo(px + sg * l, py - l * 0.5) }
      g.stroke()
    }
    g.filter = blur(2.5)
    // deeper pigment settling above the sand
    g.strokeStyle = 'rgba(52,112,122,0.3)'; g.lineWidth = 34; g.beginPath(); for (let x = -10; x <= LW + 10; x += 10) g.lineTo(x, GB(x) - 12); g.stroke()
    // light shafts: pigment lifted with a damp brush
    g.globalCompositeOperation = 'destination-out'; g.filter = blur(5)
    for (let i = 0; i < 5; i++) {
      const a = -0.62 + i * 0.3 + (R() - 0.5) * 0.08, w0 = 7 + R() * 6, y1 = Z0 + 24
      const xa = LIGHT.x + Math.tan(a) * (WL - LIGHT.y), xb = LIGHT.x + Math.tan(a) * (y1 - LIGHT.y)
      g.fillStyle = 'rgba(0,0,0,' + (0.4 + R() * 0.12) + ')'
      g.beginPath(); g.moveTo(xa - w0, WL); g.lineTo(xa + w0, WL); g.lineTo(xb + w0 * 4.5, y1); g.lineTo(xb - w0 * 4.5, y1); g.closePath(); g.fill()
    }
    // blooms: back-runs where a wet brush touched a drying wash
    g.filter = blur(1.2)
    for (let i = 0; i < 5; i++) {
      const x = X0 + 60 + R() * 840, y = 70 + R() * 290, b = blob(x, y, 24 + R() * 40, 16 + R() * 26, 18, R, 0.6)
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); sm(b, true); g.fill()
      g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(56,120,128,0.12)'; g.lineWidth = 1.8; g.setLineDash([30, 14, 60, 20]); g.beginPath(); sm(b, true); g.stroke(); g.setLineDash([])
    }
    g.filter = 'none'
    g.restore()
    // sand, seen from a little above: a band from the back glass to the front
    g.save(); g.beginPath(); g.moveTo(0, GB(0)); for (let x = 0; x <= LW; x += 6) g.lineTo(x, GB(x)); for (let x = LW; x >= 0; x -= 6) g.lineTo(x, GB(x) + BAND + 1); g.closePath(); g.clip()
    g.fillStyle = '#e7d7ac'; g.fillRect(0, 0, LW, LH)
    g.filter = blur(5); g.lineWidth = 18
    g.strokeStyle = 'rgba(204,180,126,0.6)'; g.beginPath(); for (let x = -10; x <= LW + 10; x += 10) g.lineTo(x, GB(x) + 6); g.stroke()
    g.strokeStyle = 'rgba(247,238,210,0.75)'; g.beginPath(); for (let x = -10; x <= LW + 10; x += 10) g.lineTo(x, GB(x) + BAND - 6); g.stroke()
    g.filter = 'none'
    for (let i = 0; i < 26; i++) { const x = R() * LW, y = GB(x) + R() * BAND, r = 30 + R() * 60; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(170,130,80,0.2)'); rg.addColorStop(1, 'rgba(170,130,80,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r) }
    g.fillStyle = 'rgba(120,96,70,0.28)'; g.filter = blur(3); g.beginPath(); for (let x = 0; x <= LW; x += 6) g.lineTo(x, GB(x) + 2); for (let x = LW; x >= 0; x -= 6) g.lineTo(x, GB(x) - 8); g.fill(); g.filter = 'none'
    for (let i = 0; i < 2600; i++) { const x = R() * LW, y = GB(x) + BAND * Math.pow(R(), 1.2); dot(x, y, 0.25 + R() * 0.5, i % 5 ? '#7a5a34' : '#3a2c20', 0.2 + R() * 0.35) }
    for (let i = 0; i < 70; i++) { const x = R() * LW, y = GB(x) + 4 + (BAND - 8) * R(), b = blob(x, y, 1.2 + R() * 2, 0.8 + R() * 1.2, 7, R, 0.3); g.globalAlpha = 0.6; g.fillStyle = i % 3 ? '#cdb992' : '#b49a82'; g.beginPath(); sm(b, true); g.fill(); g.globalAlpha = 1; ink(b, 0.35, SEPIA, { closed: true, a: 0.5 }) }
    // mulm in the hollow where the cories sift
    const mx0 = X(36), mx1 = X(54), my = x => floorAt(x, 7)
    for (let i = 0; i < 9; i++) { const x = lerp(mx0, mx1, R()), y = my(x) + (R() - 0.5) * 18, r = 10 + R() * 18; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(96,66,36,0.28)'); rg.addColorStop(1, 'rgba(96,66,36,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r) }
    for (let i = 0; i < 260; i++) { const x = lerp(mx0, mx1, R()); dot(x, my(x) + (R() + R() - 1) * 13, 0.4 + R() * 1.1, i % 3 ? '#6a4626' : '#3a2616', 0.3 + R() * 0.3) }
    g.strokeStyle = '#5a3a20'; g.lineWidth = pen(0.4); g.globalAlpha = 0.5; g.beginPath(); for (let i = 0; i < 40; i++) { const x = lerp(mx0, mx1, R()), y = my(x) + (R() - 0.5) * 20; g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 6, y + (R() - 0.5) * 3) } g.stroke(); g.globalAlpha = 1
    g.restore()
    applyMask()

    // --- the paper, the lamp's glow, the tank in ink, the washes laid on ---
    const bk = offscreen(cw, ch)
    g = bk[1]
    g.fillStyle = PAPER; g.fillRect(0, 0, cw, ch)
    g.setTransform(sc, 0, 0, sc, ox, oy)
    const lx = -ox / sc, ly = -oy / sc, lwid = cw / sc, lhei = ch / sc
    for (let i = 0; i < 30; i++) { const x = lx + R() * lwid, y = ly + R() * lhei, r = 80 + R() * 200; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, i % 2 ? 'rgba(214,190,150,0.10)' : 'rgba(255,252,240,0.25)'); rg.addColorStop(1, i % 2 ? 'rgba(214,190,150,0)' : 'rgba(255,252,240,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r) }
    g.globalCompositeOperation = 'multiply'
    const rg = g.createRadialGradient(LIGHT.x, LIGHT.y + 10, 10, LIGHT.x, LIGHT.y + 10, 360); rg.addColorStop(0, 'rgba(250,210,120,0.6)'); rg.addColorStop(0.3, 'rgba(250,222,156,0.22)'); rg.addColorStop(1, 'rgba(250,222,156,0)'); g.fillStyle = rg; g.fillRect(lx, ly, lwid, 330 - ly)
    g.globalCompositeOperation = 'source-over'
    // the tank: rim, glass edges, floor
    const Rk = rng(8), xl = X0 - 4, xr = LW - X0 + 4
    ink([[xl - 8, 6], [LW / 2, 5.4], [xr + 8, 6]], 1.2, SEPIA, { R: Rk, long: 6 }); ink([[xl - 7, 12], [LW / 2, 12.6], [xr + 7, 12]], 0.9, SEPIA, { R: Rk, a: 0.8, long: 6 })
    ink([[xl, 3], [xl - 0.6, LH / 2], [xl, yb + 2]], 1.2, SEPIA, { R: Rk, long: 6 }); ink([[xr, 3], [xr + 0.6, LH / 2], [xr, yb + 2]], 1.2, SEPIA, { R: Rk, long: 6 })
    ink([[X0, 12], [X0 + 0.4, LH / 2], [X0, yb]], 0.6, SEPIA, { R: Rk, a: 0.45, long: 6 }); ink([[LW - X0, 12], [LW - X0 - 0.4, LH / 2], [LW - X0, yb]], 0.6, SEPIA, { R: Rk, a: 0.45, long: 6 })
    ink([[xl - 8, yb + 0.5], [LW / 2, yb + 1], [xr + 8, yb + 0.5]], 1.2, SEPIA, { R: Rk, long: 6 })
    // the strip the water leaves bare when its level falls
    const dy = oy + Math.round((WL - 4) * sc), dh = Math.ceil((8 * K + 10) * sc)
    const dk = offscreen(cw, dh)
    dk[1].drawImage(bk[0], 0, dy, cw, dh, 0, 0, cw, dh)
    C.dry = dk[0]; C.dryY = dy; C.dryH = dh
    g.globalCompositeOperation = 'multiply'
    g.drawImage(Lc, 0, 0, LW, LH)
    g.save(); g.filter = blur(0.8); g.strokeStyle = 'rgba(56,118,124,0.3)'; g.lineWidth = 2; g.setLineDash([50, 30, 90, 22, 30, 44]); g.beginPath(); sm(mp.slice(nTop)); g.stroke(); g.restore()
    g.globalCompositeOperation = 'source-over'
    // back edge of the sand
    const ge = []
    for (let x = X0 + 12; x <= X0 + 948; x += 12) ge.push([x, GB(x)])
    ink(ge, 0.6, SEPIA, { R: Rk, a: 0.45, j: 0.9 })
    C.bg = bk[0]

    // --- the bed in section against the front glass: sand cap, soil, roots ---
    const xk = pageCanvas()
    g = xk[1]
    const Rx = rng(83), GF = x => GB(x) + BAND
    const cap = x => clamp(0.4 * (FLOOR - GF(x)), 5, 15)
    const ys = x => GF(x) + cap(x) + 2 * Math.sin(x / 37) + 1.2 * Math.sin(x / 9 + 1)
    g.beginPath(); g.moveTo(0, GF(0)); for (let x = 0; x <= LW; x += 6) g.lineTo(x, GF(x)); g.lineTo(LW, yb); g.lineTo(0, yb); g.closePath(); g.fillStyle = '#ead9ae'; g.fill()
    for (let i = 0; i < 800; i++) { const x = Rx() * LW; dot(x, GF(x) + 1 + Rx() * (cap(x) + 1), 0.3 + Rx() * 0.5, i % 4 ? '#8a6a3e' : '#4a382a', 0.25 + Rx() * 0.3) }
    g.beginPath(); g.moveTo(0, ys(0)); for (let x = 0; x <= LW; x += 4) g.lineTo(x, ys(x) + (Rx() - 0.5) * 1.6); g.lineTo(LW, yb); g.lineTo(0, yb); g.closePath()
    gr = g.createLinearGradient(0, GF(X(12)), 0, yb); gr.addColorStop(0, '#6a5238'); gr.addColorStop(1, '#3c2c20'); g.fillStyle = gr; g.fill()
    g.save(); g.clip()
    const deep = x => lerp(ys(x), yb, Rx())
    for (let i = 0; i < 70; i++) { const x = Rx() * LW, b = blob(x, deep(x), 8 + Rx() * 22, 3 + Rx() * 7, 9, Rx, 0.5); g.globalAlpha = 0.3; g.fillStyle = i % 2 ? '#2a1c14' : '#86623c'; g.beginPath(); sm(b, true); g.fill() }
    g.globalAlpha = 1
    for (let i = 0; i < 1900; i++) { const x = Rx() * LW; dot(x, deep(x), 0.3 + Rx() * 0.6, i % 3 === 0 ? '#e8dcc0' : i % 3 === 1 ? '#1e1410' : '#a07c50', 0.3 + Rx() * 0.4) }
    for (let i = 0; i < 30; i++) { const x = Rx() * LW, b = blob(x, deep(x), 1.5 + Rx() * 2.5, 1 + Rx() * 1.5, 7, Rx, 0.3); g.globalAlpha = 0.7; g.fillStyle = i % 2 ? '#b8a688' : '#8a7460'; g.beginPath(); sm(b, true); g.fill(); g.globalAlpha = 1 }
    g.restore()
    // fine white roots: paper showing through
    const root = (x0, spread, n, far) => {
      g.save(); g.strokeStyle = '#fbf6e8'; g.lineCap = 'round'
      for (let i = 0; i < n; i++) {
        const sx = x0 + (Rx() - 0.5) * 12, ex = x0 + (Rx() - 0.5) * spread, y0 = GF(sx) + 1, ey = Math.min(yb - 2, GF(ex) + 9 + Rx() * far), pts = []
        for (let j = 0; j <= 6; j++) { const u = j / 6; pts.push([lerp(sx, ex, u * u * 0.4 + u * 0.6) + Math.sin(u * 9 + i) * 2.2, lerp(y0, ey, u)]) }
        g.lineWidth = pen(0.9); g.globalAlpha = 0.9; g.beginPath(); sm(pts); g.stroke()
        g.lineWidth = pen(0.4); g.globalAlpha = 0.75; g.beginPath()
        for (let j = 2; j < 6; j++) { const sg = Rx() < 0.5 ? -1 : 1, l = 4 + Rx() * 9; g.moveTo(pts[j][0], pts[j][1]); g.quadraticCurveTo(pts[j][0] + sg * l * 0.6, pts[j][1] + 1, pts[j][0] + sg * l, pts[j][1] + 2 + Rx() * 5) }
        g.stroke()
      }
      g.restore()
    }
    for (const p of A.PLANTS) {
      if (p.sp === 'amazon-sword') root(X(p.x), 6 * p.h, Math.round(p.n * 1.5), 3.5 * p.h)
      else if (p.sp === 'crypt-wendtii') root(X(p.x), 7 * p.h, p.n - 2, 4 * p.h)
      else if (p.sp === 'tiger-lotus') root(X(p.x), 60, 6, 26)
      else if (p.sp === 'vallisneria' || p.sp === 'rotala') root(X(p.x), p.spread * K, 7, 30)
      else if (p.sp === 'dwarf-sag') {
        const x0 = X(p.x0), x1 = X(p.x1)
        for (let x = x0 + 8; x < x1; x += 17 + Rx() * 14) root(x, 12, 2, 12)
        const st = []
        for (let x = x0; x <= x1; x += 14) st.push([x, GF(x) + 4 + Math.sin(x * 0.11) * 1.4])
        g.save(); g.strokeStyle = '#fbf6e8'; g.lineWidth = pen(0.7); g.globalAlpha = 0.8; g.setLineDash([26, 7, 40, 9]); g.beginPath(); sm(st); g.stroke(); g.restore()
      }
    }
    applyMask()
    const fe = []
    for (let x = X0 + 10; x <= X0 + 950; x += 14) fe.push([x, GF(x) + 0.3])
    ink(fe, 0.8, SEPIA, { R: Rx, a: 0.55 })
    C.front = xk[0]
    C.frontY = Math.floor((GF(X(12)) - 6) * sc)

    // --- cold-press grain, laid over everything in multiply ---
    const gk = offscreen(cw, ch), gx = gk[1], im = gx.createImageData(cw, ch), dd = im.data, Rg = rng(99)
    const cell = 1.7, gw = Math.ceil(cw / cell) + 4, gh = Math.ceil(ch / cell) + 4, nz = new Float32Array(gw * gh)
    for (let i = 0; i < nz.length; i++) nz[i] = Rg()
    const big = 40, bw = Math.ceil(cw / big) + 3, bh = Math.ceil(ch / big) + 3, nb = new Float32Array(bw * bh)
    for (let i = 0; i < nb.length; i++) nb[i] = Rg()
    const at = (a, w0, x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, k = yi * w0 + xi; return (a[k] * (1 - fx) + a[k + 1] * fx) * (1 - fy) + (a[k + w0] * (1 - fx) + a[k + w0 + 1] * fx) * fy }
    let o = 0
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const e = at(nz, gw, x / cell, y / cell) - at(nz, gw, x / cell + 0.9, y / cell + 0.9), m = at(nb, bw, x / big, y / big)
        let v = 246 + e * 22 + (Rg() - 0.5) * 8 + (m - 0.5) * 8
        v = v < 215 ? 215 : v > 255 ? 255 : v
        dd[o++] = v; dd[o++] = v - 1; dd[o++] = v - 5; dd[o++] = 255
      }
    }
    gx.putImageData(im, 0, 0)
    C.grain = gk[0]
    g = keep
    setting(C)
    return C
  }

  // The plants' sizes as one number, to a quarter centimetre: the
  // sprites are drawn again when it changes, so slow growth costs a
  // drawing now and then.
  function sizes () {
    let s = 0
    A.PLANTS.forEach((p, i) => { s += (i + 1) * (Math.round((p.h || 0) * 4) * 31 + Math.round(p.n || 0) * 17 + Math.round((p.spread || 0) * 2) * 7 + Math.round((p.x || p.x0 || 0) * 2) + Math.round((p.x1 || 0) * 2) * 3) })
    const Lk = A.LOOK
    return s + A.HARDSCAPE.length * 1009 + Math.round(Lk.mulm * 10) * 7919 + (Lk.flower ? 13 : 0) + Math.round(Lk.jungle * 10) * 104729
  }

  // The setting's sprites, from the simulation's data: five sets, each
  // behind the animals nearer than its depth, then what floats and what
  // is on the front glass.
  function setting (C) {
    const sets = [[], [], [], [], []], afloat = [], glass = [], keep = g
    SC = C.sc; PEN = 0.5 / SC; AM = 1; t = 0; SY = WL
    C.sets = sets; C.afloat = afloat; C.glass = glass; C.pearls = null; C.filter = null; C.sizes = sizes()
    let si = 0
    const ground = yd => { GY = px => floorAt(px, yd) }
    const at = (x, yd, z) => { project(x, yd, z); return [PX, PY] }
    // How wide a rosette fans: its spread against the width its height
    // gives it, wide of them by its kind.
    const fan = (p, wide) => clamp(p.spread / (wide * p.h), 0.5, 1.5)
    const sway = (s, amp, o) => Object.assign(s, { amp, phase: s.x * 0.013, strips: clamp(Math.round(s.h / 24), 4, 18) }, o)
    for (const h of A.HARDSCAPE) {
      ground(h.y)
      if (h.kind === 'driftwood') {
        const px = q => q.map(v => at(v[0], h.y, v[1]))
        const sp = px(h.spine), tw = h.twigs.map(px), all = sp.concat(...tw)
        const xs = all.map(v => v[0]), ys = all.map(v => v[1])
        sets[setOf(h.y)].push(sprite(Math.min(...xs) - 26, Math.min(...ys) - 26, Math.max(...xs) + 26, Math.max(...ys) + 26, () => { tw.forEach((q, i) => limb(q, h.tw[i].map(v => v * K), 22 + i)); limb(sp, h.w.map(v => v * K), 21) }))
      } else if (h.kind === 'stone') {
        const x = X(h.x), fy = floorAt(x, h.y), ry = h.h * K / 1.45, rx = h.w * K / 2, cy = fy - h.h * K + ry
        sets[setOf(h.y)].push(sprite(x - rx * 1.3, cy - ry * 1.35, x + rx * 1.4, fy + ry * 0.4 + 8, () => stone({ x, y: cy, rx, ry }, 25 + si++)))
      } else if (h.kind === 'cholla') {
        const x = X(h.x), len = h.len * K, r = h.r * K, y = floorAt(x, h.y) - r * 0.85
        sets[setOf(h.y)].push(sprite(x - len / 2 - 12, y - r - 14, x + len / 2 + 12, y + r + 12, () => cholla({ x, y, len, r, rot: h.rot })))
      } else if (h.kind === 'cone') {
        const x = X(h.x), y = floorAt(x, h.y) - 3
        sets[setOf(h.y)].push(sprite(x - 14, y - 10, x + 12, y + 10, () => cone({ x, y }, 55 + si++)))
      } else if (h.kind === 'leaf-litter') {
        const x = X(h.x), len = h.len * K, y = floorAt(x, h.y) - 2
        sets[setOf(h.y)].push(sprite(x - len / 2 - 12, y - len * 0.4 - 8, x + len / 2 + 12, y + len * 0.4 + 8, () => litter({ x, y, len, rot: h.rot }, 35 + si++)))
      }
    }
    // mulm: soft brown debris that gathers on the sand
    if (A.LOOK.mulm > 0.05) {
      const Rm = rng(61), n = Math.round(260 * A.LOOK.mulm)
      sets[0].unshift(sprite(X0, Z0 - 70, LW - X0, FLOOR + 6, () => {
        for (let i = 0; i < n; i++) {
          const x = X0 + 24 + Rm() * (LW - 2 * X0 - 48), y = floorAt(x, Rm() * TANK.d) - 1
          for (let j = 0; j < 5; j++) dot(x + (Rm() - 0.5) * 10, y + (Rm() - 0.5) * 3, 0.5 + Rm() * 1.2, j % 2 ? '#5a4630' : '#7a6248', 0.28 + Rm() * 0.3)
        }
      }))
    }
    // the houseplant's vine along the rim, longer as the tank grows in
    if (A.LOOK.jungle > 0.15) {
      const x1 = X(87.2) + 14, len = 330 * A.LOOK.jungle
      glass.push(sprite(x1 - len - 30, WL - 60, x1 + 6, WL + 8, () => vine(x1, len, Math.round(7 * A.LOOK.jungle), 77)))
    }
    // the carpet's blades, laid out once, in three rows of depth
    const blades = [[], [], []], Rs = rng(85), block = []
    for (const h of A.HARDSCAPE) if (h.x !== undefined) block.push([X(h.x), ((h.w || h.len) / 2 + 0.6) * K, h.y])
    for (const p of A.PLANTS) if (p.sp === 'marimo' || p.sp === 'crypt-wendtii') block.push([X(p.x), (p.sp === 'marimo' ? p.spread / 2 + 0.5 : 2.5) * K, p.y])
    for (const h of A.GEAR) if (h.kind === 'sponge-filter') block.push([X(h.x), (h.w / 2 + 1) * K, h.y])
    A.PLANTS.forEach((p, i) => {
      const seed = 900 + i, yd = p.y === undefined ? 0 : p.y
      const x = p.x === undefined ? 0 : X(p.x), h = (p.h || 0) * K, spread = (p.spread || 0) * K
      let list = sets[setOf(yd)]
      ground(yd)
      if (p.sp === 'vallisneria') {
        const by = GY(x), run = Math.max(0, h * 1.3 - (by - WL - 10)) + 50
        list.push(sway(sprite(x - spread / 2 - 46, WL - 6, x + spread / 2 + run, by + 12, () => vallisneria({ x, h, n: p.n, spread }, seed)), 6, { tall: Math.min(h, by - WL - 3), base: by }))
      } else if (p.sp === 'rotala') {
        const by = GY(x)
        list.push(sway(sprite(x - spread / 2 - 46, Math.max(WL - 4, by - h - 14), x + spread / 2 + 46, by + 10, () => { C.pearls = rotala({ x, h, n: p.n, spread }, seed) }), 5, { tall: h, base: by }))
      } else if (p.sp === 'hornwort') {
        const y = WL + p.under * K
        list.push(Object.assign(sprite(x - spread - 56, y - 44, x - spread + 30 + h * 1.05, y + (p.n - 1) * 15 + 48, () => hornwort({ x, y, h, n: p.n, spread }, seed)), { float: true, bob: 1.5 }))
      } else if (p.sp === 'amazon-sword') {
        const by = GY(x) + 4, q = { x, h, n: p.n, fan: fan(p, 30 / 21) }, wd = h * 1.02 * Math.max(1, q.fan), box = [x - wd, by - h * 1.08, x + wd, by + 12]
        list.push(sway(sprite(...box, () => sword(q, false)), 2.2))
        sets[2].push(sway(sprite(...box, () => sword(q, true)), 2.2))
      } else if (p.sp === 'tiger-lotus') {
        const by = GY(x), q = { x, h, n: p.n, spread }
        list.push(sway(sprite(x - spread * 1.4 - 36, Math.max(WL - 2, by - h - 24), x + spread * 1.4 + 36, by + 12, () => lotus(q, false)), 3.2, { tall: h + 16, base: by }))
        afloat.push(Object.assign(sprite(x - spread * 0.5 - 36, WL - 42, x + spread * 0.6 + 36, WL + 8, () => lotus(q, true)), { float: true }))
      } else if (p.sp === 'crypt-wendtii') {
        const by = GY(x) + 6
        const f = fan(p, 2)
        list.push(sway(sprite(x - h * 1.25 * Math.max(1, f) - 6, by - h * 1.35 - 6, x + h * 1.25 * Math.max(1, f) + 6, by + 14, () => crypt({ x, h, n: p.n, fan: f }, seed)), 1))
      } else if (p.sp === 'java-fern' || p.sp === 'java-moss') {
        const w = A.woodAt(p.x)
        if (!w) return
        at(p.x, yd, w.z + (p.sp === 'java-moss' ? 1 : 0))
        const y = PY
        const f = fan(p, 1.4)
        if (p.sp === 'java-fern') list.push(sway(sprite(x - 36 - h * Math.max(1, f), y - h * 1.1, x + 40 + h * Math.max(1, f), y + 28, () => javaFern({ x, y, h, n: p.n, fan: f }, seed)), 1.4))
        else { const r = spread / 2; list.push(sprite(x - r * 1.7, y - r * 1.25, x + r * 1.7, y + r * 0.8 + 22, () => moss({ x, y, r }, 45 + si++))) }
      } else if (p.sp === 'anubias') {
        const st = A.HARDSCAPE.find(q => q.id === p.on)
        const y = st ? floorAt(x, st.y) - st.h * K + 6 : GY(x)
        const f = fan(p, 10 / 5.2)
        list.push(sway(sprite(x - 26 - h * 1.1 * Math.max(1, f), y - h * 1.2 - 6, x + 26 + h * 1.1 * Math.max(1, f), y + 10, () => anubias({ x, y, h, n: p.n, fan: f }, seed)), 0.7))
      } else if (p.sp === 'marimo') {
        const r = spread / 2, y = GY(x) - r * 0.95
        list.push(sprite(x - r - 5, y - r - 4, x + r + 5, y + r + 6, () => marimo({ x, y, r })))
      } else if (p.sp === 'dwarf-sag') {
        const x0 = X(p.x0), x1 = X(p.x1), n = Math.round(p.n * (p.x1 - p.x0) / 10)
        for (let k = 0; k < n; k++) {
          const bx = lerp(x0, x1, Rs()), v = Rs(), bd = lerp(27, 0.8, v), by = floorAt(bx, bd) + 1, row = bd > CUTS[1] ? 0 : bd > 2.2 ? 1 : 2
          const hh = h * (0.5 + 0.6 * Rs()) * (0.7 + 0.55 * v) * (row === 2 ? 0.7 : 1), lean = (Rs() - 0.5) * 12, wash = Rs() < 0.5 ? 0 : 1, wd = 0.7 + Rs() * 0.6
          if (block.some(b => Math.abs(bx - b[0]) < b[1] && Math.abs(bd - b[2]) < 5)) continue
          blades[row].push([bx, by, hh, lean, 0, wash, wd])
        }
      } else if (p.sp === 'frogbit') {
        const x0 = X(p.x0), x1 = X(p.x1)
        afloat.push(sway(sprite(x0 - 16, WL - 9, x1 + 16, WL + h * 1.35 + 14, () => frogbit({ x0, x1, n: p.n, roots: h }, seed)), 3.5, { hang: true, float: true }))
      } else if (p.sp === 'water-lettuce') {
        const x0 = X(p.x0), x1 = X(p.x1)
        afloat.push(sway(sprite(x0 - 34, WL - 30, x1 + 34, WL + h * 1.2 + 34, () => lettuce({ x0, x1, n: p.n, roots: h }, seed)), 3.5, { hang: true, float: true }))
      } else if (p.sp === 'duckweed') {
        const x0 = X(p.x0), x1 = X(p.x1)
        afloat.push(Object.assign(sprite(x0 - 6, WL - 4, x1 + 6, WL + 13, () => duckweed({ x0, x1, n: p.n }, seed)), { float: true }))
      } else if (p.sp === 'pothos-roots') {
        glass.push(sway(sprite(x - 46, 0, x + 46, 8 + h * 1.05 + 30 + 36, () => pothos({ x, h }, seed)), 2, { hang: true }))
      }
    })
    blades.forEach((b, row) => {
      if (!b.length) return
      b.sort((p, q) => p[1] - q[1])
      const x0 = Math.min(...b.map(q => q[0])) - 12, x1 = Math.max(...b.map(q => q[0])) + 12
      const y0 = Math.min(...b.map(q => q[1] - q[2])) - 3, y1 = Math.max(...b.map(q => q[1])) + 3
      const s = sprite(x0, y0, x1, y1, () => sag(b))
      if (row < 2) sets[row + 2].unshift(s)
      else sets[4].push(s)
    })
    for (const h of A.GEAR) {
      if (h.kind === 'sponge-filter') {
        ground(h.y)
        const x = X(h.x), w = h.w * K, hp = h.h * K, y = GY(x) - 8 - hp / 2
        sets[setOf(h.y)].push(sprite(x - w / 2 - 12, 0, x + w / 2 + 16, GY(x) + 14, () => sponge({ x, y, w, h: hp })))
        C.filter = { x, y0: y - hp / 2 - 8, yd: h.y }
      } else if (h.kind === 'thermometer') {
        at(h.x, h.y, h.z)
        const x = PX, y = PY, hp = h.h * K
        glass.push(sprite(x - 10, y - 9, x + 10, y + hp + 6, () => thermometer({ x, y, h: hp })))
      } else if (h.kind === 'snail-eggs') {
        at(h.x, h.y, h.z)
        const x = PX, y = PY
        glass.push(Object.assign(sprite(x - 15, y - 11, x + 15, y + 11, () => eggs({ x, y })), { eggs: true }))
      }
    }
    // a faint green film on the left of the front glass
    const Rf = rng(81), fy0 = WL + 26, fy1 = GB(X0 + 60) + 10
    glass.push(Object.assign(sprite(X0 + 2, fy0 - 14, X0 + 134, fy1 + 14, () => {
      const fp = [[X0 + 8, fy0], [X0 + 64, fy0 - 4], [X0 + 104, fy0 + 30], [X0 + 114, lerp(fy0, fy1, 0.35)], [X0 + 100, lerp(fy0, fy1, 0.62)], [X0 + 120, lerp(fy0, fy1, 0.86)], [X0 + 92, fy1 + 2], [X0 + 8, fy1]]
      g.save(); g.filter = 'blur(' + (3 * SC) + 'px)'; g.fillStyle = 'rgba(150,158,64,0.2)'; g.beginPath(); sm(fp, true); g.fill(); g.filter = 'none'
      g.beginPath(); sm(fp, true); g.clip()
      for (let i = 0; i < 900; i++) dot(X0 + 8 + Rf() * 112, fy0 + Rf() * (fy1 - fy0), 0.3 + Rf() * 0.7, i % 3 ? '#55781e' : '#8a8a30', 0.12 + Rf() * 0.2)
      g.restore()
    }), { film: true }))
    GY = GB
    g = keep
  }

  // ---------- small things ----------
  const FLAKE = ['#c8642a', '#a8482a', '#d89a32', '#b8783a']
  function flake (f, k) {
    const R = rng(800 + k), r = f.s
    g.save(); g.translate(f.x, f.y); g.rotate(f.rot)
    const b = blob(0, 0, r, r * 0.55, 6, R, 0.5)
    reserve(b, 0.9, 1); wash(b, FLAKE[k % 4], 0.85, { edge: 0.4 }); ink(b, 0.45, SEPIA, { closed: true, a: 0.8 })
    g.restore()
  }
  function pellet (f, k) {
    const b = blob(f.x, f.y, f.s, f.s * 0.82, 7, rng(820 + k), 0.2)
    reserve(b, 1, 1); wash(b, '#7a4a22', 0.9); ink(b, 0.5, SEPIA, { closed: true })
  }
  function bead (f) {
    dot(f.x, f.y, f.s, '#ffffff', 0.9); ring(f.x, f.y, f.s, INDIGO, 0.7, 0.4); dot(f.x - f.s * 0.3, f.y - f.s * 0.3, f.s * 0.25, INDIGO, 0.3)
  }
  // A mark where a tool call fell: a soft ring of wet colour, an ink
  // line about it, spreading and drying.
  function markRing (x, y, u, hue) {
    const col = hue === null ? INDIGO : 'hsl(' + hue + ', 64%, 40%)', r = 8 + 30 * (1 - (1 - u) * (1 - u)), a = (1 - u) * (1 - u)
    g.save(); g.globalCompositeOperation = 'multiply'; g.strokeStyle = col
    g.globalAlpha = 0.2 * a; g.lineWidth = 8; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke()
    g.globalAlpha = 0.3 * a; g.lineWidth = 3.5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke()
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.8 * a; g.lineWidth = pen(0.8); g.setLineDash([9, 3, 14, 4]); g.lineDashOffset = hue || 0; g.beginPath(); g.arc(x, y, r + 2, 0, TAU); g.stroke()
    g.restore()
  }
  // Facing, eased through a turn and held while the animal hangs still,
  // and the pitch of its swimming.
  function turn (st, vx, vz, dt, most, face) {
    if (face) st.tgt = face
    else if (vx > 0.6) st.tgt = 1
    else if (vx < -0.6) st.tgt = -1
    st.dir = clamp(st.dir + clamp(st.tgt - st.dir, -8 * dt, 8 * dt), -1, 1)
    const sp = Math.hypot(vx, vz)
    const want = sp > 0.4 ? clamp(-Math.atan2(vz, Math.abs(vx) + 0.25 * sp), -most, most) : 0
    st.rot += (want - st.rot) * Math.min(1, 7 * dt)
  }
  const ease = (st, dir, rot, dt, rate) => {
    st.tgt = dir
    st.dir = clamp(st.dir + clamp(st.tgt - st.dir, -8 * dt, 8 * dt), -1, 1)
    st.rot += (rot - st.rot) * Math.min(1, (rate || 6) * dt)
  }
  const shown = d => (d >= 0 ? Math.max(0.22, d) : Math.min(-0.22, d))
  const SHRIMP = { cherry: 15, 'cherry-berried': 17, 'blue-dream': 15, amano: 23 }
  const SNAIL = { gold: 34, blue: 30, ivory: 27 }
  const PLECO = { 'bristlenose-adult': 74, 'bristlenose-juvenile': 30, clown: 34 }

  // Each animal's sprite: its box about its middle, in body lengths, and
  // the frames between its drawings.
  const STAMP = new Map([
    [guppy, { box: [-2, -0.64, 0.64, 0.54], every: 3 }],
    [betta, { box: [-1.3, -1.04, 0.62, 1.2], every: 2 }],
    [cory, { box: [-1.32, -0.62, 0.66, 0.46], every: 3 }],
    [pleco, { box: [-0.84, -0.56, 0.68, 0.46], every: 5 }],
    [mystery, { box: [-0.8, -1.22, 1.34, 0.6], every: 6 }],
    [ramshorn, { box: [-0.62, -0.62, 0.96, 0.56], every: 12 }],
    [spike, { box: [-0.74, -0.28, 0.84, 0.32], every: 12 }],
    [shrimp, { box: [-0.8, -0.84, 1.34, 0.58], every: 3 }],
    [scud, { box: [-0.74, -0.74, 1.04, 0.74], every: 4 }]
  ])
  let sid = 0
  for (const v of STAMP.values()) v.id = sid++

  // The one tank every pane shows: its slow ecology (aquarium-eco.js),
  // advanced by the wall clock a few times a minute, its plants' growth
  // taken up at most once in ten minutes, since that draws the setting
  // again. The main process keeps it between launches (window.vizTank,
  // app/aquarium-store.js): it is asked for as the page loads, taken up
  // in place when it comes, and saved each minute and as the page
  // hides. A page without that channel keeps it in its own storage.
  const KEY = 'aquarium-eco-1'
  const KEEP = root.vizTank
  const WORLDS = new Set()
  let ECO = null
  let ticked = 0
  let saved = 0
  let grown = 0
  function adopt (kept) {
    const now = Date.now()
    const s = E.load(kept, now)
    if (!ECO) ECO = s
    else {
      for (const k of Object.keys(ECO)) delete ECO[k]
      Object.assign(ECO, s)
    }
    E.tick(ECO, now)
    A.grow(ECO)
    ticked = saved = grown = now
    for (const W of WORLDS) W.settle(true)
  }
  function save () {
    saved = Date.now()
    if (!ECO) return
    try {
      if (KEEP) KEEP.save({ eco: ECO })
      else root.localStorage.setItem(KEY, JSON.stringify(ECO))
    } catch (e) {}
  }
  function ecology () {
    const now = Date.now()
    if (!ECO) {
      let kept = null
      if (!KEEP) try { kept = JSON.parse(root.localStorage.getItem(KEY)) } catch (e) {}
      adopt(kept)
    } else if (now - ticked > 5000) {
      ticked = now
      E.tick(ECO, now)
      if (now - grown > 600e3) { grown = now; A.grow(ECO) }
      if (now - saved > 60e3 && (!KEEP || loaded)) save()
    }
    return ECO
  }
  // Nothing is saved over the kept tank before it has been read.
  let loaded = !KEEP
  if (KEEP && !node) {
    KEEP.load().then(v => { loaded = true; if (v && v.eco) adopt(v.eco) }, () => { loaded = true })
    root.addEventListener('pagehide', () => { if (loaded) save() })
    root.document.addEventListener('visibilitychange', () => { if (loaded && root.document.hidden) save() })
  }

  // ---------- the study ----------
  // A plate of the field guide: one animal drawn large in a ring beside
  // the tank, as it is this moment, with its name and what it is doing.
  const STUDY = new Map([
    [betta, f => ['Betta splendens', 'Siamese fighting fish, ' + (f.flare > 0.5 ? 'flaring' : 'on patrol')]],
    [guppy, f => ['Poecilia reticulata', f.variant === 'fry' ? 'Guppy fry, keeping to the roots' : 'Guppy, ' + (f.pose === 'fleeing' ? 'bolting' : 'schooling')]],
    [cory, f => [f.variant === 'panda' ? 'Corydoras panda' : f.variant === 'pygmy' ? 'Corydoras pygmaeus' : 'Corydoras aeneus', (f.variant === 'panda' ? 'Panda cory' : f.variant === 'pygmy' ? 'Pygmy cory' : 'Bronze cory') + (f.variant === 'pygmy' ? ', hovering' : ', sifting the sand')]],
    [pleco, f => [String(f.variant).indexOf('clown') >= 0 ? 'Panaqolus maccus' : 'Ancistrus sp.', (String(f.variant).indexOf('clown') >= 0 ? 'Clown pleco' : 'Bristlenose pleco') + ', rasping']],
    [mystery, f => ['Pomacea diffusa', 'Mystery snail, ' + (String(f.pose).indexOf('fall') >= 0 ? 'parachuting down' : 'grazing')]],
    [ramshorn, () => ['Planorbella duryi', 'Ramshorn snail, grazing']],
    [spike, () => ['Faunus ater', "Devil's spike snail, ploughing"]],
    [shrimp, f => [f.variant === 'amano' ? 'Caridina multidentata' : 'Neocaridina davidi', (f.variant === 'amano' ? 'Amano shrimp' : f.variant === 'blue-dream' ? 'Blue dream shrimp' : 'Cherry shrimp') + (f.carry ? ', making off with a pellet' : ', picking at biofilm')]],
    [scud, () => ['Hyalella azteca', 'Scud, in the litter']]
  ])
  // The ring's own drawing is kept and made again every few frames: the
  // pen's work at this size is most of a frame.
  function study (it, S, u, fresh) {
    const f = it.f, r = 78, name = STUDY.get(it.fn)(f), cx = S.cx, cy = S.cy, sc = SC, m = r + 3
    const dx = f.x - cx, dy = f.y - cy, d = Math.hypot(dx, dy) || 1, sr = f.s * 0.7 + 7
    if (!S.c || S.sc !== sc) { const k = offscreen(Math.ceil(2 * m * sc), Math.ceil(2 * m * sc)); S.c = k[0]; S.g = k[1]; S.sc = sc; fresh = true }
    if (fresh) {
      const keep = g
      g = S.g
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, S.c.width, S.c.height)
      g.setTransform(sc, 0, 0, sc, (m - cx) * sc, (m - cy) * sc)
      g.globalAlpha = 1
      g.fillStyle = PAPER
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill()
      const rg = g.createRadialGradient(cx - 14, cy - 10, 6, cx, cy, r)
      rg.addColorStop(0, 'rgba(176,214,202,0.5)'); rg.addColorStop(0.7, 'rgba(150,200,192,0.28)'); rg.addColorStop(1, 'rgba(150,200,192,0)')
      g.fillStyle = rg
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill()
      g.save()
      g.beginPath(); g.arc(cx, cy, r - 3, 0, TAU); g.clip()
      const Z = clamp(r * 1.05 / f.s, 1.4, 4)
      g.translate(cx, cy); g.scale(Z, Z); g.translate(-f.x, -f.y)
      it.fn(f, it.k)
      g.restore()
      ring(cx, cy, r, SEPIA, 0.9, 1.2)
      ring(cx, cy, r - 3.5, SEPIA, 0.45, 0.5)
      g = keep
    }
    g.save()
    AM = u
    if (d > r + sr + 12) {
      ink([[cx + dx / d * (r + 3), cy + dy / d * (r + 3)], [f.x - dx / d * sr, f.y - dy / d * sr]], 0.6, SEPIA, { straight: true, a: 0.6 })
      ring(f.x, f.y, sr, SEPIA, 0.6, 0.6)
    }
    g.globalAlpha = u
    g.drawImage(S.c, cx - m, cy - m, S.c.width / sc, S.c.height / sc)
    // the caption, on a slip of paper under the ring
    g.textAlign = 'center'
    g.font = 'italic 14px Georgia, "Times New Roman", serif'
    const w = Math.max(g.measureText(name[0]).width, g.measureText(name[1]).width * 0.8) + 18
    g.globalAlpha = 0.86 * u
    g.fillStyle = PAPER
    g.fillRect(cx - w / 2, cy + r + 5, w, 34)
    g.globalAlpha = 0.95 * u
    g.fillStyle = SEPIA
    g.fillText(name[0], cx, cy + r + 19)
    g.font = '11px Georgia, "Times New Roman", serif'
    g.globalAlpha = 0.8 * u
    g.fillText(name[1], cx, cy + r + 33)
    g.restore()
    AM = 1
  }

  function create (canvas) {
    const out = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d')
    const layer = document.createElement('canvas')
    const main = layer.getContext('2d', { willReadFrequently: true })
    const seed = (Math.random() * 4294967296) >>> 0
    const W = A.world(rng(seed), ecology())
    WORLDS.add(W)
    let night = 0
    const flock = W.flock
    const mark = {}
    let C = null
    let wait = 0
    let time = 0
    let drawn = 0
    let press = null
    let finger = null
    // What the drawing remembers of each animal: its facing and pitch,
    // eased, and the phase of its tail.
    const gst = new Map()
    const ast = new WeakMap()
    let ids = 0
    const mem = (a, face) => {
      let s = ast.get(a)
      if (!s) {
        s = { dir: face || 1, tgt: face || 1, rot: 0, wag: 0, id: ids++ }
        ast.set(a, s)
      }
      return s
    }
    const bins = [[], [], [], []]
    const put = (yd, fn, f, k) => bins[setOf(yd)].push({ yd, fn, f, k, a: PA, pk: PK })
    const stamps = new Map()
    let frame = 0
    // Flakes seen last frame, and the crumbs of those bitten since.
    const seen = new Map()
    const crumbs = []
    const pops = []

    function draw (synth, dt) {
      const w = canvas.width
      const h = canvas.height
      if (w < 4 || h < 4) return
      // The page is drawn again for a new size once the size has held a
      // moment, and stretched until then.
      if (!C || C.cw !== w || C.ch !== h) {
        wait += dt
        if (!C || wait > 0.3) {
          C = build(w, h)
          layer.width = w
          layer.height = h
          wait = 0
        }
      } else wait = 0
      if (frame % 30 === 0 && C.sizes !== sizes()) setting(C)
      for (const e of synth.since(mark)) W.react(e)
      const S = synth.level
      ecology()
      // The lamp keeps the local clock's hours, and a session at work
      // lights the room: night is the lamp's dark while nobody works,
      // or the session's idleness, whichever is more.
      const now = new Date()
      night = Math.max(clamp(S.idle, 0, 1), (1 - E.lamp(now.getHours() + now.getMinutes() / 60)) * (1 - 0.7 * clamp(S.busy, 0, 1)))
      const L = { bass: S.bass, treble: S.treble, busy: S.busy, idle: S.idle, night }
      // The clock, as Bait ball's: a little faster while busy, slowed
      // nearly to a stop as the session idles.
      const speed = (0.8 + 0.2 * Math.min(1, L.bass) + 0.2 * L.busy) * (1 - 0.8 * S.idle)
      let left = Math.min(0.25, speed * dt)
      while (left > 1e-9) {
        const hh = Math.min(A.RULE.substep, left)
        W.advance(hh, L)
        left -= hh
      }
      time += dt
      // A press held still is a finger at the glass.
      if (press && !press.held && time - press.t0 > 0.3) {
        press.held = true
        finger = unproject(press.x, press.y)
        W.finger = finger
      }
      render(L, dt * speed, dt)
      if (C.cw === w && C.ch === h) out.drawImage(layer, 0, 0)
      else out.drawImage(layer, 0, 0, w, h)
    }

    // A sprite laid on the page: whole, or in strips that lean with the
    // water, from its root or from the surface it hangs from, and
    // pressed down under a fallen surface.
    function lay (s) {
      const dy = s.float ? SY - WL + (s.bob ? Math.sin(time * 0.7 + s.x) * s.bob : 0) : 0
      const low = s.tall && SY > WL + 0.4 ? clamp((s.base - SY - 2) / s.tall, 0.55, 1) : 1
      if (!s.amp && low === 1) {
        g.drawImage(s.c, s.x, s.y + dy, s.w, s.h)
        return
      }
      const n = s.strips || 8
      // Under a fallen surface nothing of a tall plant shows above it.
      if (low < 1) { g.save(); g.beginPath(); g.rect(s.x - 40, SY - 1, s.w + 80, LH); g.clip() }
      for (let i = 0; i < n; i++) {
        const r0 = Math.round(i * s.ph / n)
        const r1 = Math.round((i + 1) * s.ph / n)
        const mid = (r0 + r1) / 2 / s.ph
        const u = s.hang ? mid : 1 - mid
        const dx = (s.amp || 0) * u * u * Math.sin(time * 0.8 + s.phase + u * 1.7)
        let y = s.y + r0 / SC
        let hh = (r1 - r0) / SC
        if (low < 1) {
          y = s.base - (s.base - y) * low
          hh = hh * low + 0.5 / SC
        }
        g.drawImage(s.c, 0, r0, s.pw, r1 - r0, s.x + dx, y + dy, s.w, hh)
      }
      if (low < 1) g.restore()
    }

    // An animal is drawn into a small sprite of its own, again every
    // few frames or when its pose changes, and the sprite is laid where
    // the animal is, turned and faded: the pen's work is most of a
    // frame's cost. The small things are drawn straight.
    function stamp (it) {
      const sp = STAMP.get(it.fn)
      const f = it.f
      if (!sp) {
        AM = it.a
        it.fn(f, it.k)
        AM = 1
        return
      }
      const key = sp.id * 65536 + it.k
      const sc = SC
      const big = Math.round(f.s / it.pk * 1.12 * 8) / 8
      let e = stamps.get(key)
      if (!e || e.sc !== sc || e.big !== big) {
        const b = sp.box
        const pw = Math.ceil((b[2] - b[0]) * big * sc) + 4
        const ph = Math.ceil((b[3] - b[1]) * big * sc) + 4
        const k = offscreen(pw, ph)
        e = { c: k[0], g: k[1], pw, ph, sc, big, ox: Math.round(-b[0] * big * sc) + 2, oy: Math.round(-b[1] * big * sc) + 2, at: frame - sp.every - it.k % sp.every, pose: null, s: f.s }
        stamps.set(key, e)
      }
      const pose = (f.pose || '') + (f.flick ? 'f' : '') + (f.carry ? 'c' : '') + (f.flare > 0.5 ? 'F' : '')
      if (e.pose === null || pose !== e.pose || (frame + it.k) % sp.every === 0) {
        const keep = g
        const x = f.x
        const y = f.y
        const d = f.dir
        const r = f.rot
        g = e.g
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.clearRect(0, 0, e.pw, e.ph)
        g.setTransform(sc, 0, 0, sc, e.ox, e.oy)
        f.x = f.y = f.rot = 0
        f.dir = 1
        it.fn(f, it.k)
        f.x = x
        f.y = y
        f.dir = d
        f.rot = r
        g = keep
        e.at = frame
        e.pose = pose
        e.s = f.s
      }
      const z = f.s / e.s
      g.save()
      g.translate(f.x, f.y)
      g.scale(f.dir * z, z)
      g.rotate(f.rot)
      g.globalAlpha = it.a
      g.drawImage(e.c, -e.ox / sc, -e.oy / sc, e.pw / sc, e.ph / sc)
      g.restore()
    }

    // The animals and the small things of this frame, each into the bin
    // of its depth.
    function gather (dt) {
      for (const b of bins) b.length = 0
      const P = flock.pos
      const V = flock.vel
      for (let i = 0; i < flock.n; i++) {
        const id = flock.id[i]
        const j = 3 * i
        let st = gst.get(id)
        if (!st) {
          st = { dir: V[j] < 0 ? -1 : 1, tgt: V[j] < 0 ? -1 : 1, rot: 0, wag: id * 1.7 }
          gst.set(id, st)
        }
        const sp = Math.hypot(V[j], V[j + 1], V[j + 2])
        turn(st, V[j], V[j + 2], dt, 0.55)
        st.wag += dt * (5 + 1.5 * sp)
        const v = W.strain.get(id) || 'female-grey'
        project(P[j], P[j + 1], P[j + 2])
        put(P[j + 1], guppy, { x: clamp(PX, X(0) + 12, X(TANK.w) - 12), y: Math.max(PY, SY + 5 * PK), s: (v === 'female-grey' ? 29 : 24 + id % 3) * PK, dir: shown(st.dir), rot: st.rot, variant: v, pose: flock.fear[i] > 0.35 || sp > 13 ? 'fleeing' : 'cruising', wag: st.wag }, id)
      }
      W.bettas.forEach((q, k) => {
        const st = mem(q)
        const o = W.bettas[1 - k]
        const to = finger || o
        const face = q.phase === 'flare' && Math.abs(to.x - q.x) > 0.4 ? Math.sign(to.x - q.x) : 0
        turn(st, q.vx, q.vz, dt, 0.45, face)
        project(q.x, q.y, q.z)
        put(q.y, betta, { x: PX, y: PY, s: (k ? 60 : 64) * PK, dir: shown(st.dir), rot: st.rot, variant: q.variant, flare: q.flare }, k)
      })
      // On the bed an animal stands on the sand at its depth.
      const bedded = a => a.z < A.bed(a.x) + 1.5
      const stand = (a, foot, s) => (bedded(a) ? floorAt(PX, a.y) - foot * s : PY)
      W.cories.concat(W.pygmies).forEach((a, k) => {
        const st = mem(a, a.face)
        const py = a.variant === 'pygmy'
        let pose = 'resting'
        if (py) {
          turn(st, a.vx, a.vz, dt, 0.4)
          pose = 'hovering'
        } else if (a.state === 'gulp') {
          pose = 'dash-to-surface'
          ease(st, a.face, -1.3, dt, 12)
        } else if (a.state === 'sink') {
          pose = 'hovering'
          ease(st, a.face, 0.95, dt, 8)
        } else if (a.state === 'sift') {
          pose = 'sifting'
          ease(st, a.face, 0.22, dt)
        } else ease(st, a.face, 0, dt)
        project(a.x, a.y, a.z)
        const s = (py ? 15.5 : 35 + (k % 3) * 1.5) * PK
        put(a.y, cory, { x: PX, y: py || a.state === 'gulp' || a.state === 'sink' ? PY : stand(a, 0.165, s), s, dir: shown(st.dir), rot: st.rot, variant: a.variant, pose }, 10 + k)
      })
      W.plecos.forEach((a, k) => {
        const st = mem(a, a.face)
        project(a.x, a.y, a.z)
        const s = PLECO[a.variant] * PK
        let x = PX
        let y = PY
        let dir = st.tgt
        let rot = 0
        if (a.state === 'shuffle' && Math.hypot(a.vx, a.vz) > 0.2) {
          if (Math.abs(a.vx) > 0.15) dir = a.vx > 0 ? 1 : -1
          rot = clamp(-Math.atan2(a.vz, Math.abs(a.vx)), -1.4, 1.4)
        } else if (a.x > TANK.w - 1.5) {
          dir = 1
          rot = -1.45
          x = X(TANK.w) - 0.16 * s
        } else if (a.x < 1.5) {
          dir = -1
          rot = -1.45
          x = X(0) + 0.16 * s
        } else if (a.y < 1.5) rot = -1.3
        else if (bedded(a)) y = stand(a, 0.1, s)
        else {
          const w = A.woodAt(a.x, a.z)
          if (w && Math.abs(a.z - w.z) < 2.5) rot = -dir * Math.atan(w.slope)
          y -= 0.08 * s
        }
        ease(st, dir, rot, dt, 4)
        put(a.y, pleco, { x, y, s, dir: shown(st.dir), rot: st.rot, variant: a.variant }, 20 + k)
      })
      W.mystery.forEach((a, k) => {
        const st = mem(a, a.face)
        project(a.x, a.y, a.z)
        const s = SNAIL[a.variant] * PK
        let x = PX
        let y = PY
        let dir = a.face
        let rot = 0
        let pose = 'crawling'
        if (a.state === 'fall') {
          pose = 'parasnailing'
          x = clamp(x, X(0) + 0.75 * s, X(TANK.w) - 0.75 * s)
          if (a.x < 4 || a.x > TANK.w - 4) dir = a.x < 45 ? 1 : -1
        }
        else if (bedded(a)) {
          y = stand(a, 0.46, s)
          x = clamp(x, X(0) + 0.6 * s, X(TANK.w) - 0.6 * s)
        } else if (a.x < 1.5 || a.x > TANK.w - 1.5) {
          // On a side glass: foot to the glass, head the way it goes.
          const left = a.x < 45
          const up = a.vz >= -0.01
          pose = 'on-glass'
          rot = up ? -1.3 : 1.3
          dir = (left ? -1 : 1) * (up ? 1 : -1)
          x = left ? X(0) + 0.42 * s : X(TANK.w) - 0.42 * s
        } else {
          // Across the front glass, the way it goes.
          pose = 'on-glass'
          if (Math.abs(a.vx) > 0.02) dir = a.vx > 0 ? 1 : -1
          rot = clamp(-Math.atan2(a.vz, Math.abs(a.vx) + 0.01), -1.3, 1.3)
        }
        if (pose === 'parasnailing') {
          st.dir = dir
          st.rot += (0 - st.rot) * Math.min(1, 3 * dt)
        } else if (Math.abs(rot - st.rot) > 2 || dir !== st.tgt) {
          st.dir = st.tgt = dir
          st.rot = rot
        } else st.rot += (rot - st.rot) * Math.min(1, 3 * dt)
        put(pose === 'crawling' ? a.y : Math.min(a.y, 3), mystery, { x, y, s, dir: st.dir, rot: st.rot, variant: a.variant, pose }, 30 + k)
      })
      W.ramshorns.forEach((a, k) => {
        const st = mem(a, a.face)
        project(a.x, a.y, a.z)
        const s = (8.5 + (k % 3)) * PK
        let x = PX
        let y = PY
        let dir = a.face
        let rot = st.rot
        if (a.x > TANK.w - 1.5 || a.x < 1.5) {
          const left = a.x < 45
          rot = -1.4
          dir = left ? -1 : 1
          x = left ? X(0) + 0.42 * s : X(TANK.w) - 0.42 * s
        } else if (bedded(a)) {
          y = stand(a, 0.46, s)
          rot = 0
        } else if (Math.hypot(a.vx, a.vz) > 0.03) rot = clamp(-Math.atan2(a.vz, Math.abs(a.vx) + 0.02), -1.4, 1.4)
        st.dir = dir
        st.rot += (rot - st.rot) * Math.min(1, 2 * dt)
        put(a.y, ramshorn, { x, y, s, dir, rot: st.rot, variant: a.variant }, 40 + k)
      })
      W.spikes.forEach((a, k) => {
        project(a.x, a.y, a.z)
        const s = (k ? 38 : 44) * PK
        const slope = (A.bed(a.x + 0.6) - A.bed(a.x - 0.6)) / 1.2
        put(a.y, spike, { x: PX, y: floorAt(PX, a.y) - 0.2 * s, s, dir: a.face, rot: -a.face * Math.atan(slope), variant: a.variant }, 50 + k)
      })
      W.shrimp.forEach((a, k) => {
        const st = mem(a, a.face)
        const flick = a.state === 'flick'
        const swim = flick || a.state === 'hop' || a.state === 'steal'
        if (flick) {
          // A tail-flip: it shoots backward, facing what scared it.
          st.dir = st.tgt = a.vx > 0 ? -1 : 1
          st.rot += (clamp(Math.atan2(a.vz, Math.abs(a.vx) + 1), -0.7, 0.7) - st.rot) * Math.min(1, 14 * dt)
        } else if (swim) turn(st, a.vx, a.vz, dt, 0.8)
        else ease(st, st.tgt, 0, dt)
        project(a.x, a.y, a.z)
        const s = SHRIMP[a.variant] * PK
        put(a.y, shrimp, { x: PX, y: swim ? PY : bedded(a) ? stand(a, 0.29, s) : PY - 0.26 * s, s, dir: shown(st.dir), rot: st.rot, variant: a.variant, pose: swim ? 'swimming' : 'grazing', flick, carry: a.carry !== undefined }, 60 + k)
      })
      W.molts.forEach((a, k) => {
        project(a.x, a.y, a.z)
        put(a.y, shrimp, { x: PX, y: PY - 3, s: 14 * PK, dir: k % 2 ? 1 : -1, rot: 0.4, variant: 'molt', pose: 'empty-shell' }, 90 + k)
      })
      W.scuds.forEach((a, k) => {
        project(a.x, a.y, a.z)
        const s = 6.5 * PK
        put(a.y, scud, { x: PX, y: a.state === 'dart' ? PY : stand(a, 0.42, s), s, dir: a.face, rot: (k % 3 - 1) * 0.5, variant: a.variant, pose: a.state === 'dart' ? 'swimming-on-side' : 'curled' }, 100 + k)
      })
      W.fry.forEach(a => {
        const st = mem(a, a.face)
        turn(st, a.vx, a.vz, dt, 0.5)
        project(a.x, a.y, a.z)
        put(a.y, guppy, { x: PX, y: PY, s: 8.5 * PK, dir: shown(st.dir), rot: st.rot, variant: 'fry', wag: 0 }, 300 + st.id)
      })
      // Food: a flake bitten sheds crumbs, a flake gone is eaten.
      const now = new Set()
      for (const f of W.food) {
        const st = mem(f)
        // A flake rides the surface down when the level falls.
        project(f.x, f.y, Math.min(f.z, W.level))
        if (f.kind === 'pellet') {
          put(f.y, pellet, { x: PX, y: Math.min(PY, floorAt(PX, f.y) - 3), s: 3.4 * PK }, st.id)
          continue
        }
        now.add(f)
        const x = PX + Math.sin(time * 1.1 + st.id) * 2.5
        const was = seen.get(f)
        if (was !== undefined && f.left < was.left) crumbs.push({ x, y: PY, t: time, k: st.id })
        seen.set(f, { left: f.left, x, y: PY, t: f.t, k: st.id })
        put(f.y, flake, { x, y: PY, s: (2.6 + 1.1 * f.left) * PK, rot: Math.sin(time * 0.9 + st.id * 2) * 0.7 }, st.id)
      }
      for (const [f, was] of seen) {
        if (now.has(f)) continue
        seen.delete(f)
        if (W.clock - was.t < 39) crumbs.push({ x: was.x, y: was.y, t: time, k: was.k, last: true })
      }
      // A bead of oxygen rises from where the simulation let it go, and
      // breaks at the surface.
      for (const b of W.bubbles) {
        const st = mem(b)
        const age = W.clock - b.t
        const z = b.z + 9 * age + 4 * age * age
        if (z >= W.level) {
          if (!st.pop) {
            st.pop = true
            project(b.x, b.y, W.level)
            pops.push({ x: PX, t: time })
          }
          continue
        }
        project(b.x + Math.sin(age * 7 + st.id) * 0.3, b.y, z)
        put(b.y, bead, { x: PX, y: PY, s: (1.3 + (st.id % 3) * 0.4) * PK }, 0)
      }
    }

    function render (L, ds, dt) {
      const sc = C.sc
      SC = sc
      PEN = 0.5 / sc
      t = time
      AM = 1
      SY = WL + (TANK.h - W.level) * K
      GY = GB
      g = main
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      g.globalCompositeOperation = 'source-over'
      g.drawImage(C.bg, 0, 0)
      // A water change: the paper the water leaves shows nearly dry.
      if (SY > WL + 0.4) {
        const hh = clamp(Math.round(C.oy + SY * sc) - C.dryY, 1, C.dryH)
        g.globalAlpha = 0.95
        g.drawImage(C.dry, 0, 0, C.cw, hh, 0, C.dryY, C.cw, hh)
        g.globalAlpha = 1
      }
      g.setTransform(sc, 0, 0, sc, C.ox, C.oy)
      // Dusk: the lamp's glow goes out as the session idles.
      const dusk = clamp(night, 0, 1)
      if (dusk > 0.01) {
        const r = 300
        const rg = g.createRadialGradient(LIGHT.x, LIGHT.y + 10, 10, LIGHT.x, LIGHT.y + 10, r)
        rg.addColorStop(0, 'rgba(236,232,222,' + (0.9 * dusk) + ')')
        rg.addColorStop(0.45, 'rgba(236,232,222,' + (0.5 * dusk) + ')')
        rg.addColorStop(1, 'rgba(236,232,222,0)')
        g.fillStyle = rg
        g.fillRect(LIGHT.x - r, LIGHT.y - r, 2 * r, 2 * r + 20)
      }
      gather(ds)
      drawn = 0
      frame++
      if (frame % 900 === 0) for (const [k, e] of stamps) if (frame - e.at > 900) stamps.delete(k)
      for (let j = 0; j < 4; j++) {
        for (const s of C.sets[j]) lay(s)
        if (j === 0 && C.pearls) pearls(C.pearls, 14)
        if (j === 2) {
          furrows()
          if (C.filter) bubbles({ x: C.filter.x, y0: C.filter.y0, y1: SY })
        }
        const b = bins[j]
        b.sort((p, q) => q.yd - p.yd)
        for (const it of b) stamp(it)
        drawn += b.length
      }
      for (const s of C.sets[4]) lay(s)
      const fh = C.front.height - C.frontY
      g.drawImage(C.front, 0, C.frontY, C.front.width, fh, 0, C.frontY / sc, LW, fh / sc)
      // The surface, what floats on it, and what is on the front glass.
      for (const s of C.afloat) lay(s)
      const sf = []
      for (let x = X0 + 1; x <= LW - X0; x += 14) sf.push([x, SY + Math.sin(x * 0.07 + time * 0.9) * 0.6])
      ink(sf, 0.9, '#3c6a7c', { R: rng(8), a: 0.8, j: 0.7 })
      ink(sf.map(q => [q[0], q[1] + 2.4]), 0.5, '#3c6a7c', { R: rng(9), a: 0.35, j: 0.9 })
      if (C.filter) ripples({ x: C.filter.x })
      // The slow ecology's marks: the green film thickens and thins,
      // the clutch is there or not, the water takes the leaves' amber
      // stain, and a new tank is hazy.
      const T = W.tank
      // A snail or a pleco on the glass eats its track into the film.
      const film = C.glass.find(s => s.film)
      if (film) {
        const fg = film.c.getContext('2d')
        for (const a of W.mystery.concat(W.ramshorns, W.plecos)) {
          if (a.y > 3 && a.x > 1 && a.x < TANK.w - 1) continue
          project(a.x, a.y, a.z)
          const fx = (PX - film.x) * sc, fy = (PY - film.y) * sc
          if (fx < -8 * sc || fy < 0 || fx > film.pw || fy > film.ph) continue
          fg.save(); fg.setTransform(1, 0, 0, 1, 0, 0); fg.globalCompositeOperation = 'destination-out'; fg.globalAlpha = 0.1
          fg.beginPath(); fg.arc(Math.max(fx, 9 * sc), fy, 9 * sc, 0, TAU); fg.fill(); fg.restore()
        }
      }
      for (const s of C.glass) {
        if (s.eggs && !T.eggs) continue
        if (s.film) g.globalAlpha = clamp(0.25 + 2.2 * T.film, 0, 1)
        lay(s)
        if (s.film && T.film > 0.3) { g.globalAlpha = clamp(2 * (T.film - 0.3), 0, 1); lay(s) }
        g.globalAlpha = 1
      }
      if (T.tannin > 0.02 || T.cloud > 0.02) {
        g.save()
        g.beginPath(); g.rect(0, SY + 1, LW, LH); g.clip()
        const tint = (c, a) => { g.globalAlpha = a; g.drawImage(c, 0, 0, c.width, c.height, 0, 0, c.width / sc, c.height / sc) }
        if (T.tannin > 0.02) { g.globalCompositeOperation = 'multiply'; tint(C.amber, 0.34 * T.tannin); g.globalCompositeOperation = 'source-over' }
        if (T.cloud > 0.02) tint(C.haze, 0.32 * T.cloud)
        g.restore()
      }
      effects()
      plate(dt)
      // The grain of the paper over all, and the dusk's cool wash.
      g.setTransform(1, 0, 0, 1, 0, 0)
      // The dusk is multiplied into a copy of the grain, made again as
      // the dusk steps, so that the page is composited over once.
      g.globalCompositeOperation = 'multiply'
      if (dusk > 0.01) {
        const q = Math.round(dusk * 32)
        if (C.duskQ !== q) {
          if (!C.dusk) C.dusk = offscreen(C.cw, C.ch)
          const d = C.dusk[1]
          const k = 0.8 * q / 32
          d.setTransform(1, 0, 0, 1, 0, 0)
          d.globalCompositeOperation = 'source-over'
          d.fillStyle = 'rgb(' + Math.round(255 - 141 * k) + ',' + Math.round(255 - 125 * k) + ',' + Math.round(255 - 76 * k) + ')'
          d.fillRect(0, 0, C.cw, C.ch)
          d.globalCompositeOperation = 'multiply'
          d.drawImage(C.grain, 0, 0)
          C.duskQ = q
        }
        g.drawImage(C.dusk[0], 0, 0)
      } else g.drawImage(C.grain, 0, 0)
      g.globalCompositeOperation = 'source-over'
    }

    // The study: every so often one animal is drawn large in a ring
    // at the side of the page away from it, for a while.
    let sub = null
    let rest = 6
    let lastFn = null
    function plate (dt) {
      const flat = []
      for (const b of bins) for (const it of b) if (STUDY.has(it.fn)) flat.push(it)
      if (!sub) {
        rest -= dt
        if (rest > 0 || !flat.length || LW * C.sc < 520) return
        const hot = flat.filter(it => it.f.flare > 0.5 || it.f.carry || String(it.f.pose || '').indexOf('fall') >= 0)
        const kinds = [...new Set(flat.map(it => it.fn))].filter(fn => fn !== lastFn)
        const pool = hot.length && Math.random() < 0.6 ? hot : flat.filter(it => it.fn === kinds[Math.floor(Math.random() * kinds.length)])
        const it = pool[Math.floor(Math.random() * pool.length)] || flat[0]
        lastFn = it.fn
        sub = { fn: it.fn, k: it.k, t: 0, cx: it.f.x > LW / 2 ? X0 + 118 : LW - X0 - 118, cy: it.f.y > (WL + Z0) / 2 ? WL + 108 : Z0 - 140 }
      }
      const it = flat.find(q => q.fn === sub.fn && q.k === sub.k)
      sub.t += dt
      const u = Math.min(1, sub.t / 1.2, (13 - sub.t) / 1.2)
      if (!it || u <= 0) { sub = null; rest = 9 + Math.random() * 6; return }
      study(it, sub, u, (sub.n = (sub.n || 0) + 1) % 8 === 1)
    }

    // The furrows the devil's spikes plough, which fill in.
    function furrows () {
      const fs = W.furrows
      g.save()
      g.lineCap = 'round'
      for (let k = 1; k < fs.length; k++) {
        const a = fs[k - 1]
        const b = fs[k]
        if (a.a !== b.a || Math.abs(a.x - b.x) > 2) continue
        const fade = clamp(1 - (W.clock - b.t) / 90, 0, 1)
        const x0 = X(a.x)
        const x1 = X(b.x)
        const y0 = floorAt(x0, a.y) - 1
        const y1 = floorAt(x1, b.y) - 1
        g.globalAlpha = 0.34 * fade
        g.strokeStyle = '#a88a5c'
        g.lineWidth = 5
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke()
        g.globalAlpha = 0.4 * fade
        g.strokeStyle = SEPIA
        g.lineWidth = pen(0.5)
        g.beginPath(); g.moveTo(x0, y0 - 2.6); g.lineTo(x1, y1 - 2.6); g.stroke()
      }
      g.restore()
    }

    // Over the animals: crumbs, rings where bubbles broke, the marks of
    // tool calls and taps, the finger at the glass.
    function effects () {
      for (let k = crumbs.length - 1; k >= 0; k--) {
        const c = crumbs[k]
        const u = (time - c.t) / (c.last ? 1.4 : 0.9)
        if (u > 1) {
          crumbs.splice(k, 1)
          continue
        }
        const R = rng(700 + c.k + k)
        const n = c.last ? 9 : 5
        for (let i = 0; i < n; i++) {
          const a = R() * TAU
          const d = (3 + 9 * R()) * Math.sqrt(u)
          dot(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.7 + 7 * u * u, 0.7 + R() * 0.7, FLAKE[(c.k + i) % 4], 0.9 * (1 - u))
        }
        if (c.last) ring(c.x, c.y, 3 + 8 * u, SEPIA, 0.5 * (1 - u), pen(0.5))
      }
      for (let k = pops.length - 1; k >= 0; k--) {
        const p = pops[k]
        const u = (time - p.t) / 0.5
        if (u > 1) {
          pops.splice(k, 1)
          continue
        }
        g.save(); g.strokeStyle = '#3c6a7c'; g.globalAlpha = 0.7 * (1 - u); g.lineWidth = pen(0.5)
        g.beginPath(); g.ellipse(p.x, SY, 2 + 7 * u, 0.8 + 1.4 * u, 0, 0, TAU); g.stroke(); g.restore()
      }
      for (const m of W.marks) {
        const u = (W.clock - m.t) / 2.4
        if (u < 0 || u > 1) continue
        project(m.x, m.y, m.z)
        markRing(PX, PY, u, m.cls < 0 ? null : CLASS_HUE[((m.cls % 6) + 6) % 6])
      }
      if (finger) {
        project(finger.x, 0, finger.z)
        const b = 1 + 0.06 * Math.sin(time * 5)
        g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = INDIGO; g.globalAlpha = 0.1
        g.beginPath(); g.ellipse(PX, PY, 9 * b, 11 * b, 0, 0, TAU); g.fill(); g.restore()
        ring(PX, PY, 10 * b, PAPER, 0.7, 2.2)
        ring(PX, PY, 10 * b, INDIGO, 0.6, pen(0.8))
      }
    }

    return {
      draw,

      // A click is a tap on the glass, which startles what is near it. A
      // press held, or a drag, is a finger at the glass: the bettas come
      // and flare at it until it is let go.
      pointer (kind, x, y, down) {
        if (!C) return
        const at = () => unproject((x - C.ox) / C.sc, (y - C.oy) / C.sc)
        if (kind === 'down') press = { x0: x, y0: y, x: (x - C.ox) / C.sc, y: (y - C.oy) / C.sc, t0: time, held: false }
        else if (press && down) {
          if (!press.held && Math.hypot(x - press.x0, y - press.y0) > 6) press.held = true
          if (press.held) {
            finger = at()
            W.finger = finger
          }
        }
        if (kind !== 'up' || !press) return
        const p = press
        press = null
        if (p.held) {
          finger = null
          W.finger = null
          return
        }
        const q = unproject(p.x, p.y)
        W.tap(q.x, clamp(q.z, A.bed(q.x), W.level))
      },

      // For the live checks: the counts of the water, the animals drawn,
      // the bettas' flare, the snails falling, the surface, and the
      // school's centre on the pane.
      probe () {
        const c = flock.centre()
        project(c.x, c.y, c.z)
        return Object.assign(W.count(), {
          drawn,
          flare: Math.max(...W.bettas.map(q => q.flare)),
          falling: W.mystery.filter(a => a.state === 'fall').length,
          level: W.level,
          day: Math.round(W.tank.day * 100) / 100,
          jungle: Math.round(W.tank.jungle * 100) / 100,
          finger: !!finger,
          at: C ? [Math.round(C.ox + PX * C.sc), Math.round(C.oy + PY * C.sc)] : [0, 0]
        })
      }
    }
  }

  if (node) module.exports = { K, X0, LW, LH, WL, project: (x, y, z) => { project(x, y, z); return [PX, PY, PK] }, unproject, create }
  else (root.VizCanvas = root.VizCanvas || {}).aquarium = create
})(this)
