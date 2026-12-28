# Alpha.9 · Artwork export baseline and design

[Roadmap](../ROADMAP.md) · [Raw results](performance-alpha9-exports.json) · [Probe](../test/browser/exports.mjs)

## Baseline on alpha.8

Run `bin/check-performance --exports` with Chrome. The probe opens six
single-page documents in one profile, selects all and invokes the real
Export SVG and Copy selection as PNG menu actions three times each. It
intercepts the blob before download or system clipboard access. Times
include synchronous menu dispatch through blob production. They exclude
opening, selecting, output validation and OS I/O. SVG exports the page.
PNG paints selected objects. The targets contain the same artwork here.

Chrome 159, macOS x64, Intel i5-8259U, Iris Plus 655, 8 GiB RAM,
1280 × 800 at DPR 1. Medians in milliseconds, SVG viewBox in document
units and decoded PNG dimensions in pixels. Fractional sizes rounded here.

| Scene | SVG ms | PNG ms | SVG viewBox | PNG pixels |
| --- | ---: | ---: | ---: | ---: |
| Bloom | 15.7 | 44.0 | 1162 × 336 | 1160 × 334 |
| Transparent frame | 1.0 | 1.4 | 202 × 102 | 40 × 20 |
| Bézier lens | 0.9 | 3.8 | 202 × 202 | 200 × 150 |
| Wide rectangle | 1.2 | 44.6 | 10002 × 102 | 8192 × 83 |
| 6,000 rectangles | 91.0 | 196.2 | 994.96 × 629.15 | 993 × 628 |
| 6,000 unique objects | 1697.1 | 3246.6 | 1012.62 × 646.65 | 1005 × 639 |

The unique workload mixes 3,600 effect-bearing paths, 1,200 text objects
and 1,200 images. Output sizes were 15,869,398 bytes for SVG and 1,335,304
for PNG. A preliminary run measured 1,825.3 and 3,234.3 ms respectively.
These are baseline observations on one machine. Stage timings are needed
before attributing the cost to drawing, serialization or compression.

### Visible bounds

For the first four scenes the probe also decodes the final PNG and renders
the final SVG in Chrome at its viewBox size. It measures nonzero alpha and
sums coverage. This tests footprint, not color or full canvas equivalence.

- Bloom has the same 1160 × 334 footprint. SVG adds one unit on each side.
- A 200 × 100 transparent frame contains a centered 40 × 20 rectangle.
  SVG places it at (81, 41). PNG keeps only that rectangle at (0, 0).
- The lens has endpoints at y = 0 and handles at ±100. Its extrema are
  ±75. Both outputs cover 200 × 150 with equivalent alpha area of 23,991
  pixels. The SVG footprint starts at (1, 26). Excess space comes from
  including handles in the bounds.
- The 10,000 × 100 rectangle retains its full extent in SVG. Clipboard
  downscaling changes the PNG dimensions without asking the user.

### Renderer memory

macOS renderer RSS in MiB across the sampled Chrome renderer processes.
Before and after readings follow forced JS collection. Peak is the highest
sample during the three calls, nominally every 50 ms. Short operations
can have no samples. SVG runs first. Caches, previous output validation,
WASM and other allocations can affect later readings. These are process
measurements and cannot isolate GPU usage or exporter allocations.

| Scene | Format | Before | Sampled peak | After |
| --- | --- | ---: | ---: | ---: |
| Rectangles | SVG | 362.7 | 418.9 | 367.4 |
| Rectangles | PNG | 367.4 | 383.3 | 372.5 |
| Unique | SVG | 425.5 | 839.5 | 498.3 |
| Unique | PNG | 498.3 | 524.6 | 507.8 |

Prioritize consistent geometry, then profile the SVG document round trip
and PNG painting separately. For batch export, process one frame at a time
and bound output buffering. Repeat with isolated profiles and reversed
format order before setting a memory budget.

## Current paths

- [Download SVG](../app/javascript/files.ts) calls `exportFile()`, serializes
  the document, then [parses it again](../app/javascript/files/formats.ts)
  to choose the current page. `svgMarkup` expands instances, groups children,
  clips frames, writes masks and vector effects, outlines text and embeds
  original images. Surface envelopes become raster images. Repeated image
  elements can repeat the same data URI. Shapes contribute anchors **and
  handles** via `shapeKnots`. One global padding value starts at one unit.
  This can include blank space beyond a Bézier extremum.
- [Copy selection as PNG](../app/javascript/editor.ts) filters visible
  subtrees, expands instances and paints selected roots with
  [artworkPainter](../app/javascript/artwork_painter.ts).
  [selectionPNG](../app/javascript/copy_image.ts) estimates bounds including
  stroke and effect margins, limits scale to 1, 8,192 per side and
  16,777,216 pixels before rounding, then uses a CanvasKit software surface.
  It scans alpha in 128-row strips, snapshots the crop and encodes PNG
  synchronously. An empty crop yields no image. A selected frame loses its
  transparent padding. Large hidden areas behind clips can influence the
  initial estimate and scale.
- Ordinary copy has separate contracts. Frame/group copy uses SVG plus
  native clipboard data. Path copy preserves partial contours, individual
  anchors and paint metadata. Keep copy/paste and cut semantics intact.
- Neither still-image path takes a playhead argument. The live editor
  separately evaluates nested clocks, projected instances, animated
  geometry, layout and pose. A static export cannot promise the displayed
  animation frame. A viewport screenshot would also include camera scale,
  canvas clipping and potentially editor overlays.

## Palka 1.5.0

Checked the installed public declarations and the adjacent source at
`v1.5.0`. No new dependency or library change is required for the first step.

| Public module | Use in Magenta |
| --- | --- |
| `@agasyanc/palka/bezier` | `cubicExtrema(segment, 0)` and `cubicPoint` give exact centerline bounds including near-endpoint extrema. Test against CanvasKit tight bounds. |
| `geometry`, `dom` | Use `Matrix` and `Rectangle` for coordinate spaces. `surfaceMetrics` rounds to the nearest pixel. Pass explicit export scale, independent of display DPR. Round visible artwork outwards before allocation. |
| `targets`, `rendering` | `TargetResolver` distinguishes direct targets from dependencies. Preserve Magenta paint order separately. `RenderView` separates logical coordinates from backing pixels. Keep the existing CanvasKit painter for masks and effects. |
| `appearance`, `animation` | Reuse the editor's Fill, Stroke and track sampling. Magenta owns overrides, frame clock remapping and layout. |
| `dom-clipboard`, `ui` | `DomClipboard.write` accepts promised representations through ClipboardData. Keep native copy types. Use Palka controls for scale, format, background and progress. |

The inspected API has no turnkey SVG document writer, PNG file encoder or
batch ZIP exporter. RenderCache is for garbage-collected values. Explicitly
dispose CanvasKit surfaces, images, paths and paints even on cancellation.

## Proposed contract

Keep artwork output independent of editable document persistence. Leave
`Formats.read`, server snapshots, package v1 and the document schema alone.
The following types describe a proposed internal boundary.

```ts
type Target =
  | { kind: "page", pageId: string }
  | { kind: "selection", pageId: string, ids: readonly string[] }
  | { kind: "frame", pageId: string, id: string }

type Request = {
  target: Target
  time: number | "base"
  output: { format: "svg" } | { format: "png", scale: number, background?: string }
}
```

1. **Capture once.** At command time freeze the page revision, target IDs,
   playhead in seconds, definitions, style values, fonts and asset references.
   Reject an unfinished gesture. Use immutable copies of mutable records and
   retain binary originals until completion. Remote changes go to the live
   document only. Capture once for all frames and scales in a batch.
2. **Resolve once.** Extract the live renderer's pose and nested time logic
   into a pure evaluator. Resolve instance overrides and layout in the same
   order as the canvas. Build an ordered tree with local transforms, effective
   visibility, opacity, clips and masks. Keep ancestors needed for transforms
   or masks without exporting siblings. Deduplicate selected descendants.
3. **Plan bounds.** Frame mode uses the exact local frame rectangle and
   inverse frame transform, including transparent padding and a hard output
   clip even with Clip content off. Selection/page mode uses the visible
   union after clips. Intersect conservative effect bounds with clips before
   allocation. Resolve complex alpha masks with a bounded tiled coverage pass
   when a tight crop is required. Empty artwork reports an empty target.
   A blank transparent frame is still a valid export. Preview, SVG viewBox
   and raster output share one logical rectangle. Only legacy clipboard PNG
   keeps automatic downscaling and alpha trim.
4. **Preflight and render.** Check finite dimensions, rounded pixel counts,
   surface limits and bytes for working buffers before allocation. Report
   the actual requested size and suggest a smaller scale on failure. Start
   with the CPU painter and current SVG writer behind the same plan. Avoid
   serializing the whole document for SVG. Benchmark defining each original
   once and referencing it with SVG use elements. Keep native vectors and
   constrain raster fallbacks to unsupported subtrees.
5. **Encode and deliver.** Benchmark encoding separately from drawing.
   The package preview encoder accepts straight RGBA at a fixed 480 × 300.
   Generalize dimensions and stream rows before reusing it for large PNGs.
   Avoid transferring the editor's only asset buffer. Send output to a
   download, clipboard or sequential ZIP sink. Check AbortSignal between
   jobs and chunks, discard partial output and release resources in finally.
   Never change the save destination, dirty flag, drafts or history.

### First implementation milestone

Build a pure bounds planner and tests for the three synthetic probes.
Require a 200 × 100 frame at 1× and 400 × 200 at 2×, a 200 × 150 lens
before stroke padding and explicit handling of the 10,000 × 100 request.
Compare SVG and PNG on the same logical rectangle. Then add nested animated
instances, partial masks, shadow spill, hidden children and transparent
frames. Verify exports at different zoom and DPR, under concurrent edits,
and after cancellation. Repeat the large-scene measurements before replacing
any existing clipboard path.

## ExportPlan implementation

[The planner](../app/javascript/export_plan.ts) resolves a page, a set of
layer IDs or one frame. It keeps paint order, relevant ancestor clips and
sibling masks. It samples nested clocks and component motion at the last
displayed timeline time. Offscreen drawFrame calls do not move that
playhead. The menu passes the active document directly to the SVG writer.
Native document saving, vector copy and server serialization are unchanged.

The plan borrows scene references for a single synchronous call. An async
batch must freeze mutable state before yielding. The frame target uses its
local dimensions and hard clipping. SVG and explicit PNG share logical
bounds. The internal PNG API checks the requested scale against 8,192
pixels per side and 16,777,216 pixels overall after rounding up. The
existing PNG clipboard command keeps its automatic scale and alpha trim.
The [export panel](editor.md#export-artwork) holds a separate document snapshot
and shares immutable asset payloads. It generates the chosen format for preview.
JPEG and WebP use browser encoders and reuse the last raster for quality
edits. The panel checks the MIME type and discards stale results.
SVG uses the planned geometry and optional background directly. The displayed blob is also the download.
Rendering and encoding still run on the main thread.

The first implementation measured every path through CanvasKit. Median
SVG time on 6,000 rectangles rose from 91 to 141.9 ms. The revised path
uses Palka cubic extrema on projected rounded contours for fills. Strokes
and effects retain conservative margins. Arbitrary alpha masks and rotated
clips can leave extra space because their bounds use rectangle intersections.
A separate coverage pass and visual comparisons against the live canvas
remain open.

### Repeat measurements

[Final run](performance-alpha9-plan.json) with the same six scenes and
three calls per format. Times are medians in milliseconds. PNG measures
the clipboard command, including alpha trimming.

| Scene | SVG before | SVG after | PNG before | PNG after |
| --- | ---: | ---: | ---: | ---: |
| Magenta • Bloom | 15.7 | 15.4 | 44 | 40.6 |
| transparent | 1 | 0.9 | 1.4 | 1.4 |
| lens | 0.9 | 0.8 | 3.8 | 3.9 |
| wide | 1.2 | 0.8 | 44.6 | 42.1 |
| plain6000 | 91 | 38.3 | 196.2 | 107.1 |
| unique6000 | 1697.1 | 1440.3 | 3246.6 | 3248.7 |

The four footprint probes retained their nontransparent widths, heights
and summed alpha rounded to whole pixels. SVG now reports 1160 × 334,
200 × 100, 200 × 150 and 10000 × 100 respectively. Clipboard PNG still
trims the transparent frame to 40 × 20 and limits the wide rectangle to
8192 × 83. A separate CanvasKit test verifies an explicit 400 × 200 PNG
export of a rotated 200 × 100 transparent frame at 2×.

Sampled renderer peaks on the unique scene were 729 MiB for SVG and
488.8 MiB for PNG. The simple rectangle workload improved in both
formats. Complex PNG time is essentially unchanged. Profile that path
before selecting an encoder or setting a memory budget.

## Frame export fidelity

Run `bin/check-export` to recreate `tmp/export-pixels.json` and the 1×
comparison sheet in `tmp/export-sheet.png`. The [browser fixture](../test/browser/export_pixels.js)
draws a 320 × 192 frame directly through the editor on a transparent
CanvasKit software surface at each output density. It then uses the panel's
export session at the same playhead time and decodes each Blob in Chrome.
This exercises the export pipeline separately from menu and ZIP tests.
It does not compare GPU viewport screenshots or third-party SVG viewers.

Seven references cover a cubic with gradient, stroke and shadow, separate
and stacked outer shadows, inner shadows and blur, soft masks in both
directions, a rotated image, an image fill inside nested component instances,
bold text and three samples of a moving frame. At 0, 1 and 2 seconds the
inner clock runs backwards. Independent checks on the visible center and
integrated alpha verify clipping, motion and opacity before comparison.

Worst mean absolute RGB error across the seven frames, in levels out of
255. RGB is premultiplied by alpha to ignore invisible colors. JPEG uses a
white matte. The final two columns give the worst mean absolute alpha
error and the largest percentage of pixels with any channel off by more
than 32 across all scales.

| Format | 0.5× | 1× | 2× | 3× | Alpha | Pixels over 32 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| PNG | 0.017 | 0.017 | 0.017 | 0.017 | 0 | 0% |
| JPEG 90% | 2.218 | 1.144 | 0.658 | 0.557 | 0 | 1.55% |
| WebP 85% | 1.528 | 0.975 | 0.673 | 0.562 | 0 | 1.17% |
| SVG | 0.830 | 0.558 | 0.441 | 0.397 | 2.492 | 2.73% |

PNG and WebP preserved every alpha sample. SVG text uses glyph outlines.
In the text region at 0.5×, summed alpha was 10.3% higher than the direct
paragraph render, with a 0.42 output pixel centroid difference. At 1×, 2×
and 3× summed alpha differed by at most 2%. Treat small outlined text as a
known visual difference. The [regression checks](../test/browser/export_pixels.mjs)
bound both local coverage and displacement in addition to full-frame error.

## Concurrent edits and recovery

The [team scenario](../test/browser/export_team.mjs) opens the same Rails
file in two Chrome profiles. It delays delivery of an encoded JPEG until
the second designer adds a distant rectangle and the first receives the
remote revision. A fresh 2× render in the open dialog still has the old
page bounds. Reopening the dialog includes both objects. The server sees
four revisions for two insertions, Undo and Redo. Downloading PNG, JPEG
and SVG introduces no extra write. Undo removes only the author's shape
and Redo still works after another export.

The [recovery scenario](../test/browser/recovery.mjs) exports WebP offline
with a three-object server save queued and a four-object IndexedDB draft.
Draft stamps, content, queued requests and payloads match before and after
download. After a renderer crash the queued version reaches the original
server file. Restoring the newer draft recovers all four objects locally.

## Quick commands on large scenes

A repeat of `bin/check-performance --exports` on Chrome 159 produced the
following medians in milliseconds. These commands bypass the panel and
do not wait for browser image decoding. The alpha.8 column uses the
recorded baseline above. Three trials are insufficient to establish a
small regression or improvement on the mixed scene.

| Scene | SVG alpha.8 | SVG current | Clipboard PNG alpha.8 | Clipboard PNG current |
| --- | ---: | ---: | ---: | ---: |
| 6,000 rectangles | 91.0 | 34.6 | 196.2 | 100.6 |
| 6,000 unique objects | 1697.1 | 1698.3 | 3246.6 | 3459.7 |

## Export panel on large documents before worker integration

[Raw panel measurements](performance-alpha9-panel.json) ·
[Benchmark](../test/browser/exports.mjs)

Run `bin/check-performance --export-panel`. Each pass opens the panel on
the current page, waits for PNG, then switches to JPEG, SVG and WebP at
1× with default quality. Times include browser decoding up to the enabled
download button. PNG includes snapshot and planning. Other formats reuse
the plan. SVG between JPEG and WebP forces a fresh raster. File transfer
to disk is excluded.

Medians of three runs in milliseconds on Chrome 159, macOS x64,
Intel i5-8259U, Iris Plus 655 and 8 GiB RAM. The largest timer interval
is the worst gap between 16 ms polls across the three passes. Peak RSS
is the largest observed sum across renderer processes sampled every
100 ms. It excludes the separate GPU process.

| Objects | PNG | JPEG | SVG | WebP | Largest timer interval | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 6,000 rectangles | 316 | 172 | 166 | 240 | 274 ms | 364.7 MiB |
| 6,000 unique objects | 5296 | 3144 | 1204 | 5037 | 6127 ms | 772.6 MiB |

In this baseline, the mixed scene blocked input for seconds. A stop
request during synchronous rendering had to wait for the event loop.

### Closed dialogs

A dedicated six-cycle PNG check on 6,000 rectangles found six detached
dialogs still reachable after forced GC. The heap snapshot traced a path
from the document's media query matcher through the preview image to its
parent dialog. JS heap reached 30.6 MiB. Removing the preview from its
parent and destroying dialog listeners on close reduced that to 14.0 MiB
and released all six dialogs.

The four-format benchmark now checks weak references after forced GC
on every close. All six closed dialogs were collected. On the mixed scene,
post-close JS heap was 30.8, 31.0 and 31.1 MiB. Renderer RSS was 594.5,
566.8 and 562.0 MiB, above the 468.1 MiB pre-panel sample. These short
runs establish dialog release and leave long-session memory behavior open.

## Worker export

The [panel session](../app/javascript/files/export_session.ts) pins the
active page, visible playhead, serialized document and immutable assets.
When safe, it reuses the editor's last committed checkpoint. It sends a
single snapshot to a [dedicated worker](../app/javascript/export_worker.ts)
per dialog. Binary assets stay binary and the editor keeps ownership of
its original buffers. The worker script, fonts and WASM are available at
tab-local Blob URLs, so cancelling and restarting also works offline.

The worker holds one prepared target and one CanvasKit surface keyed by
scale and painted background. PNG uses the original CanvasKit encoder.
JPEG and WebP read the surface in strips into a temporary OffscreenCanvas.
The default white JPEG matte affects only this temporary copy. Changing
quality or switching between the four default formats keeps the same
surface. A new scale reuses the plan and draws again. A new target clears
the previous surface and plan. ZIP processing reuses the worker across
frames and still streams archive entries sequentially.

Progress counts painted objects, so the fraction is not a time estimate.
Loading, planning and encoding have separate indeterminate stages. Stop,
close and superseding an in-flight job terminate the worker. A retry
recreates it from the pinned input. The browser decodes the exported file
by default, with a [scene preview for heavy SVGs](#optimized-first-preview).
Clipboard PNG and the standalone
SVG menu action continue to use their existing paths.

### Worker measurements

[Worker runs with stage timings](performance-alpha9-worker.json) ·
[Original panel runs](performance-alpha9-panel.json)

Repeat `bin/check-performance --export-panel` with the same Chrome 159
configuration and the same three-pass order of PNG, JPEG, SVG and WebP.
The benchmark verifies one raster draw per pass. The first PNG pays for
worker startup, CanvasKit, fonts and planning. The remaining formats use
a warm plan. Times in milliseconds include browser preview decoding.

| Objects | Format | Median before | Median with worker | Largest timer interval before | Largest timer interval with worker |
| --- | --- | ---: | ---: | ---: | ---: |
| 6,000 rectangles | PNG | 316 | 529 | 274 | 20 |
| | JPEG | 172 | 119 | 76 | 18 |
| | SVG | 166 | 148 | 89 | 61 |
| | WebP | 240 | 184 | 70 | 19 |
| 6,000 unique objects | PNG | 5296 | 5766 | 6127 | 19 |
| | JPEG | 3144 | 108 | 3401 | 19 |
| | SVG | 1204 | 1087 | 727 | 798 |
| | WebP | 5037 | 4491 | 5351 | 19 |

For the mixed scene, the raster timer stayed within 19 ms at a requested
16 ms interval. Cold PNG took 470 ms longer. The largest remaining timer
gap occurred while Chrome decoded the 15.1 MiB SVG. WebP took 342 ms in
one additional switch straight from PNG following a cancelled draw and
retry. The measured median of 4491 ms follows SVG. The stage trace places
most of that wait before WebP preview decoding. The order effect needs
further profiling.

On a separate mixed-scene pass, the test stopped rendering after 32 of
6,000 objects. The cancelled state was visible by the second animation
frame (12 ms). The browser reported worker closure after 2024 ms including
test automation overhead. The old result could not enable the download.
The retry rendered PNG and then WebP. Browser tests also stopped a held
JPEG encoder, retried offline, interrupted a ZIP and verified the retry.

Peak sampled renderer RSS increased from 364.7 to 455.3 MiB on rectangles
and from 772.6 to 985.9 MiB on the mixed scene. Mixed post-close renderer
RSS was 691.7, 737.8 and 704.1 MiB. Main-context JS heap after GC was
24.9, 24.9 and 25.0 MiB. No closed panel survived forced GC. These heap
figures exclude worker memory. Browser RSS includes the worker and the
editor, and excludes the separate GPU process.

## Optimized first preview

[Optimized runs](performance-alpha9-optimized.json) ·
[Worker baseline](performance-alpha9-worker.json)

The worker overlaps CanvasKit startup with snapshot parsing and skips
font loading for text-free documents. Export-only text outlines omit
editing metadata. Raster export uses the editor's simple rectangle path,
builds other paths from numeric commands and drops temporary paths every
128 objects. The worker limits CanvasKit's decode cache to 8 MiB. Export
image caches use an 8 MiB LRU budget each, charging at least 64 KiB per
handle and allowing a single oversized image. These limits do not cover
the scene, surfaces, encoded files or the entire WASM heap.

The panel keeps one PNG up to 4 MiB for the current target. SVG files over
2 MiB or 16,777,216 pixels use **Scene preview**. It reuses that PNG when
scale and background match, or renders a thumbnail up to 1,024 px on the
long edge. **View SVG** requests browser decoding of the original, which
can still stall the UI. Thumbnail generation failure falls back to direct
SVG decoding. Downloading always uses the original file. The untimed
download check found 1,200 images and 3,600 filters in 15,869,422 bytes.

Repeat `bin/check-performance --export-panel` with the same Chrome 159
setup. Times are medians in ms across three dialog openings, in column
order. The first PNG includes worker preparation. The mixed SVG timing
now measures time to the scene preview, excluding optional exact decoding.

| Scene | Run | PNG | JPEG | SVG | WebP | Peak renderer RSS (MiB) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 6,000 rectangles | Worker baseline | 529 | 119 | 148 | 184 | 455.3 |
| | Optimized | 295 | 123 | 166 | 190 | 368.9 |
| 6,000 unique objects | Worker baseline | 5766 | 108 | 1087 | 4491 | 985.9 |
| | Optimized | 4377 | 118 | 424 | 338 | 774.5 |

On the mixed scene the longest observed SVG timer interval dropped from
798 to 19 ms at a requested 16 ms interval. WebP immediately after a PNG
retry took 343 ms. On rectangles, JPEG and SVG recorded intervals up to
97 and 98 ms respectively. Three passes cannot establish whether the small
increases in warm format medians are persistent.

RSS samples every 100 ms include both editor and worker renderer memory
and exclude the GPU process. Mixed post-close RSS was 633.7, 618.6 and
576.9 MiB. Main-context heap after GC was 24.9, 24.9 and 25.0 MiB.
No closed dialog survived forced GC. Cancellation appeared in 25 ms and
the browser reported worker closure after 2,011 ms including automation.

## Batch regression

The offline ZIP scenario in [the Chrome suite](../test/browser/export.mjs)
exports 100 frames at 1× and 2×. It checks all 200 entry names, PNG
signatures and dimensions, including duplicate names and path separators.
It also rejects an oversized 3× request, cancels after progress starts
and retries without an intermediate download. After a successful ZIP,
the test waits for the export worker to close.

A separate JPEG run forces the second encoder call to reject after one
entry has been written. The browser must show an error without downloading
the partial archive. Retrying with a smaller selection must produce only
the requested entry. SVG and WebP archives also reopen successfully.

In a separate local Chrome run without other suites, the 200-PNG retry
took 775 ms from start through the download event. The largest interval
on a 16 ms timer was 19 ms. The page reported 20 MiB of JS heap at both
start and peak, rounded to whole MiB. A separate probe sampled the sum
of Chrome renderer RSS every 100 ms using the panel benchmark method.
It started at 321.8 MiB, peaked at 361.2 MiB and ended at 321.2 MiB.
These samples include worker memory, exclude the GPU process and may
miss short peaks. The fixture uses solid frames with a height of 64 px.
Larger images and effects have different memory costs.
