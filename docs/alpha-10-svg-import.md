# Alpha.10 · Editable SVG import

[Roadmap](../ROADMAP.md) · [Raw measurements](performance-alpha10-svg-import.json) · [Visual comparison](alpha-10-svg-import.png) · [TypeScript contract](../app/javascript/files/import_plan.ts)

## Implemented in alpha.10

[SVG preparation](../app/javascript/files/svg_import.ts) now produces a
detached ImportPlan for Open, Place, clipboard and canvas drop. Open
installs a fresh local document directly. The compatibility reader still
returns native JSON to Formats callers. Placement and native paste share
[asset remapping and translation](../app/javascript/frames.ts). The
editor consumes each plan once and keeps the existing page and destination
on insertion. An intervening edit, page switch, session change or change
of isolation cancels a stale placement. Partial results for recognized
omissions such as external images require confirmation in a Palka dialog.

The adapter accepts up to 48,000,000 input bytes per file and 2,000,000
bytes of clipboard text, with the file limit for embedded raster originals.
Limits include 96 levels, 100,000 XML elements, 500,000 path commands,
36,000,000 original image bytes and 128 Mi pixels across texture originals.
XML parsing stays synchronous. The editor sends geometry batches to the
[SVG worker](#geometry-worker). Escape cancels pending work. Imported vectors get
fresh IDs and preserve relative handles. Repeated texture payloads share
one asset. No external resources are loaded.

### Geometry and hierarchy

[Tree traversal](../app/javascript/files/svg_tree.ts) composes SVG transform
attributes, viewport offsets, viewBox origin, alignment and meet, slice or
nonuniform scaling. The outer viewBox supplies intrinsic dimensions when
the source omits both sizes. A single dimension uses the viewBox aspect
ratio. Without an explicit viewport, placement uses the anchor bounds.
Open keeps viewport padding with a transparent frame. Placement preserves
the frame for slice or anchors outside a clipping viewport.

Groups keep their names and sibling order. Paths store world coordinates
and relative handles. Nested SVGs and symbol instances use transformed
frames. Local href and xlink:href resolve against a detached ID index,
including forward references. Each use creates a separate group with fresh
IDs. Missing and external targets raise review warnings. Duplicate IDs,
active reference cycles and excess expansion fail before applying the plan.
Rounded rects use editable cubic corners. CSS transforms remain unsupported.

### SVG Appearance

[Paint resolution](../app/javascript/files/svg_paints.ts) combines presentation
attributes, simple embedded selectors, inline declarations and inherited
values. Local use copies inherit from their placement. Named colors and
CSS color functions use a detached canvas when Palka Color cannot parse
the source. No source styles are applied to the live editor.

Fills and EditorStroke layers retain paint alpha and separate layer opacity.
Groups and shapes with overlapping paints use an optional compositeOpacity
field and one offscreen layer for the result. Single-paint opacity is folded
into that layer. The native reader validates compositeOpacity in [0, 1].
The renderer also applies it during timeline playback and export.

Gradient references inherit omitted coordinates and stops through local
href chains. The adapter limits expansion and rejects active cycles.
Object bounding boxes use cubic extrema in source space. A transformed
linear gradient uses the inverse transpose of the linear map to preserve
the direction of equal-color lines. Radial gradients store an editable
radius, optional focal point and a residual matrix for elliptical geometry.
These optional fields extend the existing paint record. Older readers
may omit the focal offset, elliptical transform or composite opacity.

The style subset excludes CSS variables, pseudo-classes, external stylesheets
and at-rules. Nonuniform strokes use the geometric mean scale unless
non-scaling-stroke applies. Gradients with repeat or reflect use pad.
An inner start radius is approximated by zero. The dialog reports these
stroke and gradient approximations.

### SVG content and clipping

[Content conversion](../app/javascript/files/svg_content.ts) shares binary
originals between Magenta paints and SVG image elements. The importer
checks aggregate bytes, header dimensions and decoded pixels, then verifies
each unique original with CanvasKit. It accepts Base64 PNG, JPEG, WebP and
GIF data URLs through href or xlink:href. Remote sources are skipped with
a warning. Meet and none map to image bounds. Slice uses an editable image
inside a transparent clipping frame.

Palka provides ImagePaint for paint layers and TextInput for text input.
Standalone images and text use Magenta image and text objects. CanvasKit
measures the baseline and line width with the editor's font provider.
Style runs retain UTF-16 boundaries. Inline tspan children share the
paragraph. Explicit x, y, dx or dy start another block within the same group. Font substitution
uses Inter or Noto Serif. The importer reports missing named families,
text paint approximations and per-character coordinates. Curved text and
external fonts remain unsupported. Outlined text stays vector geometry.

Local clipPath references create native mask groups. The mask is a direct
child with a fresh ID. A single vector is editable directly. Several
silhouettes form a group. The adapter resolves transforms, clip-rule,
nested clips and local use references, checks active cycles and measures
objectBoundingBox in target coordinates before the target transform.
General SVG mask filters and external references remain unsupported.

Run `bin/check-svg-import` for editor interactions. The performance probe
now measures `prepareMs` including ID allocation. Compare that with both
parse and vector stages in the historical measurements below.

### Content measurements

The [26-fixture comparison](alpha-10-svg-content.png) and
[raw report](performance-alpha10-svg-content.json) include 22 cases
with no pixels above the comparison threshold. These include embedded
images, slice cropping with clipping, objectBoundingBox, multiple use
silhouettes, nested clips and the mixed Magenta export with outlined text.
The circular clip differed on 1.13% of pixels and rounded rectangles on
0.83%. Text with the browser default serif face differed on 6.87% and the
mixed text sample on 2.17%. The editor uses bundled Noto Serif for serif.

On the same solid-fill grid, median first submission at 10,000 paths was
829 ms for Open and 881 ms for paste. JS heap after five insert and Undo
cycles measured 15.7 MiB. These timings do not characterize text shaping
or decoding many large images.

### Appearance measurements

[Raw report](performance-alpha10-svg-paints.json) and
[comparison sheet](alpha-10-svg-paints.png) cover 22 inputs. Inheritance,
dashes, class and inline styles, opacity over overlapping shapes, linear
ramps, skewed gradients, user-space gradients and offset elliptical gradients
matched the browser within the pixel threshold. Seven of those fixtures
also matched after SVG export. This measurement predates the content and
clipping changes.

Median first submissions for 10,000 paths were 808 ms for Open and 874 ms
for paste. After five paste and Undo cycles the JS heap measured 15.7 MiB.
These grids share a solid fill and do not measure thousands of unique gradients.

### Hierarchy measurements

[Hierarchy run](performance-alpha10-svg-tree.json) uses the same grids.
Open now adds a frame and a group. Paste adds one group. Both retain all
10,000 editable vectors. Median first submission at that size was 741 ms
for Open and 903 ms for Paste over three runs. The largest observed paste
timer gap was 280 ms. After five paste and Undo cycles the JS heap measured
15.6 MiB, up from 10.9 MiB with the flat adapter. The new run retained
15.1 MiB after the first Undo. Redo remains available at every checkpoint.

The visual probe now asserts zero changed pixels above the comparison
threshold for the path, compound, nested, scaled viewport, padding, local
use, hidden and Magenta solid paint fixtures. Other rows remain diagnostic.

### Adapter measurements

[Second run](performance-alpha10-svg-adapter.json) on the same machine
and browser. Each time is the median of three first submissions in ms.

| Paths | Entry | Alpha.9 | Adapter | Largest timer gap with adapter |
| ---: | --- | ---: | ---: | ---: |
| 1,000 | Open | 197 | 125 | 96 |
| 1,000 | Paste | 235 | 177 | 207 |
| 10,000 | Open | 1,253 | 705 | 262 |
| 10,000 | Paste | 1,372 | 853 | 378 |

The 10,000-path first submissions fit the one-second target. Paste at
1,000 paths remains above 150 ms. The timer spans preparation, commit
and rendering, so these gaps cannot isolate preparation alone. After five
large paste and Undo cycles the JS heap measured 10.9 MiB after GC.

## Baseline

The following audit describes `v0.1.0-alpha.9` at `6c3d97c` before the adapter.

The main gap is visible in the last row of the [contact sheet](alpha-10-svg-import.png).
Magenta can export a drawing that it can only partly recover. The blue
card survives, the letters come back as five paths and the embedded
yellow image disappears. Even a perfect rendering can conceal a lost
group. Compare both structure and pixels.

### Input routes

| Entry | Current behavior | Consequence |
| --- | --- | --- |
| [Open local file](../app/javascript/files.ts) | [Formats.read](../app/javascript/files/formats.ts) dispatches on extension. It reads the whole Blob as text, calls parsePaste at the origin, makes vectors and serializes a native document. [openFile](../app/javascript/editor.ts) parses it again, decodes assets and installs a new session. | No SVG-specific byte limit before reading. No geometry means an error. Partial results replace the canvas without a loss report. |
| [Paste](../app/javascript/editor.ts) | Native Magenta frame data takes priority. The SVG branch tries image/svg+xml then text/plain, including raw path data. It centers the vectors in the viewport, reparents, commits once and selects knots. | Text over 2,000,000 characters is ignored. The literal data-magenta-asset marker raises this to 48,000,000. Invalid or empty results can be silent. |
| [Drop](../app/javascript/files.ts) | Package drops open a document. The canvas handles [raster files](../app/javascript/images.ts). | The test drop of a valid SVG was prevented and added zero objects. A file-only clipboard SVG also added zero. Plain XML and a raw path each inserted one vector and undid in one step. |

The browser tests dispatch synthetic DataTransfer events to the editor.
They do not test how every external application populates the OS clipboard.
A separate paste of a padded SVG beyond the ordinary text limit was ignored.

### Geometry and paint

`parsePaste` reads detached XML and visits
paths, rectangles, ellipses, circles, lines, polylines and polygons.
CanvasKit normalizes path commands. Quadratics and conics become cubic
handles. Each element walks its ancestors and creates temporary SVG
elements to consolidate transforms. Nested transforms are baked into
points. Centering uses anchor extrema, which can miss curve overshoot.
No SVG viewport, original padding, group hierarchy or layer names survive.

The reader handles direct evenodd, fill presence, numeric stroke width
and [Magenta layer metadata](../app/javascript/appearance.ts). It can
recover paint assets marked in defs and suppress duplicate paint layers.
Standard colors, CSS inheritance, dashes, display, clip paths and use
instances need separate handling. A filled shape without an explicit
appearance currently uses the default fill even with a stroke width.
Hidden geometry can become visible. Embedded images are distinct from
images used as Magenta paints. [Exported text](../app/javascript/files/formats.ts)
already consists of outlines, so its original string cannot be recovered.

### Visual fixtures

The [fixture generator](../test/browser/svg_import_probe.js) compares
Chrome image decoding of trusted sources with the 1× CanvasKit PNG of
the reopened page on a 160 × 96 transparent canvas. Placement puts the
import origin at the center and uses the export bounds for the PNG offset.
Each percentage counts canvas pixels whose alpha or any premultiplied RGB
channel differs by more than 8/255. The final column isolates alpha.
Rejections have no pixel score. A zero score means within tolerance.
The first three controls intentionally use Magenta's default ink to isolate geometry.

| Fixture | Vectors | Changed | Alpha changed |
| --- | ---: | ---: | ---: |
| Path, evenodd compound, nested translate and scale (three cases) | 1 each | 0% | 0% |
| Scaled viewBox | 1 | 45% | 45% |
| Off-center rectangle | 1 | 10% | 10% |
| Rounded rectangle | 1 | 5.13% | 5.13% |
| Inherited fill and group opacity | 1 | 60% | 60% |
| Dashed stroke | 1 | 9.06% | 2.10% |
| Linear gradient | 1 | 60% | 0% |
| Circular clip | 1 | 39.87% | 39.87% |
| Local use, text alone, image alone (three cases) | Rejected | — | — |
| Hidden rectangle over visible geometry | 2 | 40% | 40% |
| Mixed vector, image and label | 1 | 8.03% | 0% |
| Magenta solid paint | 1 | 0% | 0% |
| Magenta vector, image and outlined label | 6 | 6.67% | 0% |

These 17 targeted probes expose specific gaps. They do not estimate
compatibility with arbitrary files. Only the two Magenta exports retained
an explicit paint stack. All accepted examples contained only vectors.

## Performance

Run `bin/check-performance --svg-import` on an idle machine. The
[driver](../test/browser/svg_import.mjs) uses a temporary Personal server,
Chrome 159.0.8154.113 on macOS x64, Intel i5-8259U, Iris Plus 655 via
ANGLE Metal, 8 GiB RAM and 1280 × 800 at DPR 1 for this baseline.
Each grid contains four-anchor rectangular paths under one group.
The 1,000 / 10,000 path files occupy 26,784 / 277,094 bytes.
Native JSON expands to 416,031 / 4,196,911 bytes.

Three trials per route and size start in fresh browser contexts.
Open uses the file picker. Paste dispatches image/svg+xml to the canvas.
Time starts at input change or just before paste dispatch. A MutationObserver
sees the zoom label update after CanvasKit flush. Open also requires the
file notification. This measures first submission, excluding file selection,
GPU completion and scanout. The longest interval comes from a 16 ms timer
through 32 ms after that submission. Downloads verify the object and node
counts outside timing. Each paste must undo to an empty canvas in one step.

| Paths | Entry | Median first frame (ms) | Longest interval (ms) | JS before / active / undone (MiB) | Renderer RSS before / active / undone (MiB) |
| ---: | --- | ---: | ---: | --- | --- |
| 1,000 | Open | 197 | 203 | 5.4 / 7.4 / — | 276.8 / 290.2 / — |
| 1,000 | Paste | 235 | 247 | 5.4 / 7.9 / 6.8 | 277.6 / 297.5 / 300.8 |
| 10,000 | Open | 1253 | 1338 | 5.4 / 19.4 / — | 278.6 / 337.2 / — |
| 10,000 | Paste | 1372 | 1393 | 5.4 / 24.8 / 10.4 | 273.3 / 342.8 / 331.2 |

Memory columns are checkpoint medians after forced GC. Renderer RSS sums
Chrome renderer processes and excludes the GPU process. It overlaps JS
heap and can miss transient peaks. Undo retains a redo entry. In a separate
tab, five 10,000-path paste/undo cycles retained 10.4, 10.6, 10.7, 10.8
and 10.9 MiB of JS. Post-undo RSS went from 339.1 to 352.3 MiB. A longer
run with history eviction is needed before attributing growth to a leak.

### Stage timings

A separate page calls the production functions three times per grid.
The first three columns split a manual conversion into stages. The last
two measure an independent complete file read and subsequent validation.
Do not add the independent measurements to the manual stages.

| Paths | parsePaste | map(vector) | serializeDocument | Formats.read | parseDocument |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 15.9 | 84.8 | 5.2 | 108.1 | 5.6 |
| 10,000 | 138.8 | 814.5 | 50.3 | 977.2 | 53.8 |

All times are medians in ms. [vector and identifyParts](../app/javascript/document.ts)
allocate one object ID, one contour ID and four anchor IDs per grid path.
That is 60,000 calls to newId for the larger grid. The measured map stage
also includes allocations, uniqueness checks and GC. Profile bulk ID
allocation before changing the general editor ID generator. Retain the
existing ID format and collision checks. Avoid serializing a detached
scene solely to deserialize it in the next step.

## Palka 1.5.0

Reviewed the installed `@agasyanc/palka` declarations and the adjacent
Palka source. There is no SVG document reader in this version.

| Module | Reuse | Magenta responsibility |
| --- | --- | --- |
| geometry, bezier, path | Matrix, Point, Rectangle, cubicExtrema, cubicPoint, PathSink, pathBounds | Compose parent × local transforms once per node. Matrix.rotation takes radians. Keep CanvasKit path normalization. Share tight bounds logic with [export](../app/javascript/export_plan.ts). |
| clipboard, dom-clipboard | DomClipboard.fromTransfer snapshots strings and File references, ClipboardCodec and Clipboard.read provide ordered MIME handling. | Capture during the paste event. Preserve native frame and instance semantics. Keep the File itself for limits before its lazy text read. |
| appearance, paint | Appearance, Fill, Stroke, GradientStop, LinearGradient, RadialGradient and paintTransform | Resolve SVG values before constructing layers. Preserve [EditorStroke](../app/javascript/strokes.ts) and fill rules. Group opacity requires compositing when children overlap. |
| color | Color.parse supports hex and rgb/rgba strings. | Resolve named colors, currentColor, inheritance, none and SVG defaults explicitly. Never silently substitute the editor ink. |
| scene, assets | traverse, SceneNode and Assets provide tree traversal, matrices and resource lifetimes. | Keep one authoritative flat Magenta scene with parentId and binaryAsset payloads. Validate references before traversal. |
| text-input, ui | TextInput, Dialog and Toast | Use Magenta text layout and available fonts. Use Palka for partial-import review and status. |

The [gradient codec](../app/javascript/gradients.ts) now saves radial
transforms and focal points as described under [SVG Appearance](#svg-appearance).

## Proposed adapter

Keep [storage](../app/javascript/files/storage.ts) responsible for obtaining
bytes. Native JSON and package files retain their existing document
loaders. The [type contract](../app/javascript/files/import_plan.ts)
separates preparation from the editor action. The following design includes future milestones. The initial adapter keeps the current document version.

1. **Capture.** Resolve one source. Preserve existing native clipboard
   precedence and text editing. Prefer explicit SVG over raster fallback,
   then recognize plain SVG or raw path text. For an SVG File, use the
   file route even when it came through DataTransfer. Only an unsupported
   source can fall through to another reader. Capture the document session,
   page, isolation and intended world point before yielding.
2. **Prepare.** Check input bytes before decoding. Validate a detached SVG
   root or a complete raw path. Index local IDs, reject ambiguous IDs,
   resolve inherited styles and expand internal references in paint order.
   Walk with an accumulated matrix. Apply the root viewport, viewBox and
   preserveAspectRatio once. Convert to detached objects with local IDs,
   binary assets, optional viewport, tight painted bounds and counted
   warnings. Preserve layer names. Keep defs out of the visible tree.
3. **Validate.** Check finite coordinates, reference integrity, asset bytes,
   unique parts and parent cycles before exposing a plan. Extract shared
   validation from parseDocument so a fast path cannot bypass invariants.
   Preflight [image dimensions](../app/javascript/files/package/images.ts)
   and decode originals in temporary storage before commit. Deduplicate
   identical images. Drop transient CanvasKit handles on every exit.
4. **Review.** Reject an empty scene with a reason. For partial results,
   count unsupported features, missing references, font substitutions
   and approximations in a Palka dialog. Offer Import supported layers
   or Cancel. Never render untrusted source markup for a preview.
5. **Apply once.** Recheck session, page, write access and parent. Abort
   stale requests. For Open, also reject intervening edits and use a new
   local session with a transparent frame preserving the SVG viewport.
   For Place, drop or paste, keep the current destination and translate
   roots together using the viewport center or the raw path's tight bounds.
   Reuse ID and asset remapping from [unpackFrames](../app/javascript/frames.ts)
   after extracting it from native parsing. Remap parent, mask and texture
   references. Reparent only the roots, select them and publish one history
   step through the existing editor commit. Keep a plain path's point editing
   behavior. A cancel or failure produces no history, draft, sync or selection
   change. Undo and Redo must preserve the remapped IDs.

### Limits and responsiveness

Use one byte policy across open, drop and paste, independent of marker
attributes. Reject DTDs and entity declarations before XML parsing.
Never mount input or execute scripts, event handlers, foreignObject,
external stylesheets, fonts or remote URLs. Only resolve local fragments
and allowlisted embedded raster formats. Bound nesting, expanded nodes,
commands, original bytes and aggregate decoded pixels. Count expansion
before cloning. Reject cycles on the active reference stack and allow
repeated independent references. Verify zero network requests in tests.

Start with a bounded detached parser and batched conversion. The existing
DOMParser, SVG transform proxies and Palka class instances cannot simply
be moved across the worker boundary. For a worker prototype, use a
worker-compatible XML reader and plain records with transferable byte
buffers. Build Palka objects in bounded batches on the main thread.
Use AbortSignal between batches and terminate a busy worker on cancellation.

### First implementation gate

- Preserve raw path paste, Magenta metadata and the four control renderings.
  Fix viewport scaling, off-center placement, hidden shapes and hierarchy.
  Keep a translated and scaled group editable after native save/reopen.
- Exercise file-only clipboard SVG and drop at a noncentral pointer.
  Verify cancellation, denied write access, one-step undo and remote edits.
- Proposed desktop targets on this machine are a median first submission
  within 150 ms for 1,000 paths and 1 s for 10,000. Aim for no timer gap
  above 50 ms during preparation. Measure the final commit separately.
  Recheck memory after repeated insertions and history eviction.

## Resilience and shared editing

Run `bin/check-svg-resilience` with the locked development dependencies.
The corpus consists of the repository cover and the four local SVGs in
`playwright-core/lib/vite/dashboard/assets`, sorted by filename. The test
checks unique IDs and parent and mask references after native serialization
and parsing. It compares Chrome's SVG rendering with a PNG from the reopened
document. A pixel counts once when alpha or a premultiplied channel differs
by more than 8 out of 255.

| Fixture | Bytes | Vectors | Objects | Output | Changed pixels | Filter warnings |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| Cover | 83,886 | 46 | 49 | 1160 × 334 | 0.01% | 0 |
| Dashboard 1 | 7,488 | 14 | 19 | 512 × 512 | 0.06% | 0 |
| Dashboard 2 | 9,280 | 19 | 26 | 512 × 512 | 1.87% | 1 |
| Dashboard 3 | 9,143 | 14 | 19 | 512 × 512 | 0.06% | 0 |
| Dashboard 4 | 5,254 | 9 | 12 | 512 × 512 | 14.39% | 4 |

Filter graphs remain unsupported. Review counts affected elements including
references to definitions and CSS declarations. Regression thresholds for
these fixtures are 0.5%, 3% and 18% for zero, one and four filter warnings.
Scale matters. A separate 512 px wide cover run differed by 5.03% with
fractional height rounded to 148 px.

The same browser session exercises malformed XML, invalid embedded images,
empty artwork, cycles, inert scripts, foreign content and remote URLs.
It intercepts external HTTP requests. Small test budgets exercise all six
limits without allocating production-sized images. Cancellation runs before
read, during conversion and during validation. Only trusted fixtures reach
the browser's reference renderer. `bin/check-svg-import` also verifies that
rejection and cancellation preserve a pending Redo.

Run `bin/check-svg-team` for two Chrome sessions sharing a Rails document.
A single placement adds a gradient, editable text, an image and a clipped
group. Two edits based on the same revision force a 409 and merge. The
test compares both downloads with server objects and assets through Undo
and Redo and checks that motion deltas omit image bytes. Clipboard review
rejects a stale plan after a remote edit. Place queues synchronization
until confirmation, then merges the concurrent change. After a downgrade
to viewer, another placement stays in a local draft.

## Repeated imports and memory

[Raw run](performance-alpha10-svg-repeated.json) from
`bin/check-performance --svg-import` on the same Chrome 159 machine.
The long runs reuse the 277,094-byte grid of 10,000 independent vector
paths. Each open uses a distinct filename. An exported native snapshot
checks the count and structure after each operation. Each paste is undone
and the resulting document is checked for zero objects.

| Route | Paths | Trials | Median first submission, ms | Range, ms | Largest timer gap, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fresh Open | 1,000 | 3 | 130 | 126–136 | 97 |
| Fresh Paste | 1,000 | 3 | 141 | 136–141 | 104 |
| Fresh Open | 10,000 | 3 | 818 | 798–1,265 | 242 |
| Fresh Paste | 10,000 | 3 | 877 | 862–959 | 234 |
| Same tab Open | 10,000 | 20 | 781.5 | 724–893 | 325 |
| Same tab Paste | 10,000 | 10 | 749.5 | 708–869 | 245 |

Keep the median targets of 150 ms and 1,000 ms respectively. The 50 ms
responsiveness target still needs work. Timer gaps include conversion,
commit and first rendering. Separate those phases before assigning a cause.

| Checkpoint | JS heap, MiB | Backing storage, MiB | Renderer RSS, MiB |
| --- | ---: | ---: | ---: |
| Before Open | 5.4 | 9.7 | 278.6 |
| First Open | 21.6 | 9.8 | 319.8 |
| Tenth Open | 87.8 | 14.0 | 305.9 |
| Twentieth Open | 87.9 | 14.0 | 322.1 |
| Switch to a single rectangle | 72.6 | 14.0 | 310.7 |
| After 105 small edits | 7.7 | 9.8 | 252.1 |
| Separate tab before Paste | 5.4 | 9.7 | 277.7 |
| First Undo | 15.2 | 10.4 | 311.7 |
| Tenth Undo | 15.9 | 10.4 | 322.9 |

Opening a file retains the preceding document in history. The heap
plateaued around 88 MiB under the history budget. Moving one rectangle
105 times evicted large entries through the 100-step cap. Undo retains
the most recent paste for Redo. Memory samples follow forced GC. RSS
includes all Chrome renderer processes in this test browser and can vary
with OS reclamation. These samples miss transient peaks and do not cover
image-heavy or text-heavy workloads.

## Offline SVG recovery

All nine `bin/check-recovery` scenarios passed, including three SVG cases.
The fixture combines a gradient, clipped PNG and editable text.

- With the editor loaded and networking disabled, Open and save through
  both native formats. Reopen each download and compare objects and asset
  bytes. Place the same SVG into the package and verify one shared PNG,
  unchanged document ID and package format on the next Save.
- Place into an existing server file offline, queue Save and move the
  inserted objects. Crash the renderer after IndexedDB persistence.
  Reconnect and verify one revision on the original server file. Restore
  the newer draft as a separate local copy and check the queue is empty.
- Open and edit locally offline. Verify a malformed placement leaves
  IndexedDB unchanged. Crash the tab and restore from another already
  loaded tab without reconnecting. Cold startup offline was outside this run.

## Import phase timings

Compare the [instrumented baseline](performance-alpha10-svg-phases-before.json)
with the [optimized run](performance-alpha10-svg-phases.json) on the same
Chrome 159 machine and solid-fill grids. The browser now listens for the
first `magenta:frame` carrying import timings. The optional `renderStats`
mode adds timing overhead to both runs. Three fresh contexts per route
and size give the following medians in milliseconds.

| 10,000 paths | Open before | Open after | Paste before | Paste after |
| --- | ---: | ---: | ---: | ---: |
| Prepare geometry and styles | 631.7 | 196.6 | 680.7 | 196.6 |
| Place or install | 8.6 | 9.0 | 12.5 | 10.0 |
| Validate and fit | 21.0 | 12.0 | 22.4 | 9.4 |
| Serialize checkpoint | 64.3 | 50.9 | 68.4 | 48.3 |
| Record history and publish | 0.6 | 0.6 | 22.5 | 3.8 |
| Wait for draw | 2.0 | 1.6 | 8.4 | 7.5 |
| Draw through flush | 82.6 | 89.9 | 83.6 | 90.1 |
| Input to first submission | 809 | 362 | 895 | 367 |

Preparation includes input reading, XML, style resolution, normalization,
bounds and cooperative yields. Placement includes the final yield and any
review time. The grids need no review. History includes cache invalidation
during publication and notifying observers. Waiting includes selection
updates after commit. Frame time includes UI and CanvasKit submission.
GPU completion and scanout remain unmeasured. Each median is independent.
At 1,000 paths the total fell from 130 to 83 ms for Open and 142 to 89 ms
for Paste.

The importer shares an ID namespace per operation, reuses inherited styles
on geometry-only paths and skips redundant identity transforms and token
scans. Normalized node limits still apply. Bulk insertion can reuse the
previous checkpoint. History keeps immutable JSON across structural changes
and reserves coordinate packing for reusable layouts. Plain documents with
at least 500 objects can use native JSON serialization with checked fallback.

The full run recorded 249 ms median across 20 opens and 360 ms across ten
paste and Undo cycles. Heap after forced GC was 50.9 MiB after 20 opens,
7.7 MiB after history eviction and 11.8 MiB after ten Undos. Compare the
earlier long run at 87.9, 7.7 and 15.9 MiB respectively. The same 64 MiB
history budget applies. Raw snapshots may fit a different number of steps.

The first draw itself took about 7 ms longer in the fresh trials. The
largest fresh 10,000-path timer gaps dropped from 223 to 165 ms for Open
and 348 to 181 ms for Paste. The 50 ms target remains open. The sixteenth
repeated open took 1,124 ms including 776 ms preparation, 97 ms waiting
and 130 ms rendering. Its timer gap reached 349 ms. The longest repeated
paste took 980 ms. The run does not isolate a cause for these outliers.

## Geometry worker

The editor keeps XML, CSS, references, text, embedded images and final
document changes on the main thread. The [worker](../app/javascript/svg_worker.ts)
normalizes path commands, applies transforms, checks command
budgets and computes anchors, relative handles and smoothness. The editor
rebuilds Palka points from a transferred Float64 buffer. Traversal flushes
batches at 256-element intervals and before hierarchy and clipping
dependencies. Each batch receives the remaining command budget.

The editor loads the script and WASM as local blob URLs for offline reuse.
[The session](../app/javascript/files/svg_session.ts) starts lazily and
releases the worker after 30 seconds idle. The compatibility reader and
editors without a worker runtime use CanvasKit locally.

The Palka dialog appears after 90 ms. It shows read progress, reference
resolution, element conversion and validation. Element totals are estimates
because local references may expand into multiple objects. Cancel or Escape
aborts an active file read and terminates pending worker computation.
Document changes begin only after preparation, review and a final state
check. Synchronous XML parsing, individual image decodes and the final
atomic commit cannot process input until control returns to the browser.

### Worker measurements

Compare [the worker run](performance-alpha10-svg-worker.json) with
[the previous run](performance-alpha10-svg-phases.json) on the same grids.
Times are milliseconds. Gaps are the largest intervals for a 16 ms timer.
Each fresh case uses three new contexts. Long series include the first
worker launch.

| Case | Median before | Median with worker | Largest gap before | Largest gap with worker |
| --- | ---: | ---: | ---: | ---: |
| 1,000 Open | 83 | 192 | 58 | 62 |
| 1,000 Paste | 89 | 193 | 76 | 66 |
| 10,000 Open | 362 | 483 | 165 | 119 |
| 10,000 Paste | 367 | 481 | 181 | 110 |
| 20 opens of 10,000 | 249 | 243.5 | 349 | 142 |
| 10 paste and Undo cycles of 10,000 | 360 | 289 | 276 | 158 |

Median time from worker time origin to CanvasKit availability was 82 ms
across the 12 fresh trials. Cold imports exceed the 150 ms goal for 1,000
paths. Worker reuse was confirmed on 19 subsequent opens and nine pastes.
The median warm times excluding the first operation were 241 and 285 ms.

At 10,000 paths fresh Open and Paste spent 302.4 and 302.3 ms preparing
the plan, 52.6 and 49.6 ms serializing, 0.6 and 3.7 ms recording history
and publishing, and 95.1 and 93.3 ms drawing through flush. The largest
gaps remain above 50 ms. All 26 visual cases retained their previous
pixel comparisons.

Main-thread JS heap after GC was 50.9 MiB after 20 opens, 7.6 MiB after
history eviction and 11.8 MiB after ten Undos. This excludes the worker
heap. Renderer RSS includes the worker and native allocations. It measured
309.5 MiB after 20 opens and 358.6 MiB after ten Undos. RSS varies with
system reclamation and does not isolate worker memory.

## Cold startup and first frame

Worker script startup now overlaps file reading and XML parsing. Short
single contours with explicit M, L, H and V commands, exact integer
coordinates and optional closure can skip CanvasKit initialization in
the worker. Relative commands are supported. Curves, implicit repetition,
multiple contours and other syntax use CanvasKit on demand. A mixed batch
is retried with CanvasKit before publishing any points. The existing
offline blob cache still loads the WASM bytes.

Large plain page checkpoints project points to plain coordinates and
use flat identifiers. A single feature check handles simple page versions.
The first navigation snapshot reuses visibility when the entire scene is
in view and otherwise scans the expanded area without constructing a
second spatial index. Large groups of ordinary rectangles share one
drawing loop. The parent surface submits the snapshot with the frame.

[New results](performance-alpha10-svg-cold.json) and [previous worker
results](performance-alpha10-svg-worker.json) use the same straight grids,
browser and hardware. Times in ms run from input through frame submission.
Each fresh case has three samples. The series include the first launch.
Gaps are maximum observed intervals on the 16 ms timer.

| Case | Previous median | New median | Previous gap | New gap |
| --- | ---: | ---: | ---: | ---: |
| 1,000 Open | 192 | 91 | 62 | 59 |
| 1,000 Paste | 193 | 100 | 66 | 64 |
| 10,000 Open | 483 | 297 | 119 | 76 |
| 10,000 Paste | 481 | 307 | 110 | 92 |
| 20 opens of 10,000 | 243.5 | 179 | 142 | 111 |
| 10 paste and Undo cycles of 10,000 | 289 | 206 | 158 | 93 |

At 10,000 paths the median Open and Paste preparation times were 184.6
and 180 ms. Serialization fell from 52.6 and 49.6 to 20 and 23.5 ms.
History took 0.5 and 4.3 ms. Drawing through flush fell from 95.1 and
93.3 to 66.8 and 75.1 ms. The final flush itself rose from 4.8 and 10.8
to 12.8 and 18 ms as the parent surface now submits more work.
The 50 ms timer target remains open. All 26 comparison rows matched
the previous run, including existing differences from reference pixels.

The median worker time to the first completed batch was 15 ms across
12 fresh straight grids. The previous 82 ms marker measured CanvasKit
availability before decoding. No straight grid initialized worker WASM.
Excluding first launches, 19 opens and nine pastes reused their workers,
with medians of 178 and 206 ms.

A separate new fixture replaces one edge per contour with a cubic.
Across three fresh tabs opening 1,000 paths twice, the first open took
271 ms median (127 ms to the first worker batch), the second 63 ms.
Each pair initialized CanvasKit once. The 150 ms cold target is met
for straight grids and remains open for curves.

Main-thread JS heap after GC measured 48.7 MiB after 20 opens, 7.6 MiB
after history eviction and 11.7 MiB after ten Undos. Renderer RSS measured
334.9 and 349.4 MiB after the opens and Undos respectively. The opposite
directions of the two RSS changes do not establish an overall reduction.

## Compiled module reuse and frame preparation

The editor keeps the WebAssembly module produced by CanvasKit startup.
The distributed CanvasKit 0.42 loader uses streaming instantiation directly.
An [esbuild injection](../app/javascript/files/wasm_stream.ts) binds that
call inside the bundle without changing the browser global. Only the exact
local binary URL participates. A new geometry worker receives the module
by structured clone and starts instantiation on the first curve command
while XML traversal continues. Its memory and Skia objects remain private.
If cloning is unavailable, the worker can still load the offline blob.

From 500 objects, the editor prepares bounds and visible native vector
paths on detached artwork. Each batch processes at most 1,024 objects and
checks a 5 ms budget every 32 objects. One expensive path can exceed the
budget. Between slices the editor yields to the browser. The last slice
always yields to the timer queue before the document and access checks.
Cancellation releases pending paths without creating a history entry.
Layout and component changes require geometry revalidation.

The placement measurement now includes frame preparation and yields.
The drawing measurement still includes the final flush. Timer gaps cover
the entire operation, including XML, serialization and GPU submission.

[New measurements](performance-alpha10-svg-slices.json) compared with
[the previous cold run](performance-alpha10-svg-cold.json), in ms. The
same Chrome version, GPU and viewport were used. Each cubic fixture ran in
three fresh tabs, twice in each tab. Warm opens reused the same worker.
Straight grids have three samples per fresh case. Gaps are the maximum
interval observed on a 16 ms timer.

| Case | Previous median | New median | Previous gap | New gap |
| --- | ---: | ---: | ---: | ---: |
| 1,000 cubics, cold Open | 271 | 170 | 106 | 78 |
| 1,000 cubics, warm Open | 63 | 64 | 99 | 39 |
| 10,000 cubics, cold Open | — | 570 | — | 213 |
| 10,000 cubics, warm Open | — | 457 | — | 187 |
| 1,000 straight, Open | 91 | 90 | 59 | 59 |
| 1,000 straight, Paste | 100 | 109 | 64 | 64 |
| 10,000 straight, Open | 297 | 313 | 76 | 112 |
| 10,000 straight, Paste | 307 | 330 | 92 | 124 |
| 20 opens of 10,000 straight | 179 | 181 | 111 | 97 |
| 10 paste and Undo cycles of 10,000 straight | 206 | 203.5 | 93 | 120 |

The 1,000-cubic cold worker reached its first completed batch in 40 ms
median, previously 127 ms. The drawing phase fell from 68.3 to 43.8 ms.
Placement including preparation rose from 3.9 to 25 ms. All six cubic
pairs reused the compiled module and initialized CanvasKit once per pair.
Straight grids skipped initialization. Fresh 10,000-path straight drawings
spent less time painting (53.1 and 62.5 ms for Open and Paste) but took
longer end to end. Yielding and staging add overhead to simple scenes.

The 10,000-cubic cold fixture took 13 preparation slices median. The
longest observed slice was 8.9 ms cold and 15.7 ms warm. Cold serialization
still took 48.1 ms and drawing took 132.5 ms including 58.8 ms in flush.
The 150 ms cold target for 1,000 cubics and the 50 ms timer target remain
open. The new large cubic fixture has no previous baseline.

All 26 comparison rows matched the previous run. In the straight grid
series, JS heap after GC was 48.8 MiB after 20 opens, 7.7 MiB after
history eviction and 11.8 MiB after ten Undos. Renderer RSS was 368.4 MiB
after 20 opens, 292 MiB after eviction and 349.7 MiB after ten Undos.

## Staged checkpoints and texture strips

Large SVG imports into page documents can encode detached vectors during
cancellable frame preparation. The editor keeps the order, page and parent
IDs of each run and checks them against the final document. Changed runs,
other pages and containers use their live values. Imports subject to layout
or component changes use the ordinary checkpoint path. The editor publishes
one complete snapshot to history and observers.

For large groups of repeated solid contours, the initial navigation snapshot
can draw up to 32 copies at a time from a temporary texture. This requires
identical geometry, native device scale and non-overlapping horizontal runs
at integer offsets. Every shape retains its own editable points. Mixed,
scaled and edited shapes have the usual path renderer available. The WebGL
probe checks RGBA bytes against individual draws for rectangles and cubics,
including partial runs and culled items.

The measurements below count CanvasKit submissions. GPU completion and
scanout are outside the measurement. The commit interval is the sum of
validation, final snapshot serialization and history publication per trial.
The earlier encoding time is included in placement and end-to-end time.

[Raw results](performance-alpha10-svg-commit.json) and [previous
run](performance-alpha10-svg-slices.json) use the same Chrome, GPU and
viewport. Values are median milliseconds over three fresh tabs for each
case. Each warm open is the second open in the same tab. Gaps are maximum
intervals observed by the 16 ms timer.

| Case | Total before → after | Commit before → after | Draw before → after | Gap before → after |
| --- | ---: | ---: | ---: | ---: |
| 1,000 cubics, cold Open | 170 → 146 | 11.3 → 5.9 | 43.8 → 32.1 | 78 → 58 |
| 1,000 cubics, warm Open | 64 → 41 | 7.2 → 4.3 | 15.7 → 7.2 | 39 → 29 |
| 10,000 cubics, cold Open | 570 → 418 | 63.3 → 27.8 | 132.5 → 42.8 | 213 → 84 |
| 10,000 cubics, warm Open | 457 → 317 | 67.5 → 43.2 | 79.5 → 20.5 | 187 → 123 |
| 1,000 straight, Open | 90 → 99 | 6.1 → 4.7 | 27.7 → 29.5 | 59 → 50 |
| 1,000 straight, Paste | 109 → 102 | 6.5 → 5.4 | 34.8 → 33.1 | 64 → 55 |
| 10,000 straight, Open | 313 → 289 | 35.1 → 21.6 | 53.1 → 38.5 | 112 → 71 |
| 10,000 straight, Paste | 330 → 354 | 41 → 29.7 | 62.5 → 59.3 | 124 → 119 |

On the cold 10,000-cubic grid, staging encoded the vector runs in 22 ms.
Final serialization fell from 48.1 to 6.8 ms. The grid used 400 texture
strip draws for 10,000 shapes. Flush fell from 58.8 to 16.5 ms. The grid
contains identical translated geometry. Unique artwork and arbitrary
transforms cannot assume the same speedup. The cold 1,000-cubic median
met the 150 ms goal. The 50 ms timer target remains open.

Straight grids had mixed end-to-end results. Over 20 large opens the median
fell from 181 to 176 ms. Ten large Paste and Undo cycles went from 203.5 to
210 ms. All 26 visual comparison rows matched the previous run. JS heap
after GC measured 48.8 MiB after 20 opens, 7.7 MiB after history eviction
and 11.8 MiB after ten Undos.

## Unique curves and gradient clipping

The [fixture generator](../test/browser/svg_complex.mjs) builds a 1,000 ×
600 SVG with 10,000 closed contours. Each has four cubic segments. The
first relative handle varies independently in both axes. The downloaded
document must contain 10,000 distinct handle pairs after translation.
The same geometry and group layout are used in each case.

- The solid control is 866,407 bytes.
- The painted drawing is 1,574,491 bytes. Each contour has its own gradient
  geometry. The 5,000 linear and 5,000 radial fills share four color stops
  with varying alpha. Fill opacity is 85% and stroke opacity is 60%.
- The clipped drawing is 1,584,041 bytes. It adds 100 elliptical SVG
  `clipPath` elements. Each clips a group of 100 curves. This test covers
  editable clipping, excluding SVG luminance and alpha masks.

Chrome used a 1,280 × 800 viewport at device scale 1. Three passes opened
each case in a fresh tab, reopened the clipped file in the same tab, then
pasted it in another fresh tab and undid the paste. Timing runs from input
through first frame submission. File download and structure verification
happen afterwards. Every trial checks that the repeated texture path was
unused. The timer gap is the longest observed interval of a 16 ms timer.

[Raw results](performance-alpha10-svg-complex.json) on Chrome 159, Intel
Iris Plus 655 and 8 GiB RAM. Times are independent medians in milliseconds
except for maximum gap. Commit combines validation, final serialization
and publication. Draw includes flush. JS heap is sampled after GC in MiB.

| Scene | First frame | Plan | Placement | Commit | Draw | Max gap | JS heap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Solid Open | 774 | 426.9 | 116.9 | 39.0 | 177.6 | 265 | 32.3 |
| Gradients and strokes Open | 2,098 | 1,054.3 | 288.1 | 40.3 | 702.5 | 2,406 | 50.4 |
| Clipped Open | 2,393 | 1,072.3 | 292.4 | 45.5 | 938.5 | 1,139 | 50.8 |
| Clipped repeat Open | 1,716 | 916.1 | 260.2 | 85.8 | 450.6 | 560 | 66.0 |
| Clipped Paste | 2,091 | 1,052.3 | 264.2 | 69.8 | 679.6 | 808 | 50.7 |

The first painted trial took 3,750 ms including 1,978.1 ms in flush.
The next two took 2,098 and 2,013 ms. In a [separate Chrome
launch](performance-alpha10-svg-complex-first.json), opening the clipped
drawing first took 2,146 ms with a gap of 809 ms. This did not reproduce
the longest stall. Its cause is still unconfirmed.

Clipped Open spent 207.8 ms encoding chunks during placement, 19.2 ms
serializing during commit and 417.1 ms in flush. Preparation and drawing
are the largest costs. The one-second target is met only by the solid
control. All cases exceed the 50 ms timer target.

After Undo the scene was empty in all three paste trials. Median JS heap
went from 5.4 MiB before Paste to 50.7 MiB after Paste and 21.8 MiB after
Undo with Redo available. Corresponding renderer RSS was 279.1, 438.8
and 412.3 MiB. These are samples after GC, not peak memory or GPU usage.
The structural assertions do not measure pixel fidelity.

## Progressive SVG rendering

The browser resolves XML, inherited styles, local references and stop colors.
The geometry worker computes fill bounds, gradient handles, focal points,
stroke metrics, dash patterns and paint opacity before packing each batch.
The main thread creates editable Appearance layers from those results.
The synchronous adapter uses the same calculations. A browser test compares
the encoded layers for transformed gradient fills and dashed gradient strokes.

Import still creates a single history entry. After commit, at least 2,048
staged paths trigger an ordered drawing plan when the viewport can be cached.
Each pass budgets 768 objects, counting small plain filled contours at a
quarter of that cost. Masked and composited groups stay together even if
they exceed the budget. A single such group can still block a frame.

Passes share an offscreen surface and a visibility query. Gradient fills
can reuse the same palette and native paints across distinct paths.
Only the complete image enters the navigation and thumbnail cache.
A document change drops unfinished work. The WebGL test compares all RGBA
channels after 3,000 curves with a fresh ordinary draw and separately
undoes a paste during the first partial frame.

[Progressive trials](performance-alpha10-svg-progress.json) repeat the
[unique-curve baseline](performance-alpha10-svg-complex.json) on the same
hardware and viewport. Each row uses three trials. Times are medians in
milliseconds except for the maximum interval of the 16 ms timer. Preview
and complete measure canvas submission from the start of the operation.
They exclude display scanout. Previously the first submission contained
the whole drawing.

| Case | Previous complete | Preview | Complete | Frames | Max timer gap before → after |
|---|---:|---:|---:|---:|---:|
| Solid Open | 774 | 765 | 956 | 4 | 265 → 220 |
| Gradients and strokes Open | 2,098 | 1,457 | 2,013 | 14 | 2,406 → 427 |
| Clipped Open | 2,393 | 1,681 | 2,260 | 15 | 1,139 → 415 |
| Clipped repeat Open | 1,716 | 1,314 | 1,796 | 15 | 560 → 397 |
| Clipped Paste | 2,091 | 1,677 | 2,443 | 15 | 808 → 386 |

Drawing time includes flush and sums the work of all passes within each
trial. It excludes waits between frames. The longest draw column reports
the median of each trial's slowest frame.

| Case | Prepare before → after | Placement before → after | Draw before → after | Longest draw | Flush before → after |
|---|---:|---:|---:|---:|---:|
| Solid Open | 426.9 → 469.3 | 116.9 → 141.2 | 177.6 → 296.1 | 118.3 | 106.3 → 104.2 |
| Gradients and strokes Open | 1,054.3 → 1,035.4 | 288.1 → 210.9 | 702.5 → 693.3 | 169.8 | 311.8 → 303.3 |
| Clipped Open | 1,072.3 → 1,162.6 | 292.4 → 206.8 | 938.5 → 748.5 | 180.2 | 417.1 → 334.3 |
| Clipped repeat Open | 916.1 → 949.6 | 260.2 → 222.9 | 450.6 → 520.1 | 66.7 | 159.2 → 208.1 |
| Clipped Paste | 1,052.3 → 1,081 | 264.2 → 254.3 | 679.6 → 837.2 | 208.1 | 289.9 → 388.9 |

The clipped drawing [opened first in a separate Chrome process](performance-alpha10-svg-progress-first.json)
reached preview at 1,465 ms and completion at 2,057 ms with a 261 ms gap.
The baseline's 2,406 ms outlier did not recur. Three trials are insufficient
to attribute that difference to the changes alone.

Progressive drawing reduced the wait for visible content on painted paths.
Total time rose for the solid control, repeat Open and Paste. In particular,
Paste took 352 ms longer to complete even though placement saved 9.9 ms.
Preparation remains around one second on its own for painted drawings.
Every case still exceeds the 50 ms timer target.

Median post-GC JS heap for clipped Open fell from 50.8 to 45.7 MiB.
Paste used 5.4 MiB before import, 45.6 MiB after and 21.9 MiB after Undo.
Renderer RSS samples were 272.9, 413.5 and 323.1 MiB respectively.
These samples exclude separate worker heap and GPU measurements.

The [repeated geometry control](performance-alpha10-svg-progress-control.json)
took 185 ms cold and 53 ms warm for 1,000 repeated curves, and 500 ms cold
and 345 ms warm for 10,000. These drawings continue to use the single-frame
path for translated copies.

## Pipelined SVG preparation

DOMParser still builds the XML document synchronously on the main thread.
On large files with short curves, the geometry worker can initialize
CanvasKit and parse up to 256 distinct path strings from a 65,536-character
sample during this step. The sample is only a hint. The validated tree
determines which elements exist, how they inherit CSS, their transforms and
the document-wide command budget. Only exact path strings can reuse the
first batch's raw commands.

Traversal yields every 256 visited elements. The importer keeps one worker
request in flight while collecting the next batch. It charges the previous
reply against the remaining command budget before sending more work, then
replays the previous batch's structural changes and paths in source order.
Groups and ordinary clips can span batches. An objectBoundingBox clip drains
pending work before reading the bounds of its children.

When the root supplies a viewport, Open and Place know the translation
before the last shape arrives. For large inputs the importer builds visible
CanvasKit paths in detached storage while the worker calculates later
batches. Translation precedes Float32 conversion. Final placement selects
the paths to publish. Offscreen, dropped and cancelled paths are released.
Without a known viewport, paths are built after the complete bounds are
available. GPU submission still starts after the single document commit.

[Pipeline trials](performance-alpha10-svg-pipeline.json) repeat the
[progressive rendering trials](performance-alpha10-svg-progress.json)
on the same hardware, Chrome version and viewport. The table shows
medians in milliseconds for three trials per case. The gap column is the
largest interval seen by a 16 ms timer across the three trials.

| Case | Preview before → after | Complete before → after | Max timer gap before → after |
|---|---:|---:|---:|
| Solid Open | 765 → 567 | 956 → 708 | 220 → 237 |
| Gradients and strokes Open | 1,457 → 1,030 | 2,013 → 1,527 | 427 → 221 |
| Clipped Open | 1,681 → 1,113 | 2,260 → 1,622 | 415 → 229 |
| Clipped repeat Open | 1,314 → 877 | 1,796 → 1,288 | 397 → 204 |
| Clipped Paste | 1,677 → 1,197 | 2,443 → 1,714 | 386 → 351 |

Preparation now includes early path construction. XML and worker wait
are subsets of preparation. Worker wait measures only the time spent
awaiting replies, so overlapping work is counted once. Draw sums the
time spent drawing and flushing all passes.

| Case | Prepare before → after | Placement before → after | XML | Worker wait | Draw before → after |
|---|---:|---:|---:|---:|---:|
| Solid Open | 469.3 → 369.8 | 141.2 → 59.4 | 34.1 | 133.3 | 296.1 → 231.9 |
| Gradients and strokes Open | 1,035.4 → 677.3 | 210.9 → 145 | 95 | 147 | 693.3 → 638.7 |
| Clipped Open | 1,162.6 → 739.6 | 206.8 → 153 | 106 | 120.4 | 748.5 → 700.5 |
| Clipped repeat Open | 949.6 → 611 | 222.9 → 137 | 88 | 54 | 520.1 → 441.2 |
| Clipped Paste | 1,081 → 738.9 | 254.3 → 163.1 | 88.2 | 155.6 | 837.2 → 662.7 |

Clipped Open reused 245 prefetched command sequences in its first batch
and 10,100 native paths during placement. Of 41 batches, 40 were dispatched
before the previous reply was assembled. A [separate Chrome launch](performance-alpha10-svg-pipeline-first.json)
with this drawing first reached preview at 1,179 ms and completion at
1,725 ms with a 272 ms gap. Post-GC JS heap was 45.9 MiB for clipped Open
(previously 45.7), 45.8 MiB after Paste and 21.9 MiB after Undo.
These samples do not measure peak native memory or GPU usage.

The one-second completion target remains open for all painted cases.
The solid control finished faster but its worst gap rose by 17 ms.
Every case still exceeds the 50 ms timer target. Synchronous XML parsing
alone exceeded 50 ms on the painted fixtures.

The [control run](performance-alpha10-svg-pipeline-control.json) completed
20 repeat opens, 10 paste/undo cycles and 26 visual probes. The repeated
curve trials took 153 ms cold and 38 ms warm at 1,000 curves, and 398 ms
cold and 280 ms warm at 10,000 (previously 500 and 345 ms). A type check
overlapped part of the earlier rectangle grid control, so its timings
should not be used for a speed comparison.

## Worker XML parsing

The editor passes the file Blob or clipboard markup to its reusable SVG
worker. The worker reads the complete file as UTF-8 and runs the
namespace-aware saxes parser. It checks the root, element count and depth
as it parses. Entity declarations and DTD subsets are rejected. The parser
never fetches a DTD. Raw clipboard path commands bypass XML entirely.

The worker sends qualified names, namespace URIs, attributes, text, CDATA
and closing records in flat batches. Each message targets 4,096 fields.
A single large attribute can exceed the usual payload size. The browser
builds a detached document and ID index incrementally for CSS, text,
transforms and local references. The synchronous adapter still uses
DOMParser when no worker runtime is supplied. The worker prefetches up to
256 distinct short curve commands from parsed paths.

The resilience probe disables DOMParser on the main thread. It checks
namespaced links, text and CDATA, malformed markup after a full batch,
duplicate IDs, undeclared prefixes, cancellation during XML and restart.
The first progressive draw budgets 128 cost units for cold shaders,
then returns to 768. Masked groups stay atomic. Large axis-aligned groups
compute their control hull directly without creating tangent handles.

[Worker XML trials](performance-alpha10-svg-xml.json) use the same five
scenarios as the [previous pipeline](performance-alpha10-svg-pipeline.json),
with three runs each on the same Chrome version and hardware. Preview and
completion show median milliseconds until canvas submission. The last
column shows the maximum 16 ms timer interval across the three trials.

| Case | Preview before → after | Complete before → after | Max timer gap before → after |
|---|---:|---:|---:|
| Solid Open | 567 → 487 | 708 → 621 | 237 → 101 |
| Gradients and strokes Open | 1,030 → 915 | 1,527 → 1,429 | 221 → 176 |
| Clipped Open | 1,113 → 979 | 1,622 → 1,544 | 229 → 168 |
| Clipped repeat Open | 877 → 755 | 1,288 → 1,178 | 204 → 160 |
| Clipped Paste | 1,197 → 1,018 | 1,714 → 1,546 | 351 → 207 |

The old XML column measures synchronous DOMParser time. Worker XML
includes parsing and message dispatch, excluding file decoding. Tree
assembly can overlap that interval. Max callback measures the longest
main-thread XML assembly callback across three runs, excluding browser
message deserialization. Other columns are medians, in milliseconds except
for the message count.

| Case | Previous XML | Worker XML | Messages | Max callback | Longest draw before → after |
|---|---:|---:|---:|---:|---:|
| Solid Open | 34.1 | 35.4 | 20 | 2.0 | 89.7 → 57 |
| Gradients and strokes Open | 95 | 69.5 | 62 | 9.0 | 150.5 → 101 |
| Clipped Open | 106 | 64.2 | 62 | 2.9 | 157.3 → 110.7 |
| Clipped repeat Open | 88 | 52 | 62 | 2.9 | 41.6 → 34.9 |
| Clipped Paste | 88.2 | 63.4 | 62 | 5.0 | 163.6 → 117.1 |

A [separate Chrome launch](performance-alpha10-svg-xml-first.json) opened
the clipped scene first. Preview took 965 ms, completion 1,524 ms and the
worst gap was 165 ms. In the regular clipped Open trials, the first draw
took 110.7 ms including 71.8 ms in flush. This alone exceeds the 50 ms
timer target. All painted cases still exceed one second to completion.
These results include the drawing and group bounds changes alongside
the XML change.

Median post-GC main-thread JS heap for clipped Open went from 45.9 to
42.8 MiB. Paste retained 42.7 MiB, falling to 21.5 MiB after Undo.
These samples exclude worker heap, native allocations and GPU memory.

The [control run](performance-alpha10-svg-xml-control.json) passed 26 visual
probes, 20 repeat opens and 10 paste/undo cycles. At 10,000 repeated curves
cold and warm medians fell from 398 and 280 ms to 367 and 233 ms.
At 1,000 repeated curves they rose from 153 and 38 ms to 164 and 50 ms.
The small cold case remains above the 150 ms target.

## Shader warmup and adaptive drawing

During large imports the editor borrows staged paths and draws representative
solid fills, gradients, simple strokes and mask blends on a 48 × 48 scratch
surface in the viewport's CanvasKit context. This gives the driver a chance
to compile required programs before the first visible frame. CanvasKit
does not report which programs the driver actually compiled.

At most one sample runs per animation frame. A weak cache remembers attempted
variants for the current surface. Context replacement gets a fresh cache.
A pending sample checks the surface again before drawing. The editor cancels
queued samples before publishing or discarding staged paths. Work that did
not fit is skipped. A sample over 50 ms disables further warmup for that
import. The driver call already in progress cannot be interrupted.

Progressive drawing packs 112 cost units per batch and submits one batch
in the first frame. Subsequent frames combine up to 12 batches in source
order. A 20 ms CPU budget limits additional draws within a frame. Feedback
uses total elapsed draw time through the main surface flush, aiming for
33 ms per submission, with growth limited to two more batches after each
steady-state frame. The first cold draw gets a separate initial estimate.
A large masked or composited group stays indivisible. Neither threshold is
a hard frame limit. Preparation also yields to timer tasks about every
14 ms to keep input moving between scheduler continuations.

An early prototype flushed samples directly in the preparation loop.
A single sample stalled for 1,279 ms on one cold run. That implementation
was discarded. Separate launches can still share driver caches, so these
benchmarks cannot establish a worst case on a new GPU.

[Adaptive trials](performance-alpha10-svg-shaders.json) repeat the
[worker XML baseline](performance-alpha10-svg-xml.json) on the same Chrome
version, hardware and viewport. Each row gives medians over three trials
in milliseconds, except for the largest interval of the 16 ms timer.
The preview column starts at user input and includes warmup.

| Case | Preview before → after | Complete before → after | Max timer gap before → after |
|---|---:|---:|---:|
| Solid Open | 487 → 492 | 621 → 661 | 101 → 111 |
| Gradients and strokes Open | 915 → 922 | 1,429 → 1,461 | 176 → 102 |
| Clipped Open | 979 → 977 | 1,544 → 1,547 | 168 → 96 |
| Clipped repeat Open | 755 → 793 | 1,178 → 1,217 | 160 → 86 |
| Clipped Paste | 1,018 → 1,077 | 1,546 → 1,616 | 207 → 144 |

The first draw measures the first visible frame including its flush.
Warmup is the sum of scratch submissions per trial. Max sample is the
slowest individual warmup across all three trials. The repeat Open reused
the same surface without any new warmup draws.

| Case | Frames before → after | First draw before → after | First flush before → after | Warmup | Max sample |
|---|---:|---:|---:|---:|---:|
| Solid Open | 5 → 6 | 57 → 45.1 | 28.4 → 23.6 | 11.7 | 12.4 |
| Gradients and strokes Open | 14 → 19 | 101 → 47.5 | 64 → 21.3 | 58.5 | 43.6 |
| Clipped Open | 16 → 19 | 110.7 → 45.7 | 71.8 → 19.4 | 75.8 | 40.9 |
| Clipped repeat Open | 16 → 15 | 18.5 → 16.4 | 3 → 2.8 | 0 | 0 |
| Clipped Paste | 16 → 18 | 117.1 → 54.8 | 77.5 → 24.9 | 72.1 | 38.5 |

The largest timer gaps dropped for painted drawings. The solid control
regressed by 10 ms. Complete imports took 3 to 70 ms longer. The
one-second painted import and 50 ms timer goals remain open. Post-GC
main-thread JS heap held at 42.8 MiB after clipped Open, 42.7 MiB after
Paste and 21.5 MiB after Undo. This excludes GPU and worker memory.

A [separate Chrome launch](performance-alpha10-svg-shaders-first.json)
opened the clipped drawing first. It reached preview at 1,035 ms and
completion at 1,593 ms with an 89 ms timer gap. The first draw took
47.7 ms including 21.1 ms in flush. The [GPU recovery suite](performance-alpha10-svg-shaders-gpu.json)
passed on the final build. At device scales 1, 1.5 and 2, the maximum
channel difference across context restoration was 0, 0 and 1 respectively.

The [control run](performance-alpha10-svg-shaders-control.json) passed
26 visual probes, 20 repeated opens and 10 paste/undo cycles. At 1,000
repeated curves cold and warm medians changed from 164 and 50 ms to 150
and 40 ms. At 10,000 they rose from 367 and 233 ms to 397 and 275 ms.
The editor check detected actual scratch submissions on the 3,000-curve
fixture and verified exact final pixel equality with a regular draw, plus
Undo during progressive display.
