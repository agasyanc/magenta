# Alpha.11 · Editor performance against alpha.10

The original pointer timings below start **after** synchronous event
handling. See the [Resize follow-up](#resize-follow-up) for corrected
timings from input capture and results after optimization.

[Current runs and Resize pixels](performance-alpha11-refinement.json) ·
[Current document switches](performance-alpha11-soak.json) ·
[Fresh alpha.10 runs, pixels and switches](performance-alpha11-baseline.json) ·
[Previous comparison](alpha-10-rendering.md)

## Method

The working tree and an isolated export of tag `v0.1.0-alpha.10`
(`2fc0202ec613f7444f01e329401371f78b72b434`) used the same installed
dependencies and identical [browser workload](../test/browser/performance.mjs).
Every run rebuilt assets and used a fresh browser profile and a temporary
Rails database. The test machine ran Chrome 159.0.8154.113 on macOS x64,
Intel i5-8259U, Intel Iris Plus Graphics 655 via ANGLE Metal, 8 GiB RAM,
1280 × 800 at DPR 1.

1. Run `bin/check-performance --targets` sequentially in order 11, 10,
   10, 11, 11, 10. Save `tmp/performance-targets.json` after each run.
2. Run `CHECK_PIXELS=1 bin/check-performance --targets` separately on 10
   and 11. GPU readback affects timings.
3. Run `SWITCH_ROUNDS=12 bin/check-performance --switch` on 10 and 11,
   saving `tmp/performance-switch.json` after each.

## Navigation and edits

Values are **alpha.10 / alpha.11**. Times are milliseconds. Each cell
reports medians over three trials, including medians of per-run p95 frame
intervals. Each gesture runs for 2.6 seconds with 400 ms warmup. Open
includes first draw. Times end at submission and exclude display latency.
The mixed workload combines text, images, shadows, groups and clipping.
The largest scene uses 3,600 distinct painted paths with effects, 1,200
text objects and 1,200 images. These are local documents. See also
[10,000 linked fills](alpha-11-shared-colors.md#server-writes-and-inactive-document-history).

| Scene | Pan FPS | Pan p95 | Zoom FPS | Zoom p95 | Open |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5,000 rectangles | 60 / 60 | 18.5 / 18.9 | 60 / 60 | 18.4 / 18.3 | 179.8 / 158.9 |
| Mixed | 60 / 60 | 19.4 / 19.1 | 60 / 60 | 17.6 / 18.9 | 541.7 / 577.9 |
| 3,000 unique | 60 / 60 | 18.5 / 18.8 | 60 / 60 | 18.5 / 18.7 | 1,204.8 / 1,257.7 |
| 6,000 unique | 60 / 60 | 19.2 / 18.4 | 60 / 58.7 | 18.4 / 18.8 | 2,425.1 / 2,988 |

For Move and Resize, both original timers start after the editor's
pointer release handler.
The first response may still show the preview. For keyboard actions
the clock starts at keydown.

| Action on 6,000 objects | First submission | Full detail | Preview FPS | Preview p95 |
| --- | ---: | ---: | ---: | ---: |
| Move | 17 / 19 | 642 / 653 | 60 / 60 | 18.7 / 19 |
| Resize | 14 / 16 | 533 / 545 | 60 / 60 | 19 / 18.9 |
| Nudge | 161 / 245 | 161 / 245 | — | — |
| Undo | 138 / 147 | 138 / 147 | — | — |
| Redo | 157 / 158 | 157 / 158 | — | — |

The medians met the [interaction targets](../ROADMAP.md#performance-targets).
All alpha.10 trials met the individual thresholds. On alpha.11, Resize
settled in 506, 545 and 1,022 ms against 573, 533 and 458 ms on alpha.10.
The third alpha.11 trial exceeded the 750 ms target. Move preview in
that trial fell to 50 FPS against a 55 FPS target and settled in 1,539 ms.
Mixed pan and zoom reached 46.6 and 46.8 FPS in the first alpha.11 run
and 60 FPS in the next two. The slowest keyboard submission took 282 ms.

Opening the largest scene took 2,413–2,680 ms on alpha.10 and
2,361–3,495 ms on alpha.11. The median rose 23%. Nudge rose from
161 to 245 ms. The high system load observed during the slowest trial
is a possible confounder. All original trials are included.

The separate Resize checks compared each build's cached frame with its
direct GPU draw. Both had a mean per-pixel maximum absolute RGB difference
of 0.00826/255, peak 2/255 and no pixels above 8/255. The checks do not
compare the two versions' raw images directly.

### Additional paired run

A [fourth pair](performance-alpha11-repeat.json) ran in order 10, 11
after the first switch tests. These samples are separate from the
three-run medians above. Move preview dropped to 50.9 FPS on alpha.10
and held 60 FPS on alpha.11. The largest scene opened in 3,653 / 3,239 ms
and Nudge took 238 / 159 ms. The differences in opening, Move and Nudge
changed direction.

Resize reached first submission in 17 / 18 ms and full detail in
514 / 728 ms. Across all four runs on each version, full-detail
medians were 523.5 / 636.5 ms. Alpha.11 exceeded the target once and
came within 22 ms of it in this repeat. Investigate the slower Resize
releases before assuming the two builds have equivalent latency.

## Document switches

Each round opens four distinct 6,000-object scenes in one tab. Each has a
fresh 2048 × 1536 JPEG and 1,199 smaller images. After each large scene
the test opens a blank document. It then opens a small document at the
end of the round, makes 110 edits to evict the large scenes from history,
verifies the final coordinates and waits 1.5 seconds. Each 12-round run
covers 48 large scene visits and 1,320 eviction edits after warmup.

The first pair's table shows post-eviction samples after forced JS garbage
collection. Round zero is a warm small document. All memory figures are
MiB. Renderer RSS sums browser renderer processes and overlaps the other
columns. The GPU process is excluded. Texture counts measure live WebGL
handles. Sampling can miss peaks.

| Round | Retained JS | Buffers | Renderer RSS | Live textures |
| --- | ---: | ---: | ---: | ---: |
| 0 | 6.7 / 6.7 | 9.8 / 9.9 | 306.3 / 280.4 | 1 / 1 |
| 1 | 7.8 / 7.9 | 9.8 / 9.9 | 429.5 / 433.3 | 3 / 3 |
| 2 | 8 / 8.1 | 9.8 / 9.9 | 439.1 / 398.9 | 3 / 3 |
| 3 | 8.2 / 8.3 | 9.8 / 9.9 | 436 / 401.2 | 3 / 3 |
| 4 | 8.4 / 8.5 | 9.8 / 9.9 | 441.7 / 401.1 | 3 / 3 |
| 5 | 8.7 / 8.7 | 9.8 / 9.9 | 416.3 / 407.5 | 4 / 4 |
| 6 | 9 / 9 | 9.8 / 9.9 | 418.7 / 395.2 | 4 / 4 |
| 7 | 9 / 9 | 9.8 / 9.9 | 407.5 / 392 | 4 / 4 |
| 8 | 9 / 9.1 | 9.8 / 9.9 | 406.8 / 396.2 | 4 / 4 |
| 9 | 9.7 / 9.7 | 9.8 / 9.9 | 411.1 / 394.8 | 5 / 5 |
| 10 | 9.7 / 9.7 | 9.8 / 9.9 | 411.3 / 395.1 | 5 / 5 |
| 11 | 9.7 / 9.7 | 9.8 / 9.9 | 409.9 / 396.5 | 5 / 5 |
| 12 | 9.7 / 9.7 | 9.8 / 9.9 | 402.5 / 397.1 | 5 / 5 |

After eviction the median renderer RSS across rounds 1–12 was 413.8 /
396.8 MiB. The highest sampled RSS across all checkpoints was 494.4 /
468.0 MiB. Sampled JS heap peaked at 37.8 MiB on both builds and backing
storage at 11.0 / 11.1 MiB. The 0.1 MiB difference in backing storage was
already visible at warmup. Retained JS was flat over the final four rounds.

Each build created 58,193 texture names and deleted 58,188. Peak live
count was 1,215. Both finished with five handles and zero context losses.

### Reverse order and idle samples

The first pair took 163 / 204 seconds. In the [reverse-order repeat](performance-alpha11-repeat.json),
alpha.11 ran first. The same workload took 164 / 162 seconds in version
order. These times include waits, generating images, history eviction
and instrumentation. The first pair's timing gap did not recur.

Across both runs each version visited 96 large documents. The repeated
runs reproduced the first pair's texture counts, JS and buffer maxima.
The median post-eviction RSS in the repeat was 406.0 / 401.3 MiB.
In alpha.11 rounds 4, 6, 9 and 12, post-eviction heap reached 14.2,
14.7, 15.4 and 15.5 MiB. It fell back to the usual range after each
of the first three spikes. Alpha.10 finished both runs at 9.7 MiB.
No additional textures or backing storage accompanied the spikes.

A separate [idle probe](performance-alpha11-idle.json) on alpha.11 ran
`SWITCH_ROUNDS=8 SWITCH_IDLE_MS=3000 bin/check-performance --switch`.
Each round added a second forced-GC sample three seconds after the usual
one, without opening another file or editing. In round 8 JS heap fell
from 14.8 to 9.1 MiB. Buffers held at 9.9 MiB and live textures at four.
In rounds 1–7 the two samples differed by at most 0.1 MiB. The extra heap
was transient in the observed case. This test does not identify the
retaining object or rule out slower leaks in longer sessions.

## Resize follow-up

[Raw timings, profiles and pixel check](performance-alpha11-resize.json)

The previous listener was installed after the editor's capture listener.
It omitted the synchronous commit. A script now timestamps pointerup and
keydown before editor startup on both builds. `inputFirst` and
`inputDetail` include the handler. `first` and `detail` preserve the old
measurement for comparison. All four stop at CanvasKit submission.
The alpha.10 export used the updated harness with its original editor.
The full comparison repeats the three runs per build in the order above.

Run `CHECK_RESIZE_PROFILE=1 bin/check-performance --targets` for frame
records on the 6,000-object scene alone. The following diagnostic samples
were taken before and after the changes on alpha.11. System load varied.
Use the full runs for the version comparison.

| Phase in ms | Before | After |
| --- | ---: | ---: |
| Apply final geometry | 7.4 | 7.4 |
| Reconcile and validate | 4.9 | 5.4 |
| Serialize snapshot | 53.6 | 38.9 |
| Record history and publish checkpoint | 140.9 | 4.3 |
| Deferred label shaping | Included in publish | 101.1 |
| Prepare effect atlas | 465.3 | 109.6 |
| Input to first submission | 239.2 | 93 |

Phase durations exclude scheduling gaps. Text measurement moved out of
the synchronous commit. Mixed full-scene resizes can change dimensions
and text styles, so the history codec retains the exact JSON when
coordinate replay is inapplicable. Flat snapshots encode appearances
before native serialization with a checked fallback. Whole-scene text
resizes rebuild the viewport after the preview. Label shaping yields
between batches and releases scratch builders at each yield. The atlas
uses native path commands and dedicated paints for simple fills and
strokes. Flat tiles traverse their hits in document order.

### Results after optimization

The first submission in the pre-change profile uses the editor's early
`inputMs` timestamp. The new capture clock gives 93 ms in the optimized
profile against 92.5 ms on that internal timer. The profile's history
measurement includes publication, draft notification and invalidation.

| 6,000 objects, medians | alpha.10 | alpha.11 |
| --- | ---: | ---: |
| Open, ms | 2,419 | 2,297.8 |
| Pan / zoom, FPS | 60 / 60 | 59.9 / 59.5 |
| Move preview FPS / p95 ms | 60 / 19.3 | 59.9 / 19.1 |
| Move from input to first / detail, ms | 96 / 894 | 86 / 720 |
| Resize preview FPS / p95 ms | 60 / 19 | 60 / 18.9 |
| Resize synchronous handler, ms | 218 | 71 |
| Resize from input to first submission, ms | 231 | 91 |
| Resize from input to full detail, ms | 699 | 651 |
| Resize after handler to first / detail, ms | 13 / 471 | 20 / 580 |
| Nudge / Undo / Redo from input, ms | 158 / 137 / 138 | 163 / 142 / 146 |

Resize full detail from input took 699, 683 and 703 ms on alpha.10 and
564, 910 and 651 ms on alpha.11. First responses were 231, 226 and
245 ms versus 82, 178 and 91 ms. The post-handler interval grew because
text work now happens after the first response. The median full latency
fell 48 ms, with a much wider range. The second alpha.11 run missed
both the 750 ms target and the preview target (45.2 FPS). In the third
run Move reached only 47.3 FPS, zoom on 3,000 objects fell to 38.3 FPS
and opening 6,000 objects took 4,790 ms. The system was under variable
load. Three runs do not establish a stable worst-case bound.

The separate optimized Resize pixel check reproduced the original
metrics (mean 0.00826, peak 2, no pixels over 8). The earlier switch
measurements above predate these changes.
