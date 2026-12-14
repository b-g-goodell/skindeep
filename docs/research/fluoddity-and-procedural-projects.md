# Fluoddity and other procedural art projects, for the visualizers

Status: current, gathered 2026-12-01 from the pages cited below and from
this checkout at 7384639 (`app/viz/`, decision 0015). Research only: no
code was run and nothing was measured. Every cost below is a count of
operations derived from the stated sizes, never a time. A time needs a
measurement on this host under swiftshader, where decision 0015 says
every procedural mode draws.

How to read the sourcing. Each fact carries one of three marks:

- (read): quoted or taken from the page's own text as fetched.
- (summary): the fetch tool truncated the page and summarized the rest,
  or a search result summarized it. Check before relying on it.
- (recall): from memory, no page read. Treat as a lead only.

## 1. Main finding

`app/viz/particles.js` opens: "Local attraction and repulsion form
colored cells and flowing filaments. Inspired by Fluoddity's emergent
particles, with an independent simulation." It registers Chromatic
cells and Living filaments. The comment is accurate, and the
independent simulation belongs to a different family from Fluoddity's.
Its rule is a pairwise force between particles by kind
(`particles.js:59` to `61`), the rule of Ventrella's Clusters and of
Particle Life (section 3.1).

Fluoddity has no pairwise force. Its README (read): "Particles in
Fluoddity have no direct interactions with each-other. Instead, they
leave trails as they move." The trail is a vector field of flow, each
particle reads it at two sensors, and a small sum of sines turns the
readings into a force. That is the Physarum family (section 3.2), with
a vector trail and an evolvable steering rule in place of Physarum's
fixed turn.

So skindeep holds no conversion of Fluoddity's own mechanism yet. A
trail-sensing mode is new work, distinct from Chromatic cells and
Living filaments, and it ranks first among the conversions (section
5.1).

## 2. Fluoddity

Sources:

- https://github.com/aphid91/Fluoddity (default branch `dist`), its
  `README.md`, `LICENSE`, `ARCHITECTURE.md`, and in `shaders/` the files
  `entity_update.glsl`, `fourier4_4.glsl`, `brush.frag` and
  `canvas.frag`
- https://github.com/aphid91/Fluoddity-Web
- https://fluoddity.observer/ (a gallery of shared specimens, no rule)
- https://x.com/OA_paperclips/status/2093445516919279867

What it is:

- Author: Jesse Gelders, the GitHub account `aphid91`. The LICENSE
  file: "Copyright (c) 2026 Jesse Gelders" (read). The README names no
  author. The artist's handle on X is "Oops! All Paperclips" (summary).
- Licence: MIT (read).
- Stack (read): "Built with Python, ModernGL (OpenGL 4.3 compute
  shaders), GLFW, and Dear ImGui." A WebGPU port, Fluoddity-Web, is
  TypeScript and WGSL (read). The README links a WebGL demo,
  https://aphid91.github.io/Fluoddity-Core/ , and its source,
  https://github.com/aphid91/Fluoddity-Core (read). A web release at
  fluoddity.com was announced on X (summary), and the README does not
  link it.
- The README's own description (summary of a search result): a 2D
  particle system for realtime exploration, an interactive lava lamp
  and an evolvable ant farm.

The rule, from `entity_update.glsl` and `fourier4_4.glsl` (read):

- An entity is `pos`, `vel`, `hue`, `size`: six values in a record of
  32 bytes.
- The trail canvas holds two channels, a velocity. The shader comment:
  "read the trails from canvas (RG32F: velocity only)". The README:
  "Particle trails have a velocity/flow vector which records the net
  'current' of particles."
- Two sensors, left and right of the heading, at an angle of
  `SENSOR_ANGLE` times pi and a distance set by `SENSOR_DISTANCE`. The
  readings are scaled by `SENSOR_GAIN`.
- The steering rule is a "Fourier Feature Network: 4D input -> 4D
  output". The input is the two sensors' velocity vectors, four
  numbers, in the entity's own frame where forward is its velocity. Ten
  centres, each a 4-vector of frequencies and a 4-vector of amplitudes:
  80 parameters. The README: "each particle has a simple neural-net
  like brain with just 80 parameters." Per centre, with `phase =
  dot(input, frequency)`, the output gains `amplitude` times the basis
  `(sin(phase + o), cos(phase + 0.7 o), sin(2 phase + 1.3 o),
  cos(2 phase + 0.5 o))`.
- The rule runs twice, once on mirrored inputs, and the mirrored result
  is reflected and added, so left and right are treated alike.
- Output: `.xy` is a force, axial and lateral, and `.zw` is a strafe, a
  direct shift of position. The update, one statement a line:

  ```
  vel = vel * drag + force
  pos = pos + vel
  pos = pos + strafe * strafe_power
  ```

- Mutation: each amplitude gains `amount` times a hash in [-1, 1], and
  each frequency is multiplied by `1 + amount * 0.5 * (hash - 0.5)`. A
  cohort is a group of entities with its own seed, so its own mutant
  rule and its own start. A click on a particle reads back its mutated
  rule and makes it the parent: artificial selection.
- Sliders, as the shader names them (read): `DRAG`, `STRAFE_POWER`,
  `SENSOR_ANGLE`, `GLOBAL_FORCE_MULT`, `SENSOR_DISTANCE`, `AXIAL_FORCE`,
  `LATERAL_FORCE`, `SENSOR_GAIN`, `MUTATION_SCALE`, `HAZARD_RATE`,
  `HUE_SENSITIVITY`. Each has a sweep across x, across y and across
  cohorts, so one canvas shows a 2D slice of parameter space.
- `HAZARD_RATE` resets entities at random. Reset places them on a grid,
  at random or on a ring. The edge bounces, resets or wraps.
- Scale (read): `#define ACTIVE_COUNT (600000*WORLD_SIZE)`. The web
  port: "600,000 entities at 30 sub-steps a frame."
- Rendering (read): hue per entity or per cohort, saturation 0.8,
  brightness 1.0 and alpha 0.045 constant, so structure shows by
  additive accumulation of many faint entities. Gamma, an emboss from a
  density trail, and motion blur by accumulating the sub-steps. The
  shader directory lists bloom files, not read. The web port describes
  "a bloom and tone-curve pipeline over the top", its tone curve "acts
  on the colour's LENGTH, not per channel", and it is built on `asinh`.

The trail, from `brush.frag` and `canvas.frag` (read):

- Deposit: each entity is drawn as a quad that adds its velocity to
  the canvas, weighted by the square of a Gaussian of sigma 0.163 in
  the quad's own coordinates and by `(1 - persistence)`. The blend is
  additive.
- Decay: each step the canvas is multiplied by `trail_persistence`, a
  slider clamped to [0, 0.999]. The shader gives no default.
- Diffusion: a blur of the cell with its four neighbours,
  `(centre * K + north + south + west + east) / (4 + K)`, K from the
  `TRAIL_DIFFUSION` slider.
- The README: "These trails decay and diffuse over time." It calls the
  physics "a generalization of this excellent Sage Jenson page about
  physarum transport models", the page of section 3.2.

What it costs. The web port's 600,000 entities at 30 sub-steps is
18,000,000 entity updates a frame, each with 40 sines and cosines,
doubled to 80 for the mirror. That is a compute-shader load. A Canvas2D
mode on the CPU can hold about three orders of magnitude fewer updates
(section 5.1 sizes one at 24,000 a frame, 750 times fewer). The look
changes with the count: Fluoddity's smooth luminous sheets come from
alpha 0.045 over hundreds of thousands of entities. At 12,000 entities
the same rule should give visible strands and knots, nearer to a
Physarum network than to Fluoddity's sheets. That is an expectation,
not an observation: nothing was run. The 80-parameter rule and its
mutation carry over whole.

How it maps to skindeep. Fluoddity's interaction model is the same as
a session's: sliders, mutation, selection, and a brush. The session's
events can do what the user's hand does there. A prompt mutates the
rule, a tool call seeds a cohort in its class's colour, a stop selects
the best-ordered cohort as the next parent, the rates set the
sub-steps and the force. Section 5.1 gives the sketch.

Licence note. The sketch in 5.1 is written from the rule as the README
and the shaders state it, with skindeep's own constants. A port that
copies the shaders' code or constants carries the MIT notice in the
file, as `app/viz/avs.js` carries Nullsoft's.

## 3. Other projects

The session's inputs, for every mapping below (`app/viz/synth.js`):
`synth.level.bass` (output bytes a second), `.treble` (token rate),
`.busy`, `.idle`, `synth.quiet` (seconds idle), `synth.bands` (48
magnitudes), and `synth.since(mark)`, the events: kind 1 output, 2 tool
call with `cls` 0 to 5 (read, edit, shell, web, agent, other), 3
prompt, 4 stop, 5 subagent, 6 compaction. With the sound output alone,
each rise of loudness arrives as kind 1.

Sizes already in the repository, as anchors: 1200 particles on a hashed
grid (`particles.js`), 600 to 700 flocking agents (`murmuration.js`,
`baitball.js`), a 128 by 64 complex grid stepped by FFT up to 8 times a
frame (`quantum.js`).

### 3.1 Particle Life and Clusters

- https://www.ventrella.com/Clusters/ and
  https://www.ventrella.com/Clusters/intro.html (Jeffrey Ventrella)
- https://github.com/hunar4321/particle-life (Hunar Ahmad)
- https://particle-life.com/ and
  https://github.com/tom-mohr/particle-life-app (Tom Mohr)

Algorithm. Particles of a few species. Each ordered pair of species has
its own force law, so A may chase B while B flees A. Ventrella (read):
each pair has a field of four parameters, "r1 and r2 ... and f1 and
f2", six species give 36 fields, and some species answer with a delay
of 0 to 5 steps. Ahmad's version (read): for each pair closer than 80,
`F = g / d`, velocity halved each step, with `g` such as green-green
-0.32, green-red -0.17, red-green -0.34.

Mohr's application is Java under GPL-3.0 (read). skindeep's
`package.json` says MIT, so take the idea from it and no code. Its
force function was not read.

In skindeep. This is what `particles.js` already runs, with one fixed
circulant table: 0.32 for the same kind, 0.21 for the next kind, -0.08
for the one before, -0.16 for the rest. The table never changes, so the
mode shows one regime for ever. Inputs: a prompt redraws the table, a
tool call mutates its class's row. Best use: an augmentation of
Chromatic cells (section 6.1). Cost of the change per frame: none.

### 3.2 Physarum

- https://cargocollective.com/sagejenson/physarum (Sage Jenson, 2019)
- Jeff Jones, "Characteristics of pattern formation and evolution in
  approximations of Physarum transport networks", 2010, as Jenson cites
  it. The paper itself was not read: the three hosts tried answered
  HTTP 403 or did not resolve. Its default angles and distances are
  therefore not given here.

Algorithm (read, Jenson). Agents with a place and a heading move over a
scalar trail grid. Each reads the trail at three sensors, front-left,
front and front-right, turns toward the strongest, steps forward and
deposits. Each tick the grid is blurred by a 3 by 3 mean filter and
multiplied by a decay factor. Parameters: sensor distance, sensor
angle, rotation angle, step size, deposit amount, decay factor. Jenson
omits Jones's rule of one agent per cell.

Cost. Per agent per step: 3 grid reads, 2 compares, 1 sine and 1
cosine, 1 write. Per cell per step: 6 adds for a separable 3 by 3 mean
and 1 multiply. At 20,000 agents on 192 by 108 cells: 60,000 reads and
about 145,000 cell operations a step.

In skindeep. Inputs: the sensor angle and the rotation angle are the
two knobs that change the network's mesh, so `level.treble` and
`level.bass` take them, a tool call drops a food source of trail at a
place set by its class, and a compaction raises the decay. The cheapest
trail model, and the fallback rule inside the conversion of 5.1, not a
mode beside it: Fluoddity's rule with its Fourier network replaced by
"turn toward the stronger sensor" is Physarum on a vector trail.

### 3.3 Primordial Particle Systems

- https://www.nature.com/articles/srep37969 (Scientific Reports, 2016,
  by recall): the site redirected the fetch to a login, so the paper
  was not read.
- https://github.com/nagualdesign/Primordial-Particle-System , whose
  README credits the system to "Thomas Schmickl & Martin Stefanec of
  Graz University, Austria" (read).

Algorithm (recall, not verified). Particles move at one constant speed.
Each step a particle counts its neighbours within a radius, L on its
left and R on its right, N in all, and turns by
`alpha + beta * N * sign(R - L)`. With alpha 180 degrees and beta 17
degrees, sparse particles spin in place and dense ones form cells that
grow and divide.

Cost. One neighbour count a particle on a hashed grid, one sine and one
cosine. Fewer operations than the force loop of `particles.js`.

In skindeep. Inputs: beta and the speed are the knobs, for
`level.treble` and `level.bass`, and a tool call adds a clutch of
particles in its class's colour, which seeds a cell where the density
passes the threshold. A candidate third rule for `particles.js`, not a
mode of its own (section 7). Read the paper for its parameters first.

### 3.4 Lenia, SmoothLife and Particle Lenia

- https://arxiv.org/abs/1812.05433 (Bert Wang-Chak Chan, Lenia, Complex
  Systems 28(3), 2019)
- https://arxiv.org/abs/1111.1567 (Stephan Rafler, SmoothLife, 2011)
- https://google-research.github.io/self-organising-systems/particle-lenia/
  (Mordvintsev, Niklasson and Randazzo, 2022)

Lenia (read). A grid of values in [0, 1], updated by
`A <- clip(A + dt * G(K * A), 0, 1)`, where `K * A` is a convolution
with a ring-shaped kernel of radius R, and the growth is
`G(u) = 2 exp(-(u - mu)^2 / (2 sigma^2)) - 1`. The kernel's core is
`exp(alpha - alpha / (4 r (1 - r)))` with alpha 4. The glider Orbium
has T = 10, so dt = 0.1, mu = 0.15 and sigma = 0.016 (summary, from a
figure caption that also gives R = 185, a high-resolution rendering).
Chan's software runs Orbium at R = 13 (recall). SmoothLife is the
earlier continuous Life with a disc and a ring in place of one kernel
(recall: only its abstract was read, which calls it "the generic
generalization of Conway's 'Game of Life' to a continuous domain").

Cost. A direct convolution costs cells times about pi R^2 taps: at 128
by 64 and R = 13, 8192 times 531, about 4.3 million multiply-adds a
step. By FFT the cost does not depend on R. `quantum.js` exports `fft`
and `plan`, and a 2D transform of 128 by 64 is 53,248 butterflies (64
rows of 448 and 128 columns of 192). A Lenia step is two transforms,
8192 complex multiplies and 8192 exponentials, the same order as one
Quantum step.

Particle Lenia (read). No grid. Each particle sits in a field
`U(x) = sum_i K(|x - p_i|)` with `K(r) = w_K exp(-(r - mu_K)^2 /
sigma_K^2)`, a growth `G(u) = exp(-(u - mu_G)^2 / sigma_G^2)` and a
repulsion `R(x) = (c_rep / 2) sum_i max(1 - |x - p_i|, 0)^2`. Particles
descend the energy `E = R - G` with no momentum:
`dp_i/dt = -grad E(p_i)`. Defaults: mu_K 4.0, sigma_K 1.0, w_K 0.022,
mu_G 0.6, sigma_G 0.15, c_rep 1.0, 200 points, dt 0.1.

Cost of Particle Lenia. Two passes over the pairs, one for U and one
for the gradient: 2 N^2 exponentials at most, 80,000 at N = 200. The
kernel is negligible past about `mu_K + 3 sigma_K = 7` units, so the
hashed grid of `particles.js` cuts the pairs to neighbours.

In skindeep. Lenia is a new mode, with its inputs in 5.5. Particle
Lenia fits `particles.js` as a third rule beside the two there, at 200
to 400 points, drawn as that file draws. Its inputs: `level.treble`
moves mu_G, the density the particles seek, so the bodies swell and
tighten, `level.bass` sets the steps a frame, and a tool call adds a
few points in its class's colour.

### 3.5 Reaction-diffusion

- https://www.karlsims.com/rd.html (Karl Sims, Gray-Scott tutorial)

Algorithm (read). Two fields A and B on a grid. Each step, both
diffuse, A is fed, B is killed, and `A B^2` converts A to B. Sims:
"DA=1.0, DB=.5, f=.055, k=.062 (f and k vary for different patterns)"
with a time step of 1.0. The Laplacian is "a 3x3 convolution with
center weight -1, adjacent neighbors .2, and diagonals .05". Start with
A = 1, B = 0 and a seeded patch of B = 1. Mitosis: f = .0367, k =
.0649. Coral growth: f = .0545, k = .062. The equations are an image on
his page, and the standard Gray-Scott form (recall) is

```
A' = A + (DA lap(A) - A B^2 + f (1 - A)) dt
B' = B + (DB lap(B) + A B^2 - (k + f) B) dt
```

Cost. Per cell per step: two 9-tap stencils and about 8 more
operations. At 160 by 90 cells, 259,200 stencil taps a step. The
pattern moves slowly, so a frame takes several steps: 8 steps is about
2.1 million taps a frame.

In skindeep. A new mode (5.3). f and k are two numbers that select the
regime, a natural target for two session levels.

### 3.6 Clifford and de Jong attractors

- https://paulbourke.net/fractals/clifford/ (Paul Bourke, 2004, the map
  attributed to Cliff Pickover)
- https://paulbourke.net/fractals/peterdejong/ (Paul Bourke, 1989,
  after Scientific American, July 1987)

Algorithm (read). One point iterated for ever.

```
Clifford:  x' = sin(a y) + c cos(a x)     y' = sin(b x) + d cos(b y)
de Jong:   x' = sin(a y) - cos(b x)       y' = sin(c x) - cos(d y)
```

Examples: Clifford a = -1.4, b = 1.6, c = 1.0, d = 0.7. De Jong a =
1.641, b = 1.902, c = 0.316, d = 1.525. Bourke's drawing method: do not
plot points, count the visits to each cell of a large grid, iterate far
longer than seems needed, then map the counts to colour as a separate
step.

Cost. Four sines or cosines an iteration, and a histogram pass over the
grid a frame. At 150,000 iterations a frame, 600,000 trigonometric
calls, plus 57,600 cells of a 320 by 180 histogram.

In skindeep. A new mode (5.2). Four parameters, each a smooth knob: the
figure morphs continuously as they drift, and jumps to a new figure
when one is reset.

### 3.7 Fractal flames

- https://flam3.com/flame_draves.pdf (The Fractal Flame Algorithm, by
  Scott Draves and Erik Reckase by recall). The fetch refused the file
  for its size, so nothing below is read from it.
- https://en.wikipedia.org/wiki/Fractal_flame , which credits Scott
  Draves with the flame, 1992.

Algorithm (read, Wikipedia). An iterated function system whose maps
are not affine. Each map is a weighted sum of variations of an affine
map:
`F_j(x, y) = sum_k w_k V_k(a_j x + b_j y + c_j, d_j x + e_j y + f_j)`.
Variations: linear `(x, y)`, sinusoidal `(sin x, sin y)`, spherical
`(x, y) / (x^2 + y^2)`. The chaos game picks map j with probability
p_j, and the point carries a colour that each map pulls halfway to its
own: `c = (c + c_j) / 2`. Each cell of a histogram keeps a count and an
average colour. Display: `alpha = log(count) / log(max count)`, and the
colour is the average colour times `alpha^(1 / gamma)`, gamma above 1.
Swirl, another of Draves's variations, is `(x sin r^2 - y cos r^2,
x cos r^2 + y sin r^2)` (recall).

Cost. The affine chaos game plus a few operations for a variation, and
a logarithm a cell at display.

In skindeep. `fern.js` already holds the chaos game: `iterate(maps,
cum, n, p, out)` at line 61 and four affine map sets. A flame is that
loop with a nonlinear variation after each affine map, a colour index
carried along the orbit, and a log-density display. Inputs: a slow
level weights the variation. Best use: an augmentation of Fern's still
forest (6.3), not a new mode.

### 3.8 Curl noise

- https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf
  (Bridson, Hourihan and Nordenstam, Curl-Noise for Procedural Fluid
  Flow, SIGGRAPH 2007)

Algorithm (read). Take a scalar noise `psi(x, y, t)` as a stream
function. The velocity is its curl, equation (2) of the paper:
`v = (d psi / dy, - d psi / dx)`. The paper: "the curl of a smooth
potential is automatically divergence-free", so "No sources or sinks
('gutters') are possible", which plain noise used as a velocity
suffers. Noise of length scale L gives "vortices of diameter
approximately L and speeds up to approximately O(1/L)". Octaves add
turbulence. To make the flow slide along a wall, multiply psi by a ramp
of the distance to the wall, equations (3) and (4):
`ramp(r) = 15/8 r - 10/8 r^3 + 3/8 r^5` inside |r| < 1. A vortex at a
point is one more potential added to psi, equation (7). Derivatives
come by finite differences.

Cost. Per particle per step: 3 noise evaluations for a one-sided
difference, or 4 for a central one, per octave. Or tabulate psi on a
coarse grid once every few frames and take differences of the table: 2
bilinear reads a particle.

In skindeep. Inputs: a level scales an octave's amplitude, an event
adds a vortex potential for a moment. No mode of its own: a flow with
nothing in it has no state for an event to change. It is the best
carrier flow for particles other modes own. `particles.js:76` to `80`
already carries Living filaments on a stream function, one fixed
product of sines. `sunset.js` has `noise` and `fbm` (lines 93 and 104),
not exported. Augmentations 6.2 and 6.4.

### 3.9 Boids

- https://www.red3d.com/cwr/boids/ (Craig Reynolds, 1986, SIGGRAPH
  1987)

Algorithm (read). Separation, "steer to avoid crowding local
flockmates". Alignment, "steer towards the average heading of local
flockmates". Cohesion, "steer to move toward the average position of
local flockmates". A neighbourhood is a distance and an angle about the
heading.

Cost. Per agent per step, one read of each neighbour: `flock.js` caps
them at 24 under the distance rule (`MAX_N`) and Murmuration reads 7 by
rank, found on a hashed grid.

In skindeep. Done three times over: `flock.js` cites this paper and
adds rank neighbours, fear and predators, and Savannah hunt,
Murmuration and Bait ball run on it and already answer every event. A
fourth boids mode adds nothing. What the flocking modes lack is moving
air and water around the animals, which curl noise gives (6.4).

### 3.10 Fluid simulation

- https://www.dgp.toronto.edu/public_user/stam/reality/Research/pdf/GDC03.pdf
  (Jos Stam, Real-Time Fluid Dynamics for Games)
- https://developer.nvidia.com/gpugems/gpugems/part-vi-beyond-triangles/chapter-38-fast-fluid-dynamics-simulation-gpu
  (Mark Harris, GPU Gems chapter 38)
- https://github.com/PavelDoGreat/WebGL-Fluid-Simulation (MIT, its
  references name GPU Gems chapter 38)
- https://mikeash.com/pyblog/fluid-simulation-for-dummies.html (Mike
  Ash, 2006, Stam's solver step by step)

Algorithm (read, Stam, pages 1, 2, 6 and 7). A velocity grid and a
density grid. Diffusion is implicit, solved by Gauss-Seidel relaxation:
the loop of the paper's `diffuse` runs k from 0 below 20, so 20 sweeps.
Advection is semi-Lagrangian: trace each cell's centre backwards
through the velocity and interpolate the old field there. The paper:
"our algorithms are stable, and never 'blow up.'" Projection (recall
for Stam, read in Harris) solves a Poisson equation for pressure by the
same relaxation and subtracts its gradient, which leaves the velocity
free of divergence. Harris gives the order on a GPU: advect, diffuse,
add forces, compute pressure, subtract its gradient, with 40 to 80
Jacobi iterations for the pressure (summary).

Cost on the CPU. Per step, with viscosity zero so no velocity
diffusion: 2 velocity advections, 1 projection, 3 dye advections for
colour. At 96 by 54 = 5184 cells: 25,920 bilinear samples and 20 times
5184 = 103,680 relaxations of 4 adds and a multiply. Fewer operations
than the reaction-diffusion mode, because one step a frame suffices.

Cost on WebGL. A fragment pass per stage and per Jacobi iteration at
the simulation's resolution. Decision 0015 rejects WebGL for the
procedural modes: each pane would take one of the eight contexts, and
under swiftshader a fragment pass runs on the CPU anyway. A GPU fluid
as PavelDoGreat's needs that decision revisited.

In skindeep. A new mode at low resolution on the CPU, with its inputs
in 5.4. The dye field, scaled up with smoothing, hides the coarse grid:
smoke has no sharp edges to lose.

### 3.11 Shadertoy classics and domain warping

- https://iquilezles.org/articles/warp/ (Inigo Quilez, domain warping)
- https://www.shadertoy.com/view/Ms2SD1 and
  https://www.shadertoy.com/view/4dS3Wd refused the fetch with HTTP
  403, so no Shadertoy page was read. Seascape by TDM is the first of
  the two (recall).

Algorithm (read, Quilez). Warp the domain of a fractal noise with the
noise itself: `f(p) = fbm(p + fbm(p + fbm(p)))`. In two levels:

```
q = (fbm(p), fbm(p + (5.2, 1.3)))
r = (fbm(p + 4 q + (1.7, 9.2)), fbm(p + 4 q + (8.3, 2.8)))
f = fbm(p + 4 r)
```

The offsets only decorrelate the samples.

Cost. Five fbm a pixel, each of several octaves: at 4 octaves, 20 noise
evaluations a pixel. A 640 by 360 pane is 230,400 pixels and 4.6
million noise evaluations a frame. At 160 by 90 it is 288,000. In a
shader the same count runs on the GPU, and under swiftshader it is the
CPU cost at full size again.

In skindeep. Shadertoy's classics are per-pixel fragment programs:
raymarched seas and clouds, tunnels, plasmas (recall). The Canvas2D
route can afford them only at a quarter of the size or less. The other
route decision 0015 allows is a butterchurn preset written by the
project (`presets.js`, kind `milk`), whose warp and comp shaders are
fragment programs with a feedback buffer. Domain warping suits that
route, with a level on the warp's strength: an augmentation of Plasma
(6.5). A raymarched scene does not suit it, and Sunset clouds already
marches a volume on the CPU within a budget.

### 3.12 Also looked at

- Diffusion-limited aggregation
  (https://en.wikipedia.org/wiki/Diffusion-limited_aggregation ,
  "proposed by T.A. Witten Jr. and L.M. Sander in 1981"): a particle
  walks at random until it touches the seed or the cluster, and sticks.
  A growth that only accumulates suits a session badly: an event can
  add walkers, and nothing calms or reverses the picture short of a
  wipe. Go's board, cleared when full, already plays that part.
- Anders Hoff's sand splines and differential line
  (https://inconvergent.net/generative/sand-spline/ ,
  https://inconvergent.net/generative/differential-line/ ): both pages
  refused the fetch with HTTP 403, so they are not judged here.

## 4. What a new mode owes

From `app/viz/viz.js`, `modes.js` and decision 0015:

- A row `{ id, label, kind: 'canvas' }` in `app/viz/modes.js`, a
  `<script>` tag in `app/viz/index.html`, and the id in the exact list
  of `test/viz-modes.test.js:112`. Decision 0015 states the count of
  modes and lists them.
- A file that registers `VizCanvas[id]`, a function of `(canvas, env)`
  that returns `draw(synth, dt)` and, if wanted, `pointer(kind, x, y,
  down, steps)` and `probe()`. Without `pointer`, a press sounds a tone
  in the signal.
- `draw` gets the time since the last frame, at most 0.1 s, and the
  frame rate may be capped (`pace.js`). A grid automaton or a
  reaction-diffusion system has a fixed step, so the mode keeps an
  accumulator and runs whole steps, with a cap on steps a frame, as
  `quantum.js` does with `STEPS = 8`.
- The simulation core exports under `module.exports` with no DOM, so a
  test can step it, as `particles.js` exports `world`.
- Grid modes draw into an `ImageData` at the grid's size on an
  offscreen canvas, then `drawImage` it to the pane with smoothing: one
  blit a frame. Ten files in `app/viz/` already use `ImageData`.
- Every event of kinds 1 to 6 changes the picture, and the mode calms
  at idle.
- Decision 0015, "Carbon's flashes and its clocks": issue #164 "sets
  the bound, no region of the pane flashing more than three times in
  any one second (WCAG 2.2, success criterion 2.3.1)". The advice here,
  beyond that bound: let an event ease in over a few hundred
  milliseconds, and never white out the pane.
- The window shares the machine with the agent's work. A mode sheds
  load by its own budget when frames run long, as `sunset.js` does with
  `BUDGET = 2.5`.

## 5. The five best conversions, ranked

### 5.1 Trails: Fluoddity's rule on the CPU

id `trails`, label "Trails", file `app/viz/trails.js`. First because it
is the mechanism the existing two modes name as their inspiration and
do not use, and because its controls, mutate, select, sweep, are a
session's events almost one for one.

Data.

- N = 12,000 entities in typed arrays: `px, py, vx, vy` as
  `Float32Array(N)`, `cohort` as `Uint8Array(N)`.
- A trail grid of 192 by 108 cells, wrapped: `tx, ty` as
  `Float32Array(cells)`, the flow, and `td`, a density for drawing.
- Six cohorts, one per tool class. A rule is a `Float32Array(80)`: ten
  centres of four frequencies and four amplitudes. `rules[c]` is the
  cohort's rule now, `goal[c]` the rule it eases toward.
- A sine table of 1024 entries, so the rule costs lookups and no call
  to `Math.sin`.

Update, per sub-step, per entity:

1. Heading `h = v / |v|`. Sensor points at `p + D rot(h, +A)` and
   `p + D rot(h, -A)`.
2. Read `(tx, ty)` at both, nearest cell, rotate both into the frame of
   h, scale by the gain: four inputs.
3. `out = F(L, R) + mirror(F(mirror(R), mirror(L)))`, F the sum over
   the ten centres of section 2.
4. `v = v * drag + (axial * out.x) h + (lateral * out.y) perp(h)`.
   `p = p + v + strafe * (out.z h + out.w perp(h))`. Wrap.
5. Deposit: add `v * (1 - persistence)` to `(tx, ty)` and 1 to `td` at
   the entity's cell.

Then per cell: multiply `tx, ty, td` by the persistence, and blur with
Fluoddity's form, the cell with its four neighbours (section 2).
Fluoddity spreads each deposit over a Gaussian quad. One cell and the
blur stand in for that here.

Cost. Two sub-steps a frame: 24,000 entity updates, each 2 grid reads,
20 dot products of 4 terms and 80 table lookups (40, doubled for the
mirror), so 1.92 million lookups a frame. The grid: 20,736 cells times
3 channels times about 7 operations a sub-step. Shedding load: one
sub-step, or half the entities, by the frame time.

Rendering. An `ImageData` of 192 by 108. Each cell's brightness is
`asinh(k * td)`, after the web port's tone curve, and its hue is the
direction of `(tx, ty)` blended with the hue of the cohort that last
wrote it. Blit to the pane with smoothing. Over it, the entities of the
newest cohort as faint points in `lighter`, as `particles.js` draws.

Driven by the session.

- Tool call (kind 2, cls c): cohort c's `goal` becomes a mutant of the
  parent rule, by Fluoddity's mutation at a small amount, and a tenth
  of its entities reset onto a ring, so the class's colour blooms from
  a point.
- Prompt (3): every cohort's goal mutates at a larger amount, a new
  figure for a new turn. Rules ease toward their goals over 2 s, so no
  frame jumps.
- Stop (4): selection. The cohort whose entities align best with the
  trail under them becomes the parent of all, and the hazard rate drops
  to zero, so the figure settles.
- Subagent (5): a seventh, short-lived cohort with a random rule.
- Compaction (6): persistence drops for 1.5 s, and the trail thins.
- Output (1): a brush stroke of flow across the pane at a random
  height, Fluoddity's mouse drawing done by the session.
- `level.bass`: the global force multiplier. `level.treble`: the sensor
  gain. `level.busy`: the second sub-step. `level.idle`: drag rises and
  persistence rises, so the web freezes in place and dims.
- Pointer: a drag paints flow along its path. A click selects the
  cohort of the entity under it as the parent.

The amounts, the sensor angle and distance, and the range of each
slider are to be found by trying the mode live. Fluoddity's shaders
give the formulas and no defaults.

Tests that pay: the rule's mirror symmetry (a mirrored state steps to
the mirrored state), and bounded speed at idle and under activity, as
`test/viz-particles.test.js` checks its world.

### 5.2 Attractor: Clifford and de Jong by density

id `attractor`, label "Attractor", file `app/viz/attractor.js`. Second
because it is the most picture for the least code and cost, and unlike
anything in the menu: the figure is one orbit's density, drawn by four
numbers.

Data. `hist` as `Float32Array(W * H)` at half the pane's size, at most
480 by 270. A second histogram `tint` holding a colour coordinate. The
orbit's point `(x, y)`, the parameters `a, b, c, d` and their targets.

Update. Each frame: multiply `hist` and `tint` by `exp(-dt / tau)`, tau
1.5 s, then iterate the map P = 150,000 times. Each iteration adds 1 to
`hist` at the point's cell and adds the previous point's x, mapped to
[0, 1], to `tint` there. The parameters move a little each frame along
a slow Lissajous path about their targets, so the figure breathes, and
the decay blends the old figure into the new.

Rendering. Per cell, brightness `log(1 + hist) / log(1 + max)`, Bourke's
separate colour step and the flame's display rule, and hue from
`tint / hist` through a palette. One `ImageData`, one blit. Cost in
3.6.

Driven by the session.

- `level.bass` and `level.busy`: P, from 30,000 at idle to 150,000, so
  a working session draws a dense bright figure and an idle one a faint
  grainy one.
- `level.treble`: the amplitude of the Lissajous drift.
- Tool call: nudges one parameter by its class, read moves a, edit b,
  shell c, web d, agent and other two at once, and tints the next
  second of orbit in the class's hue.
- Prompt: new targets, drawn from a short table of parameter sets,
  Bourke's six examples first, eased over 3 s. The map alternates
  between Clifford's and de Jong's.
- Stop: the drift stops and tau grows to 6 s, so the figure sharpens to
  its finest grain. Compaction: `hist` halves at once.
- A guard: a parameter set whose orbit collapses to a few cells, seen
  as most of the last 1000 points in fewer than 50 cells, is replaced
  by the next table entry.
- Pointer: a drag moves (a, b) with x and (c, d) with y.

### 5.3 Reaction: Gray-Scott

id `reaction`, label "Reaction", file `app/viz/reaction.js`. Third:
spots that divide and coral that grows are an apt picture of work
spreading, and the cost is bounded by the grid.

Data. `A, B, A2, B2` as `Float32Array(160 * 90)`, wrapped at the edges.
`f` and `k` as numbers, or as two small fields if sweeps are wanted.

Update. A fixed step of Sims's rule (3.5), dt 1.0, with his stencil.
Steps a frame from an accumulator: 2 at idle to 10 when busy.

Rendering. `ImageData` at 160 by 90, value from `A - B` through a
palette of two inks on paper, an emboss from the gradient of B for
relief, blit with smoothing.

Driven by the session.

- `level.bass`: steps a frame. `level.treble`: f from .0367 toward
  .0545, the path from mitosis to coral in Sims's examples, with k
  following from .0649 to .062. A fast token rate turns dividing spots
  into growing coral.
- Tool call: a disc of B = 1 at a place set by its class, in a hue the
  palette keeps for a few seconds. Output: a small seed at random.
- Prompt: a line of B across the pane, a front that both sides grow
  from. Subagent: a ring. Stop: f and k ease to the mitosis values and
  the steps fall. Compaction: B is multiplied by 0.3, which kills thin
  structure and lets the rest regrow.
- Idle: k rises slowly, the pattern thins toward bare paper, and the
  first event reseeds it.
- Pointer: a drag paints B.

A guard: if B's sum falls under a floor, reseed three discs, so the
pane is never blank. The straight path between Sims's two settings may
cross a dead regime. Try it live before fixing the path.

### 5.4 Ink: stable fluids

id `ink`, label "Ink", file `app/viz/ink.js`. Fourth: every event is a
jet of dye, the most direct reading of activity as motion in the menu.

Data. `u, v, u0, v0, p, div` and three dye channels `r, g, b`, each a
`Float32Array((96 + 2) * (54 + 2))` with Stam's border cells.

Update. Stam's step (3.10): add forces, advect velocity, project with
20 Gauss-Seidel sweeps, advect dye, multiply dye by a decay. One step a
frame with the frame's dt, which the semi-Lagrangian step allows.
Vorticity confinement keeps the curls a coarse grid would smear
(recall, Fedkiw and others, not read here).

Rendering. Dye into an `ImageData` at 96 by 54, tone-mapped by `1 -
exp(-c)` per channel, blitted with smoothing. Cost in 3.10.

Driven by the session.

- Tool call: a jet from the edge at a place and angle set by its class,
  dye in the class's hue, force by `level.bass`.
- Output: a puff at the centre. Prompt: two opposed jets that collide
  and roll up. Subagent: a ring of small jets. Stop: forces off, the
  dye drifts and fades. Compaction: a strong decay for a second.
- `level.treble`: confinement strength, so a fast token rate gives fine
  curls. Idle: a slow buoyant plume in one grey ink.
- Pointer: a drag is a force and a dye source.

Write the solver from the paper's description. Stam's paper prints C
code, and no licence for it was seen on the four pages read.

### 5.5 Lenia

id `lenia`, label "Lenia", file `app/viz/lenia.js`. Fifth: the most
lifelike picture, and the most fragile. Lenia's creatures live in
narrow bands of mu and sigma (recall), and a careless seed dies or
floods.

Data. `A` as `Float32Array(128 * 64)`, scratch `re, im`, and the
kernel's transform `Kre, Kim`, built once from Chan's kernel at R = 13
cells. The FFT is `quantum.js`'s `fft` and `plan`, which that file
exports.

Update. Per step: transform A, multiply by the kernel's transform,
transform back, then `A = clip(A + dt * G(U), 0, 1)` with Chan's G.
Fixed dt 0.1, 1 to 4 steps a frame. Cost in 3.4.

Rendering. `ImageData` at 128 by 64, a palette over A, with the growth
G(U) as a second tint so the leading edge of a glider glows.

Driven by the session.

- Tool call: stamp an Orbium, kept as a small table of cells, at a
  place and heading set by its class. Output: a random blob, which
  mostly dies, a spark.
- Prompt: clear half the field and stamp three. Subagent: a pair bound
  to collide. Stop: steps a frame fall to 1.
- `level.bass`: steps a frame. `level.treble`: mu within a band found
  by trial to keep Orbium alive, so the creatures swell and thin.
- Idle: nothing, the gliders glide. A guard reseeds when the mass falls
  under a floor and halves the field when it passes a ceiling.

Open before building: Orbium's cell table and its stable band at R = 13
on a 128 by 64 torus are not established here. The values in 3.4 are
(summary) and (recall). Read them from Chan's paper or his repository
first, and check that repository's licence before copying a cell
table. If they prove fragile, Particle Lenia (3.4) is the fallback,
with defaults that were read.

## 6. The five best augmentations, ranked

### 6.1 Chromatic cells: an evolving table of forces

Mode `chromatic`, file `app/viz/particles.js`. From Clusters, Particle
Life and Fluoddity's mutation.

Now: `attraction` at `particles.js:60` is a fixed function of the
difference of kinds. Change: a 6 by 6 `Float32Array` table `M[a][b]`,
asymmetric, with a goal table it eases toward over about 2 s.

- Prompt: a new goal, random in a range about the present values, -0.3
  to 0.35, with the diagonal kept positive so cells still form.
  Ventrella's 36 fields.
- Tool call of class c: row c of the goal mutates a little, and the
  particles of kind c get a kick. Each tool class is a species.
- Stop: the goal returns to the present circulant table, the known
  calm state.
- Idle: the table eases toward weak attraction only, and the cells
  drift apart into a still mosaic.

Cost per frame: a table read in place of a branch. The existing tests
of bounded motion must hold at the extremes of the table, which fixes
the range.

### 6.2 Living filaments: a flow trail and curl noise

Mode `filaments`, file `app/viz/particles.js`. From Fluoddity's vector
trail and from Bridson.

Now: strands form by a pairwise alignment term, `0.7 * (b.v - a.v)` at
lines 64 to 67, and ride one fixed product of sines (lines 76 to 80).

Change, two parts.

- The trail. A grid of the hashed grid's shape or twice as fine holds a
  flow `(tx, ty)`. Each particle adds its velocity to its cell, the
  grid decays, and each particle steers toward the flow read one sensor
  distance ahead of it. This is Fluoddity's coupling in its simplest
  form, and it replaces the pairwise alignment term, so the inner loop
  does less.
- The carrier. The stream function becomes two octaves of value noise
  tabulated on a coarse grid, 32 by 18, redrawn every few frames as
  time moves through it, and the velocity is Bridson's curl by
  differences of the table. Vortices of several sizes wander, where now
  one lattice of eddies stands still.

Driven by the session: `level.treble` scales the fine octave, a tool
call adds a vortex potential (Bridson's equation 7) at a place set by
its class for 2 s, a stop removes the fine octave so the strands comb
out straight.

Cost: 2 bilinear reads a particle for the carrier, 1 read and 1 write
for the trail, less the alignment term removed.

### 6.3 Fern: the forest as a flame

Mode `fern`, file `app/viz/fern.js`. From the fractal flame.

Now: a "still forest of the four species grown by the chaos game"
behind the fronds, with `iterate` and four affine map sets.

Change. Accumulate the forest's orbit into a density histogram and
draw it by the log of the count, which keeps the fine structure a plain
plot of points saturates. Carry a colour coordinate along the orbit,
each map pulling it halfway to its own value, so stem, frond and
leaflets keep distinct hues that mix where they overlap. Apply one
nonlinear variation after the affine map, weighted by a slow level: the
forest bends from Barnsley's fern at rest toward a flame-like cousin
under load. The sinusoidal and spherical variations of 3.7 were read.
Swirl, the apt one for a fern, is there by recall only: take it from
Draves's paper.

Driven by the session: `level.busy` eases the variation's weight from
0 to about 0.3, a compaction, which already withers the older half of
the garden, halves the histogram, and idle returns the forest to the
plain fern in moonlight. Cost: the chaos game as now, plus one
histogram pass at the forest's resolution when it is redrawn. How the
forest is cached and redrawn now was not read: check it first, since a
forest drawn once would have to be redrawn as the weight moves.

### 6.4 Bait ball and Savannah hunt: water and air that move

Modes `baitball` and `savannah`, files `app/viz/baitball.js` and
`app/viz/savannah.js`. From curl noise.

Now: Bait ball's header names "snow drifting near the lens and the
diver's bubbles". Savannah's dust moves on one straight wind, its speed
`0.8 + 3.5 * min(1, L.treble)` (`savannah.js:438` to `441`).
Murmuration's canopy sways by sums of sines scaled by the treble
(`murmuration.js:919` to `923`).

Change. One small shared helper, a tabulated curl-noise field as in
6.2, advects the snow and the dust. Each predator and the school's
centre add Bridson's vortex or rigid-motion potential, equations (6)
and (7), so snow swirls in a shark's wake and dust curls behind the
running herd. The flock rule in `flock.js` is not touched.

Driven by the session: `level.treble` scales the field's amplitude, as
it scales the wind's speed now, so the dependence the modes have is
kept. Beyond that the animals already answer the events, and the medium
now answers the animals. Cost: 2 bilinear reads for each ambient
particle.

### 6.5 Plasma: domain warping

Mode `plasma`, file `app/viz/presets.js`. From Quilez.

Now: a butterchurn preset, the project's own. Change: its comp shader
computes Quilez's two-level warp (3.11) from a noise sampler, and
colours by f and by the lengths of q and r. The frame equations feed
`level.bass` into the factor 4 of the warp, through a q variable as
`presets.js` already passes `q32`, so output swells the folds, and
treble shifts the palette.

Check first: which noise samplers butterchurn gives a preset. Decision
0015 names two built-in textures, clouds2 and an empty one, and
butterchurn's generated noise textures are (recall). Cost: five fbm a
pixel in a fragment shader, a heavy load under swiftshader, so measure
it there before it ships. If it fails that test, the same warp at a
quarter of the size is a wash for Sunset clouds' sky, which `sunset.js`
paints small and caches.

## 7. Judged and set aside

- A fourth boids mode: `flock.js` and three modes cover it.
- A flow field as a mode of its own: no state, nothing for an event to
  change that lasts.
- A WebGL fluid or a Shadertoy port as a `canvas` mode: against
  decision 0015's rejection of WebGL for procedural modes. It would be
  a decision to reopen, not a mode to add.
- Fluoddity at its own scale: 18,000,000 entity updates a frame is a
  compute-shader load, and the page has no WebGPU path.
- Primordial particles and Particle Lenia as modes of their own: each
  is a rule for `particles.js`, which would then hold four similar
  drawings. One is worth adding only if 6.1 leaves Chromatic cells
  still too uniform.
