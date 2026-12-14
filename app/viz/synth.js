'use strict'
// A synthetic signal built from the session's numeric event stream
// (decision 0015), the sound output's samples in its place or added to
// it. Each frame yields 1024 samples at a nominal 44.1 kHz and 48 band
// magnitudes. No audio device is touched: the main process records the
// sound output and sends its samples as numbers.

;(function (root) {
  const N = 1024
  const RATE = 44100
  const TOOL_HZ = [520, 330, 660, 880, 1320, 990]
  const BANDS = 48

  const bandHz = Array.from({ length: BANDS }, (_, k) => 40 * Math.pow(12000 / 40, k / (BANDS - 1)))
  const hann = Float32Array.from({ length: N }, (_, n) => 0.5 - 0.5 * Math.cos(2 * Math.PI * n / (N - 1)))
  // Precomputed Hann-windowed DFT basis for every even sample (N/2 per band):
  // replaces 49,152 Math.cos/sin calls per frame with a tight typed dot product.
  const HALF = N >> 1
  const COS_W = new Float32Array(BANDS * HALF)
  const SIN_W = new Float32Array(BANDS * HALF)
  for (let b = 0; b < BANDS; b++) {
    const w = 2 * Math.PI * bandHz[b] / RATE
    const off = b * HALF
    for (let k = 0; k < HALF; k++) {
      const n = k << 1
      const h = hann[n]
      COS_W[off + k] = h * Math.cos(w * n)
      SIN_W[off + k] = h * Math.sin(w * n)
    }
  }

  class Synth {
    constructor () {
      this.t = 0
      this.voices = []
      this.level = { bass: 0, treble: 0, busy: 0, idle: 0 }
      this.target = { bass: 0, treble: 0, busy: 0, idle: 0 }
      // A sharper copy of bass and treble for drawing: a fast attack and a
      // slow release. level stays the clock of the simulations.
      this.vis = { bass: 0, treble: 0 }
      // The seconds since the session's last activity, as the last frame
      // gave them, 0 while the sound output drives the signal: the clock
      // of what changes while idle rather than with the simulation's
      // time, which an idle spell all but stops (gravity3d.js, evaporate).
      this.quiet = 0
      // Long-memory averaging for patient agents such as Gemini: memTau
      // is the release time constant in seconds, 0 for default behaviour.
      this.memTau = 0
      this.raw = { bass: 0, treble: 0, busy: 0, cpu: 0, idle: 0 }
      this.mem = { bass: 0, treble: 0, act: 0 }
      this.samples = new Float32Array(N)
      this.bands = new Float32Array(BANDS)
      this.flashes = []
      // Tones of the pointer (a mode without a pointer method of its
      // own), heard in every input, neither events nor beats.
      this.touches = []
      // Events so far: a renderer that keeps the count sees a beat.
      this.beats = 0
      // Rises of the sound output's loudness so far, while it drives the
      // signal alone, and the slow level a rise is measured from.
      this.rises = 0
      this.floor = 0
      this.armed = true
    }

    // frame: { n: [out_bps, in_kps, idle_s, out_rate, busy, cpu, ctx], e: [kind, cls, ...], mem?: s }
    input (frame) {
      const [outBps, inKps, idle, outRate, busy, cpu = 0] = frame.n
      const bass = Math.min(1, outBps / 2500) + Math.min(0.3, inKps / 30)
      const treble = Math.min(1, outRate / 120)
      const b = busy ? 1 : 0
      const idl = Math.max(0, idle)
      const mem = frame.mem > 0 ? frame.mem : 0
      this.memTau = mem
      this.raw.bass = bass
      this.raw.treble = treble
      this.raw.busy = b
      this.raw.cpu = cpu > 8 ? Math.min(0.6, (cpu - 8) / 80) : 0
      this.raw.idle = idl
      if (!mem) {
        this.target.bass = bass
        this.target.treble = treble
        this.target.busy = b
        this.target.idle = idl > 3 ? Math.min(1, (idl - 3) / 10) : 0
        this.quiet = idl
      } else {
        for (let i = 0; i + 1 < frame.e.length; i += 2) {
          const kind = frame.e[i]
          const kick = kind === 1 ? 0.35 : 0.55
          this.mem.act = Math.min(1, Math.max(this.mem.act + 0.18, kick))
          this.mem.bass = Math.min(1, Math.max(this.mem.bass, 0.25))
          this.mem.treble = Math.min(1, Math.max(this.mem.treble, 0.2))
        }
        this.applyMemory()
      }
      for (let i = 0; i + 1 < frame.e.length; i += 2) this.trigger(frame.e[i], frame.e[i + 1])
    }

    // Map the long-memory envelope and live readings into synth targets.
    applyMemory () {
      const tau = this.memTau
      const r = this.raw
      const m = this.mem
      this.target.bass = Math.max(r.bass, 0.78 * m.bass + 0.16 * m.act)
      this.target.treble = Math.max(r.treble, 0.5 * m.treble + 0.22 * m.act)
      this.target.busy = Math.max(r.busy, Math.min(1, 0.9 * m.act))
      const activeCpu = r.cpu > 0.05
      const idleStart = 0.5 * tau
      const idleSpan = 1.5 * tau
      const ramp = !activeCpu && r.idle > idleStart ? Math.min(1, (r.idle - idleStart) / idleSpan) : 0
      this.target.idle = Math.max(0, Math.min(1, ramp * (1 - 0.65 * m.act)))
      this.quiet = activeCpu ? 0 : Math.max(0, r.idle - tau)
    }

    trigger (kind, cls) {
      const t = this.t
      if (kind === 1) this.voices.push({ type: 'thump', t, hz: 70, amp: 0.5, life: 0.25 })
      else if (kind === 2) this.voices.push({ type: 'tool', t, hz: TOOL_HZ[cls] || 520, amp: 0.6, life: 0.45 })
      else if (kind === 3) this.voices.push({ type: 'chirp', t, from: 1800, to: 6500, amp: 0.45, life: 0.7 })
      else if (kind === 4) this.voices.push({ type: 'chirp', t, from: 6000, to: 1200, amp: 0.4, life: 0.7 })
      else if (kind === 5) this.voices.push({ type: 'wobble', t, hz: 220, amp: 0.5, life: 1.4 })
      else if (kind === 6) this.voices.push({ type: 'chirp', t, from: 8000, to: 90, amp: 0.7, life: 1.6 })
      this.flashes.push({ kind, cls, t })
      this.beats++
      if (this.voices.length > 64) this.voices.splice(0, this.voices.length - 64)
    }

    // A tone for the pointer at u across the pane, 0 the left edge and
    // 1 the right: its pitch on the bands' scale, so a band display
    // rises under the pointer, its loudness from v, 0 the top.
    touch (u, v) {
      const hz = 40 * Math.pow(12000 / 40, Math.max(0, Math.min(1, u)))
      this.touches.push({ t: this.t, hz, amp: 0.35 + 0.45 * (1 - Math.max(0, Math.min(1, v))), life: 0.5 })
      if (this.touches.length > 16) this.touches.splice(0, this.touches.length - 16)
    }

    // Levels from the sound output alone: its loudness for the bass, its
    // sample-to-sample change for the treble.
    hear (a) {
      let sq = 0
      let d = 0
      for (let n = 0; n < a.length; n++) {
        sq += a[n] * a[n]
        if (n) d += Math.abs(a[n] - a[n - 1])
      }
      this.target.bass = Math.min(1, 4 * Math.sqrt(sq / a.length))
      this.target.treble = Math.min(1, 12 * d / a.length)
      this.target.busy = 0
      this.target.idle = 0
      this.quiet = 0
    }

    // Advance by dt seconds and fill this.samples and this.bands. sound:
    // { src, s }, src 0 the sessions alone, 1 the sound output's N
    // samples s alone, 2 both added.
    step (dt, sound) {
      const a = sound && sound.src > 0 && sound.s.length === N ? sound.s : null
      const only = a && sound.src === 1
      if (only) this.hear(a)
      else if (this.memTau > 0) {
        // Asymmetric EMA: fast 1.5 s attack so short bursts register,
        // long-memory release over memTau s so silent waits stay alive.
        const up = 1 - Math.exp(-dt / 1.5)
        const down = 1 - Math.exp(-dt / this.memTau)
        const r = this.raw
        const rawAct = Math.min(1, r.bass + r.treble + r.busy + r.cpu)
        const rawTreb = Math.max(r.treble, 0.45 * r.bass + 0.5 * r.cpu)
        const ease = (cur, dst) => cur + (dst - cur) * (dst > cur ? up : down)
        this.mem.bass = ease(this.mem.bass, Math.min(1, r.bass + 0.4 * r.cpu))
        this.mem.treble = ease(this.mem.treble, Math.min(1, rawTreb))
        this.mem.act = ease(this.mem.act, rawAct)
        this.applyMemory()
      }
      this.t += dt
      const k = 1 - Math.exp(-dt * 6)
      for (const key of Object.keys(this.level)) this.level[key] += (this.target[key] - this.level[key]) * k
      for (const key of Object.keys(this.vis)) {
        const up = this.target[key] > this.vis[key]
        this.vis[key] += (this.target[key] - this.vis[key]) * (1 - Math.exp(-dt * (up ? 20 : 3)))
      }
      const L = this.level
      const t0 = this.t
      if (only) {
        if (this.armed && L.bass > this.floor + 0.15) {
          this.rises++
          this.armed = false
        } else if (L.bass < this.floor + 0.05) this.armed = true
        this.floor += (L.bass - this.floor) * (1 - Math.exp(-dt * 1.5))
      }
      this.voices = this.voices.filter(v => t0 - v.t < v.life)
      this.flashes = this.flashes.filter(f => t0 - f.t < 1.5)
      this.touches = this.touches.filter(v => t0 - v.t < v.life)
      const bassHz = 55 + 50 * Math.min(1, L.bass)
      const bassAmp = 0.06 + 0.8 * Math.min(1, L.bass) + 0.1 * L.busy
      const s = this.samples
      for (let n = 0; n < N; n++) {
        const t = t0 + n / RATE
        let y = 0
        for (const v of this.touches) {
          const age = t - v.t
          if (age >= 0 && age <= v.life) y += v.amp * Math.exp(-age / (v.life / 3)) * Math.sin(2 * Math.PI * v.hz * age)
        }
        if (only) {
          s[n] = Math.tanh(1.5 * a[n] + y)
          continue
        }
        let x = y + (a ? 1.5 * a[n] : 0) + bassAmp * Math.sin(2 * Math.PI * bassHz * t)
        x += 0.07 * L.idle * Math.sin(2 * Math.PI * 38 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.3 * t))
        x += 0.22 * L.treble * (Math.random() * 2 - 1) * (n % 2 ? 1 : -1)
        for (const v of this.voices) {
          const age = t - v.t
          if (age < 0 || age > v.life) continue
          const env = v.amp * Math.exp(-age / (v.life / 3))
          if (v.type === 'thump') x += env * Math.sin(2 * Math.PI * v.hz * age)
          else if (v.type === 'tool') x += env * (0.7 * Math.sin(2 * Math.PI * v.hz * t) + 0.3 * (Math.random() * 2 - 1))
          else if (v.type === 'wobble') x += env * Math.sin(2 * Math.PI * v.hz * t + 3 * Math.sin(2 * Math.PI * 6 * age))
          else {
            const f = v.from + (v.to - v.from) * Math.min(1, age / v.life)
            x += env * Math.sin(2 * Math.PI * f * age)
          }
        }
        s[n] = Math.tanh(x)
      }
      const inv = 4 / N
      for (let b = 0; b < BANDS; b++) {
        const off = b * HALF
        let re = 0
        let im = 0
        for (let k = 0; k < HALF; k++) {
          const v = s[k << 1]
          re += v * COS_W[off + k]
          im -= v * SIN_W[off + k]
        }
        this.bands[b] = Math.sqrt(re * re + im * im) * inv
      }
    }

    // The events since a renderer's last call, oldest first, as { kind,
    // cls }. mark: an object the renderer keeps, empty at first. The
    // sound output alone brings no events, so there each rise of its
    // loudness counts as an output event (kind 1).
    since (mark) {
      if (mark.beats === undefined) Object.assign(mark, { beats: this.beats, rises: this.rises })
      const n = Math.min(this.beats - mark.beats, this.flashes.length)
      const out = this.flashes.slice(this.flashes.length - n).map(f => ({ kind: f.kind, cls: f.cls }))
      for (let k = mark.rises; k < this.rises; k++) out.push({ kind: 1, cls: 0 })
      mark.beats = this.beats
      mark.rises = this.rises
      return out
    }

    bytes () {
      const out = new Uint8Array(N)
      for (let n = 0; n < N; n++) out[n] = Math.max(0, Math.min(255, Math.round(128 + 127 * this.samples[n])))
      return out
    }
  }

  const api = { Synth, N, BANDS }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.Synth = api
})(typeof window !== 'undefined' ? window : this)
