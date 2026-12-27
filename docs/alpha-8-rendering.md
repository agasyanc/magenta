# Alpha.8 · Editor performance against alpha.7

[Current timing runs](performance-alpha8-refinement.json) · [Current switches](performance-alpha8-soak.json) · [Fresh alpha.7 reference](performance-alpha8-baseline.json) · [Published alpha.7 measurements](alpha-7-rendering.md#optimized-release-targets)

## Method

The reference is a separate export of tag `v0.1.0-alpha.7` at
`343a61999511ad7776d7f8dd81f23395c8c641c4`. Both versions used the same
installed dependencies, Chrome 159.0.8154.113, Intel Iris Plus Graphics
655 via ANGLE Metal, a 1280 × 800 viewport at DPR 1 and 8 GiB of RAM.
Each suite used temporary Rails storage. The runs were sequential,
with alpha.8 first. Small differences can reflect scheduling, thermal
state and memory pressure. The archived alpha.7 memory test ran alongside
other suites, so the new sequential comparison is more informative.

- Run `bin/check-performance --targets` three times per version in fresh
  browser processes. Save each `tmp/performance-targets.json` before
  starting the next run. Gestures last 2.6 s with 400 ms warm-up.
  The first and detail times measure submission from pointer release
  or keydown. They exclude GPU completion and display scanout.
- Run `CHECK_PIXELS=1 bin/check-performance --targets` separately on
  alpha.8. The direct GPU comparison resets the caches.
- Run `SWITCH_ROUNDS=12 bin/check-performance --switch` for each version.
  One tab visits four distinct 6,000-object scenes per round, each with
  a different 2048 × 1536 JPEG and 1,199 smaller images. Each visit ends
  on a blank document. After four visits, 110 small edits replace the
  Undo history. The test verifies the edited position and waits 1.5 s
  before sampling again. These are native JSON opens, the common format
  supported by both builds. [Package saves](alpha-8-save-latency.md)
  have a separate workload.

Measurements below are alpha.7 / alpha.8. Timings are in milliseconds.
The navigation and action tables show medians across the three runs.

## Navigation and 6,000-object edits

| Scene | Pan FPS | Pan p95 | Zoom FPS | Zoom p95 | Open |
| --- | ---: | ---: | ---: | ---: | ---: |
| plain | 60 / 60 | 19.6 / 20.6 | 59.9 / 60 | 19.9 / 20.1 | 150.4 / 150.8 |
| mixed | 60 / 60 | 18.7 / 18.6 | 60 / 60 | 19.4 / 19.6 | 467 / 500.6 |
| unique3000 | 60 / 60 | 19.5 / 20.4 | 60 / 60 | 19.3 / 19.9 | 1073.7 / 1071.9 |
| unique6000 | 60 / 60 | 19.4 / 19.9 | 60 / 60 | 20 / 20.3 | 2169.9 / 2276.8 |

| Action | First | Detail | alpha.8 detail trials | Preview FPS | Preview p95 |
| --- | ---: | ---: | --- | ---: | ---: |
| move | 13 / 17 | 524 / 535 | 535, 527, 545 | 60 / 60 | 19.1 / 19 |
| resize | 13 / 14 | 442 / 448 | 455, 443, 448 | 59.9 / 60 | 19 / 19.7 |
| nudge | 150 / 159 | 150 / 159 | 198, 149, 159 | — | — |
| undo | 133 / 135 | 133 / 135 | 140, 135, 135 | — | — |
| redo | 145 / 145 | 145 / 145 | 145, 149, 128 | — | — |

## Interpretation

All three alpha.8 resize trials completed within the 750 ms target.
The first-frame samples were 15, 13 and 14 ms. Full detail took
455, 443 and 448 ms, a 12 ms range. The fresh tag produced 442, 616
and 435 ms. The median difference between versions was 6 ms. Three
trials do not establish that the smaller spread will persist.

The published alpha.7 median was 739 ms with a 677–888 ms range.
The fresh reference also ran substantially faster than the archived
measurements, so the historical difference cannot be attributed to
alpha.8. The direct GPU comparison after resize reproduced the
published pixel metrics. The mean per-pixel maximum RGB difference
was 0.00826/255, with a peak of 2 and no pixels above 8.

Move and Resize previews both cleared 55 FPS. The move first-frame
median rose from 13 to 17 ms. All isolated keyboard trials completed
within the 500 ms target. The slowest alpha.8 nudge took 198 ms.

Opening the 6,000-object JSON document was 106.9 ms slower (+4.9%).
The three alpha.8 samples were 2,276.8, 2,202.7 and 2,276.9 ms against
2,160.3, 2,185.0 and 2,169.9 ms. The repeated-artwork scene also
opened more slowly (+33.6 ms, +7.2%). Both ranges were disjoint in
this sample. File opening includes the first submitted draw. The
test does not isolate parsing, image decoding or GPU setup.

## Document switches

Values are MiB except texture counts. Round 0 is the warmed-up small
document. Each later row follows four large-to-blank visits, history
eviction and forced JS garbage collection. RSS sums Chrome renderer
processes and excludes the GPU process. JS heap, backing stores and
RSS overlap. WebGL texture counts measure handles, not GPU bytes.

| Round | Retained JS | Buffers | Renderer RSS | Live textures |
| --- | ---: | ---: | ---: | ---: |
| 0 | 6.3 / 6.4 | 9.4 / 9.4 | 302.3 / 303.1 | 1 / 1 |
| 1 | 7.4 / 7.5 | 9.4 / 9.4 | 557.9 / 558.4 | 3 / 3 |
| 2 | 7.7 / 7.7 | 9.4 / 9.4 | 560.9 / 561.3 | 3 / 3 |
| 3 | 7.8 / 7.9 | 9.4 / 9.4 | 563 / 563.5 | 3 / 3 |
| 4 | 8 / 8 | 9.4 / 9.4 | 563.9 / 564.3 | 3 / 3 |
| 5 | 8.3 / 8.4 | 9.4 / 9.4 | 369.8 / 566.8 | 4 / 4 |
| 6 | 8.6 / 8.6 | 9.4 / 9.4 | 433.3 / 568.4 | 4 / 4 |
| 7 | 8.6 / 8.6 | 9.4 / 9.4 | 436.6 / 570.9 | 4 / 4 |
| 8 | 8.7 / 8.7 | 9.4 / 9.4 | 437.9 / 571.3 | 4 / 4 |
| 9 | 9.3 / 9.3 | 9.4 / 9.4 | 439.9 / 433.4 | 5 / 5 |
| 10 | 9.3 / 9.3 | 9.4 / 9.4 | 442.1 / 438.4 | 5 / 5 |
| 11 | 9.3 / 9.3 | 9.4 / 9.4 | 446.8 / 446.6 | 5 / 5 |
| 12 | 9.3 / 9.3 | 9.4 / 9.4 | 443.6 / 442.9 | 5 / 5 |

The 48 visits and 1,320 history-evicting edits took 148 / 149 s after
warm-up. Both versions reached 37.4 MiB of sampled JS heap. Backing
stores peaked at 10.6 / 10.7 MiB. The retained heap grew 1.9 / 1.8 MiB
from round 1 to 12 and stayed at 9.3 MiB throughout the final four
rounds. Both versions created 58,145 texture names and deleted 58,140,
peaking at 1,214 with no context loss.

Sampled renderer RSS peaked at 592.2 / 600.0 MiB and ended at
443.6 / 442.9 MiB. Median post-eviction RSS was higher on alpha.8
(562.4 vs 442.9 MiB). The large drop occurred in round 9 instead
of round 5. The final values converged and JS retention tracked the
reference closely. These two runs do not establish the cause of the
RSS difference or rule out slower leaks in longer sessions.
