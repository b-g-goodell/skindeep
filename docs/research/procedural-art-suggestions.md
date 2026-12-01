# Procedural art: suggestions for the existing visualizers

Status: current, research only, written 2026-12-01 against commit 7384639
(branch feat/streamline-newtab-viz-research). Nothing here is built. No
build, test or app was run for it, so every cost below is a count read
from the code and is unmeasured, save the figures quoted from decision
0015, which name their own method. Line numbers are `app/viz/` at
7384639. No suggestion adds a mode: each changes an existing mode or the
path the modes share.

## 1. What binds every suggestion

- The page draws on CPU canvases under software GL. Decision 0015 records
  the cost of each mode alone, median ms a draw at 1200 by 760: Carbon
  42.8, Zoom out 21.6, Bait ball 19.4, Murmuration 12.6 to 18.2, Savannah
  hunt 5.6 to 8.2, Quantum 7.5, Gravity 7.4, Sunset clouds 5.2. Every
  pane draws, so a cost is paid once per pane.
- A full-pane composite each frame is already refused twice in decision
  0015: the paper multiplied over the whole pane ("1.9 ms a frame at 1200
  by 760", Sunset clouds, Rejected) and "A vignette over the pane: a
  full-pane composite each draw" (Bait ball, Rejected). The refusal is
  not absolute: Savannah hunt blits a cached full-pane light overlay
  each frame (savannah.js:830-850). But it sets the price, so this file
  proposes no per-frame full-pane post pass, no canvas `filter` blur and
  no `shadowBlur` bloom. Glow, vignette and grain are baked into work a
  mode already does, or into a buffer it already caches.
- WebGL for the procedural modes is rejected in decision 0015 (each pane
  would take one of eight contexts). The five butterchurn presets are the
  only shader path, and their suggestions are edits to `presets.js`.
- `classic.js` (analyzer, fire) and `avs.js` (superscope, dotplane) are a
  recreation and a port. Their look is the point. Suggestions there keep
  it.
- `test/viz-speed.test.js` holds every fading canvas to the same fade a
  second at 15 and at 60 frames a second, on a stub context. A change to
  a fade must keep that property. The stub already answers
  `createConicGradient`, `createPattern`, `getImageData` and
  `putImageData`.
- No source found gives a benchmark of bloom on a Canvas2D CPU canvas.
  MDN's advice is the nearest: "Avoid the `shadowBlur` property whenever
  possible", pre-render repeated primitives to an offscreen canvas, and
  do not scale in `drawImage` [MDN-OPT].

## 2. How the modes draw today

| Mode | File | Path | Colour today | Weakest point |
| --- | --- | --- | --- | --- |
| drift, rings, plasma | presets.js | butterchurn, default comp `ret *= hue_shader` | wave RGB as three unrelated sines of time | no glow, colour wanders through grey |
| stardust | presets.js | butterchurn, comp adds `sampler_blur1` | fixed green-gold dots | none worth a change |
| whirlpool | presets.js | butterchurn, coloured decay in warp | copper by decay | none worth a change |
| scope | scope.js | direct strokes, `shadowBlur = 12` (line 51) | HSL at 90 to 100 percent saturation | glow cost, raw jittering bands |
| analyzer, fire | classic.js | fillRect cells | six sRGB stops | deliberate recreation |
| superscope | avs.js | strokes, fixed fade 0.14 a step (line 179) | AVS colour lists | port |
| dotplane | avs.js | half-size ImageData, 1 px dots | AVS colour map | port |
| fern | fern.js | float RGB buffer, tone map, upscaled | HSL computed in code | aliased 1 px lines |
| go | go.js | cached wood canvas, gradient stones | literal wood and stone colours | no stone shadows, regular grain, linear motion |
| zoom | zoom.js | vector shapes, new gradients every frame | literal RGB per scene | flat fills, square stars |
| gravity | gravity.js | wave grid ground, additive trails | HSL strings | square dust, flat discs, black ground |
| gravity3d | gravity3d.js, trace.js | traced at about 30000 px, upscaled | wavelength table, HSL | stepped alpha and hue bins |
| quantum | quantum.js | 128 by 64 ImageData, upscaled | hue by local wavenumber, linear sectors at full saturation | uneven ramp, clamp washes out, soft stripes |
| carbon | carbon.js | batched rects and arcs, warp pass | two flat cloud colours | heaviest mode, no room for more |
| savannah | savannah.js | cached ground, sprites, cached light overlay | literal sRGB | flat animals, hard shadows |
| murmuration | murmuration.js | sky gradient each frame, 5 alpha bins | sRGB lerp of a sky table | stepped density, banding sky |
| baitball | baitball.js | half-size water, 5 bands by 5 light levels | sRGB lerp of a water table | stepped brightness, a jump at 23 m |
| sunset | sunset.js | ray-marched sprites, paper multiply | float palette by sun elevation | hard ray wedges |
| chromatic, filaments | particles.js | direct arcs, `lighter`, translucent fade | six saturated hexes | hard halo, clipping to white, fade residue |

Every mode reads `synth.level` (bass, treble, busy, idle), which
`synth.js` eases at one symmetric rate, `1 - exp(-6 dt)`, and events
through `synth.since`.

## 3. Techniques

### 3.1 Palettes in a perceptual space

Ottosson's Oklab post states the fault of the spaces the modes use
today: of an HSV hue sweep, it "is quite uneven" and "Yellow, magenta
and cyan appear much lighter than red and blue", and it asks that
"Blending two colors should result in even transitions" [OKLAB]. Ten
files share `CLASS_HUE = [200, 120, 40, 0, 280, 320]` and draw the tool
classes as `hsla(hue, 90%, 62%)` or near it, so the six classes have six
different visual weights. Quantum's `spectral()` (quantum.js:414) maps
the local wavenumber to a hue from 0 to 280 degrees in linear sectors of
60 at full saturation, so equal steps of wavenumber are unequal steps to
the eye, with a bright band at yellow and at cyan, and its own comment
lifts green and blue because they "read dim on black".

What to add: one small file, `app/viz/color.js`, loaded before the
modes, with Oklch to sRGB and a table builder. The conversion is
Ottosson's, public domain [OKLAB]:

```js
// L in 0..1, C about 0..0.3, h in degrees. Returns sRGB 0..255.
function oklch (L, C, h) {
  const a = C * Math.cos(h * Math.PI / 180)
  const b = C * Math.sin(h * Math.PI / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ]
  return lin.map(v => {
    const c = Math.max(0, Math.min(1, v))
    return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))
  })
}
```

A table of 256 entries is built once at load, so the frame cost is zero
or negative: a lookup replaces branches. Chromium may also parse
`oklch()` in a canvas `fillStyle`, but no source read for this file says
so for canvas, so the table is the safe form. Chroma must be lowered
until all entries of a table stay in gamut, since the clamp above shifts
hue.

Quilez's cosine palette is the cheap companion: `color(t) = a + b
cos(2 pi (c t + d))`, four RGB vectors, and "you'll need to make c an
integer number of halves" for a palette that loops [IQ-PAL]. It suits a
value that cycles (a phase, a time), and Oklch suits a ramp between two
chosen colours.

### 3.2 Glow without a blur pass

Three forms fit the budget:

- A sprite. A radial falloff is drawn once to a small offscreen canvas
  and stamped with `drawImage` under `lighter`. Savannah hunt already
  does this for dust (a 64 px sprite, savannah.js:98-106). MDN: "render
  the offscreen image to your primary canvas as often as needed"
  [MDN-OPT].
- Layered strokes. A path is stroked two or three times, wide and faint
  first, thin and bright last. One project reports replacing
  `shadowBlur` by inflated low-alpha fills of the same shape for speed
  (a secondary source, [FEEDBACK-PR]).
- A blur texture in a shader, for the butterchurn presets only. Geiss:
  "A call to one of the GetBlur functions is very fast", the blur
  textures are made only if a shader uses them, and "Blur1 is the
  fastest to generate". His glow recipe raises `blur1_min` and adds
  `(GetBlur1(uv) - blur1_min)*2`, so that only bright pixels glow
  [GEISS].

### 3.3 Trails that reach the ground colour

A translucent fill fades toward the fill colour by a fraction a each
frame, in 8 bits. Once the remaining difference times a rounds to zero
the fade stalls, at a difference of about 0.5 / a levels. Reports agree:
a 0.04 black fill stops near 12 levels in Firefox, Chrome and Safari
[SO-FADE], and Geiss gives the same fault for a feedback multiplier
above 0.98: "dark-ish pixels will never become fully dark" [GEISS]. At
60 frames a second the modes' fades come to:

| Mode | Fade a frame | Stalls below about |
| --- | --- | --- |
| filaments (particles.js:165) | 1 - exp(-2.5 / 60) = 0.041 | 12 levels |
| gravity trails, busy (gravity.js:411) | 0.04 | 12 levels |
| superscope (avs.js:179) | 0.14 | 4 levels |
| chromatic (particles.js:165) | 0.110 | 5 levels |
| scope (scope.js:9) | 0.22 | 2 levels |

The residue is a dim smear that never clears, and under `lighter` it
lifts everything drawn over it. It matters for the two weakest fades,
filaments and Gravity's trails. The others stall within 2 to 5 levels
and need nothing. The fix: fade less often and harder, by the alpha
owed, not by a clock. Keep the time since the last fill and fill only
when `1 - exp(-rate * acc)` reaches about 0.1. At 60 frames a second
filaments then fill every third frame at about 0.12 and stall below
about 4 levels, with two fills in three saved, and a fade already above
0.1 a frame (chromatic, Gravity at idle) fills every frame as now. The
fade a second is unchanged at any frame rate, which is what
`test/viz-speed.test.js` asserts, though its sampling of fades may need
to span the fills. The risk to look at: light is laid down every frame
and removed every third, a sawtooth of about a tenth in the trails'
brightness at 20 Hz. If it shows as flicker, the threshold comes down
and the stall level goes up with it.

### 3.4 Dither for long dark gradients, and film grain

Gjoel: add noise "with a triangular distribution and an amplitude of
2LSB" before the value is quantized to 8 bits, the sum of two uniform
values, and hold the amplitude down near black and white so the clamp
does not shift the mean [GJOEL]. Geiss's form for a feedback shader is
`ret += (noiseVal.xyz*2-1) * 0.01` with `rand_frame` added to the noise
coordinates so the noise does not imprint [GEISS]. In Canvas2D a
gradient cannot be dithered as it is drawn. It can be dithered when it
is cached: paint the gradient to an offscreen canvas, add the noise in
its ImageData once, and blit that each frame.

Film grain as a look, a moving noise over the whole picture, is not
proposed. It is a full-pane composite each frame (section 1), and the
one mode that wants a surface, Sunset clouds, has its paper already.
The static dither above is the part of grain that pays: it removes
banding at no frame cost.

### 3.5 Vignette and ground tint, baked

A vignette draws the eye to the middle and hides hard pane edges. A
full-pane composite for one is refused (section 1). It costs nothing
where a mode already writes every ground pixel in a loop, or caches its
ground: multiply by a radial falloff there.

### 3.6 Noise layering and domain warping

Quilez's warp is `f(p) = fbm(p + fbm(p + fbm(p)))`, with the colour
taken from the intermediate values [IQ-WARP]. It is a per-pixel
technique, and the per-pixel modes here are small grids, so its use is
narrow: the ground of Gravity and the still backdrops. Bridson's curl
noise is the form for particles: the velocity is the curl of a
potential, in two dimensions `v = (d psi / d y, - d psi / d x)`, so "No
sources or sinks ('gutters') are possible", and several octaves are
summed with smaller vortices given smaller speeds [CURL]. Hobbs on flow
fields: short curves read as "fur" and long ones as "more fluid", and a
grid larger than the frame lets curves flow in from outside [HOBBS].

### 3.7 Temporal smoothing of the inputs

The frame-rate independent form is already the house form:
`x += (target - x) * (1 - exp(-speed * dt))`, where "1 / speed is the
time in which position becomes closer to target by a factor of e"
[LISYARUS]. What is missing is asymmetry. `synth.js` eases the four
levels up and down at speed 6. An envelope with a fast attack and a slow
release reads a burst at once and lets it ring, as `classic.js` already
does for its bars (rise at once, sink at 1.4 a second).

### 3.8 Tone mapping and density

Additive light in 8 bits clips to white. Narkowicz's fit of the ACES
curve is `(x(2.51x + 0.03)) / (x(2.43x + 0.59) + 0.14)`, clamped, a
shoulder that rolls off in place of a clamp, with his caveat that it
"over saturates brights" [ACES]. For hit counts, the flame algorithm's
display takes the log of the density, so that sparse parts stay visible
and dense parts do not wash out (read through a secondary account,
[SPEICE], the paper itself was not read). Fern already has a float
buffer and a tone map of the same family.

### 3.9 Binning without steps

Several modes batch draws by quantized alpha or brightness, which is
right for cost and shows as contours. Give each particle a fixed random
offset in [0, 1) and bin `floor(v * N + offset)`. The mean is unchanged,
the contour becomes a fine stipple, and since the offset is fixed per
particle nothing flickers. The cost is one add per particle.

### 3.10 Easing

Linear motion and linear fades read as mechanical. An ease-out,
`1 - (1 - t)^3`, for things that arrive, and a squared falloff for
alpha, cost nothing. (A standard technique. No source was read for it.)

### 3.11 Where the brief's other headings land

- Depth cues: the planets' offset highlight and the sized dust (V), the
  near specks' wider stroke (Z), the animals' lit side and soft shadows
  (4.13), Go's stone shadows (S), the per-fish threshold (4.15).
- Composition: the baked vignettes and ground tints (3.5, V, R, AA,
  4.12).
- Pacing: attack and release (B), the fade-in at a mode change (C),
  eased rings and stones (J, S), idle in chromatic and filaments (4.5).
- Film grain: the verdict in 3.4.
- Lighting: glow (3.2, F, H, K), the shoulder for additive light (X).

## 4. Suggestions by mode

Effort: S is under a day, M one to two days, L more. Cost is per pane
per frame and unmeasured.

### 4.1 Shared path

**A. `app/viz/color.js`, and the six class colours.** Add the file of
3.1. Replace the ten copies of `CLASS_HUE` and their `hsla(hue, 90%,
62%)` strings by six strings built once at one Oklch lightness and
chroma, the hues kept in order. The tool classes then weigh the same in
every mode, and the marks stop reading as primaries. Files: a new
`color.js`, `index.html`, and scope, fern, go, zoom, gravity, gravity3d,
savannah, murmuration, baitball, sunset. Cost: none. Effort: S for the
file and scope, M for all ten. The tab strip takes "the scope's colour
for its kind or tool class" (decision 0015), so it should take the same
six.

**B. Attack and release in `synth.js`.** In `step`, ease bass and treble
at about 20 a second when the target is above the level and about 3 when
below. Leave busy and idle as they are, since the done state of the tab
strip reads them. Every mode gains a sharper answer to an event and a
longer tail, with no change of its own. Cost: none. Effort: S, plus the
live checks that measure a mode's change at a message. It is not free of
side effects: bass also sets the simulation clocks of Gravity, Gravity
3D, Quantum and Fern, the nature modes' shared speed, and the height of
the tab strip's band, so each of those runs a little longer after a
burst. A separate eased copy for drawing, with the present one kept for
the clocks and the strip, avoids that at the price of a second field
the modes must opt into.

**C. A fade-in at a mode change.** `show()` in `viz.js` fills the canvas
black and the new mode starts cold. A CSS opacity transition of about
250 ms on the flat canvas softens the cut, as the butterchurn presets
already blend over 1.5 s. Cost: the compositor's, for the transition
only. Effort: S. Risk: a live check that reads pixels right after a
mode change.

**D. An opaque context.** Every Canvas2D mode paints an opaque ground.
MDN: set `alpha` to `false` "if your application uses canvas and doesn't
need a transparent backdrop" [MDN-OPT]. The first `getContext('2d')` on
the flat canvas is in `show()`. This buys headroom, not beauty. Effort:
S. Unmeasured.

Measure first, not proposed as it stands: a CSS overlay per pane for a
vignette, a radial gradient on `.pane::before`. It costs no canvas work,
but decision 0015 says every procedural mode "draws under swiftshader",
and where the window composites in software the overlay is one more
full-pane blend a frame, the kind refused for Bait ball. Its cost is
the compositor's and was not measured. Effort: S to try.

### 4.2 drift, rings, plasma (presets.js)

**E. One palette per preset.** The wave colour is three sines of time at
unrelated rates (drift 0.7 and 0.53, rings 1.1, 0.9 and 0.7), so it
passes through grey and through any hue. Drive one phase and take the
colour from a cosine palette [IQ-PAL], for example in drift's frame
equations:

```js
'a.q2 = a.time*0.05 + 0.3*a.q1;' +
'a.wave_r = 0.5 + 0.5*Math.cos(6.2832*(a.q2 + 0.00));' +
'a.wave_g = 0.5 + 0.5*Math.cos(6.2832*(a.q2 + 0.10));' +
'a.wave_b = 0.5 + 0.5*Math.cos(6.2832*(a.q2 + 0.20));'
```

Phases 0, 0.10, 0.20 are Quilez's second example, a narrow warm-to-cool
family. Phases 0.30, 0.20, 0.20 (his third) suit rings, and plasma can
keep its violet by a bias of 0.6, 0.3, 0.7 with a small amplitude. Each
preset then has an identity. Cost: none. Effort: S.

**F. Glow in the composite shader.** The three use the default comp,
`ret *= hue_shader`. Stardust already adds `sampler_blur1`
(presets.js:127). Add Geiss's thresholded glow to the three [GEISS]:

```glsl
vec3 m = texture2D(sampler_main, uv).rgb;
vec3 b = texture2D(sampler_blur1, uv).rgb;
ret = m*hue_shader + max(b - 0.35, 0.0)*1.2;
```

Cost: the blur1 passes, which Geiss calls the cheapest of the three and
which stardust already pays. Effort: S. Check butterchurn's name for
`blur1_min` in `baseVals` before using the precision trick.

**G. The fade.** The default warp shader is `ret -= 0.004*q32`, a linear
fade. Geiss: `ret = (ret - 0.002)*0.99` "tends to look the best", an
exponential tail with a floor that still reaches black [GEISS]. Step it
by the rule in the header of `presets.js`: the factor as
`pow(0.99, q32)` and the term as `0.002*q32`, as whirlpool's warp
already does. Check first whether butterchurn applies `decay` from
`baseVals` when a preset supplies its own warp shader. If it does not,
the decays of 0.94 to 0.99 written in the three presets do nothing
today. Cost: none. Effort: S.

stardust and whirlpool: leave. Each already has a composite of its own,
a tinted floor and a look copied with care.

### 4.3 scope (scope.js)

**H. Layered strokes for the glow.** `shadowBlur = 12` on a path of 1024
points is the one blur in the Canvas2D modes (scope.js:51). Stroke the
path three times under `lighter`: width 9 at alpha 0.07, width 5 at
0.18, width 2 at 1, `lineJoin` round. Draw one point per pixel column in
place of 1024. Cost: lower than today by MDN's advice, three strokes of
a shorter path against one blurred stroke. Effort: S.

**I. Bars that sink.** The 48 bars follow the raw bands, which carry the
treble's random noise, so they jitter. Give them the rise-at-once,
sink-slowly rule of `classic.js`. Colour them from an Oklch ramp at one
lightness curve in place of `hsla(140 - 2.6 b, 90%, ...)`. Cost: none.
Effort: S.

**J. Rings that ease.** The event rings grow linearly at a fixed width
of 3 and fade linearly. Ease the radius out, thin the line as it grows,
and square the alpha (3.10). The same change serves the flares of
Gravity and Gravity 3D (a uniform 2 px ring) and Go's tool ring. Cost:
none. Effort: S.

### 4.4 analyzer, fire, superscope, dotplane

Leave the analyzers: 19 bars, square pixels and a six-stop ramp are the
recreation. Leave dotplane: one pixel per dot at half size is the port.
Leave superscope: its fade of 0.14 a step stalls within about 4 levels,
too little to chase.

### 4.5 chromatic, filaments (particles.js)

**K. A soft halo.** The halo is a hard disc of radius 3r at alpha 0.12,
and the core a disc at 0.85, twelve path fills of 2400 arcs in all.
Build six sprites once per pane size, one per colour, each a radial
gradient with a falloff near `exp(-4 d^2)` over radius 4r, and stamp
one per particle at whole-pixel positions under `lighter`. Keep the core
pass. Cost: 1200 small blits (about 9 px square at a pane 500 high)
against six fills of 1200 arcs. Effort: S.

**L. Streaks for filaments.** The strands are chains of dots. Draw each
particle as a segment from its place back along its velocity, length in
proportion to speed, one stroked path per colour with round caps. Fast
strands read as lines and slow ones as beads, which is the motion blur
the fade alone cannot give, and a stroke of 1200 segments is no more
work than a fill of 1200 arcs. Cost: about the same. Effort: S.

**M. Less white.** Dense cells of one colour sum to white under
`lighter`. Use `screen` for the core pass, which saturates softly and
holds the hue longer, and keep `lighter` for the faint halo. Cost: about
the same, unmeasured. Effort: S.

**N. The fade by alpha owed** of 3.3, which changes filaments alone:
chromatic's fade is above the threshold and stays per frame. Cost: two
full-pane fills in three saved. Effort: S. Look for the sawtooth.

**O. A second octave in the flow.** The filaments' flow is the curl of
one product of cosines, so it is a fixed lattice of vortices that
drifts. Add a second term at 1.5 times the frequency (which still wraps)
and 0.4 of the amplitude with its own drift, as curl noise sums octaves
[CURL]. Cost: four more sines per particle per substep, 4800 a substep.
Effort: S.

Also: `sized()` rebuilds the world at every resize (particles.js:142),
a pop. Scale the places instead. Cost: none. Effort: S. Treble and idle
are unused: idle can lengthen the fade and dim the cores, as the other
modes calm. Cost: none. Effort: S.

### 4.6 fern (fern.js)

**P. Lines with coverage.** `line()` writes one whole pixel per step
into the float buffer, which is then scaled up, so fronds are soft and
jagged at once. Split each step's light between the two pixels it lies
between, by the fractional part. The buffer is float, so this is two
adds per step in place of one. Cost: double the writes of the line
pass. Effort: S. Give the rachis more light than the pinnae, and the
pinnae more than the pinnules, in place of one weight.

**Q. The palette.** Hue drifts at 14 degrees a second at HSL lightness
0.5 and saturation 0.9, so a frond passes through every primary. Hold
each frond in a band of about 60 degrees of Oklch hue around its own,
at one lightness. Cost: none (a table). Effort: S.

**R. The backdrop**, built once per size: bake a vignette into it (3.5),
and if its density term is a clamped linear count, take the log (3.8).
Cost: none per frame. Effort: S.

The tone map clamps at 280 / 255. Scale it to 255 so the shoulder ends
at white. Cost: none. Effort: S.

### 4.7 go (go.js)

**S. Shadows, grain and eased stones.** All three are drawn when the
wood is repainted, which happens only when the board changes, so none
costs a frame.

- Under each stone, before its gradient, a dark radial gradient offset
  down and right by about 0.12r, alpha about 0.35, fading by 1.25r. The
  stones then sit on the board.
- The grain is 26 evenly spaced sines. Jitter each line's spacing, phase
  and alpha from a seeded hash, and bend them all by one slow arc, so it
  reads as cut wood.
- Align the hoshi points to the half pixel as the lines are.

In the frame: ease the placed stone's scale out (3.10) in place of the
linear 1.4 to 1, ease the captured stone's fall in, and draw territory
as small soft discs in place of squares. Cost: none. Effort: S. This is
the most gain for the least work among the procedural modes.

### 4.8 zoom (zoom.js)

**T. Cache the gradients.** `backdrop()` and `glow()` make a radial
gradient at every call, for each level, electron, galaxy and nova, and
the decision record gives the mode 21.6 ms at 1200 by 760. Paint each
glow once to a sprite and stamp it. This buys time, and the time buys
the next two. Cost: lower. Effort: M.

**U. Stars and fills.** Draw stars past 2 px as the glow sprite in place
of `fillRect`, and the nova's cross as two tapered strokes. Give each
wing and eyespot ring a gradient along its length, cached with its
shape. Cost: the sprites' blits. Effort: M.

The crossfade between levels double-exposes them. Narrow the overlap
with a smoothstep on the alpha. Cost: none. Effort: S.

### 4.9 gravity (gravity.js)

**V. Dust, bodies and ground.**

- Dust is a 1.5 px square with one `fillStyle` string per grain
  (gravity.js:415-416). Batch by hue as Gravity 3D does and vary the
  size by a fixed hash, 1 to 2 px. Cost: lower.
- A star's glow is a new gradient each frame (gravity.js:443). Stamp a
  cached sprite. Give planets the offset highlight Go's stones have
  (go.js:249), lit from the heaviest body, cached per hue. Cost: lower
  for stars, one blit per planet in place of an arc.
- The ground is the wave grid's pixel loop, pure black where the strain
  is weak. Add a floor of about (5, 7, 14) and a radial falloff in that
  loop (3.5). Cost: one multiply per grid cell, about 32 cells across.
- The trails' fade is 0.04 a frame while busy: fade by the alpha owed
  (3.3). At idle it is 0.2 and stays per frame. Cost: lower.
- The flares: item J.

Effort: M for all, S each.

### 4.10 gravity3d (gravity3d.js, trace.js)

The trace sets this mode's look and its cost, and the record of its
optics is long. Three small things:

- The sky's 3000 stars are squares, drawn into a cached cube map
  (gravity3d.js:947). Draw the brighter ones as small radial sprites
  when the cube is built. Cost: none per frame. Effort: S.
- Dust alpha steps by 1/20, heat by 1/12 and the trail by six chunks.
  Bin with the fixed offset of 3.9. Cost: one add per grain. Effort: S.
- The flare ring: item J.

### 4.11 quantum (quantum.js)

How it colours today (quantum.js:675-727): the hue is the local
wavenumber, from the phase step to the next point along x and y, on an
open scale from red to violet. The brightness is the amplitude times a
stripe term, `0.66 + 0.34 re / a`, which carries the phase. A wavenumber
above 2.4 is read as a node and drawn grey.

**W. The spectral scale from a table.** Replace `spectral()` by a table
of 256 colours along the same open arc of hue, red to violet, built in
Oklch at one lightness and one chroma (3.1). Equal steps of wavenumber
are then equal steps to the eye, the bright bands at yellow and cyan
go, the lift of green and blue is no longer needed, and brightness
means amplitude and phase alone. Cost: lower, a lookup for a chain of
branches. Effort: S.

**X. A shoulder, not a clamp.** The wall, wells, barrier and trap are
added to the wave and clamped per channel, which washes to white where
they meet. Apply a shoulder (3.8) to the sum. Blend to the node grey
over a range of k in place of the switch at 2.4 (quantum.js:693), which
flickers. Cost: one division per channel over 8192 cells. Effort: S.

**Y. Interpolate the field, not the picture.** The 128 by 64 picture is
scaled up with smoothing, which blurs the phase stripes, the mode's
finest detail, and a stripe near the grid's limit loses its contrast.
Write the ImageData at 256 by 128: take the real and imaginary parts
bilinearly from the grid, and compute the amplitude and the stripe term
from the interpolated value. The hue varies slowly, so the wavenumber
can stay on the coarse grid, with no more `atan2` than today. Cost: a
square root, an `exp` and the layers over 32768 pixels in place of
8192. Effort: M. Measure it first: the record gives the mode 3.0 ms at
400 by 380.

### 4.12 carbon (carbon.js)

At 42.8 ms a draw it has no room, so only free changes:

- The cloud's alpha is binned in steps of 1/20 and points under 0.025
  vanish. Bin with the fixed offset of 3.9, so the faint outer cloud
  shows as a stipple. Cost: one add per point.
- Bake a vignette into the backdrop grid, built once per resize
  (carbon.js:1949-1973). Cost: none per frame.
- The fronts' trail is three hard bands (0.42, 0.24, 0.1). Leave it:
  more bands are more paths.

Effort: S.

### 4.13 savannah (savannah.js)

- Zebra stripes appear at scale 5 and legs at 3.2, a pop. Fade each in
  over a range of scale. Cost: none. Effort: S.
- Animals are single flat ellipses. Add one lighter ellipse on the sun
  side per group, as the canopies have (savannah.js:805-813). Cost: a
  second ellipse for up to 275 animals. Effort: S.
- Shadows are hard at one alpha. Two nested ellipses, the outer at half
  the alpha, soften the edge. Cost: as above. Effort: S.

The ground's sharpening at each 3 percent repaint is the price of the
cache that took the mode from 23 ms. Leave it.

### 4.14 murmuration (murmuration.js)

**Z. Density without steps.** The specks fall into five alpha levels
(murmuration.js:869), so the flock's density, the whole subject, shows
as contours. Bin with the fixed offset of 3.9. Cost: one add per speck.
Effort: S. Stroke the near specks at a second, wider line width with
round caps, a depth cue the flock lacks. Cost: two more strokes.
Effort: S.

**AA. The sky, cached and dithered.** The sky is a three-stop gradient
made and filled each frame (murmuration.js:805), dark at dusk, where 8
bits band. Paint it to an offscreen canvas when its colours change by a
level (they follow the wall clock and idle, so seldom), mix its stops in
Oklab, add triangular noise of 2 levels to its ImageData (3.4), bake a
slight vignette, and blit it. Savannah hunt's light overlay is the
pattern (savannah.js:830-850). Cost: a blit for a gradient fill, and a
repaint now and then. Effort: M.

### 4.15 baitball (baitball.js)

- Five light levels by five fog bands step visibly
  (baitball.js:1033). Bin both with the fixed offset of 3.9. Cost: one
  add per fish. Effort: S.
- A fish crossing 23 m jumps from the soft half-size layer to the sharp
  one. Shift the threshold per fish by a fixed hash of a metre or two,
  so there is no plane to cross. Cost: none. Effort: S.
- The refused vignette can live in the half-size water, under the fish:
  a radial darkening in the buffer the gradient already fills, at a
  quarter of the pixels. It is a new fill all the same, so measure it.
  Effort: S.
- The gaze eases by `min(1, dt/2)` (baitball.js:818). Use the
  exponential form of 3.7. Cost: none. Effort: S.
- The caustics cost about 24600 sines a frame for a 64 by 64 tile.
  Computing them on alternate frames would free time for the above.
  Cost: lower. Effort: S. Their motion then steps at half the frame
  rate, which is to be looked at.

### 4.16 sunset (sunset.js)

The most finished mode. One change: the sun's rays are wedges stacked
at four widths, whose edges step (sunset.js:1048-1065). One conic
gradient centred on the sun, with soft lobes of alpha, filled once under
`lighter`, gives rays with no edge. The test stub already answers
`createConicGradient`. Cost: one fill against the stacked wedges,
unmeasured. Effort: S. The steps of the sky at each 0.12 degree would
need a crossfade over the pane, which is the refused composite: leave
them.

## 5. The top ten, by gain for effort

1. **Go: stone shadows, irregular grain, eased stones** (S). All drawn
   in the cached wood or free arithmetic. S, no frame cost.
2. **Chromatic and filaments: soft halo sprites and velocity streaks**
   (K, L, M). S, about the same cost.
3. **Scope: layered strokes for `shadowBlur`, bars that sink** (H, I).
   S, and cheaper.
4. **Fixed-offset binning** in Murmuration, Bait ball, Carbon and
   Gravity 3D (3.9, Z). One add per particle. S each.
5. **Quantum's spectral scale from an Oklch table, and a shoulder for
   the clamp** (W, X, with `color.js` of A). S, and the lookup is
   cheaper than the branches.
6. **Attack and release in `synth.js`** (B). One change that every mode
   shows. S, with its side effects on the clocks and the tab strip to
   settle.
7. **The six class colours at one lightness** (A). M across ten files,
   no frame cost.
8. **drift, rings, plasma: a cosine palette each and blur1 glow** (E,
   F). S.
9. **The fade by alpha owed** for filaments and Gravity's trails (3.3,
   N). Removes the residue and saves fills. S, with a sawtooth to look
   for.
10. **Murmuration's sky cached, mixed in Oklab and dithered, and the
    baked vignettes** for Gravity's ground and the backdrops of Fern and
    Carbon (AA, V, R). M.

Next after these: Quantum's field interpolation (Y), eased rings and
flares (J), Gravity's sprites and planet shading (V), Fern's lines with
coverage (P), Zoom out's cached gradients (T).

## 6. Sources

Every page but [CURL] was read through a fetch tool that returns a
model's extract of the page, not its bytes, so a quotation here is as
that extract gave it and should be checked against the page before it
is quoted onward. [CURL] was read as page images.

Read for this file:

- [OKLAB] Bjorn Ottosson, "A perceptual color space for image
  processing", https://bottosson.github.io/posts/oklab/
- [IQ-PAL] Inigo Quilez, "Palettes",
  https://iquilezles.org/articles/palettes/
- [IQ-WARP] Inigo Quilez, "Domain warping",
  https://iquilezles.org/articles/warp/
- [GEISS] Ryan Geiss, "MilkDrop Preset Authoring Guide",
  https://www.geisswerks.com/milkdrop/milkdrop_preset_authoring.html
  (the first 100000 characters of 111590)
- [GJOEL] Mikkel Gjoel, "Banding",
  https://pixelmager.github.io/linelight/banding
- [CURL] Bridson, Hourihan, Nordenstam, "Curl-Noise for Procedural Fluid
  Flow", SIGGRAPH 2007,
  https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf
  (pages 1 and 2)
- [HOBBS] Tyler Hobbs, "Flow Fields",
  https://tylerxhobbs.com/words/flow-fields
- [LISYARUS] lisyarus, "Exponential smoothing",
  https://lisyarus.github.io/blog/posts/exponential-smoothing.html
- [ACES] Krzysztof Narkowicz, "ACES Filmic Tone Mapping Curve",
  https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/
- [MDN-OPT] MDN, "Optimizing canvas",
  https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas
- [SPEICE] Bradlee Speice, "Playing with fire: log density",
  https://speice.io/2024/11/playing-with-fire-log-density/ (a secondary
  account of the flame algorithm)
- [KAWASE] "Dual Kawase blur", https://blog.frost.kiwi/dual-kawase/
  (read in part. It bears on shader bloom and is not used above, since
  no Canvas2D blur pass is proposed.)

Seen only as search summaries, not opened:

- [SO-FADE] Stack Overflow 67030629, "alpha blending never reaches
  opaque color in html canvas", and Mozilla bug 599527,
  https://bugzilla.mozilla.org/show_bug.cgi?id=599527
- [FEEDBACK-PR] https://github.com/got-feedBack/feedBack/pull/729

Not read: Draves and Reckase, "The Fractal Flame Algorithm"
(https://flam3.com/flame_draves.pdf, too large to fetch). Read and not
used: Ballerini et al., PNAS 2008, on starlings' six to seven
topological neighbours (https://pmc.ncbi.nlm.nih.gov/articles/PMC2234121),
since the flocking core was not read closely enough to say what it
would change, and Reynolds' boids page (https://www.red3d.com/cwr/boids/).

The account of each mode's drawing in sections 2 and 4 comes from a
reading of `app/viz/` at 7384639: the core files and `particles.js`,
`scope.js`, `classic.js`, `avs.js`, `presets.js` and `synth.js` in
full, the larger mode files through two surveys whose line references
were spot-checked by search, and Quantum's colour pass read directly.
