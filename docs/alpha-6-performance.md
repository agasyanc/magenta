# Alpha.6 editor performance

[Roadmap](../ROADMAP.md) · [Raw measurements](performance-alpha6.json) · [Reproduce the benchmark](../CONTRIBUTING.md#editor-performance)

## Navigation

The baseline includes the new width tools and dashed profiles. The first
optimization pass reused typed marker arrays and cached stroke outlines for
static scenes. The final pass also checks the profile during live edits to
reuse unchanged neighbors and keeps selected or hovered handles visible.

All three runs used Chrome 159.0.8154.113 on macOS, Intel Iris Plus 655
with Metal, Core i5-8259U, 8 GiB RAM and a 1280 × 800 viewport at scale 1.
Each scene opened in a fresh browser context. Open time ends at the first
canvas flush. Rates count frame submissions. The harness observes the zoom
label after each flush, so these numbers do not measure display latency.

The columns compare the baseline and final runs. Each run samples wheel
pan and zoom separately for 2.6 seconds with a 400 ms warmup. Pan p95 is
the 95th percentile of intervals between submissions.

| Scene | Open before (ms) | Open after (ms) | Pan before (fps) | Pan after (fps) | Zoom before (fps) | Zoom after (fps) | Pan p95 before (ms) | Pan p95 after (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Empty | 10.1 | 15.4 | 60 | 60.1 | 60 | 59.9 | 17.6 | 17.9 |
| 100 rectangles | 50.5 | 53.3 | 60 | 60 | 56.8 | 60 | 17.4 | 17.7 |
| 1,000 rectangles | 90.3 | 89.1 | 60.1 | 60 | 59.9 | 60 | 17.7 | 18.2 |
| 5,000 rectangles | 236.9 | 237.7 | 60 | 56.8 | 60 | 60 | 18.7 | 19.5 |
| 240 image placements | 1363.3 | 1205.5 | 59.9 | 60 | 60 | 60 | 19.4 | 18.7 |
| 500 animated rectangles | 116.9 | 119 | 60 | 60 | 60.1 | 60 | 17.5 | 17.3 |
| 10,000 curve nodes | 239 | 490.8 | 60 | 60 | 59.9 | 60 | 18.3 | 17.8 |
| 40,000 curve nodes | 773.7 | 910 | 32.2 | 60 | 39.1 | 60 | 38.3 | 17.6 |
| 1,000 variable-width strokes | 263.6 | 251 | 6.6 | 56.8 | 10.9 | 60.1 | 942.9 | 18.1 |

- **Dense paths.** Each of the 80 paths has 500 anchors with two handles.
  The CPU profile showed substantial work in marker generation. Both
  optimized runs reached 60 fps for wheel pan and zoom. Hand mode, which
  hides markers, stayed close to 60 fps throughout.
- **Variable widths.** Half of the 1,000 cubics use dashed strokes. Each
  has two width points. The baseline pan sample captured just 15 frames
  and its p95 was dominated by one long interval. Hand mode improved from
  12.2 to 60 fps. The first optimized pass measured 60 fps for both wheel
  pan and zoom. The editor now reuses the expanded CanvasKit paths while
  the camera moves, avoiding repeated curve length and outline calculations.
- **Rectangles and playback.** Pan over 5,000 rectangles measured 60, 60
  and 56.8 fps across the three runs. Playback for 500 animated rectangles
  reached 30, 30 and 29.5 fps at a target of 30. Neither case shows a
  consistent speedup.
- **Opening curves.** The first optimized pass opened 10,000 and 40,000
  nodes in 217.7 and 706.6 ms. Both took longer than baseline in the final
  run. Repeat import measurements before drawing conclusions about load time.

## Memory

Chrome collected garbage before the active scene sample. Values are in MiB.
Backing storage includes typed array buffers. Renderer RSS sums the resident
memory of the test browser's renderer processes. Process lifetimes, memory
pressure and allocations outside the JS heap can all change that number.

| Scene | Heap before | Heap after | Backing before | Backing after | RSS before | RSS after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Empty | 5.8 | 5.8 | 9.3 | 9.3 | 278.6 | 281.7 |
| 100 rectangles | 6.1 | 6.5 | 9.3 | 9.3 | 291.1 | 287.4 |
| 1,000 rectangles | 8.2 | 8.2 | 9.3 | 9.5 | 293.8 | 293.7 |
| 5,000 rectangles | 15.2 | 14.8 | 9.3 | 9.9 | 311.4 | 311.2 |
| 240 image placements | 6.7 | 38.3 | 40.9 | 9.3 | 440.9 | 328.7 |
| 500 animated rectangles | 16.7 | 16.6 | 9.3 | 9.4 | 337.3 | 342 |
| 10,000 curve nodes | 14.7 | 11.6 | 9.3 | 9.6 | 312.5 | 298.6 |
| 40,000 curve nodes | 27.2 | 25.4 | 9.3 | 10.6 | 237.4 | 324.9 |
| 1,000 variable-width strokes | 8.5 | 9.4 | 9.3 | 9.5 | 320.8 | 308.1 |

The width cache trades some memory for faster navigation. After opening a
blank file, the width scene's heap and backing storage returned to 7.7 and
9.3 MiB in every run. For dense paths, the final blank held 20.2 MiB of
heap and 9.3 MiB of backing storage. Opening a blank document keeps undo
history in this test.

The image scene places 24 distinct 1024 × 1024 PNGs ten times each. With
native Base64 decoding, Chrome attributed more bytes to the heap and fewer
to backing storage. The sum was 47.6 MiB in both active samples. After four
image-to-blank cycles the final run measured 37.6–37.9 MiB of heap and
9.3 MiB of backing storage. The first optimized run measured 441 MiB
active renderer RSS for images, so the lower final RSS alone provides
little evidence of a repeatable saving.

The separate `bin/check-performance --image-opens` run opened the same image
scene in five fresh contexts. Times ranged from 1,111.6 to 1,164.3 ms with
a median of 1,125.8 ms. This series covers the final build only.

## Bulk editing

Run `bin/check-performance --edits` on the same machine as the navigation
benchmark. The [raw data](performance-alpha6-edits.json) includes one baseline
run before the bulk changes and three final runs. Each opens 5,000 plain
rectangles at 90% zoom, selects all 20,000 vertices, scales from the top left,
moves the selection and nudges it right eight times. The harness undoes and
redoes the eight nudges, exports the file and checks the displacement. The
final runs also drag a marquee over the scene and verify the next nudge on
every vertex.

Each input includes Playwright overhead and two animation frame callbacks.
Chrome CPU profiling covers Select All and the two transforms. The table
uses the median of eight events within a run for drag steps and repeated
keys, then the median across the three final runs. Single clicks and releases
have one sample per run. These are interaction timings, not frame rates.

| Action | Before (ms) | After (ms) |
| --- | ---: | ---: |
| Select All | 180.3 | 129.3 |
| Scale step | 190.25 | 65.35 |
| Move step | 182.45 | 65.45 |
| Release after moving | 657.8 | 81.3 |
| Nudge | 257.7 | 115.4 |
| Undo | 334.75 | 84.1 |
| Redo | 356.95 | 103.35 |
| Marquee step | — | 65.5 |

Select All ranged from 111.7 to 165.7 ms in the final series. Earlier
development runs included a 774.5 ms outlier. Treat the first selection as
a noisy measurement. The baseline has only one sample.

| JS heap plus backing storage after GC | Before (MiB) | After (MiB) |
| --- | ---: | ---: |
| Open | 22.7 | 21.6 |
| After edits | 52.1 | 29.1 |
| After eight undo steps | 50.7 | 29.2 |
| After eight redo steps | 50.8 | 29.2 |

The active JS heap went from 42.2 to 15.8 MiB while backing storage grew
from 9.9 to 13.3 MiB. These totals include live editor state. Renderer RSS
after edits varied from 271.9 to 326.4 MiB in the final runs.

Selection and marquee operations collect vertices directly. Rectangles can
use native drawing commands, and reparenting only visits potential containers.
History shares repeated JSON structure and stores coordinates as doubles.
Direct replay verifies every old vertex before updating plain polygons.
Other layouts and collaborative changes retain the general restore and merge
paths. The bulk results do not predict the cost of those paths, nested
components or complex effects.

## Continuous transforms

The [drag benchmark](performance-alpha6-drags.json) uses the same machine
and 5,000 rectangles at 100% zoom. It holds the pointer down and sends
one move per animation frame for 2.6 seconds. A mutation observer timestamps
the zoom label after each CanvasKit flush. The table excludes the first
400 ms, so setup, release, history and GPU completion are outside this
measurement. The rate can slightly exceed 60 due to sampling jitter.

| Gesture | Baseline fps | Final fps, runs 1 / 2 | Baseline p95 (ms) | Final p95 (ms), runs 1 / 2 |
| --- | ---: | ---: | ---: | ---: |
| Move | 25.9 | 60.0 / 60.2 | 82.0 | 17.5 / 18.8 |
| Corner resize | 27.3 | 60.0 / 60.0 | 54.4 | 17.6 / 18.4 |

Run `bin/check-performance --drags` to reproduce. The earlier bulk editing
table predates this preview and uses a different measurement protocol.

The first preview implementation used a temporary layer for at least
1,024 anchors and handles on consecutive top-level vectors with plain
or solid normal fills. Its image is capped at roughly four megapixels.
CanvasKit applies the current gesture matrix to the layer. The selection
frame, guides and paths shared with peers follow the gesture. On release
the original transform is applied once to the vectors. On cancellation
the temporary image is discarded. Very sparse scenes and allocation
failures fall back to drawing vectors through the same matrix.

The table covers plain rectangles. The mixed benchmark below measures
the expanded preview implementation.

One follow-up `--edits` run at 90% zoom verified all 20,000 vertices.
The release measurements, including the two frame callbacks, were
164.8 ms for moving and 235.8 ms for scaling. Both exceeded the earlier
bulk run medians. Nudges also took longer in this run. More repetitions
are needed to isolate release costs from machine load.

## Mixed selections

`bin/check-performance --mixed-drags` uses the continuous transform protocol
above, with 400 objects of each kind. The images share one bitmap. Each
text block contains one character. Each group and each clipped frame has
one vector child. Each styled path has a fill, a stroke and a drop shadow.
This gives 2,000 selected objects and 800 descendants. After each release
the test exports the document, checks parent links, and verifies displacement
or dimensions. The [raw results](performance-alpha6-mixed.json) include a
separate check on 5,000 plain rectangles.

| Selection | Gesture | FPS | p95 frame interval (ms) |
| --- | --- | ---: | ---: |
| Mixed, run 1 | Move | 60.0 | 20.0 |
| Mixed, run 2 | Move | 55.9 | 19.2 |
| Mixed, run 1 | Corner resize | 56.3 | 19.4 |
| Mixed, run 2 | Corner resize | 55.2 | 19.1 |
| Rectangles | Move | 60.0 | 19.0 |
| Rectangles | Corner resize | 60.0 | 19.5 |

These figures cover continuous submissions after warmup. Layer creation,
pointer release, large unique bitmaps and long paragraphs can have different
costs. There is no pre-optimization baseline for this mixed scene.

The preview replaces a consecutive run of complete siblings. It uses
the scene renderer inside the parent clip, with extra space for text
overflow, strokes and effects. The selection box still follows the original
geometry. Non-normal blend modes and component instances use the live
canvas under the gesture matrix. Partial paths, interleaved selections,
editing inside a mask or generated group, text reflow and adaptive frame
resize use the regular editing path.

## Pointer release and sync

Run `bin/check-performance --release` with the same Chrome setup as above.
The [raw results](performance-alpha6-release.json) contain one run before
and one after the release optimizations. Each alternates top-left resizing
and moving four times on each scene. Undo resets the geometry between
gestures. Times include the first cold sample. The handler column measures
capture to bubble on the window. Flush is the total time from capture to
the first CanvasKit submission observed through the zoom label. Display
latency, network requests and server persistence are outside that interval.

| Scene | Gesture | Median handler before / after (ms) | Median flush before / after (ms) |
| --- | --- | ---: | ---: |
| 5,000 rectangles | Move | 50.6 / 12.5 | 89.0 / 36.5 |
| 5,000 rectangles | Resize | 53.2 / 15.8 | 91.3 / 59.0 |
| 2,000 mixed roots and 800 descendants | Move | 31.2 / 11.3 | 249.0 / 35.0 |
| 2,000 mixed roots and 800 descendants | Resize | 33.6 / 30.4 | 326.3 / 209.6 |

Plain polygon gestures and eligible whole-scene moves can update the
coordinate buffers of an existing history layout. The editor matches the
old coordinates first and publishes the new immutable checkpoint before
returning from pointerup. A translated selection can reuse its full-resolution
image for one frame. Resize still redraws strokes, text and effects at their
final sizes. Mixed resize remains the slowest case. The first visibility
pass scans bounds, with spatial trees built on demand.

Run `node test/javascript/sync_benchmark.mjs` for local PATCH preparation
on 5,000 rectangles. The Node 22.15.1 benchmark alternates full comparison
and indexed updates, discards one warmup pair and reports ten samples per
case. It verifies identical JSON payloads including the optimistic lock.
The two methods use the same current implementation. This comparison
isolates the effect of knowing which objects changed.

| Changed objects | Median full comparison (ms) | Median indexed (ms) | Bytes for either method |
| ---: | ---: | ---: | ---: |
| 300 | 48.53 | 14.87 | 65,794 |
| 5,000 | 48.38 | 27.71 | 1,118,938 |

Only an immediate predecessor in the same session with the same assets can
use the change list. A different base, a merge or skipped edits trigger the
general comparison. Rails compares both versions with one request-local
resource cache and verifies each snapshot's digest independently.

## Raster cache

The editor reuses the painted result of complex vector layers, including
gradients, textures, strokes, shadows and blur. A change to local geometry,
paint, a referenced image or pixel density invalidates the affected tile
on its next draw. Translated copies with identical content can share a tile.
Clipping and selection outlines stay separate. Identical text layouts also
share a CanvasKit paragraph until its last user releases it.

The cache holds up to 512 tiles and an estimated 32 MiB of RGBA pixels.
Each tile is limited to 4 MiB and 2,048 pixels per side. The editor builds
at most 24 new tiles per frame and draws overflow directly. It also draws
backdrop-dependent blends and rotated or skewed canvas transforms directly.
Eviction and canvas replacement release native images. Linear filtering
can change edge coverage at fractional positions. Export bypasses the cache.

Run `bin/check-performance --release` using the protocol above. The
[raw samples](performance-alpha6-cache.json) compare the previous final
run with two runs using both caches. Each cell reports median milliseconds
from pointer release to CanvasKit submission. The last column pools eight
gestures per case across the two runs.

| Scene | Gesture | Before | Run 1 | Run 2 | Pooled after |
| --- | --- | ---: | ---: | ---: | ---: |
| Mixed | Resize | 209.6 | 98.4 | 136.9 | 109.6 |
| Mixed | Move | 35.0 | 38.7 | 35.1 | 37.3 |
| 5,000 rectangles | Resize | 59.0 | 61.4 | 51.6 | 56.5 |
| 5,000 rectangles | Move | 36.5 | 36.0 | 35.0 | 35.2 |

The mixed scene repeats 400 shadowed shapes and 400 identical labels.
The 48% reduction in resize latency depends on this reuse. Expect less
benefit with unique artwork. Mixed moves took about 2 ms longer. During
continuous gestures, `bin/check-performance --mixed-drags` recorded
59.5 FPS moving and 60 FPS resizing after warmup.

## Unique artwork

[Browser samples](performance-alpha6-unique.json) · [Filter controls](performance-alpha6-unique-filters.json)

Run `bin/check-performance --unique` on an idle machine. Each five objects
include three distinct quadrilaterals with unique colors, strokes and a
drop shadow, inner shadow or blur respectively, one short base-36 label,
and one distinct generated 128 × 128 PNG. The 6,000-object scene thus has
3,600 filtered shapes, 1,200 text layouts and 1,200 bitmaps. These are
small icons and labels. Large photos and multi-line paragraphs would be a
different workload. The two files open in order in the same Chrome tab
with a blank file in between, so the second open benefits from warmup.

| Objects | File (MiB) | Open (ms) | Pan (FPS) | Zoom (FPS) | Select all (ms) | Resize preview (FPS) | Move preview (FPS) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3,000 | 2.6 | 2,958 | 1.9 | 1.8 | 1,286 | 60.6 | 60.0 |
| 6,000 | 5.2 | 2,774 | 0.6 | 0.5 | 1,654 | 60.0 | 60.0 |

The navigation samples extend to eight frames or 15 seconds when slow.
Selection and keyboard edit timings include two animation frame callbacks
and automation overhead. The preview rate excludes initial preparation.
Each gesture below runs three times with Undo between trials. The harness
checks the downloaded document after the third gesture of each kind.

| Objects | Gesture | Median pointerup handler (ms) | Median time to submission (ms) |
| ---: | --- | ---: | ---: |
| 3,000 | Resize | 48.2 | 799.7 |
| 3,000 | Move | 14.5 | 39.0 |
| 6,000 | Resize | 143.7 | 2,464.9 |
| 6,000 | Move | 37.7 | 93.2 |

The selection preview can reuse one image. A final resize redraws many
distinct filtered layers. The current cache can hold at most 512 tiles
and create 24 per frame, and the pixel density changes with zoom. The
6,000-object resize spends most of its time after the pointerup handler.
These times end at submission and exclude GPU completion.

### Sustained editing

The 6,000-object session ran 15 batches of ten arrow-key nudges alternating
direction between batches, then three Undo and three Redo operations per
batch. The loop took 932 seconds. A download confirmed the expected final
displacement. Median key timings were 1,958 ms for nudges, 4,095 ms for
Undo and 4,595 ms for Redo. Batch time varied from 37 to 154 seconds and
returned to 38 seconds at the end. The slowdown was intermittent.

| Checkpoint | JS heap (MiB) | Backing storage (MiB) | Renderer RSS (MiB) |
| --- | ---: | ---: | ---: |
| Empty tab | 5.0 | 9.4 | 274.0 |
| Before nudges | 32.7 | 10.6 | 336.1 |
| 50 edits | 34.4 | 25.8 | 308.9 |
| 100 edits | 31.4 | 41.2 | 241.1 |
| 150 edits | 31.7 | 41.2 | 272.0 |
| Blank file | 22.8 | 40.5 | 263.9 |
| Blank after reopen 1 | 31.5 | 40.2 | 368.7 |
| Blank after reopen 2 | 36.9 | 39.9 | 376.2 |
| Blank after reopen 3 | 42.4 | 39.6 | 382.5 |

Chrome collected garbage at each checkpoint. The first two columns use
DevTools heap metrics. RSS sums the test browser's renderer processes on
macOS and excludes the separate GPU process. These are samples, not peak
allocations. Backing storage plateaued at the 100-step history limit.
Opening a blank file in the same tab still allows Undo across files.
The heap grew across three reopen cycles. Check retained sessions after
history eviction before attributing the growth to a leak.

### Filter controls

A separate `--unique-filters` run kept all 3,000 objects, fills, strokes,
labels and images fixed. Each single-filter case enabled only its original
600 effects. The last case enabled all 1,800. The test ran in table order.

| Enabled filters | Pan (FPS) | p95 frame interval (ms) |
| --- | ---: | ---: |
| None | 18.7 | 68.7 |
| Drop shadows | 8.2 | 160.1 |
| Inner shadows | 8.1 | 141.6 |
| Blur | 10.5 | 105.9 |
| All | 2.5 | 437.5 |

Filters account for a large part of the navigation cost. Even with them
disabled, the scene missed the 60 FPS target. These single runs include
cache and warmup variation.

### Document switching after history eviction

Run `bin/check-performance --switch` for the [retention check](performance-alpha6-switch.json).
Each of three rounds opened four 6,000-object files with distinct document
IDs and the same artwork, switching to a new blank file after each. A
one-object file then received 110 individual nudges to displace the large
files from the 100-step Undo history. The harness verified the final position
before each post-eviction sample. All values are MiB after garbage collection.

| Round | Heap before eviction | Heap after eviction | Backing storage after eviction | Renderer RSS after eviction |
| --- | ---: | ---: | ---: | ---: |
| Small scene only | — | 6.3 | 9.4 | 298.8 |
| 1 | 35.6 | 7.8 | 9.4 | 403.2 |
| 2 | 35.7 | 7.9 | 9.4 | 372.2 |
| 3 | 35.8 | 8.0 | 9.4 | 387.5 |

The large heap increases did not persist after eviction. This is consistent
with retaining undoable documents. Renderer RSS stayed above its initial
value and varied between rounds. This check cannot exclude smaller leaks,
native allocation retention or growth from distinct large photographic assets.

## Browser regression

The candidate passed 59 tests including subtests across 37 Chrome runs
with disposable databases. No tests failed, skipped or were cancelled.
These include 31 functional scripts, the additional Personal setup and
approval registration modes, and four portable document runs. Performance
samples above are separate. See [running the checks](../CONTRIBUTING.md)
and [upgrade results](alpha-6-upgrade.md#rehearsal-results).

The width test edits two points on one path. One editor changes position
offline while the other changes thickness online. Both clients and a fresh
session agree on the merged profile and point IDs. The editor tests also
cover animated duplication, source reversal, dashed coverage in SVG and
PNG, and undoing expansion of Outline Stroke.
