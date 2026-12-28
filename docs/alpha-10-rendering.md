# Alpha.10 · Editor performance against alpha.9

[Current runs and Resize pixel check](performance-alpha10-refinement.json) ·
[Current document switches](performance-alpha10-soak.json) ·
[Fresh alpha.9 baseline](performance-alpha10-baseline.json) ·
[Archived alpha.9 comparison](alpha-9-rendering.md)

## Method

The alpha.10 working tree and an isolated export of tag
`v0.1.0-alpha.9` at `6c3d97c899191d4dcaa83f25e9547098baf36c9c`
used the same installed dependencies. Each run built its own assets and
started a fresh Chrome profile and temporary Rails database. Chrome
159.0.8154.113 ran on macOS x64 with an i5-8259U, Intel Iris Plus Graphics
655 via ANGLE Metal and 8 GiB RAM. The viewport was 1280 × 800 at DPR 1.

1. Run `bin/check-performance --targets` in order 10, 9, 9, 10, 10, 9.
   Save `tmp/performance-targets.json` between runs. Sample each gesture
   for 2.6 s including 400 ms of warmup.
2. Run `CHECK_PIXELS=1 bin/check-performance --targets` separately on
   alpha.10. Reading pixels alters cache state.
3. Run `SWITCH_ROUNDS=12 bin/check-performance --switch` on alpha.9 and
   then alpha.10, saving `tmp/performance-switch.json` for each version.

The scenarios use local JSON documents. See the [SVG benchmarks](alpha-10-svg-import.md#shader-warmup-and-adaptive-drawing)
for import costs. Timings end at CanvasKit submission and exclude display
latency. Open includes the first draw. Resize and Move start at pointer
release. The first submission can still show a preview.

## Navigation and edits

Values are **alpha.9 / alpha.10**. Times are milliseconds. Each entry is
the median of three trials, including the per-run p95 frame interval.
The mixed scene contains text, images, shadows, groups and clipping frames.
The largest scene has 3,600 distinct painted paths with effects, 1,200 text
objects and 1,200 images.

| Scene | Pan FPS | Pan p95 | Zoom FPS | Zoom p95 | Open |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5,000 rectangles | 60 / 60.1 | 18.5 / 19.9 | 60 / 60 | 19.2 / 20.1 | 160.4 / 136.8 |
| Mixed | 60 / 60 | 18.8 / 18.5 | 60 / 60 | 18.3 / 18.8 | 500.3 / 500.4 |
| 3,000 unique | 60 / 60 | 18.8 / 19.6 | 60 / 60 | 19 / 19.2 | 1,080.8 / 1,060.2 |
| 6,000 unique | 60.1 / 60 | 19.6 / 19.6 | 60 / 59.9 | 18.9 / 19 | 2,262 / 2,300.5 |

| Action on 6,000 objects | First submission | Full detail | Preview FPS | Preview p95 |
| --- | ---: | ---: | ---: | ---: |
| Move | 17 / 14 | 582 / 547 | 59.9 / 60 | 18.9 / 19.3 |
| Resize | 14 / 14 | 473 / 482 | 60 / 60 | 18.9 / 19.5 |
| Nudge | 156 / 155 | 156 / 155 | — | — |
| Undo | 142 / 131 | 142 / 131 | — | — |
| Redo | 144 / 141 | 144 / 141 | — | — |

All six trials met the [interaction targets](../ROADMAP.md#performance-targets).
Resize settled in 458, 473 and 504 ms on alpha.9 and 544, 482 and 479 ms
on alpha.10. The median rose 9 ms (1.9%). The ranges overlap and the
slowest trial was below 750 ms. First response stayed at 14 ms and the
preview sustained 60 FPS. The slowest alpha.10 keyboard action took 170 ms.

The largest scene opened 38.5 ms slower at the median (1.7%). The ranges
were 2,227.7–2,279.9 and 2,199–2,340.4 ms respectively. Move settled 35 ms
sooner at the median, with ranges of 575–625 and 539–549 ms. Three trials
per build are too few to establish lasting changes.

The separate alpha.10 Resize check matched the archived alpha.9 pixel
metrics. Compared with a direct GPU draw, the mean per-pixel maximum
absolute RGB difference was 0.00826/255. The peak was 2/255. No pixel
exceeded 8/255. This compares each build with its own direct draw.

## Document switches

Each round visits four large documents in one tab. Each contains 6,000
objects, including a different 2048 × 1536 JPEG and 1,199 smaller images.
After each large document the harness opens a blank document. At the end
of each round it opens a small document, makes 110 edits to evict the large
documents from Undo, checks the final position and waits 1.5 seconds.
Round 0 is the warmed-up small document. Each version completes 48 large
visits and 1,320 history-evicting edits after warmup.

The table shows post-eviction samples after forced JS garbage collection.
JS heap, backing stores and renderer RSS are in MiB and overlap. RSS sums
Chrome renderer processes, excluding the GPU process. Texture counts are
live WebGL handles, not VRAM usage. Checkpoint samples can miss peaks
during opening.

| Round | Retained JS | Buffers | Renderer RSS | Live textures |
| --- | ---: | ---: | ---: | ---: |
| 0 | 6.6 / 6.7 | 9.7 / 9.8 | 304.1 / 316.2 | 1 / 1 |
| 1 | 7.7 / 7.8 | 9.7 / 9.8 | 441.6 / 430.2 | 3 / 3 |
| 2 | 7.9 / 8 | 9.7 / 9.8 | 436.6 / 440.9 | 3 / 3 |
| 3 | 8.1 / 8.2 | 9.7 / 9.8 | 440.5 / 443.6 | 3 / 3 |
| 4 | 8.4 / 8.4 | 9.7 / 9.8 | 441.6 / 444.3 | 3 / 3 |
| 5 | 8.6 / 8.7 | 9.7 / 9.8 | 446.4 / 448 | 4 / 4 |
| 6 | 8.9 / 8.9 | 9.7 / 9.8 | 440.5 / 443.1 | 4 / 4 |
| 7 | 8.9 / 9 | 9.7 / 9.8 | 445.6 / 445.4 | 4 / 4 |
| 8 | 9 / 9 | 9.7 / 9.8 | 446.8 / 447.2 | 4 / 4 |
| 9 | 9.6 / 9.7 | 9.7 / 9.8 | 449.2 / 449.6 | 5 / 5 |
| 10 | 9.6 / 9.7 | 9.7 / 9.8 | 421 / 450 | 5 / 5 |
| 11 | 9.6 / 9.7 | 9.7 / 9.8 | 424 / 451.4 | 5 / 5 |
| 12 | 9.6 / 9.7 | 9.7 / 9.8 | 417.1 / 452.4 | 5 / 5 |

Each switch run took 151 seconds, including 75 seconds for the last six
rounds. JS heap rose by 1.9 MiB from round 1 to 12 in both versions and
was flat for the last four samples. The 0.1 MiB difference in JS heap and
backing stores was already present at round 0. Sampled JS heap peaked at
37.7 MiB on both builds. Backing stores peaked at 10.9 / 11.0 MiB.

Alpha.9 created 58,145 texture names and deleted 58,140. Alpha.10 created
58,193 and deleted 58,188. That is one additional creation and deletion
per large document on average. Peak live counts were 1,214 / 1,215.
Both finished with five live textures and no context loss.

Median renderer RSS after eviction across rounds 1–12 was 441.05 / 446.30
MiB. The highest sampled RSS was 561.5 / 537.3 MiB. The final readings
were 417.1 / 452.4 MiB. Alpha.9 released resident memory after round 9
while alpha.10 rose another 2.8 MiB from round 9 to 12. This difference
was not accompanied by growth in retained JS, buffers or live textures
during those rounds. RSS includes native memory and depends on OS memory
pressure. One run per build cannot distinguish allocator retention from
a slow leak. Track RSS in longer sessions.
