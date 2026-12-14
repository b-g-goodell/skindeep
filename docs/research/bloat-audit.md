# Bloat audit of skindeep

Status: written 2026-12-01 from the tree at branch feat/streamline-newtab-viz-research. Every figure comes from `git ls-files`, `du` and `wc -l` run that day. Nothing listed under "Optional cuts" is removed. Each needs the owner's word. Revised 2026-12-14: the 41 PNGs under `docs/` are WebP now, 12289 KB to 2298 KB by `du`, which settles cuts 1 to 4 with nothing removed. Cuts 5 and 6 stay: `ASSETS.json` and `app/viz/carbon-data.js` cite those scripts as their source.

## Verdict

The code is not bloated by dead code. A scan of every `module.exports` name in `app/` found none that no file uses. Each of the 40 names that no other file imports is still used inside its own file, so they are over-exported and not dead. Every dependency in `package.json` is loaded by `app/`, `scripts/` or the page. The weight is in three places: the visualizations, the history in `docs/`, and assets for the docs.

## Removed in this change

- The bare New tab: `newTab()` and `droppedNote()` in `app/main.js`, the `tab:new` channel, `newTab` in `app/preload.js`, and its menu entry.
- The `note` option of `Session` and `makeTab`, which only the bare New tab set. The tab strip's `not carried` text goes with it. The New tab... dialog already says the same.

## Where the weight is

Tracked: 534 files, 19.0 MiB. Code and tests: `app/` 94 JS files with 28738 lines, `test/` 59 files with 9113 lines, `scripts/checks/` 52 files with 8515 lines.

| Part | Tracked size | Files | Notes |
| --- | --- | --- | --- |
| `app/viz/*.js` | 17920 lines | 27 | 62 percent of all `app/` lines |
| `docs/diary` | 3625 KB | 47 | 3.6 MB of it is `heroes/*.png` |
| `docs/research` | 3546 KB | 20 | 2.9 MB is `chalk-fonts/` PNGs |
| `skins` | 3474 KB | 76 | the four shipped skins, used |
| `docs/viz-modes.png` | 2413 KB | 1 | README line 119 shows it |
| `docs/skins` | 1980 KB | 4 | skin screenshots, `docs/SKINS.md` |
| `docs/screenshot.png` | 909 KB | 1 | README line 18 shows it |
| `docs/fuzz` | 473 KB | 2 | recorded fuzz batch |
| `scripts/research` | 88 KB | 8 | carbon atom data tooling |
| `scripts/art` | 56 KB | 4 | scripts that drew the skin art |

The largest mode files: `carbon.js` 2723 lines, `gravity3d.js` 2487, `baitball.js` 1508, `trace.js` 1427, `sunset.js` 1187, `murmuration.js` 1008, `savannah.js` 911. `carbon-data.js` adds 666 lines of data.

## Optional cuts, for the owner

Ranked by weight saved per loss of function.

1. `docs/research/chalk-fonts/`, 2.9 MB of font specimen PNGs behind one 10 KB write-up, `chalk-fonts.md`. The library skin already chose its font. Keep the write-up, drop the PNGs.
2. `docs/diary/heroes/*.png`, 3.6 MB. The diary reads without them.
3. `docs/viz-modes.png`, 2.4 MB. One PNG that a smaller JPEG or WebP would carry. A recapture after the visualizer work in `docs/research/visualizer-upgrade-plans.md` would replace it anyway.
4. `docs/fuzz/`, 473 KB of one recorded batch. Regenerable by `scripts/fuzz/run.js`.
5. `scripts/research/` and `docs/research/carbon-*`, about 640 KB of tooling and data behind `app/viz/carbon-data.js`. The data file is the product and the tooling is its provenance.
6. `scripts/art/`, 56 KB. It redraws skin art that is already committed.
7. Over-exports, 40 names across 24 files, such as `FRAME_RATES` and `TRACES` in `app/settings.js`. Removing them saves bytes and no behavior. Not worth a change by itself.

Outside git, in the checkout: `node_modules` is 384 MB, and `migration/` is 6.5 MB and ignored.

## Not bloat

- The 23 visualizer modes are the product. Cutting a mode is a feature decision.
- The 52 live checks and 59 unit test files run the contracts of the decisions. The live suite is slow because it drives Electron, not because it repeats itself.
- The 39 decision records are the design history that the README links.
