'use strict'
// Local attraction and repulsion form colored cells and flowing filaments.
// Inspired by Fluoddity's emergent particles, with an independent simulation.
;(function (root) {
  const COLORS = ['#ff557d', '#ffb44f', '#dbf56b', '#56e6b2', '#62bafa', '#c181ff']
  const RGB = COLORS.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)))
  const RANGE = 0.105
  const wrap = (x, n) => ((x % n) + n) % n
  const delta = (x, n) => x - Math.round(x / n) * n

  function limit (p) {
    const speed = Math.hypot(p.vx, p.vy)
    if (speed > 0.35) {
      p.vx *= 0.35 / speed
      p.vy *= 0.35 / speed
    }
  }

  function world (aspect0, filaments, random = Math.random, count = 1200) {
    let aspect = aspect0
    const p = Array.from({ length: count }, (_, i) => ({ x: random() * aspect, y: random(), vx: 0, vy: 0, kind: i % COLORS.length }))
    let clock = 0
    let pulse = 0
    let pointer = null
    const ax = new Float32Array(count)
    const ay = new Float32Array(count)
    const next = new Int32Array(count)
    const ny = Math.floor(1 / RANGE)
    let nx = Math.max(3, Math.floor(aspect / RANGE))
    let heads = new Int32Array(nx * ny)

    function step (dt, energy) {
      const h = Math.min(1 / 60, Math.max(0, dt))
      clock += h
      pulse *= Math.exp(-h / 2)
      heads.fill(-1)
      for (let i = 0; i < count; i++) {
        const a = p[i]
        const cell = Math.min(ny - 1, Math.floor(a.y * ny)) * nx + Math.min(nx - 1, Math.floor(a.x / aspect * nx))
        next[i] = heads[cell]
        heads[cell] = i
      }
      for (let i = 0; i < count; i++) {
        const a = p[i]
        const cx = Math.floor(a.x / aspect * nx)
        const cy = Math.floor(a.y * ny)
        let fx = 0
        let fy = 0
        for (let sy = -1; sy <= 1; sy++) {
          for (let sx = -1; sx <= 1; sx++) {
            let j = heads[wrap(cy + sy, ny) * nx + wrap(cx + sx, nx)]
            while (j !== -1) {
              if (i !== j) {
                const b = p[j]
                const x = delta(b.x - a.x, aspect)
                const y = delta(b.y - a.y, 1)
                const d2 = x * x + y * y
                if (d2 > 1e-12 && d2 < RANGE * RANGE) {
                  const d = Math.sqrt(d2)
                  const r = d / RANGE
                  const diff = wrap(b.kind - a.kind, COLORS.length)
                  const attraction = diff === 0 ? 0.32 : diff === 1 ? 0.21 : diff === 5 ? -0.08 : -0.16
                  const f = r < 0.22 ? (r / 0.22 - 1) * 2.4 : attraction * (1 - Math.abs(2 * (r - 0.22) / 0.78 - 1))
                  fx += f * x / d
                  fy += f * y / d
                  if (filaments && diff === 0) {
                    fx += 0.7 * (b.vx - a.vx)
                    fy += 0.7 * (b.vy - a.vy)
                  }
                }
              }
              j = next[j]
            }
          }
        }
        if (filaments) {
          // A slowly changing incompressible flow carries the strands.
          const t = clock * 0.12
          const x = a.x / aspect * Math.PI * 4
          const y = a.y * Math.PI * 4
          fx += 0.6 * Math.sin(y + t) * Math.cos(x - t * 0.7)
          fy -= 0.6 * Math.cos(y + t) * Math.sin(x - t * 0.7) / aspect
          // A second octave at 1.5 times the frequency, which still wraps,
          // at 0.4 of the amplitude, with its own drift.
          const u = clock * 0.17 + 1.3
          const x2 = a.x / aspect * Math.PI * 6
          const y2 = a.y * Math.PI * 6
          fx += 0.24 * Math.sin(y2 - u) * Math.cos(x2 + u * 0.8)
          fy -= 0.24 * Math.cos(y2 - u) * Math.sin(x2 + u * 0.8) / aspect
        }
        if (pointer) {
          const x = delta(a.x - pointer.x, aspect)
          const y = delta(a.y - pointer.y, 1)
          const d = Math.hypot(x, y)
          if (d > 1e-5 && d < 0.22) {
            const f = (1 - d / 0.22) * 5
            fx += f * x / d
            fy += f * y / d
          }
        }
        ax[i] = fx
        ay[i] = fy
      }
      const drive = 0.35 + 0.65 * energy + 0.3 * pulse
      const damp = Math.exp(-h * 7)
      for (let i = 0; i < count; i++) {
        const a = p[i]
        a.vx = (a.vx + ax[i] * h * drive) * damp
        a.vy = (a.vy + ay[i] * h * drive) * damp
        limit(a)
        a.x = wrap(a.x + a.vx * h, aspect)
        a.y = wrap(a.y + a.vy * h, 1)
      }
    }
    return {
      p,
      step,
      excite () { pulse = Math.min(2, pulse + 0.5) },
      // The pane's aspect changed: keep each particle's place as a
      // fraction of the width, and the counts.
      rescale (next) {
        const k = next / aspect
        for (const a of p) a.x = wrap(a.x * k, next)
        if (pointer) pointer.x = wrap(pointer.x * k, next)
        aspect = next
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

  // A trail of this many seconds of a particle's velocity, capped, in
  // the filaments' strokes.
  const TRAIL = 0.08

  function create (canvas, env, filaments = false) {
    const g = canvas.getContext('2d')
    let sim = null
    let width = 0
    let height = 0
    let activity = 0
    let presses = 0
    // Time since the last fade fill, owed to the canvas.
    let owed = 0
    // The halo sprites of a pane's particle radius, one per colour.
    let halo = null
    let haloR = 0
    const mark = {}

    function sized () {
      const w = canvas.width
      const h = canvas.height
      if (w < 4 || h < 4) return false
      if (w !== width || h !== height) {
        width = w
        height = h
        // A resize keeps the particles, moved with the aspect.
        if (sim) sim.rescale(w / h)
        else sim = world(w / h, filaments)
        g.fillStyle = '#000'
        g.fillRect(0, 0, w, h)
      }
      return true
    }

    // Soft halos: a radial gradient of about exp(-4 d^2) out to 4 r, one
    // canvas per colour, built once per radius. None without a document.
    function sprites (r) {
      if (typeof document === 'undefined') return null
      if (halo && haloR === r) return halo
      const half = Math.ceil(4 * r) + 1
      halo = RGB.map(rgb => {
        const c = document.createElement('canvas')
        c.width = c.height = 2 * half
        const k = c.getContext('2d')
        const grad = k.createRadialGradient(half, half, 0, half, half, 4 * r)
        for (let i = 0; i <= 8; i++) grad.addColorStop(i / 8, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${i === 8 ? 0 : Math.exp(-4 * (i / 8) * (i / 8)).toFixed(4)})`)
        k.fillStyle = grad
        k.fillRect(0, 0, 2 * half, 2 * half)
        c.half = half
        return c
      })
      haloR = r
      return halo
    }

    return {
      draw (synth, dt) {
        if (!sized()) return
        const w = width
        const h = height
        for (const e of synth.since(mark)) if (e.kind !== 1) sim.excite()
        const level = synth.level
        // The eased envelope, when the synthesiser has one, for the bass
        // and treble.
        const V = synth.vis || level
        const bass = V.bass ?? level.bass
        const treble = V.treble ?? level.treble ?? 0
        const idle = level.idle ?? 0
        // Idle calms the drive.
        const target = Math.min(1, 0.7 * bass + 0.3 * level.busy) * (1 - 0.5 * idle)
        activity += (target - activity) * (1 - Math.exp(-dt * 2))
        let left = Math.min(0.1, dt)
        while (left > 0) {
          const step = Math.min(left, 1 / 60)
          sim.step(step, activity)
          left -= step
        }
        // Filaments fade by alpha owed: a fill only once the owed fraction
        // reaches 0.1, so a slow fade is not lost to 8-bit rounding, and
        // the fade a second does not depend on the frame rate. Chromatic
        // fades every frame. Idle lengthens the trails.
        owed += dt
        const rate = (filaments ? 2.5 : 7) * (1 - 0.4 * idle)
        const owe = 1 - Math.exp(-rate * owed)
        g.globalCompositeOperation = 'source-over'
        g.globalAlpha = 1
        if (!filaments || owe >= 0.1) {
          g.fillStyle = `rgba(0, 0, 0, ${owe})`
          g.fillRect(0, 0, w, h)
          owed = 0
        }
        const r = Math.max(0.8, h / 500)
        const sp = sprites(r)
        // The halos add light.
        g.globalCompositeOperation = 'lighter'
        if (sp) {
          g.globalAlpha = 0.25
          for (const p of sim.p) {
            const c = sp[p.kind]
            g.drawImage(c, Math.round(p.x * h - c.half), Math.round(p.y * h - c.half))
          }
        } else {
          for (let kind = 0; kind < COLORS.length; kind++) {
            g.fillStyle = COLORS[kind]
            g.globalAlpha = 0.12
            g.beginPath()
            for (const p of sim.p) if (p.kind === kind) {
              g.moveTo(p.x * h + 3 * r, p.y * h)
              g.arc(p.x * h, p.y * h, 3 * r, 0, Math.PI * 2)
            }
            g.fill()
          }
        }
        // The cores screen, so dense cells of one colour keep their hue.
        // They dim a little at idle and shine with the treble.
        g.globalCompositeOperation = 'screen'
        g.globalAlpha = Math.min(0.95, 0.8 + 0.12 * treble) * (1 - 0.3 * idle)
        g.lineWidth = 2 * r
        g.lineCap = 'round'
        const reach = 12 * r
        for (let kind = 0; kind < COLORS.length; kind++) {
          g.fillStyle = COLORS[kind]
          g.strokeStyle = COLORS[kind]
          g.beginPath()
          if (filaments) {
            // A segment back along the velocity, as long as the speed.
            for (const p of sim.p) if (p.kind === kind) {
              let dx = p.vx * h * TRAIL
              let dy = p.vy * h * TRAIL
              const len = Math.hypot(dx, dy)
              if (len > reach) {
                dx *= reach / len
                dy *= reach / len
              }
              g.moveTo(p.x * h, p.y * h)
              g.lineTo(p.x * h - dx, p.y * h - dy)
            }
            g.stroke()
          } else {
            for (const p of sim.p) if (p.kind === kind) {
              g.moveTo(p.x * h + r, p.y * h)
              g.arc(p.x * h, p.y * h, r, 0, Math.PI * 2)
            }
            g.fill()
          }
        }
        g.globalAlpha = 1
        g.globalCompositeOperation = 'source-over'
      },
      probe () { return { presses, particles: sim ? sim.p.length : 0 } },
      pointer (kind, x, y, down) {
        if (!sized()) return
        if (kind === 'down' && down) {
          presses++
          sim.poke(x / height, y / height)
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
