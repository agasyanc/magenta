# Alpha.11 · SVG import against alpha.10

[Raw samples](performance-alpha11-svg.json) · [Visual comparison sheet](alpha-11-svg.png) ·
[Import design and fixture definitions](alpha-10-svg-import.md)

## Method

The working tree and an isolated export of `v0.1.0-alpha.10` at
`2fc0202ec613f7444f01e329401371f78b72b434` used the same installed
dependencies and browser harness. Each invocation rebuilt assets and ran
a new Chrome process with a temporary local Rails database. Chrome
159.0.8154.113 ran on macOS x64 with an i5-8259U, Intel Iris Plus Graphics
655 via ANGLE Metal, 8 GiB RAM and a 1280 × 800 viewport at DPR 1.
The two SVG worker bundles matched after normalizing relative dependency
paths. The editor, document and rendering code changed between builds.

The [timer](../test/browser/svg_import.mjs) starts on file input change
or immediately before dispatching Paste. Preview ends at the first SVG
frame submission and complete at the final detail submission. These
exclude file picker interaction, physical display latency, subsequent
download checks and Undo. Gap is the largest interval of a 16 ms timer
across the reported trials. A fresh tab can benefit from browser and GPU
caches. Repeat Open uses the same worker in the same tab.

## Correctness

Both builds produced the same 26 probe records and byte-identical PNG
sheets. Compared with browser rendering, 22 probes had zero reported
difference. The remaining percentages were rounded corners 0.83%,
circular clipping 1.13%, text 6.87% and mixed artwork 2.17%. The probe
counts a pixel once if alpha or any premultiplied channel differs by
more than 8/255. Seven stroke, gradient, CSS and opacity cases also
matched the reference after SVG export.

The [complex fixture](../test/browser/svg_complex.mjs) checks the
downloaded document after each import. Every painted scene retained
10,000 distinct four-segment cubic contours, 5,000 linear and 5,000
radial gradients with four stops, fill opacity 0.85 and stroke width
0.25 at opacity 0.6. In the clipped case each of 100 groups had 100
curves and a valid editable vector clip. Paste followed by Undo returned
the document to zero objects.

Both builds passed `bin/check-svg-import`, `bin/check-svg-resilience`
and `bin/check-svg-team`. The editor checks cover Open, Place, clipboard,
drop, editing, history, cancellation, offline restart, Undo during
progressive display and final pixel equality with ordinary rendering.
The two-editor test exercises competing revisions, merge, remote changes
during review, Undo/Redo and loss of write permission. On alpha.11 all
nine `bin/check-recovery` tests passed, including offline SVG round trips,
queued placement with a newer draft after a crash and local recovery.

The [five real files](alpha-10-svg-import.md#resilience-and-shared-editing) had identical
counts and pixel differences after reopening. The cover differed from
browser rendering by 0.01%. The four dashboard files differed by 0.06%,
1.87%, 0.06% and 14.39%. The second and fourth raised one and four
filter warnings respectively. Unsupported SVG filters still affect
fidelity. Malformed input, invalid resources, limits and external
references were also exercised.

## Straight paths and repeated curves

Run `bin/check-performance --svg-import` on 10 then 11, then
`SVG_IDLE_MS=3000 bin/check-performance --svg-import` on 11 then 10.
Save `tmp/performance-svg-import.json` and `tmp/svg-import.png` after
each launch. All four PNG sheets were byte-identical. Times below are
milliseconds. Complete is the pooled median. Max gap spans both runs.
Values are **alpha.10 / alpha.11**.

| Case | Samples per build | Complete | Max gap |
| --- | ---: | ---: | ---: |
| 1,000 straight Open | 6 | 115.5 / 108 | 74 / 65 |
| 1,000 straight Paste | 6 | 118 / 111.5 | 71 / 78 |
| 10,000 straight Open | 6 | 405.5 / 390 | 163 / 125 |
| 10,000 straight Paste | 6 | 459 / 417 | 180 / 135 |
| 1,000 cubics cold Open | 6 | 261 / 166 | 100 / 100 |
| 1,000 cubics warm Open | 6 | 49 / 42 | 39 / 35 |
| 10,000 cubics cold Open | 6 | 503 / 487.5 | 107 / 90 |
| 10,000 cubics warm Open | 6 | 338.5 / 352.5 | 96 / 221 |
| 10,000 straight repeated Open | 40 | 250.5 / 191 | 340 / 132 |
| 10,000 straight Paste between Undos | 20 | 237.5 / 321 | 214 / 322 |

Fresh Paste on 10,000 contours changed direction between runs (452 / 603
then 707 / 378). Repeated Paste was slower in both orders (230.5 / 296.5
then 245.5 / 367). Median preparation increased from 127.3 to 174.4 ms,
placement from 33.7 to 41.3 ms and history from 6.1 to 6.9 ms. Frame
submission took 32.1 / 33.8 ms. Phase medians are independent. The
samples do not isolate a cause and system load varied.

After 20 opens, forced-GC JS heap was 48.9 / 48.9–49.0 MiB. After
105 small edits evicted large documents from history, both immediate
samples showed 7.8 / 12.4 MiB. In the reverse-order run, a second
forced-GC sample three seconds later showed 7.8 MiB on both builds with
9.8 / 9.9 MiB backing storage. The extra 4.6 MiB was transient in this
check. After ten Paste/Undo cycles JS heap was 11.9 / 12.0 MiB.
These samples exclude worker and GPU memory.

## Unique curves, gradients and clips

Run `bin/check-performance --svg-complex` in order 11, 10, 10, 11.
Keep each `tmp/performance-svg-complex.json`. A separate launch of
`CHECK_SVG_PROFILE=1 bin/check-performance --svg-complex` per build
opened the clipped drawing first. Keep `tmp/performance-svg-complex-first.json`.

| 10,000 unique curves | Samples per build | Preview | Complete | Max gap |
| --- | ---: | ---: | ---: | ---: |
| Solid Open | 6 | 570.5 / 674.5 | 748 / 914 | 161 / 390 |
| Gradients and strokes Open | 6 | 1,148 / 1,464 | 1,856 / 2,204 | 174 / 373 |
| Clipped Open | 6 | 1,224 / 1,285.5 | 2,016 / 2,186.5 | 155 / 324 |
| Clipped repeat Open | 6 | 995.5 / 1,023.5 | 1,486 / 1,582.5 | 141 / 232 |
| Clipped Paste | 6 | 1,425 / 1,462.5 | 2,252 / 2,256.5 | 378 / 319 |
| Clipped Open first in process | 1 | 1,421 / 1,284 | 2,265 / 2,071 | 172 / 135 |

Gradient Open and clipped Open were slower in both orders. Their pooled
medians rose 18.8% and 8.5%. On the second alpha.11 launch the slowest
trials took 5,993 and 5,665 ms respectively. The single clipped-first
check went in the other direction. Preparation of clipped Open took
885 / 954 ms median and frame work summed to 831 / 840 ms median.
Clipped Paste completion differed by 0.2%. The one-second painted import
goal and 50 ms timer goal remain open.

Median post-GC JS heap was 42.8 / 42.9 MiB after clipped Open,
42.7 / 42.8 MiB after clipped Paste and 21.5 MiB for both after Undo.
Repeat the slower cases on an idle machine before assigning a cause to
the editor changes. The clearest follow-ups are the preparation stage
of repeated Paste and long pauses during gradient and clip imports.

## Clipboard replay and progressive drawing

[Post-change measurements](performance-alpha11-svg-replay.json)

The adapter retains one exact clipboard payload and MIME type for 30
seconds after use. The normal worker validates the first import. A hit
rehydrates fresh contours from its Float64 buffers, remaps objects,
parents, clips and anchor IDs, and shares immutable paint stacks. Placement
still uses the current camera and document. The cache holds at most 4 MiB
of packed geometry plus metadata, paint data and the source string.
It accepts 500–16,000 objects, up to 2 million source characters and
65,536 combined layers, stops and dash values. Different limits, warnings,
assets, text, unsupported paints or a mismatch in vector order require
the regular import path. A different SVG replaces the entry.

Gradient resolution reads only relevant attributes. Each worker batch
shares resolved stroke and opacity data across identical inherited inputs,
matrix and viewport. Bounds and gradient handles remain shape-specific.
For independent vector pages the editor prepares the ordered scene,
checkpoint, spatial index and drawing passes in cancellable tasks. It
checks the destination again before publishing the edit. Existing document
content, components and layout retain their ordinary commit checks.
A reduced surface margin changed antialiasing and was discarded. Slow first submissions
reduce subsequent batch sizes and the next pass yields to pending input.
Masks and opacity groups remain atomic.

### Paired runs

Separate launches showed very different cold times as host load varied.
The paired check uses the same browser and machine as above, one local
server, the same WASM and fresh contexts. Build the alpha.10 checkout and
set `SVG_BASELINE_BUILD` to its absolute `app/assets/builds` directory
when running `bin/check-performance --svg-complex` in the working tree.
The harness supplies the matching application and SVG worker bundles
through identical routes and verifies both were requested. Run order
alternates for four rounds. Each pair compares the same fixture in
adjacent contexts. A repeated Paste uses the same context after Undo.
All times exclude Undo, snapshot downloads and validation. The raw
`baseline` and `current` rows include the individual timings.

The separate `bin/check-performance --svg-import` sequence covers ten
straight pastes in one tab and the 26 visual probes. The raw `alpha10`
and `alpha11` sections retain these checks. Neither straight rectangles
nor the visual probe sheet use progressive surfaces. The complex fixture
can also be run with `SVG_REPEAT_PASTE=1 bin/check-performance --svg-complex`
for a standalone repeated Paste check.

Times in milliseconds, **alpha.10 / alpha.11**. Preview, complete and
gap are medians. Max gap is the worst timer interval over all four trials.
A timer interval includes browser scheduling, GPU submission and any
system stalls. It does not isolate a single JavaScript task.

| 10,000 paths | Preview | Complete | Gap | Max gap |
| --- | ---: | ---: | ---: | ---: |
| Straight Open | 322.5 / 321 | 322.5 / 321 | 73 / 53.5 | 82 / 66 |
| Straight Paste | 335.5 / 316.5 | 335.5 / 316.5 | 97 / 72.5 | 115 / 81 |
| Straight Paste after Undo | 232 / 121.5 | 232 / 121.5 | 66 / 36.5 | 111 / 44 |
| Gradients Open | 979.5 / 953 | 1,593 / 1,544.5 | 120 / 77.5 | 135 / 174 |
| Clipped Open | 1,176 / 1,191 | 1,905.5 / 2,046.5 | 104.5 / 105 | 210 / 136 |
| Clipped Paste | 1,308.5 / 1,107.5 | 2,033.5 / 1,781.5 | 197.5 / 113 | 394 / 273 |
| Clipped Paste after Undo | 882.5 / 570.5 | 1,319 / 1,086.5 | 107.5 / 116 | 117 / 232 |

Straight replay won all four pairs. Preparation fell from 134.4 to
37.8 ms. The separate nine warm straight pastes took 333 / 144 ms median.
Clipped replay won three pairs. Preparation fell from 625.1 to 125.8 ms.
The first clipped Paste and gradient Open each won two pairs. Clipped
Open won one pair and took 7.4% longer by median. Its median cumulative
frame work rose from 692.1 to 838.6 ms. Treat small changes as uncertain
given varying host load and four trials per case.

After the second Paste and Undo, median post-GC JS heap was 11.3 / 12.5
MiB for straight paths and 21.6 / 27.7 MiB for clips. Backing storage
was 9.8 / 11.2 and 9.8 / 13.7 MiB respectively. The replay entry was
still live. These samples do not measure total process or GPU memory.
All 26 probe records and the PNG sheet matched the baseline. The editor
suite also verifies exact pixel equality after progressive rendering,
independent IDs, valid mask references, Undo/Redo and changed input.

The 50 ms interval target remains open. On the slowest clipped replay
a preparation slice measured 200.8 ms while the longest submitted frame
took 56.1 ms. The worst gradient Open included a 172.2 ms frame. Further
profiling should separate scheduling and garbage collection from native
path staging, encoding and GPU flush before attributing these outliers.

## GPU, garbage collection and mask preparation

[Profile samples and paired timings](performance-alpha11-svg-gpu.json)

Run `SVG_TRACE=1 SVG_REPEAT_PASTE=1 bin/check-performance --svg-complex`
for one traced sequence. The `before` series uses the working alpha.11
editor just before this optimization and `after` uses the updated code.
The separate `trials` series compares alpha.10 to the updated editor using
the alternating build procedure above with tracing disabled.

The trace window runs from input to the final detail submission. It
excludes the explicit heap collections used by the memory sampler.
The harness merges overlapping major and minor GC spans on the renderer
main thread. GPU service measures the union of deferred command request
spans in Chrome's GPU process. Flush measures time inside CanvasKit
submission on the renderer. The last column measures the delay until a
nonblocking WebGL2 fence poll observed completion after final submission.
It includes scheduling delay. These numbers can overlap and should not be
added together. The trace provides no hardware shader execution timestamps.

| One traced import, ms before / after | Encode | Main GC total | Max GC | Flush total | GPU service | Final fence |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gradient Open | 124 / 107 | 64 / 93.7 | 14.5 / 19.7 | 255 / 386.9 | 223.3 / 303.9 | 5.4 / 10.4 |
| Clipped Open | 137.9 / 102.4 | 66.8 / 86.3 | 11.9 / 23.9 | 258.2 / 234.2 | 230.4 / 230.3 | 6.5 / 6.4 |
| Clipped repeat Open | 107.3 / 87.4 | 50.5 / 59.9 | 11.7 / 11.4 | 169.8 / 191.8 | 145.3 / 170.2 | 5.7 / 10.1 |
| Clipped Paste | 118.7 / 117 | 74.8 / 67 | 15.2 / 11.8 | 256.9 / 244.4 | 217 / 209.3 | 6 / 10.3 |
| Clipped repeat Paste | 299.7 / 116.9 | 46.5 / 45.6 | 11.1 / 20 | 190.9 / 198.7 | 144.4 / 139.8 | 10 / 5.5 |

For 100 user-space ellipse clips, reference resolution and group assembly
together took 2.2 / 2.5 ms on first Open. The timings exclude general
geometry conversion, shader warmup and drawing. The cached Paste skips
resolution entirely. A smaller scissor around mask surfaces changed 485
channel values in the convergence test and was discarded. Mask blending
and surface coordinates are unchanged.

The editor shares immutable solid paints and adjacent identical strokes,
reuses ordered palettes and encoded stops, and limits painted batches to
128 items. A standalone vector page invalidates the empty destination's
tiles before publishing, avoiding a full snapshot diff. The traced repeat
Paste spent 49 / 16.4 ms in history and publication. Encode time fell in
all five samples. Neither GC nor GPU service improved consistently.

### Paired results after profiling

Four runs per build per case with 10,000 paths. Values in milliseconds
show **alpha.10 / alpha.11**. Gap is the largest interval of the 16 ms
timer in each run, summarized by median and maximum. The timer includes
32 ms of observation after submission. It cannot identify a single
blocking task. The trace above uses separate launches.

| Scenario | Median complete | Median gap | Worst gap | Faster pairs for alpha.11 |
| --- | ---: | ---: | ---: | ---: |
| Straight Open | 323 / 283.5 | 87 / 47 | 114 / 56 | 4 |
| Straight Paste | 346 / 344 | 105 / 78 | 121 / 112 | 2 |
| Straight repeat Paste | 210.5 / 120.5 | 68 / 37 | 84 / 100 | 3 |
| Gradients Open | 3,120 / 2,034.5 | 351.5 / 97 | 542 / 182 | 3 |
| Clipped Open | 2,069.5 / 2,195.5 | 140.5 / 103.5 | 417 / 178 | 3 |
| Clipped Paste | 1,919 / 1,911.5 | 157 / 152.5 | 264 / 237 | 2 |
| Clipped repeat Paste | 1,400 / 1,211.5 | 119 / 123 | 147 / 182 | 3 |

The clipped Open median rose 6.1% even though the updated build won
three pairs. The two distributions had different slow runs. Gradient
Open varied from 1,576 to 3,839 ms on the baseline. Host load varied
throughout, so the observed 34.8% median reduction is specific to these
runs. Repeat clipped Paste reached preview in 940 / 465.5 ms. Its
worst timer interval increased. The 50 ms target remains open.

All paired imports passed structure checks and each Paste returned to
an empty document after Undo. The four editor scenarios passed, including
exact progressive convergence. The five real-file comparisons retained
their previous differences. The staged serialization test includes shared
stops across chunks, different gradient axes, unsorted stops and a
replacement palette with the same number of stops.
