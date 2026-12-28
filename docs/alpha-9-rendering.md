# Alpha.9 · Editor performance against alpha.8

[Timing runs and pixel check](performance-alpha9-refinement.json) ·
[Document switches](performance-alpha9-soak.json) ·
[Fresh alpha.8 reference](performance-alpha9-baseline.json) ·
[Archived alpha.8 results](alpha-8-rendering.md)

## Method

Compare the alpha.9 working tree with a separate export of
`v0.1.0-alpha.8` at `5bb9f06b6af94046b5e8cd31bb10286bd3fac77b`.
Both builds share installed dependencies and use separate temporary Rails
databases. Chrome 159.0.8154.113 ran on macOS x64 with an i5-8259U,
8 GiB of RAM and Intel Iris Plus Graphics 655 via ANGLE Metal. The viewport
was 1280 × 800 at DPR 1.

1. Run `bin/check-performance --targets` in fresh browsers in the order
   9, 8, 8, 9, 9, 8. Copy `tmp/performance-targets.json` after each run.
   Each gesture runs for 2.6 s with a 400 ms warm-up. Measure submissions
   after CanvasKit flush. GPU completion and display latency are outside
   the measurement. Opening includes the first submitted draw.
2. Run `CHECK_PIXELS=1 bin/check-performance --targets` separately on
   alpha.9 to compare the settled resize with a direct GPU render.
   Reading pixels affects the caches.
3. Run `SWITCH_ROUNDS=12 bin/check-performance --switch` on alpha.8
   then alpha.9. Save `tmp/performance-switch.json` after each run.
   All workloads use local JSON documents. Package I/O and
   [export previews](alpha-9-exports.md#optimized-first-preview) have
   separate benchmarks.

Tables show alpha.8 / alpha.9. Timings are in milliseconds. Each navigation
and edit metric is the median of three trials, including the per-run p95
frame intervals. Small differences may reflect scheduling or memory pressure.

## Navigation and edits

| Scene | Pan FPS | Pan p95 | Zoom FPS | Zoom p95 | Open |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5,000 rectangles | 60 / 60 | 19.2 / 19.1 | 60 / 60 | 18.9 / 19 | 162.7 / 160.6 |
| Mixed | 60 / 60 | 19.2 / 19.3 | 60 / 60 | 18.8 / 18.4 | 545.7 / 544.2 |
| 3,000 unique | 60 / 60.1 | 19.3 / 19 | 60 / 60 | 19 / 19.5 | 1423 / 1144.8 |
| 6,000 unique | 60 / 60 | 19.7 / 19.4 | 60 / 60 | 19.4 / 19.1 | 2382.5 / 2362.4 |

| Action on 6,000 objects | First submission | Full detail | Preview FPS | Preview p95 |
| --- | ---: | ---: | ---: | ---: |
| Move | 17 / 14 | 651 / 547 | 60 / 60 | 19.3 / 19.3 |
| Resize | 13 / 13 | 473 / 469 | 60 / 60 | 19.2 / 19 |
| Nudge | 164 / 154 | 164 / 154 | — | — |
| Undo | 147 / 142 | 147 / 142 | — | — |
| Redo | 147 / 138 | 147 / 138 | — | — |

All trials met the [interaction targets](../ROADMAP.md). After pointer
release, Resize reached full detail in 487, 473 and 451 ms on alpha.8
and 466, 471 and 469 ms on alpha.9. The 4 ms median difference is within
the reference spread. The slowest alpha.9 keyboard action took 155 ms.

The largest median differences were in opening 3,000 unique objects and
finishing a move. The opening times ranged from 1240 to 1854 ms on
alpha.8 and 1129 to 1268 ms on alpha.9. Move ranged from 567 to 669 ms
and 520 to 609 ms respectively. The ranges overlap and three trials
cannot establish a repeatable speedup.

The settled alpha.9 Resize matched the archived alpha.8 pixel metrics.
Across the viewport, the mean per-pixel maximum absolute RGB difference
from the direct GPU draw was 0.00826/255. The peak was 2/255.

## Document switches

Each round opens four distinct 6,000-object scenes in the same tab,
each with a new 2048 × 1536 JPEG and 1,199 smaller images. Each large
document is followed by a blank one. The harness then opens a small
document, makes 110 edits to replace the undo history, verifies the
final position and waits 1.5 s. Samples include forced JS garbage collection.
Round 0 is the warmed-up small document. Each version completed 48
large-document visits and 1,320 history-evicting edits after warm-up.

Memory is in MiB. RSS sums Chrome renderer processes and excludes the GPU
process. JS heap, backing stores and RSS overlap. Texture counts measure
WebGL handles. Peaks below are sampled at checkpoints and may miss
transient allocations during a load.

| Round | Retained JS | Buffers | Renderer RSS | Live textures |
| --- | ---: | ---: | ---: | ---: |
| 0 | 6.4 / 6.6 | 9.4 / 9.7 | 305.5 / 304.8 | 1 / 1 |
| 1 | 7.5 / 7.7 | 9.4 / 9.7 | 441.1 / 401 | 3 / 3 |
| 2 | 7.7 / 7.9 | 9.4 / 9.7 | 447.7 / 393.1 | 3 / 3 |
| 3 | 7.9 / 8.1 | 9.4 / 9.7 | 444.7 / 364 | 3 / 3 |
| 4 | 8.1 / 8.4 | 9.4 / 9.7 | 446.3 / 372.8 | 3 / 3 |
| 5 | 8.4 / 8.6 | 9.4 / 9.7 | 449.4 / 373.9 | 4 / 4 |
| 6 | 8.6 / 8.8 | 9.4 / 9.7 | 452.4 / 377.4 | 4 / 4 |
| 7 | 8.6 / 8.9 | 9.4 / 9.7 | 420.1 / 378.6 | 4 / 4 |
| 8 | 8.7 / 8.9 | 9.4 / 9.7 | 411.5 / 374.6 | 4 / 4 |
| 9 | 9.3 / 9.6 | 9.4 / 9.7 | 417.5 / 378.6 | 5 / 5 |
| 10 | 9.3 / 9.6 | 9.4 / 9.7 | 417.9 / 378.4 | 5 / 5 |
| 11 | 9.3 / 9.6 | 9.4 / 9.7 | 415.7 / 381.5 | 5 / 5 |
| 12 | 9.4 / 9.6 | 9.4 / 9.7 | 416.8 / 376.5 | 5 / 5 |

The switch runs took 158 / 167 seconds. The first round took 15 / 21 s,
accounting for six of the nine extra seconds. The last six rounds took
79 / 77 s. One run per version cannot establish a lasting slowdown.

Sampled JS heap peaked at 37.4 / 37.6 MiB and backing stores at
10.7 / 10.9 MiB. Both versions retained an additional 1.9 MiB of JS
from round 1 to 12. Alpha.9 stayed at 9.6 MiB for the final four rounds.
The 0.3 MiB backing store difference was present before the first visit.
Both builds created 58,145 texture names and deleted 58,140. Each peaked
at 1,214 live textures and finished with five, with no context loss.

Sampled renderer RSS peaked at 480.7 / 434.4 MiB. Median post-eviction
RSS was 430.6 / 377.9 MiB. RSS is sensitive to OS memory pressure.
These runs show no progressive divergence in retained heap or texture
counts over 48 visits. They cannot rule out slower leaks in longer sessions.
