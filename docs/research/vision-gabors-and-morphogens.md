# Computational visual neuroscience: Gabors, morphogens, and procedural scenes

Status: current, gathered 2026-12-15 from the primary sources cited below
(PubMed XML, PubMed Central full-text XML and HTML, Crossref works metadata,
and primary laboratory pages) and from checkout `6ed6085` (`app/viz/`).
Research only: no visualizer code was run and no frame times were measured.
Every computational cost in Section 8 is an operation count derived from
stated grid sizes, never a wall-clock time.

How to read the sourcing. Each fact carries one of two marks:

- (read): taken directly from the primary source text as fetched (full text
  from PMC XML/HTML or primary lab web pages, or PubMed/Crossref primary
  metadata and abstracts when the publisher restricts full-text XML).
- (summary): summarized from a search or cross-reference without reading the
  original full text directly.

No fact relies on unverified memory. All identifiers (PMID, PMCID, DOI) were
checked against live NCBI E-utilities and Crossref API responses.

## 1. Main findings and verified corrections

Six lines of computational visual neuroscience supply concrete, low-cost
mathematical operators for procedural naturalistic and alien visualizers at
`240x135`:

1. **Virtual Morphogenesis (VM) and Virtual Phylogenesis (VP)** grow novel
   naturalistic 3D forms ("digital embryos") from an icosahedral triangle mesh
   via morphogen-mediated cell division, growth, movement, and programmed cell
   death, and embed them in self-textured camouflage clutter (Section 2).
2. **NDSU CVCN psychophysics** characterizes how humans separate natural from
   synthetic Portilla-Simoncelli textures, how face pareidolia responds to
   `1/f` spectral slope, orientation bandwidth, and contrast negation, and how
   a 42-filter Oriented Difference of Gaussians (ODOG) bank with per-channel
   RMS normalization explains brightness and contrast induction (Section 3).
3. **Motion Clouds** unify dense drifting Gabor wavepackets with causal AR(2)
   autoregressive synthesis, cutting complexity from cubic 3D FFT volumes to
   real-time 2D frame-by-frame updates keeping only three frames in memory
   (Section 4).
4. **Double-drift / curveball Gabors** decouple carrier and envelope velocity
   under positional uncertainty, producing perceived trajectory bends of
   45 deg or more that a 3-state Kalman tracker explains and that dissociate
   direct saccades from smooth pursuit (Section 5).
5. **Phase congruency and ventral-stream metamers** identify lines and edges
   via quadrature local energy peaks and model V2 peripheral pooling via
   log-polar Portilla-Simoncelli correlations with critical scaling
   `s_0 = 0.48 +/- 0.02` (Section 6).
6. **V1 shift-twist `E(2)` symmetry, divisive normalization, and DKL opponent
   axes** explain Kluver geometric form constants, contrast gain control, and
   the separation of luminance from isoluminant chromatic channels (Section 7).

Four verification notes from primary-source checks:

- **Brady and Kersten (2003) pagination**: PubMed (PMID 12901712) and the
  Hegde lab reference list record *Journal of Vision* 3(6):413-422 (article 2,
  DOI `10.1167/3.6.2`), rather than 413-427 (read).
- **Kwon, Tadin, and Knill (2015) PMCID**: The verified record is PMID
  26080410, PMCID `PMC4491751`, DOI `10.1073/pnas.1500361112` (read).
  `PMC4491742` is an unrelated ecology article on African herbivore diets.
- **Morrone and Burr (1988) PMID**: The verified record is PMID `2907382`,
  DOI `10.1098/rspb.1988.0073` (read). PMID `2907146` is an unrelated 1988
  *Pharmazie* article by P. Nuhn.
- **NDSU 2009-2015 eye-tracking + digital embryo check**: Searches on PubMed
  and Crossref returned zero peer-reviewed papers combining a North Dakota
  State University affiliation with digital embryos and eye tracking during
  2009-2015 (read). Mark Brady's verified NDSU-affiliated PubMed paper from
  that period is Brady and Legge (2009, PMID 19109599, PMC4080814) on digital
  camera calibration for natural scene statistics, alongside his NDSU
  supervision of Dan Gu on the Digital Embryo Workshop (DEW) software
  documented on `hegde.us` (read). Published digital-embryo camouflage
  detection, clutter fMRI, and localization studies came from the Kersten
  (UMN) and Hegde (Georgia Health Sciences University / Augusta University)
  laboratories and used free viewing or 50 ms brief exposures rather than
  NDSU eye-tracking (read).

## 2. Pillar 1: Virtual Morphogenesis, Digital Embryos, and Camouflage Psychophysics

### 2.1 Primary sources

- Brady, M. J., and Kersten, D. (2003). "Bootstrapped learning of novel
  objects." *Journal of Vision*, 3(6):413-422 (article 2). DOI
  `10.1167/3.6.2`, PMID `12901712` (PubMed XML abstract and Crossref, read).
- Hegde, J., Bart, E., and Kersten, D. (2008). "Fragment-based learning of
  visual object categories." *Current Biology*, 18(8):597-601. DOI
  `10.1016/j.cub.2008.03.058`, PMID `18424145`, `PMC2676719` (full text via
  PMC HTML, read).
- Brady, M., and Legge, G. E. (2009). "Camera calibration for natural image
  studies and vision research." *J. Opt. Soc. Am. A*, 26(1):30-42. DOI
  `10.1364/josaa.26.000030`, PMID `19109599`, `PMC4080814` (PubMed XML and
  PMC full text, read).
- Hegde, J., Thompson, S. K., Brady, M., and Kersten, D. (2012). "Object
  recognition in clutter: cortical responses depend on the type of learning."
  *Frontiers in Human Neuroscience*, 6:170. DOI `10.3389/fnhum.2012.00170`,
  PMID `22723774`, `PMC3378082` (PMC full-text XML, read).
- Chen, X., and Hegde, J. (2012). "Learning to break camouflage by learning
  the background." *Psychological Science*, 23(11):1395-1403. DOI
  `10.1177/0956797612445315`, PMID `23064405` (PubMed XML abstract, read).
- Hauffen, K., Bart, E., Brady, M., Kersten, D., and Hegde, J. (2012).
  "Creating objects and object categories for studying perception and
  perceptual learning." *Journal of Visualized Experiments (JoVE)*,
  (69):e3358. DOI `10.3791/3358`, PMID `23149420`, `PMC3598413` (PMC
  full-text XML, read).
- Hegde, J., and Bart, E. (2018). "Making expert decisions easier to fathom:
  On the explainability of visual object recognition expertise." *Frontiers
  in Neuroscience*, 12:670. DOI `10.3389/fnins.2018.00670`, PMID `30369862`,
  `PMC6194166` (PMC full-text XML, read).
- Branch, F., Lewis, A. J., Santana, I. N., and Hegde, J. (2021). "Expert
  camouflage-breakers can accurately localize search targets." *Cognitive
  Research: Principles and Implications*, 6(1):27. DOI
  `10.1186/s41235-021-00290-5`, PMID `33825054`, `PMC8024432` (PMC full-text
  XML, read).
- Hegde Laboratory primary web pages: `http://hegde.us/digital-embryos/`,
  `http://hegde.us/digital-embryos/a-brief-history-of-digital-embryos/`, and
  `http://hegde.us/digital-embryos/some-useful-links-and-downloads/` (read).

### 2.2 Origin, NDSU affiliation, and Digital Embryo Workshop (DEW)

Digital embryos originated in Mark J. Brady's Ph.D. thesis on object learning
in Daniel Kersten's laboratory at the University of Minnesota, originally
written in C/C++ on Silicon Graphics workstations using the Inventor library
(Hegde lab history page, read). Brady and Kersten (2003) used these novel
camouflaged forms to demonstrate "bootstrapped learning": human observers
build a shape model and achieve accurate recognition of an unfamiliar target
even when every training image is heavily camouflaged in plain view, without
color or motion cues that segment single samples (PMID 12901712, read).

Brady's faculty affiliation at North Dakota State University is directly
attested in Brady and Legge (2009), listing "Department of Psychology, North
Dakota State University, Fargo, ND 58105, USA" (`mark.brady@ndsu.edu`)
(PMID 19109599, read). On the software side, two parallel branches evolved
from the Inventor code (Hegde lab history page, read):

1. **Brady's DEW branch**: Nathan Gossett (University of Minnesota) ported
   the Inventor code to OpenGL for Mac and Windows. Under Dr. Brady's
   direction, Dan Gu (North Dakota State University) redesigned the graphical
   user interface and added algorithmic enhancements to produce the
   menu-driven **Digital Embryo Workshop (DEW)** toolkit, incorporating
   features suggested by Jay Hegde (including simulated programmed cell death
   and Virtual Morphogenesis) (Hegde lab history and downloads pages, read).
   DEW runs turnkey on Windows and exports virtual objects in standard `.obj`
   format by default (Hauffen et al., 2012, PMC3598413, read).
2. **Bart, Hegde, and Hauffen research suite**: Evgeniy (Eugene) Bart and Jay
   Hegde independently ported the Inventor code to OpenGL under C/C++ for
   Cygwin (including `growEmbryos.exe`), later extended by Karin Hauffen at
   Georgia Health Sciences University with MATLAB, MaxScript, and OpenCV
   scripts (Hegde lab history page and PMC3598413, read).

### 2.3 Virtual Morphogenesis (VM), Virtual Phylogenesis (VP), Morphing, and PCA

Hauffen et al. (2012, PMC3598413, read) and Hegde et al. (2012, PMC3378082,
read) specify the procedural mechanisms of digital embryos:

- **Mesh substrate**: Every run starts from a uniform icosahedron whose
  surface "cells" are represented as triangles (PMC3598413, PMC3378082, read).
- **Virtual Morphogenesis (VM)**: Iterative developmental cycles simulate
  four embryonic processes: morphogen- or hormone-mediated cell division,
  cell growth, cell movement, and programmed cell death (PMC3598413,
  PMC3378082, `hegde.us/digital-embryos/`, read). Random parameters such as
  the location and strength of morphogen sources constitute an embryo's
  "genotype", yielding a unique 3D shape on each run (e.g., 40 growth cycles
  in `growEmbryos.exe`, PMC3598413, read). Cell division increases cell count,
  surface smoothness, and shape complexity, whereas cell growth and cell
  movement deform shape without altering complexity. Programmed cell death
  creates targeted indentations (PMC3598413, read).
- **Virtual Phylogenesis (VP)**: Simulates biological evolution across
  generations `G_i \to G_{i+1}`. Selected parent embryos procreate, and
  progeny inherit parent shape while accruing heritable random genotype
  variations, forming hierarchical naturalistic object categories whose
  between-category and within-category variability arises without
  experimenter-imposed rules (Hegde, Bart, and Kersten, 2008, PMC2676719, and
  Hauffen et al., 2012, PMC3598413, read). VP also operates on arbitrary
  triangle-mesh inputs (gourd, rock, apple, face mask, cactus) when cell
  division is disabled (PMC3598413, read).
- **Vertex-correspondent Morphing and PCA**: Disabling cell division and
  programmed cell death in later generations preserves one-to-one vertex
  correspondence across sibling embryos (PMC3598413, read). Corresponding
  vertices and normals can then be linearly interpolated (morphing) or
  analyzed via Principal Components Analysis (PCA) over at least 30 objects.
  In Hauffen et al.'s example of 400 embryos (200 each from categories K and
  L), 399 non-zero principal components capture all shape variance, with PC1
  accounting for 73% and PC2 for 19% (PMC3598413, read). Hegde and Bart
  (2018, PMC6194166, read) similarly computed PCA over 400 embryos of 1474
  vertices each and sampled two subtle categories as 2D Gaussian point
  processes in the PC2-PC3 plane.
- **Camouflage and clutter rendering**: Digital embryos are textured with
  either the same natural background texture (such as leafy surfaces) or
  randomly chosen two-tone grayscale bitmaps of untextured embryo scenes that
  produce cuttlefish-like misleading shading and occlusion cues (PMC3598413,
  PMC3378082, read). In Hegde et al. (2012, PMC3378082, read), backgrounds
  composited 81 randomly drawn embryos in a jittered `9x9` grid at random
  depths, with a target embryo placed in plain view in front of the clutter.

### 2.4 Camouflage-breaking, fragment learning, and localization findings

- **Informative fragments**: Hegde, Bart, and Kersten (2008, PMC2676719,
  read) grew 3 VP classes (A, B, C, generation 4, ~1500 siblings each, 200
  exemplars per class) and trained 6 human subjects on whole objects. At
  test, subjects classified objects using single unoccluded `20x20` pixel
  high-mutual-information fragments as accurately as with whole objects,
  while performing at chance on visually matched uninformative control
  fragments.
- **Clutter-dependent cortical substrates**: In human fMRI (`n = 7` analyzed,
  `9x9 deg` displays, 400 ms presentation, free eye movements allowed), Hegde
  et al. (2012, PMC3378082, read) showed that recognizing the same camouflaged
  digital embryos activates distinct cortical spatial patterns depending on
  whether the objects were learned in strong clutter (bootstrapped learning)
  versus weak color-highlighted clutter (opportunistic learning), with left
  fusiform gyrus BOLD responses tracking trial-by-trial recognition for
  strong-clutter objects.
- **Background-statistics camouflage breaking**: Chen and Hegde (2012, PMID
  23064405, read) demonstrated that subjects trained with trial-by-trial
  feedback break camouflage by learning the statistical properties of the
  background, generalizing to unseen scenes, novel targets, and even
  target-absent scenes whose statistics mimic target-present backgrounds.
- **Target localization at 50 ms**: Branch, Lewis, Santana, and Hegde (2021,
  PMC8024432, read) trained 6 subjects on detection-only camouflage scenes
  (`16x12 deg`, fruit/foliage/nuts backgrounds, digital embryo or human head
  targets subtending `0.5-1 deg` across an `8x6` grid) to asymptotic
  `d' >= 1.95`, then tested localization with a 0.5 s random-dot mask. Even
  without localization training, experts localized targets without systematic
  2D bias (Hotelling's `T^2`, `p > 0.05` vs true target center) both in free
  viewing (`d' = 2.39 +/- 0.29`, mean Euclidean error `1.36 +/- 0.68 deg`)
  and at 50 ms exposure (`d' = 2.22 +/- 0.41`, error `1.44 +/- 0.71 deg`), a
  duration too brief for exploratory eye movements. Accuracy and precision
  were statistically indistinguishable from 7 naive observers localizing
  classical pop-out targets (`1.38-1.52 deg`).
- **Explainability of embryo categorization**: Hegde and Bart (2018,
  PMC6194166, read) trained "server" experts on PCA digital embryos (`d' >=
  1.68`) and found that written explanations pointing to spatially localized
  regions improved naive "client" categorization far more than global feature
  descriptions.

## 3. Pillar 2: NDSU Center for Visual and Cognitive Neuroscience (CVCN)

### 3.1 Primary sources

- Balas, B., Nakano, L., and Rosenholtz, R. (2009). "A summary-statistic
  representation in peripheral vision explains visual crowding." *Journal of
  Vision*, 9(12):13. DOI `10.1167/9.12.13`, PMID `20053104`, `PMC2923917`
  (PMC full-text XML, read).
- Balas, B. (2012). "Contrast negation and texture synthesis differentially
  disrupt natural texture appearance." *Frontiers in Psychology*, 3:515. DOI
  `10.3389/fpsyg.2012.00515`, PMID `23181049`, `PMC3502039` (PMC full-text
  XML, read).
- Balas, B., and Conlin, C. (2015). "Invariant texture perception is harder
  with synthetic textures: Implications for models of texture processing."
  *Vision Research*, 115(Pt B):271-279. DOI `10.1016/j.visres.2015.01.022`,
  PMID `25668773`, `PMC4529380` (PMC full-text XML, read).
- Balas, B. J., Schmidt, J., and Saville, A. (2015). "A face detection bias
  for horizontal orientations develops in middle childhood." *Frontiers in
  Psychology*, 6:772. DOI `10.3389/fpsyg.2015.00772`, PMID `26106349`,
  `PMC4459095` (PMC full-text XML, read).
- Balas, B. (2025). "Face pareidolia is sensitive to spectral power and
  orientation energy." *i-Perception*, 16(6):20416695251395442. DOI
  `10.1177/20416695251395442`, PMID `41358252`, `PMC12678727` (PMC full-text
  XML, read).
- Balas, B., Morton, M., Setchfield, M., Roshau, L., and Westrick, E. (2025).
  "Contrast negation increases face pareidolia rates in natural scenes."
  *Journal of Vision*, 25(13):5. DOI `10.1167/jov.25.13.5`, PMID `41230911`,
  `PMC12617666` (PMC full-text XML, read).
- Blakeslee, B., and McCourt, M. E. (1999). "A multiscale spatial filtering
  account of the White effect, simultaneous brightness contrast and grating
  induction." *Vision Research*, 39(26):4361-4377. DOI
  `10.1016/s0042-6989(99)00119-4`, PMID `10789430` (PubMed XML abstract,
  read).
- Blakeslee, B., and McCourt, M. E. (2004). "A unified theory of brightness
  contrast and assimilation incorporating oriented multiscale spatial
  filtering and contrast normalization." *Vision Research*,
  44(21):2483-2503. DOI `10.1016/j.visres.2004.05.015`, PMID `15358084`
  (PubMed XML abstract, read).
- Blakeslee, B., and McCourt, M. E. (2015). "What visual illusions tell us
  about underlying neural mechanisms and observer strategies for tackling the
  inverse problem of achromatic perception." *Frontiers in Human
  Neuroscience*, 9:205. DOI `10.3389/fnhum.2015.00205`, PMID `25954181`,
  `PMC4405616` (PMC full-text XML, read).
- Blakeslee, B., Cope, D., and McCourt, M. E. (2016). "The Oriented
  Difference of Gaussians (ODOG) model of brightness perception: Overview and
  executable Mathematica notebooks." *Behavior Research Methods*,
  48(1):306-312. DOI `10.3758/s13428-015-0573-4`, PMID `25761392`,
  `PMC4567956` (PMC full-text XML, read).

### 3.2 Benjamin J. Balas: natural vs synthetic textures, crowding, and face pareidolia

Before joining NDSU, Balas, Nakano, and Rosenholtz (2009, PMC2923917, read)
established the "mongrel" paradigm: computing Portilla-Simoncelli summary
statistics (1384 coefficients across four classes: luminance marginals,
luminance autocorrelation, wavelet magnitude correlations across orientation,
position, and scale, and cross-scale phase correlations) over a Bouma-law
peripheral pooling region and synthesizing foveally viewable equivalence
samples ("mongrels") predicts 4AFC crowded letter identification at 14 deg
eccentricity.

At NDSU's Center for Visual and Cognitive Neuroscience (CVCN), Balas probed
where parametric synthetic textures diverge from real natural textures and
how low-level statistics drive face pareidolia:

- **Synthetic homogenization and contrast negation** (Balas, 2012,
  PMC3502039, read): In a 4AFC oddball task (`2 deg` patches, histogram
  equalized) comparing real fruit/vegetable textures and abstract art
  (matched `1/f^\beta` slopes: `\beta = -2.36` vs `-2.20`) against
  Portilla-Simoncelli syntheses (50 iterations) and contrast-negated copies
  (180 deg phase flip), contrast negation impaired real-vs-synthetic
  discrimination for fruits/vegetables but not abstract art
  (`F(1,12) = 22.23, p = 0.001`). Moreover, oddball polarity interacted with
  category (`F(1,12) = 5.80, p = 0.033`): real oddballs were easier to spot
  among synthetic fruit/vegetable distractors (consistent with synthesis
  homogenizing material cues like gloss and shading), whereas synthetic
  oddballs were easier in abstract art.
- **Failure of illumination invariance in Portilla-Simoncelli syntheses**
  (Balas and Conlin, 2015, PMC4529380, read): Using 14 ALOT textures
  photographed under overhead vs side lighting and matched P-S syntheses
  (4 orientations, 4 scales, 21-pixel neighborhood, 50 iterations), human
  match-to-sample accuracy dropped steeply on synthetic textures under
  illumination change: Experiment 1 (`n = 13`) `91.5%` real vs `70.1%`
  synthetic (compared to `97.2%` vs `92.8%` with no lighting change,
  interaction `F(1,12) = 92.3, p < 0.001`). The ~18-21 percentage-point cost
  persisted after SHINE luminance/power-spectrum matching in Experiment 2
  (`n = 13`, `82.8%` vs `64.6%`, `t(12) = 15.1, p < 0.001`) and with
  non-overlapping, 45 deg rotated patches in Experiment 3 (`n = 12`, `94%` vs
  `76%`, `F(1,11) = 115.7, p < 0.001`). Thus human texture constancy relies
  on higher-order lighting/material cues absent from P-S statistics.
- **Horizontal orientation bias in face detection vs pareidolia**: Balas,
  Schmidt, and Saville (2015, PMC4459095, read) showed that the horizontal
  orientation bias specific to face detection (unlike houses, following
  Dakin and Watt's 8-16 cycles/face barcode structure) strengthens with age
  across 5-10 year-olds. Testing adult face pareidolia in `1024x1024` fractal
  noise (RMS contrast 0.3), Balas (2025, PMC12678727, read) found a surprise:
  in Experiment 1 (`n = 32`), steeper spectral fall-off (`1.75`, blobby)
  significantly reduced pareidolia relative to natural (`1.25`) and shallow
  (`0.75`) slopes (`\chi^2(2) = 9.43, p = 0.009`), with no drop for shallow
  spectra. In Experiment 2 (`n = 43`), orientation bandpass filtering of
  `1/f` noise at 0 deg (horizontal) or 90 deg (vertical, `SD = 15 deg`)
  reduced pareidolia for *both* orientations relative to isotropic noise
  (`\chi^2(2) = 82.57, p < 0.001`). Pareidolia therefore benefits from broad,
  multi-scale, multi-orientation visual richness rather than narrow
  horizontal-only filtering.
- **Contrast negation amplifies pareidolia in symmetric natural textures**
  (Balas et al., 2025, PMC12617666, read): Mirroring natural textures (grass,
  rocks, shells, leaves) across the vertical meridian and presenting positive
  versus contrast-negated versions to 27 adults and 67 children (ages 5-12),
  contrast negation significantly increased pareidolic face detections in
  both adults (`4.86` vs `4.35` faces/image, `\chi^2(1) = 6.00, p = 0.014`,
  Spearman `\rho = 0.928`) and children (`\chi^2(1) = 12.55, p < 0.001`,
  `\rho = 0.912`), with no increase in Viola-Jones detector hits. Weakening
  veridical texture recognition shifts perceptual competition toward
  pareidolic face templates.

### 3.3 Mark E. McCourt and Barbara Blakeslee: ODOG filter bank and achromatic framework

Blakeslee and McCourt (1999, PMID 10789430, and 2004, PMID 15358084) introduced
the **Oriented Difference of Gaussians (ODOG)** model at NDSU, and Blakeslee,
Cope, and McCourt (2016, PMC4567956, read) published its exact equations and
executable Mathematica notebooks:

- **42 zero-mean anisotropic filters**: 6 orientations `\alpha \in \{0, 30,
  60, 90, 120, 150\}` deg and 7 octave-spaced scales `\sigma_1 \in
  \{0.046875, 0.09375, 0.1875, 0.375, 0.75, 1.5, 3.0\}` deg with `\sigma_2 =
  2 \sigma_1`. Each kernel is a balanced difference of unit-volume Gaussians
  elongated along rotated axis `y_2` with center-surround opposition along
  `y_1`:
  `f_{\text{ODOG}}(\sigma_1, \sigma_2, \alpha \mid x_1, x_2) = (2\pi\sigma_1)^{-1} \exp(-y_2^2 / (2\sigma_1^2)) [ \sigma_1^{-1} \exp(-y_1^2 / (2\sigma_1^2)) - \sigma_2^{-1} \exp(-y_1^2 / (2\sigma_2^2)) ]`
  (PMC4567956 Eq. A.1-A.6, read).
- **Multiscale pooling and RMS contrast normalization**: Convolving input
  `p(x_1, x_2)` (modeled over `32x32 deg` at `1024x1024` pixels via FFT, with
  stimuli padded outside the central `16x16 deg` to avoid edge distortion
  from the largest `6 deg` space constant) yields 42 outputs `q`. Within each
  orientation `\alpha`, scales are summed with a shallow low-frequency roll-off
  matching suprathreshold contrast sensitivity:
  `Q(\alpha \mid x_1, x_2) = \sum_{\sigma_1} w(\sigma_1)\, q(\sigma_1, 2\sigma_1, \alpha \mid x_1, x_2)`
  where `w(\sigma_1) = ((8/3)\,\sigma_1)^{-1/10}` for `\sigma_1` in degrees
  (PMC4567956 Eq. C.1-C.2, read). Each orientation channel is then normalized
  by its root-mean-square magnitude `\|Q(\alpha)\|`, and the final predicted
  brightness map averages the 6 normalized channels:
  `R(x_1, x_2) = (1/6) \sum_{k=0}^{5} Q(k\pi/6 \mid x_1, x_2) / \|Q(k\pi/6)\|`
  (PMC4567956 Eq. C.3-C.5, read).
- **Phenomena explained and local variants**: Without parameter retuning and
  without region-of-interest segmentation, ODOG predicts simultaneous
  brightness contrast, grating induction, Mach bands, Hermann grid, White's
  effect, shifted White, checkerboard induction, and Adelson's checker-shadow
  and corrugated Mondrian displays, including their spatial brightness
  gradients. Blakeslee, Cope, and McCourt (2016) also note local-normalization
  extensions (LODOG and FLODOG, Robinson, Hammon, and de Sa, 2007) and
  balanced Gabor replacements (PMC4567956, read).
- **Three-dimensional achromatic perception**: Blakeslee and McCourt (2015,
  PMC4405616, read) resolve longstanding lightness/brightness paradoxes by
  showing that whenever a visible illumination edge (shadow, spotlight,
  transparency) is present, observers distinguish three independent
  dimensions: apparent intensity (**brightness**), apparent local intensity
  ratio (**brightness-contrast**), and **inferred-lightness** (apparent
  reflectance discounting illumination). Under homogeneous illumination, the
  space collapses to two dimensions and lightness matches equal brightness or
  brightness-contrast.

## 4. Pillar 3: Motion Clouds and Real-Time AR(2) Gabor Wavepackets

### 4.1 Primary sources

- Sanz Leon, P., Vanzetta, I., Masson, G. S., and Perrinet, L. U. (2012).
  "Motion clouds: model-based stimulus synthesis of natural-like random
  textures for the study of motion perception." *Journal of Neurophysiology*,
  107(11):3217-3226. DOI `10.1152/jn.00737.2011`, PMID `22423003` (PubMed XML
  abstract and Crossref, read).
- Meso, A. I., Vacher, J., Gekas, N., Mamassian, P., Perrinet, L. U., and
  Masson, G. S. (2025). "DynTex: A real-time generative model of dynamic
  naturalistic luminance textures." *Journal of Vision*, 25(11):2. DOI
  `10.1167/jov.25.11.2`, PMID `40900074`, `PMC12419482` (PMC full-text XML,
  read).

### 4.2 Mathematical formulation: from dense Gabor superposition to causal AR(2)

Sanz Leon et al. (2012, PMID 22423003, read) introduced **Motion Clouds (MCs)**
as dynamic random-phase textures equivalent to dense superpositions of
localized drifting gratings at random positions, controlled by parametric
envelopes in spatiotemporal Fourier space. Meso et al. (2025, PMC12419482,
read) summarize both the exact Gabor-texton formulation and the real-time
causal autoregressive formulation implemented in the open-source **DynTex**
toolbox (MATLAB and Python):

- **Poisson Gabor wavepacket limit**: A Motion Cloud is defined as a random
  aggregation of drifting Gabor elements `G_i` with parameters `C_i`
  (orientation `\theta_i`, spatial frequency `sf_i`, velocity `v_i =
  (v_{xi}, v_{yi})`) located at Poisson points `(x_i, y_i)` of intensity
  `\lambda`:
  `I(x, y, t) = \lambda^{-1/2} \sum_{i=1}^{\infty} a_i\, G_i(x - x_i - v_{xi} t, y - y_i - v_{yi} t, C_i)`
  (PMC12419482 Eq. 1, read). As `\lambda \to \infty`, `I` converges to a
  stationary Gaussian random field whose spatiotemporal power spectrum is
  governed by central tendencies `M = [\theta_0, sf_0, v_0]` and bandwidths
  `U = [\Delta\theta, B_{sf}, B_v]` (von Mises orientation distribution,
  log-Normal spatial frequency distribution, and speed spread via an integral
  transform over orientation) (PMC12419482 Eq. 2-4, read).
- **Bandwidth as continuous naturalistic control**: Narrowing `U` collapses the
  texture toward a coherent drifting grating. Widening `B_{sf}`,
  `\Delta\theta`, or `B_v` smoothly transitions to broadband natural-like
  `1/sf` motion textures, non-rigid flow, or perceptual transparency when
  multiple MC components are summed (PMC12419482, read). RMS contrast
  normalization keeps perceived contrast and motion energy matched across
  bandwidths.
- **AR(2) stochastic PDE recursion**: The original 2012 3D-FFT synthesis
  required preallocating full `N \times N \times T` cubes (cubic scaling in
  memory and compute, taking seconds for `256^3` and minutes for `512^3`).
  DynTex replaces 3D FFTs with a causal second-order stochastic PDE on a
  stationary zero-translation cloud `I_0` shifted by `I(x,y,t) =
  I_0(x - v_0 t, y, t)`:
  `D(I_0) = \partial_t^2 I_0 + \alpha * \partial_t I_0 + \beta * I_0`
  driven by temporally white, spatially correlated 2D Gaussian noise `W`
  (PMC12419482 Eq. 5-6, read). Discretizing with step `\Delta` yields the
  three-frame AR(2) update:
  `I_0^{(l+1)} = (2\delta - \Delta\alpha - \Delta^2\beta) * I_0^{(l)} + (-\delta + \Delta\alpha) * I_0^{(l-1)} + \Delta^2 W^{(l)}`
  (PMC12419482 Eq. 7, read).
- **Convergence and real-time cost**: Spatial convolutions run via 2D FFT on
  each frame, storing only the last three frames in memory and reaching
  temporal stationarity in under 100 warm-up frames (87 frames for default
  parameters) (PMC12419482, read). On an Intel i7-10700 + NVIDIA GTX 1660
  workstation, GPU execution is 13 to 19 times faster than CPU and synthesizes
  both single and dual-component `512x512` MCs well under 10 ms/frame
  (enabling 100-120 Hz real-time display), with Python up to twice as fast as
  MATLAB (PMC12419482, read).

## 5. Pillar 4: Double-Drift / Curveball Gabors (Carrier vs Envelope Motion)

### 5.1 Primary sources

- Tse, P. U., and Hsieh, P.-J. (2006). "The infinite regress illusion reveals
  faulty integration of local and global motion signals." *Vision Research*,
  46(22):3881-3885. DOI `10.1016/j.visres.2006.06.010`, PMID `16879854`
  (PubMed XML abstract and Crossref, read).
- Lisi, M., and Cavanagh, P. (2015). "Dissociation between the perceptual and
  saccadic localization of moving objects." *Current Biology*,
  25(19):2535-2540. DOI `10.1016/j.cub.2015.08.021`, PMID `26412133` (PubMed
  XML abstract and Crossref, read).
- Kwon, O.-S., Tadin, D., and Knill, D. C. (2015). "Unifying account of
  visual motion and position perception." *PNAS*, 112(26):8142-8147. DOI
  `10.1073/pnas.1500361112`, PMID `26080410`, `PMC4491751` (full text via PMC
  HTML, read).
- Cavanagh, P., and Tse, P. U. (2019). "The vector combination underlying the
  double-drift illusion is based on motion in world coordinates: Evidence
  from smooth pursuit." *Journal of Vision*, 19(14):2. DOI
  `10.1167/19.14.2`, PMID `31826247` (PubMed XML abstract and Crossref, read).
- Maechler, M. R., Heller, N. H., Lisi, M., Cavanagh, P., and Tse, P. U.
  (2021). "Smooth pursuit operates over perceived not physical positions of
  the double-drift stimulus." *Journal of Vision*, 21(11):6. DOI
  `10.1167/jov.21.11.6`, PMID `34623397`, `PMC8504195` (PMC full-text XML,
  read).

### 5.2 Perceptual mechanism, Kalman source attribution, and oculomotor dissociation

When a Gaussian-windowed grating (Gabor) translates along one path (external
envelope drift) while its internal sinusoidal carrier drifts orthogonally,
the visual system integrates the two velocity vectors into a dramatic
illusory trajectory bend:

- **Non-linear local-global integration**: Tse and Hsieh (2006, PMID
  16879854, read) introduced the phenomenon as the "infinite regress
  illusion", showing that faster internal local motion biases perceived
  global motion direction non-linearly beyond a simple fixed-weight vector
  sum.
- **45+ deg trajectory shift and saccade dissociation**: Lisi and Cavanagh
  (2015, PMID 26412133, read) showed that internal motion in a peripheral
  moving Gabor deviates its apparent trajectory by 45 deg or more through
  accumulated position error over prior sensory history, yet visually guided
  saccades directed to the moving target land along its *physical* (retinal)
  trajectory rather than its perceived path.
- **Kalman filter object-tracking model**: Kwon, Tadin, and Knill (2015,
  PMC4491751, read) unified motion-induced position shifts (MIPS), peripheral
  slowing, and the curveball/double-drift illusion in a 3-state discrete
  Kalman filter over hidden object position `x_t`, object velocity
  `v_t^{\text{obj}}`, and internal pattern velocity `v_t^{\text{pattern}}`:
  `x_t = x_{t-1} + \Delta t\, v_{t-1}^{\text{obj}}`,
  `v_t^{\text{obj}} = \alpha v_{t-1}^{\text{obj}} + \sigma_{v\_\text{obj}} \Omega_t^{vo}`,
  `v_t^{\text{pattern}} = \beta v_{t-1}^{\text{pattern}} + \sigma_{v\_\text{pattern}} \Omega_t^{vp}`
  (`0 \le \alpha, \beta < 1`), coupled to noisy observations of retinal
  position `y_t^x`, object velocity `y_t^{v\_\text{obj}}`, and summed retinal
  texture velocity `y_t^{v\_\text{pattern}} = v_t^{\text{obj}} +
  v_t^{\text{pattern}} + \text{noise}` (PMC4491751 Eq. 1, read). When
  positional uncertainty `\eta_x` is high (peripheral viewing or blurred
  Gaussian envelope vs sharp pillbox), the optimal tracker attributes part of
  the carrier motion to object motion. This predicts four verified effects
  with zero refitted parameters across experiments: (1) strong negative
  correlation between MIPS and perceived pattern speed (`r > 0.89`, `p <
  0.016`), explaining peripheral slowing, (2) in a curveball stimulus (4 deg/s
  downward envelope, 10 deg/s horizontal pattern at 10 deg eccentricity),
  perceived horizontal position saturates around 250 ms while perceived
  velocity remains persistently oblique because predictive shift balances
  sensory pullback, (3) 1 Hz rotating internal motion inside a static
  envelope produces an illusory circular orbit whose perceived direction
  phase-leads the physical carrier direction, and (4) counter-rotating
  envelope and carrier reverse perceived orbit direction between fovea and
  periphery (PMC4491751, read).
- **World-coordinate combination and smooth pursuit**: Cavanagh and Tse
  (2019, PMID 31826247, read) proved that the illusion disappears on a
  high-contrast black background (low positional uncertainty) compared to a
  gray background, and remains undiminished when observers pursue a moving
  fixation point that stabilizes the Gabor on the retina, placing the vector
  combination in world coordinates after eye-movement efference copy
  (implicating V3A, V6, MSTd, and VIP). Maechler et al. (2021, PMC8504195,
  read) tested smooth pursuit of the invisible midpoint between two Gabors
  (20 deg separation, `\sigma = 0.1 deg`, `2 cpd`, `2 deg/s` oblique path and
  orthogonal internal drift, `n = 7`). Smooth pursuit followed the *illusory*
  perceived path (mean within-trial angular shift `48.94 deg`, `t(6) = 6.78,
  p < 0.001`, and saccade-free trials `33.69 deg`, `p < 0.001`), and corrective
  catch-up saccades targeted the perceived midpoint (`1.02 deg` offset),
  showing that virtual smooth-pursuit targets draw from high-level perceived
  coordinates (likely MT/MST or higher) rather than direct retinal maps.

## 6. Pillar 5: Cross-Scale Phase Congruency and Peripheral Texture Metamers

### 6.1 Primary sources

- Morrone, M. C., and Burr, D. C. (1988). "Feature detection in human vision:
  a phase-dependent energy model." *Proceedings of the Royal Society of
  London B*, 235(1280):221-245. DOI `10.1098/rspb.1988.0073`, PMID `2907382`
  (PubMed XML abstract and Crossref, read).
- Portilla, J., and Simoncelli, E. P. (2000). "A parametric texture model
  based on joint statistics of complex wavelet coefficients." *International
  Journal of Computer Vision*, 40(1):49-70. DOI `10.1023/a:1026553619983`
  (Crossref metadata, read, with algorithmic specification read via Balas,
  Nakano, and Rosenholtz 2009 PMC2923917 and Freeman and Simoncelli 2011
  PMC3164938).
- Freeman, J., and Simoncelli, E. P. (2011). "Metamers of the ventral
  stream." *Nature Neuroscience*, 14(9):1195-1201. DOI `10.1038/nn.2889`,
  PMID `21841776`, `PMC3164938` (PMC full-text XML, read).

### 6.2 Quadrature local energy, steerable correlations, and V2 critical scaling

- **Phase congruency via quadrature local energy**: Morrone and Burr (1988,
  PMID 2907382, read) proposed that perceptually salient lines and edges occur
  where Fourier components come into phase with each other, maximizing
  **local energy** `E(x) = \sqrt{F_{\text{even}}(x)^2 + F_{\text{odd}}(x)^2}`
  computed from matched filter pairs sharing identical amplitude spectra and
  differing by 90 deg in phase (even-symmetric and odd-symmetric line-spread
  functions). Peaks dominated by even-symmetric responses signal lines, peaks
  dominated by odd-symmetric responses signal step edges, and mixed peaks
  yield simultaneous or alternating line/edge percepts.
- **Portilla-Simoncelli complex wavelet joint statistics**: Portilla and
  Simoncelli (2000, DOI `10.1023/a:1026553619983`, as detailed in PMC2923917
  and PMC3164938, read) decompose an image with a complex **steerable
  pyramid** (typically 4 orientations by 4 scales of roughly one-octave
  directional third-derivative filters paired with their even-symmetric
  Hilbert transforms) and constrain four classes of statistics: (1) marginal
  pixel and low-pass subband moments (variance, skew, kurtosis), (2) linear
  autocorrelations within `+/- 3` samples capturing periodicity, (3) complex
  magnitude correlations across nearby positions, orientations (junctions and
  corners), and adjacent scales (edges and contours), and (4) cross-scale
  phase correlations between symmetric responses and phase-doubled coarser
  responses (distinguishing lines from edges and encoding shading gradients).
- **Ventral-stream metamers and V2 pooling**: Freeman and Simoncelli (2011,
  PMC3164938, read) localized Portilla-Simoncelli correlations into smoothly
  overlapping, flat-top raised-cosine pooling windows separable in polar angle
  and log-eccentricity (radial-to-circumferential aspect ratio ~2, tiling the
  visual field outside a `~0.5 deg` foveal floor) parameterized by a single
  ratio `s` of pooling-region width to eccentricity. In an ABX discrimination
  task (`26 deg` field, 200 ms displays, 4 observers, EyeLink 1000 500 Hz
  fixation control discarding gaze shifts `> 2 deg`), human critical scaling
  was `s_0 = 0.26 +/- 0.05` for a V1 spectral-energy control model (matching
  primate V1 single-unit receptive field scaling `0.21 +/- 0.07`) and
  `s_0 = 0.48 +/- 0.02` for the mid-ventral correlation model (matching
  primate V2 scaling `0.46 +/- 0.05`, vs V4 `0.84 +/- 0.06`). Critical
  scaling did not shift under doubled 400 ms viewing (`p = 0.18`) or
  endogenous cueing (`p = 0.30`), and metamers synthesized at `s = 0.5`
  quantitatively predicted peripheral letter crowding at 6 deg and 8 deg
  eccentricity. Full-image iterative gradient synthesis (50 iterations) took
  6 to 8 hours per image at `s = 0.5` on a 2011 dual-Opteron workstation
  (PMC3164938, read), underscoring why real-time visualizers must use
  feedforward or low-iteration approximations rather than exact iterative P-S
  projection.

## 7. Pillar 6: V1 Shift-Twist Geometry, Divisive Normalization, and DKL Color Axes

### 7.1 Primary sources

- Bressloff, P. C., Cowan, J. D., Golubitsky, M., Thomas, P. J., and Wiener,
  M. C. (2001). "Geometric visual hallucinations, Euclidean symmetry and the
  functional architecture of striate cortex." *Philosophical Transactions of
  the Royal Society of London B*, 356(1407):299-330. DOI
  `10.1098/rstb.2000.0769`, PMID `11316482`, `PMC1088430` (PubMed XML
  abstract and Crossref, read).
- Bressloff, P. C., Cowan, J. D., Golubitsky, M., Thomas, P. J., and Wiener,
  M. C. (2002). "What geometric visual hallucinations tell us about the visual
  cortex." *Neural Computation*, 14(3):473-491. DOI
  `10.1162/089976602317250861`, PMID `11860679` (PubMed XML abstract and
  Crossref, read).
- Bressloff, P. C., and Cowan, J. D. (2003). "A spherical model for
  orientation and spatial-frequency tuning in a cortical hypercolumn."
  *Philosophical Transactions of the Royal Society of London B*,
  358(1438):1643-1667. DOI `10.1098/rstb.2002.1109`, PMID `14561324`,
  `PMC1693268` (PubMed XML abstract and Crossref, read).
- Heeger, D. J. (1992). "Normalization of cell responses in cat striate
  cortex." *Visual Neuroscience*, 9(2):181-197. DOI
  `10.1017/s0952523800009640`, PMID `1504027` (PubMed XML abstract and
  Crossref, read).
- Derrington, A. M., Krauskopf, J., and Lennie, P. (1984). "Chromatic
  mechanisms in lateral geniculate nucleus of macaque." *Journal of
  Physiology*, 357:241-265. DOI `10.1113/jphysiol.1984.sp015499`, PMID
  `6512691`, `PMC1193257` (PubMed XML abstract and Crossref, read).

### 7.2 Cortical symmetry, gain control, and cardinal opponent channels

- **Shift-twist `E(2)` symmetry and Kluver form constants**: Bressloff et al.
  (2001, PMID 11316482, and 2002, PMID 11860679, read) model V1 as a continuum of
  interconnected Hubel-Wiesel hypercolumns (human width ca. `1.33-2 mm`),
  each holding iso-orientation columns indexed by `\phi`. Anisotropic
  long-range lateral connections (linking collinear/co-circular orientation
  preferences) are invariant under a **shift-twist action** of the planar
  Euclidean group `E(2)`: rotating or reflecting cortical position `r` also
  twists orientation preference `\phi`. When the resting state destabilizes,
  weak lateral coupling splits the degenerate local eigenfunctions into even
  or odd planforms corresponding to axial subgroups of `E(2)` (equivariant
  branching lemma). Mapped back to the visual field by the log-polar
  retinocortical transform, these cortical plane waves reproduce all four of
  Kluver's geometric form constants: (1) lattices, honeycombs, filigrees, and
  triangles, (2) cobwebs, (3) tunnels and funnels, and (4) spirals, while
  partitioning cortex into linear iso-orientation domains bounded by pinwheel
  fractures (PMID 11316482, PMID 11860679, read).
- **Spherical orientation-frequency hypercolumn**: Bressloff and Cowan (2003,
  PMID 14561324, read) map local orientation and spatial-frequency preferences
  within a single hypercolumn onto the two angular coordinates of a sphere
  (with high and low spatial-frequency preferences at opposite poles around
  pinwheels). Recurrent mean-field amplification sharpens weakly biased LGN
  inputs into contrast-invariant tuning, predicts non-separable
  orientation-frequency coupling near pinwheels and cross-orientation
  suppression, and shows that reciprocal-Fourier cortico-geniculate feedback
  removes mismatch between feedforward and recurrent frequency coding.
- **Divisive contrast normalization**: Heeger (1992, PMID 1504027, read)
  showed that simple cells (half-wave-rectified linear filters) and complex
  cells (squared sums of quadrature pairs) fall short of cat V1 physiology
  until striate cells mutually inhibit one another, dividing each cell's
  response by pooled neighborhood/orientation energy to normalize responses
  with respect to stimulus contrast.
- **DKL cardinal opponent color space**: Derrington, Krauskopf, and Lennie
  (1984, PMID 6512691, read) defined a three-axis stimulus space intersecting
  at a white point: an achromatic **luminance** axis (elevation `-90` to
  `+90 deg`), a **constant-B** (L-M / R-G opponent) isoluminant axis
  (azimuth `0-180 deg`, silent to S/blue cones), and a **constant-R-and-G**
  (S-(L+M) tritan) isoluminant axis (azimuth `90-270 deg`, silent to L and M
  cones). Measuring null planes of linear-cone-combining macaque parvocellular
  LGN neurons at low spatial and temporal frequency revealed two distinct
  populations, the larger R-G group tightly clustered around azimuth
  `92.6 deg` and elevation `51.5 deg`.

## 8. Mapping to `240x135` Real-Time Visualizer Operators for `skindeep`

In checkout `6ed6085`, `skindeep`'s procedural Canvas2D modes (such as
`app/viz/trails.js`, where `HI_W = 240`, `HI_H = 135`, `32,400` pixels per
frame) run on the CPU in JavaScript and blit into the tiled panes under
SwiftShader. The table and operator notes below translate each verified
mechanism into a CPU-tractable `240x135` operator with explicit per-frame
operation counts (no measured timings).

| Pillar / Mechanism | `skindeep` Operator at `240x135` | Key Parameters Driven by Audio / Activity | Approximate Ops / Frame |
| --- | --- | --- | --- |
| 1. VM/VP & Camouflage (Hauffen 2012, Hegde 2012) | 2D closed cellular contour or low-poly 2.5D icosahedral embryo (`<= 320` faces) grown by 2-3 morphogen sources, self-textured with a cuttlefish 2-tone or background-matched bitmap over a `5x3` background embryo field | Morphogen source strength, cell-division cycle count, PC1-PC2 morph weights, target-vs-clutter contrast blend | `~320` vertices transformed (`~10k` ops) + raster fill over `32,400` px (`~1.5e5` ops) |
| 2a. ODOG Brightness Induction (Blakeslee, Cope, McCourt 2016) | 3-scale x 6-orientation separable oriented DoG pass on a `120x68` half-res grid (8,160 px), weighted by `w(\sigma_1)`, RMS-normalized per orientation, averaged and bilinearly upsampled to `240x135` | Scale roll-off exponent, per-orientation gain, global vs local (LODOG) window size | `18` separable 1D passes (tap radius `<= 9`) on `8,160` px: `~2.5e6` mul-adds |
| 2b. Pareidolic Symmetry & Negation (Balas 2025, Balas et al. 2025) | Vertical-meridian mirror fold + smooth polarity-inversion (contrast negation) mixer on `1/f` isotropic noise or live field, avoiding narrow single-orientation bandpass suppression | Spectral slope (`0.75-1.25` favors pareidolia vs `1.75`), mirror blend, polarity inversion phase | `32,400` px table lookup / blend: `~1.0e5` ops |
| 3. AR(2) Motion Clouds (Sanz Leon 2012, Meso 2025) | Causal 3-frame AR(2) update (Eq. 7) in Fourier domain on a `64x64` or `128x64` toroidal tile (radix-2 2D FFT), scrolled by `(v_x t, v_y t)` and bilinearly tiled to `240x135`, optional 2-component transparency sum | Mean orientation `\theta_0`, frequency `sf_0`, speed `v_0`, bandwidths `(\Delta\theta, B_{sf}, B_v)` | `128x64` 2D FFT (`8,192` px, `~1.1e6` flops/frame) + `32,400` px bilinear sample (`~2.0e5` ops) |
| 4. Double-Drift Gabors (Kwon 2015, Lisi & Cavanagh 2015, Maechler 2021) | 8-24 peripheral Gabor sprites stamped over a neutral mid-gray substrate (high positional uncertainty), translating envelopes along smooth paths while shifting internal carrier phase orthogonally | Envelope speed `v_{obj}`, orthogonal carrier speed `v_{pattern}`, Gaussian `\sigma`, background luminance match | `16` sprites of `25x25` px (`10,000` sprite px): `~1.2e5` ops using precomputed cos/exp LUTs |
| 5. Phase Congruency & V2 Log-Polar Pooling (Morrone & Burr 1988, Freeman & Simoncelli 2011) | Quadrature 4-orientation even/odd filter bank (`5x5` separable kernels) yielding local energy `E` and line-vs-edge phase tint, plus single-pass log-polar radial blur/jitter rings growing with eccentricity at slope `s \approx 0.5` | Eccentricity slope `s`, fixation center `(x_0, y_0)`, even-vs-odd color map | `8` separable `5`-tap passes on `32,400` px (`~2.6e6` ops) or `120x68` half-res (`~6.5e5` ops) |
| 6. V1 Shift-Twist `E(2)`, Normalization & DKL Color (Bressloff 2002, Heeger 1992, DKL 1984) | 4-orientation cortical field on `120x68` with shift-twist collinear lateral stencil (driving Kluver lattices/spirals/tunnels under log-polar warp), divisive contrast normalization `r_k^2 / (\sigma^2 + \sum_j r_j^2)` after Heeger (1992), mapped into RGB via DKL cardinal luminance + constant-S + constant-LM axes | Lateral coupling gain (bifurcation threshold), semi-saturation `\sigma`, DKL azimuth/elevation rotation | `4` orientation planes x `8,160` px stencil + normalization: `~6.0e5` ops + `32,400` DKL-to-RGB (`~3.0e5` ops) |

### Design takeaways for `skindeep`

1. **AR(2) Motion Clouds (Pillar 3) are the highest-leverage dynamic texture
   engine**: Keeping three `128x64` Fourier buffers replaces multi-second 3D
   FFT cubes with a single real-time 2D inverse FFT per frame, giving smooth,
   continuous transitions from rigid drifting gratings to turbulent
   multi-layer transparent clouds without particle seam artifacts.
2. **Double-drift Gabors (Pillar 4) require low-contrast mid-gray substrates**:
   Per Cavanagh and Tse (2019) and Kwon et al. (2015), a high-contrast black
   background kills positional uncertainty and collapses the trajectory bend.
   Rendering double-drift sprites over a mid-luminance field (such as a low-
   contrast Motion Cloud) preserves peripheral positional uncertainty and
   unlocks 45+ deg perceived curvature from straight-line sprite paths.
3. **ODOG normalization and DKL separation solve palette blowout (Pillars 2
   and 6)**: Combining Heeger divisive normalization (or ODOG per-orientation
   RMS normalization) with DKL cardinal synthesis lets luminance carry sharp
   Morrone-Burr phase-congruent lines and edges while the two isoluminant
   chromatic axes (`constant-B` and `constant-R-and-G`) drift independently
   without corrupting perceived brightness gradients.
4. **Pareidolia and camouflage sit on opposite ends of the same statistical
   dial (Pillars 1 and 2)**: Matching foreground embryo texture statistics
   to a cluttered background hides a silhouette in plain view until motion or
   learning breaks it, whereas holding fractal noise near isotropic `1/f`
   with vertical mirror symmetry and contrast negation maximizes spontaneous
   pareidolic face emergence (Balas, 2025, PMC12678727, and Balas et al.,
   2025, PMC12617666).
