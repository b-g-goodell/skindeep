'use strict'
// Trails (decision 0015): Fluoddity's rule on a wrapped flow trail. The
// rule treats left and right alike, the world stays bounded at rest and
// under a busy session, a seed gives one history, a stop and a click
// select a parent, and the pointer paints flow.
const test = require('node:test')
const assert = require('node:assert/strict')
const T = require('../app/viz/trails')

const { GRID_W: W, GRID_H: H, COHORTS, RULE_LEN, DEFAULTS: P } = T

test('trails: the rule on mirrored sensors gives the mirrored steer', () => {
  const rand = T.rng(17)
  const a = new Float64Array(4)
  const b = new Float64Array(4)
  let lateral = 0
  for (let r = 0; r < 12; r++) {
    const rule = T.mutate(T.randomRule(rand), 0.8, rand)
    assert.equal(rule.length, RULE_LEN)
    for (let k = 0; k < 40; k++) {
      const [la, ll, ra, rl] = [0, 1, 2, 3].map(() => 6 * rand() - 3)
      T.steer(rule, la, ll, ra, rl, a)
      // The mirror swaps the sensors and negates their lateral parts.
      T.steer(rule, ra, -rl, la, -ll, b)
      assert.ok(Math.abs(b[0] - a[0]) < 1e-6, `axial force ${a[0]} against ${b[0]}`)
      assert.ok(Math.abs(b[1] + a[1]) < 1e-6, `lateral force ${a[1]} against ${b[1]}`)
      assert.ok(Math.abs(b[2] - a[2]) < 1e-6, `axial strafe ${a[2]} against ${b[2]}`)
      assert.ok(Math.abs(b[3] + a[3]) < 1e-6, `lateral strafe ${a[3]} against ${b[3]}`)
      lateral = Math.max(lateral, Math.abs(a[1]))
    }
    // A symmetric reading turns neither way.
    T.steer(rule, 0.7, 0.4, 0.7, -0.4, a)
    assert.ok(Math.abs(a[1]) < 1e-6 && Math.abs(a[3]) < 1e-6, `symmetric reading turns by ${a[1]}, strafes by ${a[3]}`)
  }
  assert.ok(lateral > 0.1, `the rule never turns: ${lateral}`)
})

// Every entity on the torus, every speed finite and at most the limit,
// every cell of the trail finite.
function bounded (w, what) {
  const total = w.N + T.SUB_N
  for (let i = 0; i < total; i++) {
    assert.ok(w.px[i] >= 0 && w.px[i] < W && w.py[i] >= 0 && w.py[i] < H, `${what}: entity ${i} at ${w.px[i]}, ${w.py[i]}`)
    const s = Math.hypot(w.vx[i], w.vy[i])
    assert.ok(Number.isFinite(s) && s <= w.P.MAX_SPEED + 1e-4, `${what}: entity ${i} at speed ${s}`)
  }
  for (const ch of ['tx', 'ty', 'td', 'tr', 'tg', 'tb']) {
    for (const v of w[ch]) assert.ok(Number.isFinite(v), `${what}: ${ch} ${v}`)
  }
}

test('trails: bounded and wrapped at idle, and under a heavy session with every event', () => {
  const idle = T.world({ seed: 3, n: 1500 })
  idle.calm = 1
  for (let k = 0; k < 240; k++) idle.step()
  bounded(idle, 'idle')
  assert.ok(idle.metrics().speed < 0.2, `idle speed ${idle.metrics().speed}`)

  const busy = T.world({ seed: 4, n: 1500 })
  busy.force = 2
  busy.gain = 2
  for (let k = 0; k < 480; k++) {
    if (k % 12 === 0) busy.event(1 + (k / 12) % 6, (k / 12) % 7)
    busy.step()
  }
  bounded(busy, 'busy')
  const m = busy.metrics()
  assert.ok(m.speed > 0.05, `busy speed ${m.speed}`)
})

test('trails: the grid density stays bounded by what the entities can leave', () => {
  const w = T.world({ seed: 9, n: 1500 })
  w.force = 2
  w.gain = 2
  for (let k = 0; k < 400; k++) {
    w.calm = k < 200 ? 0 : 1
    if (k % 20 === 0) w.event(1 + (k / 20) % 6, k % 6)
    w.step()
  }
  // A step leaves at most one a live entity, plus the strokes' paint,
  // and keeps at most PERSIST_IDLE of the grid.
  const each = w.N + T.SUB_N + 6 * 25
  let sum = 0
  for (const d of w.td) {
    assert.ok(d >= 0 && Number.isFinite(d))
    sum += d
  }
  assert.ok(sum > 0 && sum <= each / (1 - P.PERSIST_IDLE), `density ${sum}`)
})

test('trails: a seed gives one mutation and one history, another seed another', () => {
  const parent = T.randomRule(T.rng(5))
  const a = T.mutate(parent, 0.3, T.rng(11))
  const b = T.mutate(parent, 0.3, T.rng(11))
  const c = T.mutate(parent, 0.3, T.rng(12))
  assert.deepEqual(Array.from(a), Array.from(b))
  assert.notDeepEqual(Array.from(a), Array.from(c))
  assert.notDeepEqual(Array.from(a), Array.from(parent))
  for (let k = 0; k < RULE_LEN; k++) {
    const lim = k % 8 < 4 ? P.FREQ_LIM : P.AMP_LIM
    assert.ok(Math.abs(a[k]) <= lim, `parameter ${k}: ${a[k]}`)
  }
  const run = seed => {
    const w = T.world({ seed, n: 600 })
    for (let k = 0; k < 60; k++) {
      if (k === 10) w.event(2, 3)
      if (k === 30) w.event(3)
      w.step()
    }
    return [Array.from(w.px), Array.from(w.rules[3]), Array.from(w.goals[0])]
  }
  assert.deepEqual(run(21), run(21))
  assert.notDeepEqual(run(21), run(22))
})

test('trails: a tool call retargets its cohort and blooms it, a prompt retargets all', () => {
  const w = T.world({ seed: 6, n: 600 })
  const before = w.goals.map(g => Array.from(g))
  w.event(2, 4)
  for (let c = 0; c < COHORTS; c++) {
    if (c === 4) assert.notDeepEqual(Array.from(w.goals[c]), before[c])
    else assert.deepEqual(Array.from(w.goals[c]), before[c])
  }
  assert.equal(w.newest, 4)
  const mid = w.goals.map(g => Array.from(g))
  w.event(3)
  for (let c = 0; c < COHORTS; c++) assert.notDeepEqual(Array.from(w.goals[c]), mid[c])
  // The rules ease toward the goals, not jump.
  const r0 = Array.from(w.rules[0])
  w.step()
  const d1 = r0.reduce((s, v, k) => s + Math.abs(w.rules[0][k] - v), 0)
  const dg = r0.reduce((s, v, k) => s + Math.abs(w.goals[0][k] - v), 0)
  assert.ok(d1 > 0 && d1 < 0.1 * dg, `a step moved the rule ${d1} of ${dg}`)
})

test('trails: a stop and a click each pick a cohort as the parent', () => {
  const w = T.world({ seed: 8, n: 1200 })
  for (let k = 0; k < 120; k++) w.step()
  const c = w.select()
  assert.ok(Number.isInteger(c) && c >= 0 && c < COHORTS, `selected ${c}`)
  assert.equal(w.selected, c)
  assert.deepEqual(Array.from(w.parent), Array.from(w.rules[c]))
  assert.equal(w.hazard, 0)
  // A click on an entity picks its cohort.
  const i = 7
  const picked = w.pick(w.px[i], w.py[i])
  assert.equal(picked, w.cohort[i])
  assert.equal(w.selected, w.cohort[i])
  assert.deepEqual(Array.from(w.parent), Array.from(w.rules[picked]))
})

test('trails: the pointer brush lays flow along the drag', () => {
  const w = T.world({ seed: 10, n: 600 })
  const tx0 = Array.from(w.tx)
  const ty0 = Array.from(w.ty)
  w.brush(40, 50, 70, 50)
  let along = 0
  let across = 0
  for (let i = 0; i < w.tx.length; i++) {
    along += w.tx[i] - tx0[i]
    across += Math.abs(w.ty[i] - ty0[i])
  }
  assert.ok(along > 10, `flow along the drag ${along}`)
  assert.ok(across < 1e-3 * along, `flow across the drag ${across}`)
  assert.ok(w.td[50 * W + 55] > 0, 'the path has density')

  // The mode: a drag paints, a press without a move picks.
  const canvas = { width: 384, height: 216, getContext: () => ({}) }
  const mode = T.create(canvas)
  const sum = () => mode.world.tx.reduce((s, v) => s + v, 0)
  const s0 = sum()
  mode.pointer('down', 100, 100, true)
  mode.pointer('move', 140, 100, true)
  mode.pointer('move', 180, 100, true)
  mode.pointer('up', 180, 100, false)
  assert.ok(sum() - s0 > 5, `a drag left flow ${sum() - s0}`)
  mode.pointer('down', 200, 120, true)
  mode.pointer('up', 200, 120, false)
  const p = mode.probe()
  assert.equal(p.presses, 2)
  assert.equal(p.strokes, 1)
  assert.equal(p.picks, 1)
  assert.ok(p.selected >= 0 && p.selected < COHORTS)
  mode.pointer('wheel', 200, 120, false, 1)
})

test('trails: the mode runs as many steps a second at 15 frames a second as at 60', () => {
  const rate = (fps, busy) => {
    const canvas = { width: 384, height: 216, getContext: () => ({}) }
    const mode = T.create(canvas)
    const synth = { level: { bass: 1, treble: 0.5, busy, idle: 0 }, since: () => [] }
    for (let k = 0; k < 2 * fps; k++) mode.draw(synth, 1 / fps)
    return mode.probe().steps / 2
  }
  for (const busy of [0, 1]) {
    const slow = rate(15, busy)
    const fast = rate(60, busy)
    const want = P.STEP_HZ + busy * P.BUSY_HZ
    assert.ok(Math.abs(slow - want) <= 1 && Math.abs(fast - want) <= 1, `busy ${busy}: ${slow} steps a second at 15 fps, ${fast} at 60, want ${want}`)
  }
})

test('trails: the picture neither collapses, nor goes even, nor races', () => {
  for (const seed of [1, 2, 3]) {
    const w = T.world({ seed })
    for (let k = 0; k < 600; k++) {
      if (k === 200) w.event(2, 1)
      if (k === 300) w.event(3)
      w.step()
    }
    const m = w.metrics()
    assert.ok(m.cv > 0.5, `seed ${seed}: density cv ${m.cv}, an even sheet`)
    assert.ok(m.head < 0.5, `seed ${seed}: ${m.head} of the density in a hundredth of the cells`)
    assert.ok(m.fast < 0.3, `seed ${seed}: ${m.fast} of the entities at the limit`)
  }
})

test('trails: emergent cortical regimes progress smoothly from rest to peak, self-organize and stay bounded', () => {
  const s0 = T.stages(0)
  const s1 = T.stages(0.28)
  const s2 = T.stages(0.55)
  const s3 = T.stages(0.75)
  const s4 = T.stages(1.0)
  assert.equal(s0.eigengrau, 1)
  assert.equal(s0.turing, 0)
  assert.equal(s0.multiscale, 0)
  assert.equal(s0.callosal, 0)
  assert.equal(s0.palinopsia, 0)
  assert.ok(s1.fluid > 0.5 && s1.multiscale === 0 && s1.callosal === 0, `fluid regime ${JSON.stringify(s1)}`)
  assert.ok(s2.turing > 0.7 && s2.callosal === 0, `turing regime ${JSON.stringify(s2)}`)
  assert.ok(s3.multiscale > 0.7 && s3.callosal < 0.4, `multiscale regime ${JSON.stringify(s3)}`)
  assert.ok(s4.eigengrau === 0 && s4.fluid === 1 && s4.turing === 1 && s4.multiscale === 1 && s4.callosal === 1 && s4.palinopsia === 1, `peak regime ${JSON.stringify(s4)}`)

  // Simulation and cortical fields remain strictly bounded even at peak trip = 1 with events.
  const w = T.world({ seed: 14, n: 1500 })
  w.trip = 1
  w.force = 2
  w.gain = 2
  for (let k = 0; k < 240; k++) {
    if (k % 24 === 0) w.event(1 + (k / 24) % 6, (k / 24) % 6)
    w.step()
  }
  bounded(w, 'peak trip')
  for (let i = 0; i < w.cu.length; i++) {
    assert.ok(Number.isFinite(w.cu[i]) && Math.abs(w.cu[i]) < 1.6, `cu[${i}] ${w.cu[i]}`)
    assert.ok(Number.isFinite(w.cv[i]) && Math.abs(w.cv[i]) < 1.6, `cv[${i}] ${w.cv[i]}`)
  }

  // Genuine cortical emergence: at trip = 0.80, cu and cv develop rich
  // spatial Turing-Hopf contrast and quadrature without going flat.
  const stdOf = arr => {
    let mean = 0
    for (let i = 0; i < arr.length; i++) mean += arr[i]
    mean /= arr.length
    let sq = 0
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i] - mean
      sq += d * d
    }
    return Math.sqrt(sq / arr.length)
  }
  const bilatCorr = arr => {
    let sx = 0
    let sy = 0
    let sxx = 0
    let syy = 0
    let sxy = 0
    let n = 0
    for (let y = 0; y < H; y++) {
      const row = y * W
      for (let x = 0; x < W / 2; x++) {
        const a = arr[row + x]
        const b = arr[row + (W - 1 - x)]
        sx += a
        sy += b
        sxx += a * a
        syy += b * b
        sxy += a * b
        n++
      }
    }
    const num = sxy - (sx * sy) / n
    const den = Math.sqrt(Math.max(1e-12, (sxx - (sx * sx) / n) * (syy - (sy * sy) / n)))
    return num / den
  }

  const wTur = T.world({ seed: 19, n: 1500 })
  wTur.trip = 0.80
  for (let k = 0; k < 220; k++) wTur.step()
  const stdU = stdOf(wTur.cu)
  const stdV = stdOf(wTur.cv)
  assert.ok(stdU > 0.12 && stdV > 0.08, `emergent cortical contrast stdU=${stdU}, stdV=${stdV}`)

  // Callosal coupling at trip = 0.95 increases bilateral correlation over
  // trip = 0.30 while staying imperfect (< 0.99, dynamic rather than mirrored).
  const wLow = T.world({ seed: 23, n: 1500 })
  wLow.trip = 0.30
  const wHigh = T.world({ seed: 23, n: 1500 })
  wHigh.trip = 0.95
  for (let k = 0; k < 240; k++) {
    if (k % 40 === 0) {
      wLow.event(2, (k / 40) % COHORTS)
      wHigh.event(2, (k / 40) % COHORTS)
    }
    wLow.step()
    wHigh.step()
  }
  const corrLow = bilatCorr(wLow.cu)
  const corrHigh = bilatCorr(wHigh.cu)
  assert.ok(corrHigh > corrLow + 0.15 && corrHigh < 0.99, `callosal correlation low=${corrLow}, high=${corrHigh}`)

  // Rest (eigengrau) is lower-contrast and dimmer than active psychedelic
  // stages while staying comfortably non-blank (peak > 45).
  const stats = (trip, dim) => {
    const pix = new Uint32Array(W * H)
    T.paintCortical(w, pix, W, H, dim, trip)
    let min = 255
    let max = 0
    for (let i = 0; i < pix.length; i++) {
      const p = pix[i]
      const hi = Math.max(p & 255, (p >>> 8) & 255, (p >>> 16) & 255)
      if (hi < min) min = hi
      if (hi > max) max = hi
    }
    return { min, max, span: max - min }
  }
  const rest = stats(0, 0.78)
  const peak = stats(0.95, 1.0)
  assert.ok(rest.max > 45 && rest.max < 150, `rest peak ${rest.max}`)
  assert.ok(peak.max > rest.max + 40 && peak.span > rest.span + 40, `rest ${JSON.stringify(rest)} vs peak ${JSON.stringify(peak)}`)
})

test('trails: mode climbs in trippiness under sustained activity and falls back to rest on idle', () => {
  const canvas = { width: 640, height: 360, getContext: () => ({}) }
  const mode = T.create(canvas)
  const run = (secs, level, ev) => {
    let sent = false
    for (let k = 0; k < Math.round(secs * 30); k++) {
      mode.draw({
        level,
        since () {
          if (sent || !ev || k % 30 !== 0) return []
          sent = false
          return [ev]
        }
      }, 1 / 30)
    }
    return mode.probe()
  }
  const r0 = run(3, { bass: 0, treble: 0, busy: 0, idle: 1 })
  assert.ok(r0.trip < 0.02, `idle start trip ${r0.trip}`)
  const r1 = run(4, { bass: 0.5, treble: 0.4, busy: 0.6, idle: 0 }, { kind: 3, cls: 0 })
  assert.ok(r1.trip > 0.20 && r1.trip < 0.75, `early work trip ${r1.trip}`)
  const r2 = run(26, { bass: 1.0, treble: 1.0, busy: 1.0, idle: 0 }, { kind: 2, cls: 2 })
  assert.ok(r2.trip > 0.88, `sustained peak trip ${r2.trip}`)
  const r3 = run(22, { bass: 0, treble: 0, busy: 0, idle: 1 }, { kind: 4, cls: 0 })
  assert.ok(r3.trip < 0.05, `comedown trip ${r3.trip}`)
})

test('trails: overdrive stages, 2D medium axes and fields stay bounded and visually distinct', () => {
  const s1 = T.stages(1.0)
  const sOver = T.stages(2.2)
  assert.equal(s1.overdrive, 0)
  assert.ok(sOver.overdrive > 0.8 && sOver.overdrive <= 1, `overdrive weight ${sOver.overdrive}`)
  assert.equal(T.stages(9.0).trip, T.MAX_TRIP)

  const w = T.world({ seed: 31, n: 1200 })
  w.trip = 2.2
  w.force = 2
  w.gain = 2
  for (let k = 0; k < 180; k++) {
    if (k % 20 === 0) w.event(1 + (k / 20) % 6, (k / 20) % COHORTS)
    w.step()
  }
  bounded(w, 'overdrive')
  for (let i = 0; i < w.cu.length; i++) {
    assert.ok(Number.isFinite(w.cu[i]) && Math.abs(w.cu[i]) < 1.6, `cu[${i}] ${w.cu[i]}`)
    assert.ok(Number.isFinite(w.cv[i]) && Math.abs(w.cv[i]) < 1.6, `cv[${i}] ${w.cv[i]}`)
    assert.ok(Number.isFinite(w.psiRe[i]) && Number.isFinite(w.psiIm[i]), `psi[${i}]`)
    assert.ok(Number.isFinite(w.embryoM[i]) && Math.abs(w.embryoM[i]) <= 1.3, `embryoM[${i}] ${w.embryoM[i]}`)
  }

  // Cortical-dominant (1.9, 0.15) vs Clifford-dominant (0.15, 1.9) produce distinct non-clipped frames.
  const pixC = new Uint32Array(W * H)
  const pixB = new Uint32Array(W * H)
  w.tripCortical = 1.9
  w.tripClifford = 0.15
  w.tripMorphogen = 0.0
  T.paintCortical(w, pixC, W, H, 1.0)
  w.tripCortical = 0.15
  w.tripClifford = 1.9
  w.tripMorphogen = 0.0
  T.paintCortical(w, pixB, W, H, 1.0)
  let diff = 0
  let minB = 255
  let maxB = 0
  for (let i = 0; i < pixC.length; i++) {
    if (pixC[i] !== pixB[i]) diff++
    const p = pixB[i]
    const hi = Math.max(p & 255, (p >>> 8) & 255, (p >>> 16) & 255)
    if (hi < minB) minB = hi
    if (hi > maxB) maxB = hi
  }
  assert.ok(diff > pixC.length * 0.6, `2D axis frames barely differed: ${diff}/${pixC.length}`)
  assert.ok(minB < 45 && maxB > 180, `Clifford overdrive dynamic range min=${minB} max=${maxB}`)
})

test('trails: zero-body 3D and 4D Bragg shimmers fire strictly inside critical angle and inject medium shocks', () => {
  const w = T.world({ seed: 41, n: 600 })
  w.trip = 1.4
  w.triggerWave(96, 54, false)
  w.triggerRepulsor(96, 54)
  for (let k = 0; k < 60; k++) w.step()

  // Strictly zero output when critical cosine threshold >= 1.0 (zero ambient body leak).
  assert.equal(T.collectGlints4D(w, 1280, 720, 1.4, 1.0).length, 0)
  assert.equal(T.collectGlints3D(w, 1280, 720, 1.4, 1.0).length, 0)

  // Non-zero Bragg flashes during active waves under normal reflection cone.
  let seen4 = 0
  let seen3 = 0
  for (let k = 0; k < 24; k++) {
    w.step()
    seen4 += T.collectGlints4D(w, 1280, 720, 1.4).length
    seen3 += T.collectGlints3D(w, 1280, 720, 1.4).length
  }
  assert.ok(seen4 > 0, `expected 4D ghost Bragg glints, got ${seen4}`)
  assert.ok(seen3 > 0, `expected 3D ghost bait-ball Bragg glints, got ${seen3}`)

  // Shimmer-to-medium wake shockwaves perturb cu/cv and increment shocks.
  const before = w.cu[54 * W + 96]
  const shocks0 = w.shocks
  w.injectShock(96, 54, 0.9, 0)
  assert.equal(w.shocks, shocks0 + 1)
  assert.ok(Math.abs(w.cu[54 * W + 96] - before) > 0.05, 'injectShock did not perturb cortical field')
})

test('trails: equiluminant V4 DKL vectors are Rec.709 isoluminant', () => {
  const yLM = 0.2126 * T.DKL_LM[0] + 0.7152 * T.DKL_LM[1] + 0.0722 * T.DKL_LM[2]
  const yS = 0.2126 * T.DKL_S[0] + 0.7152 * T.DKL_S[1] + 0.0722 * T.DKL_S[2]
  assert.ok(Math.abs(yLM) < 1e-3, `DKL_LM luminance leak ${yLM}`)
  assert.ok(Math.abs(yS) < 1e-3, `DKL_S luminance leak ${yS}`)
})

test('trails: pointer hover updates foveal gaze without picks and wheel steers 2D overdrive', () => {
  const canvas = { width: 640, height: 360, getContext: () => ({}) }
  const mode = T.create(canvas)
  const p0 = mode.probe()
  mode.pointer('move', 40, 40, false)
  mode.pointer('move', 580, 320, false)
  const p1 = mode.probe()
  assert.equal(p1.presses, p0.presses)
  assert.equal(p1.strokes, p0.strokes)
  assert.equal(p1.picks, p0.picks)
  assert.ok(mode.world.saccadePulse > 0.5, `expected saccade collapse pulse on large hover jump, got ${mode.world.saccadePulse}`)

  // Wheel toward user (negative delta) boosts overdrive and tilts 2D axes.
  for (let k = 0; k < 6; k++) mode.pointer('wheel', 540, 60, false, -1)
  mode.draw({ level: { bass: 0.6, treble: 0.6, busy: 0.6, idle: 0 }, since: () => [] }, 1 / 30)
  const p2 = mode.probe()
  assert.ok(p2.wheelBoost > 0.7, `expected positive wheelBoost, got ${p2.wheelBoost}`)
  assert.ok(p2.tripClifford > 0 || p2.tripCortical > 0, `expected steered 2D axes ${JSON.stringify(p2)}`)
})

test('trails: billowing cloth membrane evolves smooth anisotropic folds and stays bounded', () => {
  const rest = T.world({ seed: 51, n: 600 })
  rest.trip = 0
  for (let k = 0; k < 40; k++) rest.step()
  let restMax = 0
  for (let i = 0; i < rest.clothS.length; i++) restMax = Math.max(restMax, Math.abs(rest.clothS[i]))
  assert.ok(restMax < 0.05, `cloth did not stay quiet at rest: ${restMax}`)

  const w = T.world({ seed: 52, n: 600 })
  w.trip = 1.3
  w.gustCloth(96, 54, 1.4)
  for (let k = 0; k < 90; k++) w.step()

  let maxAbs = 0
  let sum = 0
  let sq = 0
  let cov = 0
  for (let y = 0; y < H; y++) {
    const row = y * W
    for (let x = 0; x < W; x++) {
      const a = w.clothS[row + x]
      const b = w.clothS[row + ((x + 1) % W)]
      assert.ok(Number.isFinite(a) && Math.abs(a) < 2.5, `clothS unbounded: ${a}`)
      if (Math.abs(a) > maxAbs) maxAbs = Math.abs(a)
      sum += a
      sq += a * a
      cov += a * b
    }
  }
  const n = W * H
  const mean = sum / n
  const vari = sq / n - mean * mean
  const corr = (cov / n - mean * mean) / Math.max(1e-9, vari)
  assert.ok(maxAbs > 0.15, `cloth failed to billow: maxAbs=${maxAbs}`)
  assert.ok(corr > 0.85, `cloth heightfield is not smooth: lag-1 corr=${corr}`)
})

test('trails: anamorphic shot-silk specular and Whitney fold shading carve fold shadows and highlight catenaries', () => {
  const w = T.world({ seed: 57, n: 600 })
  w.trip = 1.25
  w.gustCloth(96, 54, 1.6)
  for (let k = 0; k < 90; k++) w.step()

  const wSilk = T.evalSilkSpecular(w, 1.25, 1.0)
  assert.ok(wSilk > 0.9, `expected full silk weight at trip 1.25, got ${wSilk}`)
  let minSh = 1
  let maxSpec = 0
  let maxRefl = 0
  let maxCoat = 0
  for (let i = 0; i < w.clothShadow.length; i++) {
    const sh = w.clothShadow[i]
    const sp = Math.max(w.clothSpecR[i], w.clothSpecG[i], w.clothSpecB[i])
    const rf = Math.hypot(w.clothReflX[i], w.clothReflY[i])
    const ct = w.clothCoat[i]
    assert.ok(Number.isFinite(sh) && sh >= 0.12 && sh <= 1.25, `clothShadow[${i}]=${sh}`)
    assert.ok(Number.isFinite(sp) && sp >= 0, `clothSpec[${i}]=${sp}`)
    assert.ok(Number.isFinite(rf) && Number.isFinite(ct) && ct >= 0 && ct <= 1.001, `clothCoat[${i}]=${ct}`)
    if (sh < minSh) minSh = sh
    if (sp > maxSpec) maxSpec = sp
    if (rf > maxRefl) maxRefl = rf
    if (ct > maxCoat) maxCoat = ct
  }
  assert.ok(minSh < 0.48, `expected deep velvet drapery fold creases, minShadow=${minSh}`)
  assert.ok(maxSpec > 85, `expected crisp anamorphic specular ribbons, maxSpec=${maxSpec}`)
  assert.ok(maxRefl > 4.0, `expected anamorphic live reflection displacement, maxRefl=${maxRefl}`)
  assert.ok(maxCoat > 0.30, `expected grazing Fresnel organza coat, maxCoat=${maxCoat}`)

  // Deforming clothS alone measurably shifts rendered pixels while td/cu/cv stay fixed.
  const pixA = new Uint32Array(W * H)
  const pixB = new Uint32Array(W * H)
  T.paintCortical(w, pixA, W, H, 1.0, 1.25)
  for (let i = 0; i < w.clothS.length; i++) w.clothS[i] = -w.clothS[i]
  T.paintCortical(w, pixB, W, H, 1.0, 1.25)
  let changed = 0
  for (let i = 0; i < pixA.length; i++) if (pixA[i] !== pixB[i]) changed++
  assert.ok(changed > pixA.length * 0.55, `cloth curvature inversion changed only ${changed}/${pixA.length} px`)
})
