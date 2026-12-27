# Alpha.7 rendering diagnostics and viewport tile design

[Roadmap](../ROADMAP.md) · [Raw samples](performance-alpha7-render.json)

## Reproduce

Run `bin/check-performance --render` with the [browser prerequisites](../CONTRIBUTING.md#editor-performance).
The report in `tmp/performance-render.json` records the first paint of each
scene followed by eight pan and eight zoom events. Each step waits for the
previous submission. The first four events move one way and the next four
move back. The mixed and unique workloads come from the alpha.6 benchmarks.
The mixed case has 2,000 roots and 800 descendants. The current harness
also waits for full detail and runs continuous gestures in each scene.

For interactive inspection open `/?canvas&renderStats`. In the browser console:

```js
const canvas = document.querySelector("canvas")
const inspect = ({detail}) => console.log(detail)
canvas.addEventListener("magenta:frame", inspect)
// Stop logging before timing a run.
canvas.removeEventListener("magenta:frame", inspect)
```

The optional probe emits one local event per submission and keeps no sample
history. It records the last captured input since the previous submission.
An unrelated input can be included during manual use. The automated test
isolates wheel events. Frame kind identifies ordinary drawing, a transform
preview, camera navigation or progressive refinement. Frame time includes UI updates and the
main surface flush. Leaf timings cover synchronous drawing calls including
cache lookups. Filtered vectors include all paints on the object. Nested
offscreen flushes count toward their leaf. Other work includes traversal,
container rendering, guides and UI. The tiles field reports new and retained viewport tiles. The cache field refers to the object
raster cache. Bytes estimate retained RGBA pixels only. Evictions count
images deleted during a frame, including invalidation.

## Diagnostic baseline before navigation previews

One instrumented run on Chrome 159, macOS, Intel Iris Plus 655, 1280 × 800
at device scale 1. Medians in milliseconds across eight submissions per
row. Column medians are independent. Timing each leaf adds overhead.
The browser can wait for graphics work during flush. The measurement
ends at submission and cannot isolate GPU execution or display latency.

| Scene | Gesture | Input to submission | Frame | Main flush | Filtered vectors | Images | Text |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mixed | Pan | 41.4 | 39.2 | 2.5 | 4.8 | 4.5 | 4.7 |
| Mixed | Zoom | 47.8 | 45.6 | 1.4 | 8.4 | 10.6 | 3.8 |
| 3,000 unique | Pan | 512.5 | 511.6 | 303.8 | 177.5 | 7.6 | 9.4 |
| 3,000 unique | Zoom | 540.6 | 539.9 | 345.4 | 174.2 | 13.7 | 8.4 |
| 6,000 unique | Pan | 1,689.1 | 1,688.1 | 1,300.3 | 306.3 | 16.4 | 14.9 |
| 6,000 unique | Zoom | 1,715.5 | 1,714.7 | 1,352.8 | 311.1 | 23.9 | 14.8 |

The mixed scene reused all 400 filtered shapes during pan and 399 on
each zoom step. On 6,000 unique objects the eighth pan reused 192 of
3,600 filtered shapes. Zoom reused zero because pixel density changed
on every step. The 24-build limit caps work on each cold frame. Raising
the byte budget alone would leave this density mismatch intact.

## Viewport cache

Palka supplies camera bounds, ordered rendering and layer invalidation.
Its RenderCache manages derived values with garbage collection. CanvasKit
surface snapshots require explicit disposal. Keep ownership of those
images in the editor, alongside the existing object cache.

The [tile grid](../app/javascript/viewport_tiles.ts) covers the visible
world rectangle plus one optional ring. Run `node test/javascript/tile_benchmark.mjs`
for a centered 1280 × 800 viewport at 100% zoom. These estimates include
only RGBA pixels. They exclude gutters, allocation overhead, snapshots,
the existing object cache and temporary render targets.

| Device scale | Tile side (physical px) | Visible tiles | Visible MiB | With ring MiB |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 256 | 24 | 6 | 12 |
| 1 | 512 | 8 | 8 | 24 |
| 2 | 256 | 80 | 20 | 30 |
| 2 | 512 | 24 | 24 | 48 |

## Camera previews

For eligible pages with at least 200 objects the editor renders artwork
into a transparent surface at the device pixel density. The snapshot
has a margin of 15% of the longer side, reduced as necessary to stay
within 4,096 pixels per side and 8 million pixels (32 MB of RGBA data).
The grid, handles, guides and collaboration UI follow the live camera.
Hit testing uses the document. Page and surface changes release the old snapshot.
Local edits can replace individual cells. Export and frame sampling bypass the preview.

During pan, pinch and zoom, the camera projects the current artwork and
fills exposed edges from the [tile cache](#progressive-tiles). Zoom beyond
0.5–2× the cached density or a view too large for the cache triggers a
fresh capture. Pointer release or 150 ms of inactivity after submission
requests refinement. New wheel events reset that timer.

Small scenes, active edits, playback, isolation, components with instances,
visible frame grids, nested vector selections, backdrop-dependent blends,
active comment overlays and unsupported surface sizes use direct drawing.

### Navigation results before viewport tiles

[Three Chrome runs](performance-alpha7-navigation.json) on the same reference
machine with diagnostics enabled. The short sequence measures eight wheel
events followed by a pause. Input measures event capture to submission.
Settled measures the last preview submission to full detail, including
the idle timer. The separate continuous sequence alternates direction
every eight events for 2.6 seconds with a 400 ms warmup. These small
gestures fit the snapshot margin. Each column except range reports
the median of three per-run values. P95 measures frame intervals.

| Scene | Gesture | FPS | FPS range | P95 ms | Input ms | Settled ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Mixed | Pan | 60 | 37.7–60 | 17.7 | 15.8 | 219 |
| Mixed | Zoom | 59.9 | 57.3–60 | 17.9 | 16.4 | 219 |
| 3,000 unique | Pan | 60 | 57.7–60 | 18.6 | 15.8 | 1,037 |
| 3,000 unique | Zoom | 59.9 | 55–60 | 19.1 | 16.6 | 1,129 |
| 6,000 unique | Pan | 55.9 | 47.3–60 | 18.8 | 16.4 | 2,724 |
| 6,000 unique | Zoom | 59.9 | 52.2–59.9 | 18.2 | 16.8 | 2,504 |

An earlier trial with the idle timer starting on input dropped to 0.9 FPS
during one zoom sequence. With the timer starting after submission, the
continuous sequences recorded no intervening detail redraws. Long frame
intervals still occurred. The post-gesture redraw of thousands of unique
filters remains expensive and includes the extra margin around the view.
These numbers do not predict the cost of long one-way pans or deep zooms
that require a new capture.

## Progressive tiles

The [navigation cache](../app/javascript/navigation_preview.ts) keeps a
base level and, while refining, a replacement level. A cold view starts
with one snapshot. Pan fills missing areas in 256 × 256 physical pixel
cells while retaining previous cells for the return trip. When space is
tight, cells outside the one-cell ring are evicted first. Each level has
an 8-million-pixel budget including its snapshot and two-pixel gutters.
Together the levels hold up to 64 MB of RGBA pixels. The separate object
cache, temporary surfaces and driver allocations add to this figure.

A spatial index includes stroke, shadow, blur and text overflow in tile
queries. Paint order remains the document order. Each tile uses the parent
CanvasKit backend. The main surface submits the work together. Two-pixel
gutters allow interpolation at the edges. Integer device-pixel alignment
avoids resampling the final result after a fractional pan.

After zoom, the closest missing cells to the center are rendered first.
Each pass builds at least one visible cell and stops after four or after
6 ms of build work, whichever comes first. This is a soft budget. A single
expensive cell, the final flush or synchronous edge fills can take longer.
The old layer is clipped away under replacements to preserve transparency.
The next gesture abandons partial refinement. Both levels support [local redraws](#local-redraws).

CanvasKit tests compare settled pixels with direct rendering at 1× and 2×,
including fractional translation, shadow and blur seams. They also check
transparent replacement, cancellation, Undo, reuse and native image disposal.

### Progressive tile measurements

[Three final Chrome runs](performance-alpha7-tiles.json) on an Iris Plus 655
at 1280 × 800 in Chrome 159. Each column reports the median of three runs.
Pan and zoom FPS and p95 frame intervals come from oscillating gestures
lasting 2.6 seconds with a 400 ms warm-up.

| Scene | Pan FPS | Zoom FPS | Pan p95 ms | Zoom p95 ms | First tile ms | Full view ms | Slowest refinement frame ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mixed | 60 | 60 | 18.9 | 18.6 | 188 | 699.7 | 32.5 |
| 3,000 unique | 60 | 60 | 19.1 | 18.4 | 201.4 | 839.2 | 52.2 |
| 6,000 unique | 60 | 60 | 19 | 19.7 | 220.8 | 1332.5 | 78.5 |

A separate horizontal pan moved 16 steps of 40 CSS pixels out and back.
All nine trials built eight tiles going out and reused them on return,
without a full redraw. Newly exposed edges can be sparsely populated.
Dense edges can take longer and large jumps may require a new snapshot.

An anchored 31% zoom then settled at a new scale. First tile and full view
times start at preview submission and include the 150 ms idle delay.
The slowest refinement frame measures work through command submission.
GPU completion and display latency are outside this measurement.
The earlier zoom test returned to its starting scale, so its settling
times are not directly comparable.


## Local redraws

The live transform pass leaves the last committed artwork intact. The
scene index freezes paint bounds before a tool mutates geometry. On commit,
Undo, Redo or a shared update, the editor compares the previous and current
paint bounds for each changed ID. Packed polygon checkpoints supply changed
indices during both forward edits and history replay. Other edits use the
document delta and can still incur a full snapshot comparison.

Each level invalidates cells intersecting either footprint, including
stroke, shadow, blur, text overflow and sampling margins. The two footprints
stay separate so a long move skips cells between them. Descendants follow
changes to a parent clip. A dirty cell in the initial snapshot stays marked
even if its replacement leaves the cache. Composition clips out that cell
before drawing the replacement, preserving transparent pixels.

Changes to assets, style libraries or stacking order and scenes with masks,
Boolean groups or generated group effects use full redraws. Large edits
can still rebuild many visible cells synchronously.

The 800 × 600 CanvasKit regression scene has 200 objects and 12 visible
cells at 1×. A 300 px move rebuilt three cells, a horizontal resize two,
and a 45° rotation four. Undo rebuilt the same counts. Redo and a simulated
remote move each rebuilt three. A second test checks eviction, return
panning and an edit during progressive zoom refinement.

## Progressive release

For tile-eligible scenes with at least 200 objects and a matrix preview
of at least 128 members, pointerup transfers the existing bitmap to the
renderer with the final pointer matrix. Geometry, history and the document
checkpoint commit immediately. For whole-scene transforms the renderer
can mark all paint footprints without comparing two serialized documents.

The first submission uses the preview alone for the transformed objects.
Subsequent submissions rebuild up to four visible missing cells with a
soft 14 ms release budget, starting near the center. Complementary clips
separate the pending regions from the finished artwork. A partial selection
is drawn between its unselected siblings. The selection frame stays live
and detailed editing overlays return after the last replacement.

A new gesture, history replay, page switch or surface reset releases the
bitmap. Completed tiles remain subject to normal document invalidation.
The preview keeps its existing four-megapixel cap. Unsupported transforms
and gestures that never produced a bitmap use the ordinary rendering path.
Individual tiles and synchronous geometry or history work can exceed the
frame budget. Full detail may take longer than a single uninterrupted draw.

### Release measurements

Run `bin/check-performance --release` in Chrome. The [recorded samples](performance-alpha7-release.json)
alternate resize and move four times each per scene at 1280 × 800.
Values are medians in milliseconds from pointerup through submission,
excluding GPU completion. The baseline measured the first submission
only. The updated benchmark enables frame diagnostics and waits for
full detail before undoing each edit.

| Scene | Gesture | First before | First after | Full detail after |
| --- | --- | ---: | ---: | ---: |
| 5,000 rectangles | Resize | 173.4 | 29.1 | 114.0 |
| 5,000 rectangles | Move | 46.5 | 28.5 | 115.0 |
| 2,800 mixed objects | Resize | 364.8 | 48.9 | 499.5 |
| 2,800 mixed objects | Move | 42.0 | 27.1 | 476.0 |

## Keyboard edits

For 128 or more fully selected items the editor attempts a packed
coordinate checkpoint. Plain polygons support subsets. Whole-scene
translations also support single-page mixed artwork when every stored
point and center matches the live document. Layout, generated geometry,
partial handles and unsupported snapshots keep the general commit path.

Every key press publishes its own revision. Local history reads exact
saved numbers and verifies unchanged coordinate pairs before writing.
A changed selection, a different document or a collaborative merge
prevents reuse of the previous translation. The usual merge rules still
protect another editor’s changes.

A contiguous selection eligible for the matrix preview can share one
bitmap across arrow keys and local reversals of those steps. The first
draw captures current artwork. Later steps move that image while pointer
hits and exports use committed coordinates. After a 120 ms idle interval,
progressive tile replacement resumes. Other large history changes can
capture fresh previews. Unsupported selections use the normal renderer.

Run `bin/check-performance --edits` for the [Chrome samples](performance-alpha7-keyboard.json).
Each cell is the median of eight actions in one run with 5,000 selected
rectangles at 90% zoom. Timing includes keyboard dispatch and two browser
animation frames. It does not measure isolated handler time or the end of
tile refinement. The first action includes preview setup.

| Action | Before, ms | After, ms |
| --- | ---: | ---: |
| Arrow right | 149.2 | 49.5 |
| Undo | 111.8 | 49.5 |
| Redo | 123.9 | 48.9 |

## Dense curves

Below 100% zoom, an overlay with at least 256 anchors uses a grid aligned
to the document with cells four CSS pixels wide. Each cell keeps a marker
at its real position, prioritizing selection and then anchors over handles.
Hover draws last. Picking still considers every control, including handles
hidden under neighboring markers. Distance ties favor anchors. Segment
queries skip cubic control boxes outside the pick radius before projection.

Paths with at least 256 nodes in a contour use numeric CanvasKit commands
for drawing. The renderer reuses unchanged paths during point and handle
drags. Selection bounds are cached for 1,024 or more selected controls
without blocks. In eligible scenes below the usual 200-object cache
threshold, 4,096 or more selected controls at low zoom enable viewport
caching of the artwork with selection outlines. Selection changes discard
that snapshot. The document geometry and export retain every control.

Run `bin/check-performance --dense` for the [Chrome samples](performance-alpha7-dense.json).
The scene contains 80 closed curves with 500 anchors and 1,000 handles each
at 20% zoom. Each gesture runs for 2.6 seconds with a 400 ms warm-up.
These are submission rates from one baseline and one final run on a
1280 × 800 viewport. Frame intervals omit initial setup and pointerup.

| Gesture | Before FPS | After FPS | Before p95 ms | After p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Pan | 60.1 | 59.9 | 18.9 | 19.0 |
| Pan with Select All | 20.4 | 60.0 | 52.9 | 19.1 |
| Drag anchor | 17.4 | 59.5 | 75.0 | 19.1 |
| Drag tangent | — | 53.6 | — | 21.7 |

Mean synchronous event dispatch across 100 hover samples fell from
1.01 to 0.19 ms. The tangent scenario was added after the baseline.
The browser test checks exported positions after both drags. A separate
CanvasKit regression checks picking a handle 0.05 CSS pixels from its
anchor, clearing the cached selection and undoing the edit.

## Memory and WebGL recovery

[Switch samples](performance-alpha7-switch.json) · [GPU samples](performance-alpha7-gpu.json)

Chrome 159 on macOS, Intel Iris Plus Graphics 655 via ANGLE Metal.
`bin/check-performance --switch` alternates a 6,000-object scene and an
empty file four times per round, changing one 2048 × 1536 JPEG each visit.
110 small edits evict history. CDP samples follow garbage collection.

| After eviction | JS heap MiB | Backing stores MiB | Renderer RSS MiB | Live textures |
| --- | ---: | ---: | ---: | ---: |
| Small file reference | 6.4 | 9.4 | 211.5 | 1 |
| Round 1 | 7.4 | 9.4 | 402.4 | 3 |
| Round 2 | 7.7 | 9.4 | 395.0 | 3 |
| Round 3 | 7.9 | 9.4 | 404.7 | 3 |

The heap reached 35.9 MiB with history. RSS stayed elevated after the
first round and the heap grew by 0.5 MiB between the first and last
evictions. Three rounds cannot rule out slow growth. RSS excludes the GPU
process. WebGL create/delete counts measure texture names only. Actual
driver memory and release timing remain unknown.

Before trimming Skia's resource cache, 4,809 texture names survived the
first round. The editor now sets a 64 MiB cache budget and trims purgeable
resources when changing file sessions. All 12 blank files had two live
textures each. Across the run 14,538 were created and 14,535 deleted,
with 1,212 live at peak. The test allows 32 above the reference for
backend scratch storage. In-use resources can exceed the cache budget.

`bin/check-performance --gpu` uses an 840 × 600 CSS viewport, emulated
device scale, fractional pan and 250 mixed objects. It reads the submitted
WebGL framebuffer and compares it with a draw bypassing both raster and
viewport caches. Each cell gives mean / maximum absolute difference in
the worst RGB channel per pixel, on a 0–255 scale.

| Zoom | 1× | 1.5× | 2× |
| --- | ---: | ---: | ---: |
| 25% | 0.0013 / 1 | 0.0010 / 7 | 0.0008 / 1 |
| 112.5% | 0.0044 / 1 | 0.0029 / 2 | 0.0105 / 10 |
| 180% | 0.0033 / 1 | 0.0552 / 9 | 0.1186 / 33 |

The largest differences occurred at 180% and 2×. About 0.056% of pixels
differed by more than eight levels. Four-pixel strips across tile boundaries
at that setting averaged 0.091 with a maximum of 12. Settled frames must
average below 0.25, peak below 64 (32 on seams), and have fewer than 0.1%
of pixels above eight. Cold frames also check mean and fraction. Viewport
capture skips redundant object rasterization to avoid a second filtering pass.

Resizing reuses the GPU context. Three simulated losses via
`WEBGL_lose_context` recovered without reloading, with at most one level
of difference. A fourth loss during a 500-object drag recovered exactly.
Pointer release committed the expected displacement on the first path
and Undo restored every path. Opening an empty file cleared viewport and
object caches. Physical display switches and driver crashes remain untested.

## Extended release checks

[48 document switches](performance-alpha7-soak.json) on the same machine
used `SWITCH_ROUNDS=12 bin/check-performance --switch`. This was a stress
run with other release tests active. RSS is sensitive to OS memory pressure.
The workload kept one tab open for 335 seconds after warm-up, visited 48
large documents and made 1,320 small history-evicting edits.

| Round | Heap after eviction MiB | Renderer RSS MiB | Live textures |
| --- | ---: | ---: | ---: |
| 1 | 7.4 | 454.1 | 3 |
| 4 | 8.1 | 326.0 | 3 |
| 8 | 8.7 | 311.4 | 4 |
| 9 | 9.3 | 264.5 | 5 |
| 12 | 9.4 | 131.5 | 5 |

Peak sampled renderer RSS was 478.8 MiB, heap 37.4 MiB and backing stores
10.6 MiB. The latter returned to 9.4 MiB after eviction. Of 58,145 texture
names, 58,140 were deleted. The high-water mark was 1,214. Retained heap
rose by 2 MiB between the first and last rounds, including 0.1 MiB across
the final four. Retest on longer sessions before assuming a plateau.

[History stress run](performance-alpha7-history.json) used
`bin/check-performance --unique` with 6,000 selected objects for 180.6 s
of edits. Each batch performed ten nudges, three undos and three redos.
All 118 batches completed and the exported displacement matched the input.
See the next section for a separate comparison of keyboard timings.

| Nudges | JS heap MiB | Backing stores MiB | Renderer RSS MiB |
| --- | ---: | ---: | ---: |
| 10 | 35.6 | 13.4 | 371.4 |
| 100 | 33.7 | 41.3 | 279.5 |
| 300 | 33.6 | 41.3 | 281.8 |
| 600 | 33.7 | 41.3 | 289.8 |
| 1,180 | 33.7 | 41.3 | 278.3 |

The sampled peaks during edits were 42.4 MiB heap, 41.3 MiB backing
stores and 386.1 MiB renderer RSS. These metrics overlap. Opening a blank
document retains history. After three more large-to-blank cycles the heap
was 42.6 MiB, up from 22.9 MiB on the first blank. The separate 48-visit
test above deliberately replaces the history after each group of four.

## Release targets

This section records the baseline before [release optimizations](#optimized-release-targets).

[Three runs](performance-alpha7-targets.json) of `bin/check-performance --targets`
ran sequentially after the other suites finished. Each used a new Chrome 159
process with hardware acceleration at 1280 × 800. FPS and p95 submission
intervals exclude the first 400 ms of a 2.6 s gesture. Values below are
the medians of the three runs. Timings end at submission to CanvasKit.
Display scanout and GPU completion are outside these measurements.

| Scene | Pan FPS | Pan p95 ms | Zoom FPS | Zoom p95 ms |
| --- | ---: | ---: | ---: | ---: |
| 5,000 plain | 60 | 20.1 | 59.9 | 19.7 |
| 2,800 repeated | 60 | 18.9 | 60 | 18.7 |
| 3,000 unique | 60 | 20.4 | 60.1 | 20 |
| 6,000 unique | 60.1 | 19.5 | 60 | 20 |

Both unique scenes met the 45 and 30 FPS navigation targets respectively.
The 6,000-object scene includes 3,600 filtered shapes, 1,200 text objects
and 1,200 distinct bitmaps. The move and resize previews were
60 FPS (p95 19.6 ms) and
60 FPS (p95 19.8 ms) respectively.

| Action on 6,000 objects | First submission ms | Full detail ms |
| --- | ---: | ---: |
| Move | 16 | 1349 |
| Resize | 13 | 1230 |
| Nudge | 1889 | 3053 |
| Undo | 1780 | 2940 |
| Redo | 1813 | 2998 |

Both previews met the 55 FPS target. Resize missed the 750 ms full-detail
target. The 500 ms keyboard goal was missed even for the first submission
of an isolated action. Waiting for full detail between keys forces each
action to prepare another selection bitmap. The first keyboard capture and
the cost of rebuilding visible tiles are priorities for follow-up.

For comparison, repeated operations in the history stress test had median
nudge / Undo / Redo times of 66.7 / 66.8 / 66.8 ms. Those samples include
automation and two animation frames, following the alpha.6 history harness.
They can reuse a bitmap between actions. They do not measure full detail
and came from a single run under concurrent load. The isolated timings
above should not be used to calculate a speedup over alpha.6 keyboard bursts.

## Optimized release targets

[Three sequential runs and a separate pixel check](performance-alpha7-refinement.json)
used the same Chrome, GPU, viewport, documents and timing boundaries as
the [baseline](#release-targets). These are submission times in milliseconds
for 6,000 selected objects. Each keyboard action starts after the previous
action has reached full detail.

| Action | Previous first | New first | Previous detail | New detail | New detail range |
| --- | ---: | ---: | ---: | ---: | ---: |
| Move | 16 | 18 | 1,349 | 814 | 777–884 |
| Resize | 13 | 17 | 1,230 | 739 | 677–888 |
| Nudge | 1,889 | 251 | 3,053 | 251 | 200–268 |
| Undo | 1,780 | 199 | 2,940 | 199 | 187–239 |
| Redo | 1,813 | 190 | 2,998 | 190 | 174–194 |

All three isolated keyboard trials met the 500 ms goal. The resize median
met the 750 ms target with only 11 ms to spare. One of three trials exceeded
it. Initial resize submission increased by 4 ms and preview cadence fell
from 60 to 58.2 FPS, still above the 55 FPS goal.

| Scene | Pan FPS | Pan p95 ms | Zoom FPS | Zoom p95 ms |
| --- | ---: | ---: | ---: | ---: |
| 5,000 plain | 60 | 19.4 | 59.9 | 19.9 |
| 2,800 repeated | 60 | 18.5 | 60 | 18 |
| 3,000 unique | 60 | 18.9 | 60 | 20.7 |
| 6,000 unique | 60 | 17.9 | 60 | 18.6 |

Move preview reached 60 FPS. Both move and resize had a median p95
interval of 17.9 ms. The editor shifts the cached viewport grid for
verified whole-scene translations in integral device pixels. This also
covers local Undo and Redo. Partial selections, nested items, subpixel
translations and unverified changes retain the previous rendering path.

For whole-scene releases with at least 1,000 objects, small top-level
vectors with one matching filter can share an offscreen surface. Guard
bands isolate each silhouette. Each tile draws its own intersecting
pieces in the original stacking order. Preparation yields between batches
while the last preview stays visible. Temporary surfaces are limited to
12 million pixels of retained snapshots (about 46 MiB RGBA before driver
overhead). Stacked effects, variable-width strokes and unbatched items
continue through the ordinary painter. Completion, cancellation and
surface resets release the temporary images.

A separate `CHECK_PIXELS=1 bin/check-performance --targets` run compared
the settled 6,000-object resize with a direct GPU draw. The worst RGB
channel difference averaged 0.0083 per pixel with a peak of 2 on a
0–255 scale. No pixel exceeded eight levels. This check is separate
because direct rendering clears both caches before the next action.
