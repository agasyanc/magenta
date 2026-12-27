# Alpha.8 · Package previews from viewport tiles

[Previous run](alpha-8-previews.md) · [Raw samples](performance-alpha8-tiles.json) · [Package v1](package-v1.md)

## Rendering

The [editor](../app/javascript/editor.ts) supplies the transparent
[navigation cache](../app/javascript/navigation_preview.ts) only for
the active preview page with at least 200 objects and visible vector
or text content. An initial trial on the 1,200-image Distinct scene
took 87.7 ms with GPU readback against 59.2 ms in the previous direct
renderer. Image-only pages therefore keep direct painting and local
pixel updates. Dense selection ink is excluded. The [thumbnail renderer](../app/javascript/thumbnail.ts)
still computes the fit from static artwork bounds. The cold pass yields during bounds calculation and
again before requesting a GPU readback so cancellation can be processed.
The visible screen,
background, controls and selection overlays are never copied.

The entire 480 × 300 footprint, including padding, must be available
from a completed level at 1–4 source pixels per output pixel. The
initial snapshot covers clean cells. Each damaged cell must have a
live replacement. Missing coverage, incompatible density, navigation,
refinement, context disposal and unsupported layer dependencies all
keep the direct artwork path available.

A transient surface joins the snapshot and replacement tiles on their
native pixel grid. The renderer downsamples that composite using mipmaps,
then reads back only 480 × 300 RGBA pixels once. Separate scaling per
tile produced small rounding differences across the replaced region.
The temporary surfaces and images are released synchronously. A tile
hit retains the encoded PNG and layout index. The editor updates its
own damaged tiles on edits. A subsequent save can reuse that composite.
If coverage is lost, the first direct pass rebuilds all pixels before
local updates resume. This prevents mixing samples from two renderers.

## Method

Run `bin/check-performance --packages` followed by
`node script/package_report.mjs tmp/performance-packages.json docs/performance-alpha8-previews.json`.
The [benchmark](../test/browser/package_benchmark.mjs) records the tile
path only after a successful pixel transfer. It counts objects repainted
by the package writer separately from the editor's viewport work.
Each scene runs in three fresh contexts per format with a 1280 × 800
viewport at DPR 1. Tables show package medians in ms and MiB, previous
then current. Renderer RSS excludes the GPU process and GPU memory.

The cold check reinstalls the moved document in a new session. It
compares all decompressed entries exactly and checks every pixel of
GPU previews with a limit of 16 changed pixels and a maximum difference
of 2/255 per premultiplied channel. For direct renders the entire archive
must match. Repeated saves of one revision must also be byte-identical.
The old CPU and new GPU thumbnails use different antialiasing and
filter sampling. The comparison across runs checks scene and original
asset identity for those cases.

## Results

Mixed was the only eligible workload in this suite. All three first
saves and all three moved saves used the viewport cache. The writer
repainted zero of the 6,000 objects. The first preview was 10.6× faster
and the entire first save 4.4× faster. Open time went from 3,547.9 to
3,388.2 ms. The longest main-thread timer gap during first save fell
from 137.1 to 88.3 ms. This can still interrupt interaction. Worker
time alone was 275.7 ms on the first save.

The Mixed PNG grew from 364,318 to 377,445 bytes. The entire package
grew 0.47%. Each moved GPU preview differed from its fresh render by
one level in one pixel. This comparison checks replacement tiles against
the GPU snapshot at the same camera settings. It does not imply pixel
identity across zoom levels or with the old CPU renderer.

The Mixed burst of 20 unchanged downloads peaked at 717.8 MiB renderer
RSS and settled at 598.6 MiB after object URL cleanup. Previously these
were 726.6 and 586.7 MiB. One burst cannot establish a lasting memory
improvement. Timing differences on the direct path should be interpreted
with care given three samples and varying machine load.
| Scene | Painted | Preview after move | Save after move | Page gap | Move dispatch |
| --- | ---: | ---: | ---: | ---: | ---: |
| mixed | 0 / 6000 | 46.1 / 43.9 | 323.8 / 308.6 | 49.0 / 46.8 | 0.8 / 0.8 |
| distinct | 4 / 1200 | 18.2 / 18.2 | 92.2 / 103.1 | 20.8 / 20.7 | 0.2 / 0.2 |
| duplicate | 2 / 2 | 26.4 / 24.8 | 115.0 / 105.9 | 28.5 / 27.4 | 0.1 / 0.2 |
| references | 1 / 128 | 19.6 / 19.5 | 103.4 / 99.3 | 22.6 / 21.9 | 0.1 / 0.2 |
| photo | 1 / 1 | 24.6 / 23.7 | 106.7 / 100.0 | 27.1 / 26.3 | 0.2 / 0.1 |
| bloom | 17 / 17 | 15.8 / 15.8 | 24.8 / 24.5 | 18.9 / 18.6 | 0.1 / 0.1 |

| Scene | First preview | First save | Unchanged save | Peak renderer RSS | Peak heap |
| --- | ---: | ---: | ---: | ---: | ---: |
| mixed | 1857.5 / 175.7 | 2195.2 / 497.6 | 283.7 / 271.0 | 689.0 / 683.7 | 39.4 / 39.4 |
| distinct | 59.2 / 63.1 | 173.7 / 197.5 | 69.5 / 75.3 | 466.2 / 468.2 | 9.2 / 9.5 |
| duplicate | 40.7 / 39.9 | 174.8 / 170.7 | 81.2 / 72.6 | 409.1 / 406.7 | 5.6 / 5.7 |
| references | 44.6 / 42.5 | 182.0 / 170.8 | 77.1 / 73.9 | 407.4 / 409.5 | 6.3 / 6.3 |
| photo | 40.4 / 39.7 | 167.6 / 166.0 | 82.4 / 73.4 | 408.2 / 406.9 | 5.6 / 5.6 |
| bloom | 37.1 / 36.0 | 67.1 / 64.6 | 12.2 / 10.8 | 305.6 / 307.5 | 6.3 / 6.3 |
