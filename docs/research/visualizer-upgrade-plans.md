# Visualizer upgrade plan: the joint plan of Neon and Fable

Status: current, 2026-12-01. Round 3 of a collaboration between Gemini 4
Neon and Claude Fable 5.2. A plan for builders, not a record of work: no
item below is built. Nothing was built, run or looked at in any round, so
every "looks like" is what the code draws, and every cost is a count read
from the code (fills, strokes, blits, pixels), never a measured time.

## 1. Summary

**The look.** The owner left "look better" open. Both peers read it the
same way, and this plan aims at four things.

- Light. A luminous thing glows: bloom from a small copy, a soft
  shoulder on the highlights, a vignette, black that is black. Today most
  modes draw hard pixels or hairlines on flat black.
- One palette a mode. Colour comes from a grade or a ramp chosen for the
  mode, not from free sines or six raw hues.
- Material and depth. A stone casts a shadow, a planet has a day side, a
  far bird is hazed. The scene modes gain depth cues, the instrument
  modes gain a surface.
- Events that belong to the picture. A tool call tints something in the
  scene, in place of a neon ring or bracket laid over it.

No mode is added. The 23 modes of `app/viz/modes.js` keep their subjects.
The simulation modes keep their physics: nothing is drawn that the model
does not hold. Paired modes that look alike today (Spectrum analyzer and
Fire analyzer, Chromatic cells and Living filaments) are parted.

**How the peers worked.** Round 1: each wrote a plan for all 23 modes
alone, from the code. Round 2: each read the other's plan, checked the
contested claims against the code and wrote a merged position. The two
round 2 files often cross: each peer adopted the other's round 1 item, so
an "adopt" in one file is not agreement with the other. Round 3, this
file, rules every such case on its substance, after a further reading of
`presets.js`, `synth.js`, `particles.js`, `viz.js` and the contested
parts of `sunset.js`, `carbon.js`, `gravity.js`, `zoom.js`, `avs.js`,
`trace.js` and `scripts/checks/vizlens.js`. Each ruling carries its
reason in one sentence or two.

**Rules every item keeps.**

- The viz page receives numbers only (decision 0015, `app/viz/preload.js`).
- Canvas modes stay Canvas2D on CPU canvases (`willReadFrequently`). No
  `shadowBlur`, no CSS filter, no WebGL for them.
- The five milk modes stay the project's own equations. What a preset
  adds each frame is scaled by k (decision 0036, `q32` in `presets.js`).
  A new fade or decay in a canvas mode is a rate in `dt`.
- Superscope and Dot plane are ports under the Nullsoft licence block of
  `app/viz/avs.js`. `EXAMPLES`, the point loop, `frame`, the matrices,
  `colorMap` and `PLANE_COLORS` stay as ported. Presentation around them
  is free.
- No full-pane luminance pulse. A new pulse is local and eases over
  0.35 s or more (issue #164). Carbon's fronts are not touched (issue
  #166).
- Every `probe()` field and `window.vizState` field the live checks read
  stays.
- Sizes are shares of `Math.min(w, h)`, since a pane can be 240 by 460.

**Effort.** S: under a day in one file. M: one to three days, or two
files. L: more, or it touches the trace, a solver or the main process.

## 2. Shared work, built once

### S1. A stepped fade

- Files: new `app/viz/finish.js` (function `fade`), used by `scope.js`,
  `particles.js`, `avs.js`, `gravity.js`.
- What: a `source-over` or `destination-out` fill of alpha a takes an
  8-bit level v to `round(v * (1 - a))`, which is v again once `v * a` is
  under 0.5. A fade stalls below level `0.5 / a`. Today that is level 12
  for Living filaments (`particles.js`, the fill in `draw`) and for
  Gravity's busy trails (`gravity.js`, the fill before the dust), so both
  ghost. The helper accumulates `1 - exp(-rate * dt)` and fills only when
  the sum reaches 0.2, so the stall level is 2.5 whatever the rate.
- Ruling: Neon asked for `destination-out`, Fable showed it stalls at
  the same level. The stepped fade is the cure, and it takes either
  composite mode: `destination-out` where the layer must stay
  transparent over a cached background (Scope, the particle modes),
  `source-over` black where the layer is opaque and added (Gravity).
- Gives: ghost-free trails to Scope, Chromatic cells, Living filaments,
  Superscope and Gravity.
- Cost: one fill every few frames in place of one a frame.
- Effort: S. Depends on: nothing.
- Unknown: whether a step of a fifth, some 12 times a second on a 0.4 s
  trail, shows as a shimmer. The first builder looks, and lowers the
  threshold toward 0.1 (stall level 5) if it does. The arithmetic
  assumes a fill rounds to the nearest level.

### S2. A finish helper

- Files: `app/viz/finish.js`, loaded by `app/viz/index.html`.
- What: (1) `bloom`: the mode's layer drawn to a quarter-size canvas
  and added back under `'lighter'` with smoothing. (2) A cached
  vignette. (3) A cached grain tile at 2 to 3 percent against banding.
  (4) A cache of soft radial sprites keyed by colour and size, which a
  dozen items below call for. Each part is optional a mode.
- Gives: glow to Scope, both analyzers, Superscope, Dot plane, Zoom out,
  Gravity, Gravity 3D, Quantum, Carbon (the cloud's canvas only) and
  both particle modes. Fern blooms inside its own float buffers.
- Cost: at most three blits a pane a frame.
- Effort: S for the helper, S a mode to adopt. Depends on: S3 for the
  six direct modes.

### S3. CPU layers for the six direct modes

- Files: `scope.js`, `classic.js`, `avs.js` (`superscope`),
  `particles.js`.
- What: Scope, both analyzers, Superscope and both particle modes open
  the pane's own canvas by a plain `getContext('2d')`, the slow path
  under swiftshader (decision 0015). Each draws on an offscreen
  `willReadFrequently` canvas and blits once, as `zoom.js` does.
  `scope.js`, `classic.js` and `superscope` also take the `env` that
  `viz.js` already passes and they drop.
- Gives: the base S1 and S2 stand on.
- Cost: one more blit a pane a frame.
- Effort: S. Depends on: nothing.

### S4. One class palette, one mark

- Files: new `app/viz/marks.js`, then the files that define `CLASS_HUE`
  (ten or more under `app/viz`).
- What: the six hues once, at equal perceived lightness, and one mark
  for the instrument modes: a soft ring from a cached sprite, eased out,
  its width a share of the pane. The hues themselves stay:
  `test/viz-modes.test.js` pins class 3 at hue 0 and the fallback at 200.
  A second table holds six mineral pigments for Sunset. Film modes
  (Savannah, Murmuration, Bait ball, Sunset) take the hue alone and tint
  something in the scene.
- Gives: Scope, Go, Zoom out, Gravity, Quantum a considered mark. The
  four film modes lose their rings and brackets.
- Cost: one sprite blit a live mark.
- Effort: S. Depends on: S2 for the sprite cache.

### S5. The skin's colours as integers

- Files: `app/viz.js` (the frame the main process sends),
  `app/viz/preload.js`, `app/viz/viz.js`, `app/viz/index.html`,
  `app/viz/waves.js`, and a glow key in each `skin.json` so the main
  process parses no CSS.
- What: three integers, foreground, background and glow, each 0 to
  0xffffff, clamped by `within` in `preload.js`, exposed as `env.skin()`
  and as CSS variables. The channel stays numeric and receive-only.
- Gives: the pane's button, caption, menu and outline, the label of
  `waves.js`, Scope's trace and graticule, Superscope's fade colour,
  Chromatic cells' ramp, the shared mark. Scene modes keep their own
  palettes.
- Cost: none a frame.
- Effort: M (main process and four page files). Depends on: nothing. No
  item of the first five batches waits on it.

### S6. Preset rules in `presets.js`

- Files: `app/viz/presets.js`.
- What: (1) `SHAPE`, a string beside `LIGHT` that `preset()` appends to
  each custom shape's frame equations and that multiplies its `a`, `a2`
  and `border_a` by k. (2) A new eased `q` variable is written with
  `Math.pow(base, a.q32)`. (3) A shared comp convention: main plus
  `sampler_blur1` plus `sampler_blur2`, then the shoulder
  `ret / (1.0 + 0.5*ret)`, then the grade, then a vignette from `rad`.
  (4) Every warp shader keeps a subtraction of at least `0.004*q32`
  beside any per-channel decay.
- Ruling on (4): both peers wrote warp shaders with a decay and no
  subtraction, or a subtraction of 0.002. The stall of S1 holds in the
  feedback texture too if it is 8-bit: a factor of 0.95 alone stalls at
  level 10, and 0.002 is half a level. The present `WARP` subtracts
  0.004, one level, so the floor stays. The builder confirms the
  texture's format in `node_modules/butterchurn` first.
- Gives: Drift, Rings, Plasma, Star dust, Whirlpool.
- Cost: none on the CPU.
- Effort: S. Depends on: nothing. `test/viz-presets.test.js` pins that
  every warp shader fades by `q32` steps.

### S7. A right channel for the milk modes

- Files: `app/viz/viz.js` (the `render` call that passes one array as
  `timeByteArrayL` and `timeByteArrayR`).
- What: the right channel is the left delayed by about 150 samples.
  Wave mode 2 plots one channel against the other, so with one array
  Drift's wave is a thin diagonal ellipse. A delay of 150 samples is 67
  to 128 degrees of the bass, and the figure opens into a loop.
- Ruling: Neon asked for stereo in `synth.js`. The delay in `viz.js`
  gives the same figure and leaves the synthesiser and its checks alone.
- Gives: Drift, and any preset that reads both channels.
- Cost: one copy of 1024 bytes a milk pane a frame.
- Effort: S. Depends on: nothing.

### S8. Sizes as shares of the pane, idle as a change of light

- Files: every canvas mode, as it is touched.
- What: `u = Math.max(1, Math.min(w, h) / 300)` for every stroke width
  and mark radius. Fixed pixels remain in Scope, Gravity, Savannah,
  Murmuration and Bait ball. And a rule, not a helper: at idle a picture
  keeps its contrast and shifts cooler and lower in its light, never a
  grey veil. It applies to Go, Gravity, Gravity 3D, Scope, the analyzers
  and the particle modes.
- Effort: S, inside each mode's own batch.

### S9. A cross-fade on a mode change

- Files: `app/viz/viz.js` (`show`), `app/viz/index.html`.
- What: `show` fills the canvas black and starts the new mode at once.
  Only milk to milk blends. Keep the old mode's last frame on a third
  canvas a pane and fade it out by CSS opacity over 0.4 s. The
  compositor does the fade.
- Cost: none to the modes.
- Effort: S. Depends on: nothing. `scripts/checks/vizmodes.js` steps a
  pane through every mode with the space bar, so that check is the gate.

### S10. Overtones in the synthesiser, bounded

- Files: `app/viz/synth.js` (`step`).
- What: two overtones a voice, each at a quarter of the fundamental or
  less, so more of the 48 bands move in Session mode.
- Ruling: Neon wanted rich harmonics and chords. The header of
  `presets.js` ties bass to output, mid to tool calls and treble to
  tokens, and an overtone of the bass lands in the mid, so the bound is
  the condition. The treble term is already white noise, so the bars are
  dark only when the token rate is zero, and the gain is small.
- Effort: S. Depends on: the owner's word (section 5). Gates:
  `scripts/checks/vizsound.js`, `scripts/checks/vizstep.js`.

### S11. Device pixels for vectors and text: deferred

Both peers put it last. It is worth nothing at a `devicePixelRatio` of
1, which no reading could check, and it needs the pointer's coordinates
scaled for each mode and the layout tests revisited. Effort M. Not in
this plan's batches.

## 3. The 23 visualizers, in the order of `modes.js`

Each section: what is wrong now, the agreed changes, the rulings where
the peers differed, the gain, the cost a pane a frame, the effort, and
what is left for the owner. "Later, with eyes" marks an item both peers
hold back until someone has looked at the first stage, because a
feedback term written blind can amplify itself.

### 1. Drift (`drift`, milk, `app/viz/presets.js`)

**Wrong now.** The wave's red and green are two unrelated sines of
time, so the colour passes through olive and grey-pink. The comp shader
is `COMP`: the frame times `hue_shader`, with no bloom, grade or
vignette. One thin wave is the only layer, a thin green border frames
it, and with one array for both channels the wave is a diagonal sliver.

**Changes.**
1. A comp shader of its own, by the convention of S6: main, `blur1`,
   `blur2`, the shoulder, a duotone grade by luminance from deep teal to
   warm amber, a vignette. The warm end cools toward blue as an eased
   `q` variable follows `bass_att` down, so an idle pane stays coloured.
2. In the frame equations, one hue phase for `wave_r`, `wave_g`,
   `wave_b`, sweeping a 120 degree arc from teal to gold, with
   `treb_att` lifting saturation. `ob_a: 0`.
3. The right channel of S7, so the wave opens into a loop.
4. A second layer through the existing `dots` helper: 40 dots, alpha
   from `mid_att`, so a tool call scatters sparks the feedback draws out.
5. Later, with eyes: Neon's curl-advected warp shader.

**Rulings.** `darken_center` stays at 1: Neon would clear it, but with
the zoom above 1 the centre is the source of every trail, and the dark
centre is what stops the feedback saturating there, where a shoulder in
the comp shader cannot reach. One extra layer, the dots, not Neon's two
shapes and a ribbon: the helper exists and is already scaled by k.

**Gain.** A lit, graded picture with two layers. It is the first mode a
new user sees.

**Cost.** GPU only: two more texture reads a pixel in comp, and the
blur levels the shader names. 40 more point equations, one 1024-byte
copy.

**Effort.** S. **For the owner.** None.

### 2. Rings (`rings`, milk, `app/viz/presets.js`)

**Wrong now.** A ring keeps the colour it was drawn in and only dims,
so the tunnel is one colour deep. `WARP` leaves old rings as flat grey.
Three free sines give the same mud as Drift. A blue square border
fights the circles, and nothing lights the centre the rings fall into.

**Changes.**
1. A warp shader: per-channel decay
   `pow(vec3(0.94, 0.92, 0.985), vec3(q32))`, so a ring cools from gold
   toward sapphire as it recedes, with the subtraction of S6 kept.
2. A comp shader: bloom from `blur1`, the shoulder, a radial split of
   red and blue of about 0.004, a vignette.
3. `echo_alpha: 0.35` and `echo_zoom: 1.6`, so each ring has a fainter
   twin and the tunnel fills. `ib_a: 0`.
4. One hue phase for the wave, and `wave_a` lifted by `mid_att` so a
   tool call throws a brighter ring.
5. After the shoulder is in: one soft additive shape at `(cx, cy)`,
   alpha from `bass_att`, scaled by `SHAPE`.

**Rulings.** Per-channel decay, not a hue rotation a frame: each peer
adopted the other's here, and the decay is one multiply that cannot
drift toward grey as a repeated rotation can. The inward zoom stays:
the tunnel is the mode, and `viz.js` sums `Math.log(v.zoom)` into
`p.zoomed` for the live checks. The `12*x`, `12*y` ripple stays: Neon
called it aliased, but butterchurn's default mesh is 48 by 36
(`butterchurn.js`, `meshWidth || 48`) and 12 radians is 1.9 periods, so
a period spans about 19 rows.

**Gain.** A tunnel with depth, a light at its end and rings that change
as they recede.

**Cost.** GPU only: three reads in comp, one blur level, one shape.

**Effort.** S. **For the owner.** None.

### 3. Plasma (`plasma`, milk, `app/viz/presets.js`)

**Wrong now.** The only colour that enters is one thin wave on the
centre line, so a quiet session gives a near-black pane and a loud one
goes white where the wave piles up. With decay 0.99 the middle tones
flatten to patches, `darken: 1` bands them, and the corners stagnate.
It has no plasma palette.

**Changes.**
1. Three soft roaming shapes as the source of colour away from the
   wave, alpha scaled by `SHAPE`.
2. A comp shader: one palette by luminance (indigo, magenta, amber,
   white only above 0.9), turned slowly by a `q` variable that follows
   `treb_att`, `blur1` for softness, ridge shading from the blur's
   gradient.
3. `darken: 0`, `ob_a: 0`, `gammaadj` near 1.3, and a slow wander of
   `cx`, `cy` so the flow has a moving eye.
4. Grain in the dark parts from `sampler_noise_lq`, in the comp shader
   only.
5. Later, with eyes: Neon's unsharp feedback in the warp shader.

**Rulings.** Shapes, not noise fed in the warp shader: each peer
adopted the other's, and a shape is local and moves, where a noise term
in the loop adds the same light everywhere and only offsets the fade.
The unsharp term waits: it is a gain on fine detail inside a feedback
loop, with no stated scaling by `q32`. Ridge shading in comp is outside
the loop and is safe. `sampler_noise_lq` exists in both shader headers.

**Gain.** A pane that is never empty and never white, in one palette.

**Cost.** GPU only: three shapes, two or three reads in comp.

**Effort.** M, for the shapes. **For the owner.** None.

### 4. Star dust (`stardust`, milk, `app/viz/presets.js`)

**Wrong now.** `dots` places each dot by `Math.random()` every frame,
so a dot lives one frame at one place: television snow that the
feedback softens. The comp floor `vec3(0.01, 0.02, 0.017)` greys the
black. All three layers move alike, so there is no depth.

**Changes.**
1. In `dots`: place each dot by a hash of `a.sample` and a time bucket
   of about 0.6 s, through a polar map onto two spiral bands and a core,
   with the envelope `sin(pi * fract(...))`. A dot is born on a band,
   holds and dies. `Math.random()` stays for the brightness jitter.
2. Depth: the 2 px layer few and bright, the 1 px layers many and dim.
3. A warp shader: per-channel decay
   `pow(vec3(0.94, 0.96, 0.985), vec3(q32))`, so tails cool from
   gold-green to indigo, with the subtraction of S6.
4. Comp: main, `blur1`, `blur2`, a tint by `rad` from gold to violet,
   and a floor that is black at the corners.
5. A fourth wave of about 6 thick dots, alpha from `mid_att` cubed: a
   tool call lights a few bright stars for half a second.

**Rulings.** Persistence and bands together: Neon reweighted the random
placement, which leaves the snow, and Fable fixed the lifetime, which
leaves it uniform. `blur2`, not `blur3`, for the veil: a third blur
level buys nothing `blur2` does not give. Dust lanes by a trig term in
`uv`, not a noise sampler.

**Gain.** Persistent stars at depths in a turning dust, with event
stars. The mode's name comes true.

**Cost.** GPU, plus about 386 point equations a frame, one `sin` more a
dot.

**Effort.** S. **For the owner.** None.

### 5. Whirlpool (`whirlpool`, milk, `app/viz/presets.js`)

**Wrong now.** The arms are thin with no glow. The core is a fixed
radial term in comp that does not belong to the arms. Each scribble
ends in a bright stub. The floor `vec3(0.016, 0.013, 0.012)` greys the
black.

**Changes.**
1. In `scribble`: taper the alpha by `sin(pi * sample)`, so a stroke
   has no stub. The random walk stays.
2. Comp: main plus `blur1` plus half of `blur2`, graded copper to gold
   to white, the core term multiplied by the local `blur2` so it glows
   only where matter is, a blue-black floor that darkens with `rad`.
3. Warp: the subtraction from 0.006 to 0.004, the copper decay kept,
   and a small tangential term from `sampler_noise_lq` so the outer arms
   fray.
4. A third `scribble` of 40 samples at the rim with low alpha, fed by
   `treb_att`, in a warm white.
5. A `rot` impulse from the rise of `bass_att` over its eased value.

**Rulings.** The inflow is withdrawn: Neon adopted it from Fable's
round 1, but pixel `rad` runs 0 to about 1.41 and a custom wave's
coordinates run 0 to 1, so the crossover at pixel `rad` 0.25 is 0.125
on the wave's scale, outside the scribbles' orbit of 0.07 to 0.09
(`scribble`, its last two lines), and every scribble would fall in. The
walk stays, not a smooth curl: the file's header names "jagged white
scribbles" as the source of the look. The rim wave is warm, not
ice-blue: the header names copper and white. No dark eye in the core:
that picture is Gravity 3D's. The subtraction stops at 0.004, by S6.

**Gain.** Arms with bloom, a core that is fed, a pool that kicks.

**Cost.** GPU, plus 40 point equations.

**Effort.** S. **For the owner.** None.

### 6. Scope (`scope`, `app/viz/scope.js`)

**Wrong now.** The trace starts at sample 0 every frame, so the wave
slides sideways at random. `shadowBlur = 12` on a 1024-point path is
the costly way to glow under swiftshader. Widths are fixed pixels.
Bars, rings and wave are three unrelated pictures in full-saturation
`hsl`. It draws on the pane's own canvas. It is also what a milk pane
falls back to without WebGL2.

**Changes.**
1. A trigger: on a box average of 16 samples, the first rising
   crossing in samples 0 to 511 that leaves a band of 0.05 about zero.
   Draw 512 samples from it. If none is found, reuse the last offset.
2. Three strokes under `'lighter'` at 6u, 3u and 1u (alpha 0.08, 0.2,
   1) on a transparent CPU layer, faded by S1 with `destination-out`,
   over a cached background with a graticule of 10 by 8 divisions.
3. Bars from one cached vertical gradient, a baseline rule, a mirrored
   reflection at 15 percent, height cut to 0.3.
4. Events through the mark of S4, born on the trace at the class's
   place, with a tapering width.
5. When S5 lands: trace, bars and graticule from the skin's glow
   colour.

**Rulings.** The trigger is Fable's round 2 form: `synth.js` sets the
bass at 55 to 105 Hz, a period of 420 to 802 samples, and adds white
noise scaled by the treble, so a raw crossing test over 256 or 512
samples misses at the low end and fires on noise. A phase-continuous
bass in `synth.js` is not planned: the trigger aligns each frame by
itself. The trace layer is transparent, by Neon, with the stepped fade,
by Fable.

**Gain.** A standing wave with a phosphor trail. Every milk pane that
falls back gains it too.

**Cost.** Three strokes of a 512-point path in place of one shadowed
stroke of 1024, 96 bar fills, two or three blits, a scan of at most 512
samples.

**Effort.** S. **For the owner.** None.

### 7. Spectrum analyzer (`analyzer`, `app/viz/classic.js`)

**Wrong now.** A cell that was one pixel is now a flat square tens of
pixels wide: a block chart, not a display. The letterbox is dead black.
The caps are a neutral grey beside saturated bars.

**Changes.**
1. A cached panel canvas, made when `rows` or `px` changes: every cell
   at about 7 percent of its colour, the dotted grid, a thin bezel. One
   blit replaces the grid's fills.
2. A sprite a row colour of one lit bar row: three bevelled cells with
   their gaps, a lighter top edge and a darker foot. One `drawImage` in
   place of three `fillRect`, so at most `19 * rows` blits.
3. The bloom of S2 over the panel only.
4. A cap takes the colour of the row it struck, then cools to the
   present grey as it falls.
5. Where the letterbox leaves room below: a mirrored reflection of the
   bars at 12 percent.

**Rulings.** The cap tint is Neon's: each peer adopted the other's, and
the struck row's colour needs no skin colour, so it does not wait for
S5. The three-column sprite is Neon's round 2 finding. No dB ticks: the
panel had none. The 19 bars, the 3 to 1 proportion, the hold and the
fall stay exactly.

**Gain.** The same faithful analyzer as a lit display.

**Cost.** At most `19 * rows` sprite blits where there were three times
as many fills, one panel blit, two bloom blits.

**Effort.** S. **For the owner.** None.

### 8. Fire analyzer (`fire`, `app/viz/classic.js`)

**Wrong now.** It is the analyzer with the colours slid: `classic.js`
differs for `fire` in one line. Tall bars reach green at the foot, which
reads wrong for a flame, and nothing moves like fire.

**Changes.**
1. The analyzer's panel and sprites, on a warm charcoal ground.
2. `FIRE_STOPS`, read down from the bar's top: dark red, red, orange,
   yellow, pale yellow at the root. No green. Caps pale yellow. This
   one is the owner's choice (below).
3. Embers: when a cap's hold ends, the bar releases one cell-sized
   ember that rises 3 to 5 cells, drifts a cell sideways and cools from
   gold to dark red over 0.8 s. At most one live ember a bar.
4. A slow flicker on each bar's top lit cell only: a smooth noise of
   time and bar, depth 30 percent, under three reversals a second.
5. A warm tint on the bloom, and a dim red floor under the bars.

**Rulings.** 19 embers, not 40 or 80: one a bar on the cap's release is
faithful to the grid and bounded by construction. The flicker is the
slow one, not 8 changes a second: `vizflash.js` runs on Carbon alone,
so nothing would catch a fast flicker here, and the bound of issue #164
is kept by design.

**Gain.** A mode that earns its name and no longer looks like a
recolour of its neighbour.

**Cost.** As the analyzer, plus at most 19 embers and one noise call a
bar.

**Effort.** S. **For the owner.** `FIRE_STOPS` departs from the classic
palette that decision 0015 names. Items 1 and 3 to 5 stand without it.

### 9. Superscope (`superscope`, `app/viz/avs.js`)

**Wrong now.** Three hairlines on black with a short fade, overlapping
at the centre with no light. The graph scope's colours (0x1c2899 and
its kin) are near black. `frame` maps x by `w` and y by `h`, so a circle
is an oval on a pane that is not square. It draws on the pane's canvas.

**Changes.** `EXAMPLES`, the point loop and the colour fade stay as
ported.
1. A feedback pair: two half-size CPU canvases swapped. Once a draw,
   the old one is drawn into the new scaled `1.012^n` and turned `0.3 n`
   degrees for the n steps of that draw, then faded toward deep indigo.
2. Each scope stroked twice under `'lighter'`: a wide pass (4u, alpha
   0.18) into the feedback, the core (1u) at full size over it.
3. A uniform scale in `frame`: points map by `Math.min(w, h) * 0.48`
   about the pane's centre.
4. The graph scope's three colours lifted to the lightness of the
   others, hues kept.
5. On a beat, the core width eases from 1.8u to 1u over 0.35 s.

**Rulings.** Two buffers, by Neon: a canvas drawn onto itself copies
itself first. Half size and once a draw, by Fable: the loop in `draw`
can run 6 steps in one draw, and a rotated blit of a full pane of 1200
by 760 resamples 912000 pixels. `EXAMPLES.graph` is not rewritten to
read the waveform: it is a ported equation. The uniform scale is in the
viewport mapping, not the equations, so it is presentation.

**Gain.** Three glowing figures in a receding tunnel.

**Cost.** Six strokes a step in place of three, one rotated blit of a
quarter of the pane's pixels a draw, one fade fill, two blits.

**Effort.** M. **For the owner.** None.

### 10. Dot plane (`dotplane`, `app/viz/avs.js`)

**Wrong now.** 4096 dots of one size and one brightness on black: the
plane can invert like a Necker cube, and it floats in nothing. The
buffer is half resolution, scaled up without smoothing.

**Changes.** `frame`, the matrices, `colorMap` and `PLANE_COLORS` stay
as ported. The changes are in `plot` and after it.
1. In `plot`: additive splats sized by `zoom / oz` (1 pixel far, a 3
   by 3 cross near) and dimmed by a fog term in `oz`.
2. Persistence: the buffer scaled by `0.72^n` for the n steps, in
   place of the fill with black.
3. A ridge line along the newest row (64 projected points), and the
   zero level as faint lines every 8 rows and columns through the same
   matrix.
4. Glow: a second blit of the buffer with smoothing under `'lighter'`,
   over a cached dim radial ground in the lowest map colour.
5. The buffer at full resolution while `w * h` is at most 160000, half
   above it as now.

**Rulings.** No `pointer` method: `viz.js` sends a drag to
`synth.touch` only for a mode without one, so today a touch raises the
plane under the pointer, and a camera control would remove that. The
buffer rule never lowers what exists: Neon's flat cap of 160000 would
shrink a full pane's 228000, and Fable's 500000 would quadruple the
fill.

**Gain.** A lit landscape with depth and a ground to rise from.

**Cost.** Up to 5 pixel writes a dot in place of 1, a decay pass over
the buffer at most 30 times a second (228000 words on a full pane), 80
projected points for the lines, three blits.

**Effort.** S. **For the owner.** A new colour ramp in place of the
port's five stops, whose first two mix to a brown, is the owner's
choice, as `FIRE_STOPS` is. The plan keeps the port's.

### 11. Fern (`fern`, `app/viz/fern.js`)

**Wrong now.** A frond is a wire comb: rachis, pinnae and pinnules are
all one-pixel lines, so there is no leaf surface. The backdrop is one
hue at one depth and never moves. Spores are plain dots.

**Changes.**
1. Leaf surface: in `frond`, a `glow` dab at every second node of each
   pinna, radius the pinnule's length, weight about 0.15 of the line's.
2. In `line`: an antialiased deposit (two weighted writes a step), and
   a rachis that tapers from three lines at the foot to one at the coil.
3. Bloom: a quarter-size box blur of the light buffers, added before
   the tone map.
4. In `backdrop`, paid once a resize: three layers (far ones lighter,
   bluer and smaller, near ones dark silhouettes), a moon glow high on
   one side, a few dozen stars above the mist.
5. Spores swell, fade and twinkle by age. Last, if the rest leaves
   room: two cached mist canvases blitted with a slow offset over the
   lower third.

**Rulings.** Dabs, not teardrop blades: a blade needs a polygon
rasteriser into the float buffers for every pinnule each frame, and a
dab is one splat. The hue step in `sprout` stays: Neon would confine it
to greens and violets, but the step is what tells one turn's frond from
the next, and the tool colours on the pinnae must read against it. The
tone map stays: a luminance-preserving one adds work to the hot loop
for a gain only eyes could show. Mist as blitted canvases, not noise a
pixel a frame. The cap stays at 160000 pixels: 300000 multiplies every
per-pixel loop by 1.9.

**Gain.** Fronds with body, a forest with depth and a moon.

**Cost.** About 176 more `glow` calls a frond, twice the writes in
`line`, one pass over a sixteenth of the buffer, two blits for the
mist.

**Effort.** M. **For the owner.** None.

### 12. Go (`go`, `app/viz/go.js`)

**Wrong now.** Stones cast no shadow, so they look printed on the wood.
The board has no edge or thickness and floats on a flat fill. The grain
is 26 evenly spaced identical waves. Idle is a grey veil of 35 percent
black.

**Changes.**
1. Stone sprites, cached a size: slate black with a tight off-centre
   highlight, shell white with two or three faint curved grain lines and
   a warm lower rim, each with a dark contact ring. `stone` becomes a
   `drawImage`.
2. The shadow as its own sprite: soft, down and right. A landing
   stone's shadow starts wide and tightens over the 0.3 s it settles. A
   captured stone's shadow spreads as it lifts.
3. Split `paint`: wood, grain, grid and star points go to a canvas
   made once a size. A move redraws only the stones over a copy. The
   wood gains about 300 long low-alpha strokes of uneven spacing with
   two knots, a bevel, a dark band for thickness, and the board's shadow
   on the table.
4. A cached table with a warm pool of lamp light above the board. Idle
   narrows and warms the pool, by a multiply of a cached gradient, in
   place of the veil.
5. Territory as soft rounded markers. The tool call's ring through S4.

**Rulings.** No square on the ko point and no pulse on a group in
atari: both are new information drawn on the board, not a better look,
and a glyph on a photographed object is what this plan removes from the
film modes. The shadow is a separate sprite, by Neon, so it can move
apart from its stone.

**Gain.** A photographed board in place of a diagram. The strongest
convergence of the two plans.

**Cost.** A frame: a board blit, a lamp blit, two sprites a moving
stone. A move costs less than now, since the wood is not redrawn.

**Effort.** M. **For the owner.** The ko marker, if wanted as a
feature (section 5).

### 13. Zoom out (`zoom`, `app/viz/zoom.js`)

**Wrong now.** Six scenes of flat fills with hard edges: a diagram of
an eye, not an eye. The galaxy's stars are `fillRect` squares. Every
path is rebuilt each frame. Nothing but scale changes during a pull of
6 to 20 s. In `draw`, scene n + 2 is drawn whole at alpha f, backdrop
included, so the corners of a wide pane dim in mid-transition.

**Changes.**
1. Bake each scene's still part once into two sprites (512 and 1024
   square), shared by every pane, painted to Neon's art direction: iris
   fibres with a limbal ring and a catchlight, iridescent wings with
   veins and scalloped borders, faceted ice, soft round stars with dust
   lanes. `under` becomes one `drawImage`. Where the geometry moves with
   `s.u` (snowflake, peacock), bake one arm and one feather and stamp
   the 6 arms and 21 feathers.
2. The moving parts stay as paths over the sprite: electrons, lids,
   antennae, the fan's spread, the nova.
3. In `draw`: scene n + 2's backdrop at alpha 1 always, only its
   contents at alpha f.
4. One camera roll for the whole pane, `theta = z * TAU / K`: one turn
   a loop of the K scenes.
5. Focus and finish: the leaving scene (n - 1) and the arriving one
   (n + 2) from the smaller sprite, a vignette, the bloom of S2 on the
   luminous parts, event rings through S4.

**Rulings.** Sprites with paths on top, not Neon's richer paths every
frame: hundreds of strokes a scene at two or three visible levels is the
dearest way to buy the art, and a bake is paid once. One roll, by Neon,
not Fable's opposed levels: `draw` places each level by the nested
anchors of its parent, and the anchors are off-centre, so a level turned
against its parent would leave its anchor. A roll of the whole pane is a
function of z alone and closes at `z = K`. The backdrop stays opaque to
0.6 of its radius: Neon's feather from 0.35 would let the outer scene's
art show through the inner one's.

**Gain.** Six paintings in place of six diagrams, with a turn and a
focus that give the pull a feeling of travel. The largest single gain
and the largest job.

**Cost.** About four sprite blits and up to 27 stamps in place of
several hundred path segments and gradients, plus the moving parts as
now. Memory, not time: 12 sprites of 512 and 1024 square are 31457280
bytes, less where one arm or feather is baked.

**Effort.** L. The six bakes are the work. **For the owner.** None.
`module.exports = { SCENES, R }` and `probe()` stay.

### 14. Gravity (`gravity`, `app/viz/gravity.js`)

**Wrong now.** No sky: outside the wave field's tint the ground is
black. Planets are flat discs with no day side though a star stands
beside them. Dust is 1.5 px squares, flares are 2 px rings, comets have
no tails. The trails canvas fades by a fill of alpha 0.04 while busy,
which stalls at level 12, so trails leave grey ghosts.

**Changes.**
1. A cached sky of a few hundred faint stars and a dim band, added
   under `'lighter'` after `drawWaves`.
2. Trails faded by S1 on the kept canvas, their width by the body's
   speed. Dust as soft additive specks of two sizes. A tail on each
   `b.comet` body, a gradient stroke pointing away from `sun()`.
3. Planets from cached lit sprites, one a hue bucket, turned so the
   bright limb faces `sun()`, with a thin rim of air on the larger.
4. Stars under `'lighter'`: a corona that breathes with `L.busy`, two
   thin spikes as linear gradients.
5. Flares as light only, through S4, widths in shares of the pane. The
   aim line as a short, faint, dotted preview: 18 steps through the
   mode's own force function with the other bodies held still, the
   thrown moon ghosted at its end.

**Rulings.** The sky goes over the wave field, by Fable: `drawWaves`
writes opaque pixels, so a sky under it would not show. Trails by the
stepped fade on the kept canvas, not ribbons from a history: the canvas
is opaque black and added under `'lighter'`, so the fade cures the ghost
at no cost, where a ribbon a body is up to 28 polylines with an alpha a
segment and drops the dust's trails. The ribbon is the fallback if the
steps show. No ejecta dust on a flare: this mode's dust is simulated
matter, and specks that obey nothing break its honesty. No contour
accents on the wave field. The preview holds the other bodies still, so
it is an approximation and is drawn short and faint.

**Gain.** A lit system under a sky. The wave field, which is the mode's
point, stays as it is.

**Cost.** One sky blit, at most 28 sprite blits in place of 28 arcs, 4
gradient strokes a star, one stroke a comet, the dust's fills as now.
The preview runs only while a drag lasts.

**Effort.** M. **For the owner.** None.

### 15. Gravity 3D (`gravity3d`, `app/viz/gravity3d.js`, `app/viz/trace.js`)

**Wrong now.** The picture is the optics, and the sky they bend is
3000 stars drawn as 1 to 2 px squares, so arcs and Einstein rings have
little to shear. The disc's 420 grains are squares and read as confetti.
Bodies are flat discs. Dark gradients band after the upscale from a
frame of at most about 30000 pixels (`PANE`).

**Changes.** The physics, the trace's rule and every probe field stay.
1. A richer sky in `sky` and `cube`, paid once a cube: stars as soft
   sprites by brightness class through the existing `sprite`, a colour
   mix weighted to real star colours, a few bright ones with spikes, a
   band with dark lanes, two or three nebula patches, a few far
   galaxies.
2. In `scene`: each disc grain as a short soft streak along its own
   velocity for one exposure, on its own depth slice, in its own heat
   and shift.
3. `drawBody`: a planet lit from the nearest star or hot disc by a
   cached offset-gradient sprite, with a warm rim when `b.heat` is above
   0.1.
4. In `present`: a bloom from a half-size copy of `frame` at about
   0.3, and a cached grain tile at 3 percent, both skipped while
   `staged` is true.

**Rulings.** Streaks, not Neon's painted bands with filament noise:
bands are matter that is not simulated, and a streak is the grain's true
path, bent by the lens as a square is. No photon-ring gleam: it is
light the trace did not find. Bloom and grain skip a staged frame, by
Neon: `vizlens.js` reads the pane's pixels, diffs a staged frame against
its control at 4 a channel and counts the 8-connected pieces, and a
bloom would merge them. Two resolution items are deferred to the owner.
The comment over `render` in `trace.js` says a cell whose four corner
rays share a signature is filled bilinearly and every other pixel is
traced. So Fable's sky lookup at pane pixels would sharpen the smooth
cells alone, at about 30 times the sky lookups on a full pane, and
Neon's supersampled rim adds rays where each pixel is traced already and
changes the count `render` returns.

**Gain.** The same optics over a sky worth lensing, a disc that reads
as flow, lit bodies, no banding.

**Cost.** Items 1 and 3: none after the bake. Item 2: 420 short strokes
in place of 420 squares. Item 4: three blits.

**Effort.** M. **For the owner.** Whether the check may skip the
bloom, and the resolution items (section 5).

### 16. Quantum (`quantum`, `app/viz/quantum.js`)

**Wrong now.** One grid point of the 128 by 64 buffer covers 9 or more
pane pixels, and the phase stripes of a violet packet have a period near
3 grid points, so they blur and beat under the bilinear upscale. Walls
are a flat tint mixed into the same buffer, with no edge. The detector,
where the fringes build, is the dimmest part. The letterbox is black.

**Changes.**
1. Spectral upsampling: transform psi, pad its spectrum with zeros to
   256 by 128, transform back, then run the present colour map there,
   with bright peaks rolled toward white. `fft` and `plan` are exported.
   The solver is untouched.
2. Walls and wells leave the colour loop. The contour of the `wall`
   array itself, by marching squares, is cached a seed at the pane's
   resolution with a light and a dark edge by its gradient, and
   composited translucent over the wave at alpha `1 - q`. Painted
   barriers are amber strokes redrawn when painted.
3. The detector: a rule at `SCREEN`, dots as soft additive sprites
   that cool from white to green, and `hist` as a smooth bright curve
   along the edge.
4. The bloom of S2 on the wave buffer. Outside the grid, a dim bench
   gradient with a faint ruled grid. At idle, the trap as concentric
   contour lines.
5. Measurement flashes and the brush ring through S4.

**Rulings.** Spectral, not bilinear: Neon adopted the bilinear psi that
Fable then withdrew, since the midpoint of two nodes has the magnitude
`cos(pi / P)` of the true wave of period P cells, 0.5 at P = 3, a
beading locked to the grid. The solver is spectral, so the wave is band
limited and zero padding is exact. No damping of the stripes above
k = 1.4: that hides a real feature to mask a fault of the display. The
walls are the solver's own potential, not a drawing of intended optics,
and translucent, because the decaying wave inside a barrier is the
tunnelling the mode shows. The overlay is at pane resolution, by Neon.
No gesture polish: a feature.

**Gain.** Crisp phase stripes, walls with form, a fringe pattern that
can be read at a glance.

**Cost.** One forward transform of 128 by 64 and one inverse of 256 by
128 a drawn frame, the colour loop over 32768 points in place of 8192,
one wall blit, two bloom blits, a sprite a dot. If that is too much on a
slow host, colour every second frame.

**Effort.** M. **For the owner.** None. The builder splits the Nyquist
bin when padding an even size.

### 17. Carbon (`carbon`, `app/viz/carbon.js`)

**Wrong now.** The cloud, the one organic thing in the mode, is about
2450 squares of 1 to 2.6 px in two flat colours at twenty alpha levels,
so its density does not read as a glowing volume. The equator and
meridian are even dashes. The three regions share no light.

**Constraints.** `vizflash.js` measures this mode, and issue #166
forbids dimming, thinning or hiding to pass it. No item changes a
front's timing, count, bands or brightness. Every label row stays.

**Changes.**
1. The cloud on its own transparent canvas: `Cloud.draw` batches into
   it by `rect` and `flush` as now, a third-size copy is added back
   under `'lighter'` at about 0.35, and the result is composited over
   the backdrop before the fronts and `Warp.apply`.
2. Depth in `Cloud.draw`: three fills a colour by `near`, cooler far
   and warmer near, 6 batches in place of 2.
3. The equator and meridian as solid hairlines whose alpha follows
   depth, and a small soft sprite for the nucleus.
4. One cached radial light centred on the atom, under the diagram and
   the spectrum, and a faint true-colour strip under the 380 to 780 nm
   part of `drawSpectrum`.
5. A steady underglow in the line's own hue on the lit level and the
   last jump arrow (`drawDiagramNow`).

**Rulings.** The cloud's own canvas, by Neon: `drawAtom` draws the
backdrop and the two rings into the pane's context before `Cloud.draw`,
and the UV and IR fronts are seen by their warp of that backdrop, so a
bloom of the atom's box would blur what `vizcarbon.js` measures.
Batched squares with a bloom, by Fable, not 2450 sprite blits: `rect`
and `flush` exist to keep the cloud to a few dozen fills. The labels
are not cut to a pill: the rows carry the mode's disclosures ("a
model", the clocks' scales), and cutting them is the owner's alone. The
detector trace stays a min and max envelope: a line through it would
alias the beat it shows. The fronts stay at three bands.

**Gain.** The cloud becomes the luminous object the mode is about, and
the panel around it gains one light.

**Cost.** Three blits of the atom's box or a third of it, one gradient
blit, 6 fill batches in place of 2.

**Effort.** M, of which the runs of `vizflash.js`, `vizcarbon.js` and
`vizzeeman.js` are part. Item 1 widens the cloud's own mint and pink
flash, so the flash check decides its strength. **For the owner.** The
labels (section 5).

### 18. Savannah hunt (`savannah`, `app/viz/savannah.js`)

**Wrong now.** The ground is the same two tiles to every horizon in one
beige. Animals are flat single-colour ovals with no light side, though
the sun is low and everything casts a long shadow. Predators are hard
to tell apart. The tool call's bracket is an interface glyph on a film.

**Changes.**
1. Rim light: for each group, one batched path of a thinner oval
   offset toward `sunAz` in a lighter tone, and a darker one on the far
   side. No per-animal state.
2. Species: a spotted coat and a long dark-tipped tail on the cheetah,
   a mane on the lion, mottling on the dogs, and at near scales a
   shoulder and horns on the wildebeest inside the batched paths.
3. Ground by cell, through `cellTrees` and `layGround`: a low
   frequency colour field from dry gold to green-grey, dry beds, stones
   and termite mounds with long shadows, trails of uneven width.
4. Light and air: the cached `light` canvas regraded by the sun's
   side (a warm wash from `sunAz`, a cool multiply opposite), dust
   tinted on its lit side, acacias with forks and three tones.
5. The bracket replaced by a dust burst and a ring of grass bending
   out from the animal, faintly in the class's hue.

**Rulings.** No grass strip over each animal's feet: up to 260 small
blits a frame for a small occlusion. Ground features are a function of
their cell, by Neon, not of a seed for the pane: the plain has no edge.
The ground is not free a frame, as Fable's round 1 said: it is laid
again whenever the view leaves its margin or the scale moves 3 percent,
so its detail stays a matter of tile blits and a few dozen paths.

**Gain.** A plain under a low sun with animals of volume and species
that can be told.

**Cost.** Six more batched path fills, a few dozen strokes for at most
six predators, and the ground's extra paths at each re-lay.

**Effort.** M. **For the owner.** None.

### 19. Murmuration (`murmuration`, `app/viz/murmuration.js`)

**Wrong now.** The sky is an empty three-stop gradient. All 6000 specks
share one near-black, so the flock's folds do not read in depth. The
forest is one flat colour. The ring mark is an interface glyph.

**Changes.**
1. Specks bucketed by distance as well as by `face`, the far band
   mixed toward the horizon's colour: 10 stroked paths in place of 5.
   The nearest birds as swept wings of two segments.
2. A cached sky: bands of high cloud lit from below by the horizon
   glow, a sun or moon by the hour of `skyAt`, the first stars at night.
   Blitted with a slow offset, rebuilt when the hour's colours move.
3. `paintForest`, paid once a resize: rim light toward the glow, a
   hazed far treeline, foliage as sprigs. Canopy sway in two layers.
4. The ring replaced by a faint tint in the class's hue on the wave's
   own birds for 0.6 s. Falcons pale below and dark above by `face`.
5. A density layer: the already projected specks drawn at half size
   and blitted smoothed under the strokes at about 0.5, so dense folds
   mass like smoke.

**Rulings.** Fog first, density second: the peers crossed here, and the
fog is true to the flock's three dimensions for 5 more paths, where the
density layer is a second pass of every speck. Both land, the density
layer reuses the projected arrays, by Neon, and it is the item to drop
if the frame shows the fog alone is enough.

**Gain.** A dusk sky and a flock with folds, framed by a lit forest.

**Cost.** One sky blit, 10 to 20 stroked paths in place of 5, one
half-size layer blit, two more canopy blits.

**Effort.** M. **For the owner.** None.

### 20. Bait ball (`baitball`, `app/viz/baitball.js`)

**Wrong now.** Less than the others. Five light levels (`LEVELS`) and
five distance bands posterise the school's flash. The shafts are
hard-edged quads (`shaftsDraw`). Predators are smooth cutouts up close.
The far water is one empty gradient. The ring mark is an interface
glyph.

**Changes.**
1. Six light levels with a per-fish dither, and a small additive
   glint sprite on the few dozen fish whose `spec` is highest.
2. Each shaft as one quad with a linear gradient across its width,
   its strength from `causticAt`.
3. Predators: a dorsal rim, fins a shade darker than the flank, an
   eye and gill lines at close range.
4. Depth: a low-alpha multiply wedge below the ball along the
   refracted sun, and two or three slow dim shapes in the far water on
   the half-size layer.
5. The ring replaced by tinted glints and small bubbles on the
   startled fish. Snell's window gains an edge perturbed by the wave
   phase.

**Rulings.** Six levels, not eight: each level is one more fill a
distance band, and the dither does the smoothing. One gradient quad a
shaft, not nested passes or a beam sprite: large translucent fills are
the dear thing on a CPU canvas, and three passes on ten shafts is
thirty wide quads.

**Gain.** Sparkle and a smooth silver gradient on the school, soft
beams, depth behind.

**Cost.** A few dozen sprite blits, one more path fill a distance
band, ten gradient fills in place of ten flat ones, three slow shapes,
one wedge fill.

**Effort.** M. **For the owner.** None.

### 21. Sunset clouds (`sunset`, `app/viz/sunset.js`)

**Wrong now.** The strongest mode already. The paper tile is
multiplied into the sky and the land and never into the clouds. A
pigment drop is a raw `CLASS_HUE` colour laid `source-over` on a
curated palette. The land is still while the sky lives.

**Changes.**
1. The paper over the clouds: one multiply of the pattern in `draw`,
   or its tooth baked into `paint`.
2. Drops in the paint's own terms: a sprite made at the drop's birth
   with a pooled rim, granulation and an uneven wet edge, in one of six
   mineral pigments (the table of S4), laid under `'multiply'`. The six
   stay distinct, so a class can still be told.
3. Cloud shadows drifting over the land bands: a low-resolution
   multiply layer built from the clouds' screen boxes, offset by the
   sun's direction.
4. Last light: when `el` passes below zero, the clouds' sunward rims
   take a thin line of hot pink, from a boost of the `ls` term in
   `paint`, inside the repaint that happens anyway. A sunward rim on the
   mesas.
5. Faint stars at the zenith when the sun is 4 degrees down.

**Rulings.** No noise in `marchRows`: the peers crossed, and the code
settles it. The density D is sampled a step, but the optical depth
toward the sun is summed in closed form through the smooth blobs, so
noise in D is not seen by the lighting and the promised shadow crevices
do not follow, while each march row costs more inside `BUDGET` and a
cloud takes more frames to finish. Fable's sun wash and distant birds
are left out to keep the mode to five.

**Gain.** Small, on the mode that needs least. Clouds, sky and land
share one sheet, and an event stains the wash as paint does.

**Cost.** One pattern fill, one blit a drop in place of a gradient and
a 28-point path, one multiply blit of a small layer.

**Effort.** M. **For the owner.** None.

### 22. Chromatic cells (`chromatic`, `app/viz/particles.js`)

**Wrong now.** The cells the rules form are shown only as their dots:
two flat arcs a particle, a bullseye. 2400 arcs a frame go to the
pane's own canvas. The fade stalls at level 4. `draw` drops the class
of an event and calls `sim.excite()` for any event but output.

**Changes.**
1. Layers: a cached vignetted ground, and a transparent dots layer on
   a CPU canvas faded by S1 with a time constant of about 0.4 s.
2. Bodies: each kind as cached soft sprites of radius about 0.6 of
   `RANGE`, drawn under `'lighter'` onto an eighth-size layer and
   blitted up with smoothing under the dots at about 0.5.
3. Dots as small cached sprites about `6r` across in place of the
   arcs, lightness by the particle's speed.
4. Events by class, in `draw` alone: a brightness pulse through the
   kind `e.cls % 6`, and a ripple of the bodies layer over 0.5 s.
5. Idle as a cooler, lower light. When S5 lands, the six hues from
   one ramp turned by the skin's glow hue. Later, with eyes: a slow
   cross-fade between interaction matrices.

**Rulings.** Bodies at an eighth, not a quarter: on a pane 760 high a
body sprite is 144 pixels a blit at an eighth, 172800 a frame, against
691200 at a quarter, and a body is a blur by intent. No bonds between
neighbours: lines are what Living filaments needs to become itself.
`world` is untouched: a matrix regime is found by looking, and
`test/viz-particles.test.js` pins bounded motion.

**Gain.** Cells that look like cells: bodies, soft borders, short
tails.

**Cost.** 1200 small sprite blits and 1200 body blits on a layer of
1/64 the area, in place of 2400 arcs, plus three blits.

**Effort.** S to M. **For the owner.** None.

### 23. Living filaments (`filaments`, `app/viz/particles.js`)

**Wrong now.** A filament is a line, and it is drawn as separate dots.
Its look differs from Chromatic cells by the fade rate alone. The flow
is one sine and cosine with two periods across the torus, a rigid grid
of vortices. The fade stalls at level 12.

**Changes.**
1. Strands as strokes: each particle draws a segment from its last
   drawn place to its present one, width r, under `'lighter'`, batched a
   kind, skipping a segment longer than half the pane.
2. Links: in the neighbour pass `world.step` already runs, record in
   one `Int32Array` each particle's nearest same-kind neighbour inside
   0.3 of `RANGE`, and draw that link at low alpha.
3. Flow: a second stream function at the whole wavenumber 3 beside the
   present 2, drifting at another speed.
4. Two transparent layers faded by S1: the bright strands at 0.4 s,
   and under them the same strokes at a tenth of the alpha with a time
   constant near 1.2 s.
5. A palette of its own (cyan, seafoam, soft gold, coral, lavender,
   pearl), lightness by speed, the kind `e.cls % 6` brightened on a tool
   call.

**Rulings.** Whole wavenumbers, by Fable: the particles live on a
torus, and Neon's incommensurate scale would leave a seam where the
pane wraps, while each whole term is still a stream function, so the
flow stays incompressible. The underlayer at 1.2 s, not 3 s: with the
stepped fade a 3 s layer would drop a fifth every 0.67 s. A palette of
its own, by Neon, parts the mode from its sibling better than a shared
ramp. No pointer that combs the flow: a feature, and the click's
impulse is pinned by `test/viz-particles.test.js`.

**Gain.** Continuous luminous threads over a silk of their own
history, and a mode clearly distinct from its sibling.

**Cost.** 1200 segments in 6 stroked paths and up to 1200 links in 6
more, in place of 2400 arcs, plus two stepped fades and three blits.

**Effort.** S to M. **For the owner.** None.

## 4. Build order: the first five batches

A batch is one branch from `origin/main` and one pull request, as the
repository's `CLAUDE.md` says under Publishing. Each batch is cut by
file, so two builders never write one file, and a helper lands before
its users.

**What a builder owes for every batch.**

- A screenshot of each changed mode before and after, at the base
  commit and at the head, from `npm run checks -- OUT` with OUT under
  `.scratch/<agent name>/`. `scripts/checks/vizmodes.js` writes
  `OUT/<mode>-<phase>.png` for the phases work, prompt, tool, idle and
  sound, and a contact sheet `OUT/viz-modes.png`, for the procedural
  modes. As far as this reading found, it keeps no per-phase frame for
  the first ten modes (the five milk modes, Scope, both analyzers,
  Superscope, Dot plane). For those the builder captures the pane by
  the same driver into scratch (section 5, question 7).
- The builder opens each pair of frames and looks, per `eyes-on`. No
  one has looked at any item of this plan yet.
- `npm test` green, and the live checks green, which `ops/publish.py`
  requires anyway. `vizmodes.js` asserts that each procedural mode draws
  something, that its idle frame differs from its work frame and its
  prompt frame from its idle frame, so a change to idle light must keep
  that difference.
- The frame rate line that `vizmodes.js` prints, before and after,
  quoted in the pull request. It asserts nothing, since the host's load
  moves it.

**Batch 1. The milk presets.** S6, S7, modes 1 to 5.
Files: `app/viz/presets.js`, `app/viz/viz.js` (one call).
Unit tests that must stay green: `test/viz-presets.test.js` (a warp at
k steps is one step applied k times, k is 1 without the page, every
warp shader fades by `q32` steps), `test/viz-modes.test.js` (preset
equations give finite numbers for quiet and loud input).
Live checks: `vizstep.js`, `vizmodes.js`, `vizsplit.js`.
Why first: five modes, one file, GPU only, and Drift is the first thing
a new user sees.

**Batch 2. The base and Scope.** S1, S2, S3 for `scope.js`, S4, mode 6.
Files: new `app/viz/finish.js` and `app/viz/marks.js`,
`app/viz/index.html` (two script tags), `app/viz/scope.js`.
Unit tests: `test/viz-modes.test.js` (every mode the menu lists has a
renderer the viz page loads, and Scope's class 3 flash is hue 0 with
the fallback at 200).
Live checks: `vizmodes.js`, `vizpointer.js`, `vizsound.js`.
Why second: every later batch stands on the two helpers, and Scope is
their first user and the fallback of every milk pane.

**Batch 3. The particle pair.** S3 for `particles.js`, modes 22 and 23.
Files: `app/viz/particles.js`.
Unit tests: `test/viz-particles.test.js` (a click leaves an impulse, a
click before the first draw is handled, bounded motion at idle and
under activity, for both modes). The new flow term must keep the last.
Live checks: `vizmodes.js`, `vizpointer.js`.

**Batch 4. The analyzers and the AVS ports.** S3 for `classic.js` and
`superscope`, modes 7 to 10.
Files: `app/viz/classic.js`, `app/viz/avs.js`.
Unit tests: `test/viz-modes.test.js`.
Live checks: `vizmodes.js`, `vizpointer.js` (a drag on Dot plane must
still raise a tone).
`FIRE_STOPS` waits for the owner's word. The rest of Fire lands
without it.

**Batch 5. Go and Quantum.** Modes 12 and 16.
Files: `app/viz/go.js`, `app/viz/quantum.js`.
Unit tests: `test/viz-modes.test.js` (Go's capture, suicide, ko and
territory rules, Quantum's unitary step, the FFT that inverts, the
wall of a seed, the mean-field term, the soft measurement).
Live checks: `vizmodes.js`, `vizpointer.js`.

**After the first five, in order.**

6. Gravity and Gravity 3D (modes 14, 15). Gates: `vizlens.js`,
   `vizmodes.js` (the waves, smoke, Doppler and spin frames),
   `test/viz-gravity.test.js`, `test/viz-gravity3d.test.js`,
   `test/viz-trace.test.js`, `test/viz-waves.test.js`.
7. Carbon (mode 17). Gates: `vizflash.js`, `vizcarbon.js`,
   `vizzeeman.js`, `test/viz-carbon.test.js`, `test/flash.test.js`.
8. The four film modes (18 to 21) with their events through S4. Gates:
   `test/viz-flock.test.js`, `test/viz-murmuration.test.js`,
   `test/viz-baitball.test.js`, `test/viz-sunset.test.js`.
9. Fern (mode 11). Gate: `vizfern.js`.
10. S5 and S9: the skin's colours and the cross-fade, then the skin
    items of Scope, Superscope and Chromatic cells.
11. Zoom out's bake (mode 13), as its own job.

## 5. Open questions for the owner

1. **Fire's palette.** `FIRE_STOPS` (dark red at the tip to pale
   yellow at the root, no green) departs from the classic palette that
   decision 0015 names. Yes: Fire gets a flame's colours. No: Fire keeps
   `STOPS` and gains embers, flicker and heat alone.
2. **Dot plane's ramp.** The port's five stops mix to a brown between
   the first two. A new ramp breaks port fidelity for a cleaner picture.
   The plan keeps the port's unless told otherwise.
3. **Carbon's labels.** Neon's round 1 would cut the label rows to a
   pill of three or four lines. Both peers now keep every row, since
   they carry the mode's disclosures. Does the owner want them cut?
4. **Gravity 3D's check and its bloom.** The plan skips bloom and
   grain on a staged frame so `vizlens.js` keeps its exact piece counts.
   The check then never reads the frame a user sees. Accept that, or
   have the check also read one bloomed frame for a looser property?
5. **Gravity 3D's resolution.** Three ways to a sharper picture, none
   measured: the sky sampled at pane pixels in the smooth cells (about
   30 times the sky lookups, the rings stay at the traced scale), more
   rays at the shadow's rim (changes the count `render` returns, which
   `vizlens.js` reads), or a larger `PANE`. Each is an L job. Is any
   wanted?
6. **Features left out.** Both peers set these aside as features, not
   looks: a ko marker and an atari pulse in Go, a camera drag in Dot
   plane, a pointer that combs the flow in Living filaments, gesture
   polish in Quantum, interaction matrices that change by session in
   Chromatic cells. Does the owner want any of them?
7. **Screenshots of the first ten modes.** `vizmodes.js` appears to
   keep per-phase frames for the procedural modes alone. Should a batch
   extend that check to the milk and classic modes, or is a builder's
   scratch capture enough?
8. **The synthesiser.** S10 adds bounded overtones so more analyzer
   bars move. It shifts the split of bass, mid and treble a little for
   every sound-driven mode. Wanted, or leave the signal as it is?
9. **The skin's reach.** S5 tints the chrome, Scope, Superscope's fade
   and Chromatic cells. Should the analyzers' caps and Dot plane's
   ground follow the skin too, or stay classic?
10. **Device pixels.** Is the owner's display at a `devicePixelRatio`
    above 1? If not, S11 stays out.
11. **Milk second stages.** The curl warp in Drift, the unsharp
    feedback in Plasma and any inflow in Whirlpool wait for someone to
    look at the first stage. Who looks, the owner or a builder with the
    frames?
