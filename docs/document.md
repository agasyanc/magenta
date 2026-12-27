# Document format

[Overview](../README.md) · [Editor guide](editor.md)

Storage adapters in `app/javascript/files/storage.ts` move named blobs.
Formats in `app/javascript/files/formats.ts` convert those blobs to native
documents and optionally export them. New importers can register a file
extension without changing the server controller or editor interactions.

The [portable package v1](package-v1.md) stores this same scene with
an empty asset array and separate binary originals. Package and scene
versions are independent. Native `.magenta` JSON remains the default.

The reader accepts versions 1 through 35. A single canvas uses version 12 JSON with a `format` marker (`magenta`), `version`, document
`id`, `name`, an ordered `objects` array (back to front) and an
`assets` array for embedded originals. Image objects reference a shared
asset ID and store their center, dimensions, rotation in radians and optional
vertical reflection or shear. Each vector object has a
stable ID, type `vector`, paint settings and one or more paths. Each path
stores its closed flag and ordered anchors. Positions are in world units,
with Bézier controls stored as offsets from their anchor. The camera, tools,
selection and undo stack stay in the editor session.

## Variable stroke width

Version 35 adds an optional `widths` array to a vector path. Each of its
1–1024 entries has a stable `id` unique within the vector, a strictly
increasing `at` value (fraction of arc length from 0 to 1), and `left`
and `right` factors from 0 to 1000 multiplying half the stroke weight.
An unspecified open endpoint has factors of 1. Each side interpolates with
smoothstep between adjacent samples. Closed contours interpolate across
the seam, with a single sample at position 0 for the shared endpoint.
A lone sample has an implicit uniform sample half a turn away. Presets
are stored as editable samples without a separate preset identifier.

Anchor edits preserve fractions. Reversal maps each position to `1 - at`
and swaps the sides. A cut redistributes samples by piece length and
samples the width at each new endpoint. Interpolation restarts at the cut,
so the transition nearby can change. Closing a path merges the end into the start,
preferring the start sample when both are present. Documents without width points retain their earlier format.

Width tracks address `["widthPoint", id, channel]` on their owning vector.
The numeric channels `at`, `left` and `right` use the same units and limits
as the base sample. The renderer sorts a private copy by sampled position.
Reversal complements position keys and swaps the two side tracks.

## Pages and scene ownership

Creating groups, changing page metadata or storing layer flags or a label
promotes the document to version 13. Earlier files have one implicit page with ID `page-1` and name
`Page 1`. Every peer derives that same ID before the first page change.
An ordinary edit of a single legacy canvas keeps version 12 compatibility.

```json
{
  "format": "magenta", "version": 13, "id": "book", "name": "Story",
  "pages": [
    {"id": "page-1", "name": "Cover"},
    {"id": "credits", "name": "Credits", "timeline": {"duration": 8, "fps": 24, "loop": false}}
  ],
  "objects": [], "assets": []
}
```

The ordered `pages` array has at least one entry. Each object has a
document-wide ID and a `pageId`. Each `parentId` references a group or frame on
that page. A page owns its root clock. Frame clocks, remapping and object
tracks work within that scene. All pages use the same asset table. Pruning
considers inactive scenes and animated image references.

The editor exposes only the active scene to hit testing, rendering, selection
and animation controls. Camera positions and page navigation stay local.
Version history, recovery, offline saves and undo cover the document.
Native exports contain every page. SVG exports use the active page.

Collaboration deltas use independent ordered collections for pages, objects
and assets. Clients request page support with `pages=1`. When upgrading,
older clients receive the full versioned snapshot. Three-way merge groups
objects by page ID before reconciling changes. Deleting a page while another
participant edits it raises a conflict. Cursors, previews, selections and
comment pins are scoped by page. Earlier pins belong to `page-1`.
Access permissions apply to the entire file.

### Layers

The layer tree derives from object paint order and container parent IDs.
There is no second persisted tree. Version 13 adds optional boolean
`hidden` and `locked` flags, both false by default. Frames and groups retain their
`name`. Other objects can store a custom `layerName` up to 120 characters.
A container passes its effective flags to its descendants without rewriting
them. Visibility tracks still animate an object when its layer is shown.
Reordering siblings changes the order delta. Moving to a different parent
also changes the root object's `parentId` and preserves descendant IDs.

### Groups

A version 13 `group` stores its ID, name, orientation (`rotation`, optional
`shear` and `flipY`), page and optional parent, layer flags and transform
tracks. Its children stay in world coordinates with stable IDs. The editor
derives the center, width and height from the children in the group's own
basis, working from the innermost group out. Derived bounds are omitted
from snapshots and deltas. Edits to different children can therefore merge
without competing writes to the same parent.

Groups share the enclosing clock. Transform tracks apply to the subtree
during sampling. Isolation is local navigation and travels with undo
checkpoints. SVG exports preserve the hierarchy using transparent `<g>`
elements.

### Components

Version 14 adds two mutually exclusive fields on groups. A definition has
`component: true` and owns real children on its page. A leaf instance has
`instanceOf` equal to the definition's document-wide ID. It stores its own
center, width, height, orientation, name and transform tracks. The renderer
maps the definition's child tree into the instance basis and evaluates its
animation at the local time of the instance. Child IDs and tracks remain
owned by the original. Transforming an instance changes one object in a
collaboration delta. Editing the original transmits only changed artwork.

A reference can cross pages. Parenting remains page-local. Both readers
reject missing sources, nested definitions and physical children of
instances. Versions 14 and 15 also reject instances inside definitions. Local deletion of an original
materializes the last committed children with fresh IDs in each surviving
instance before saving. SVG and portable clipboard exports expand links.
Documents without components continue to use versions 12 or 13.

### Instance overrides

Version 15 adds an optional nonempty `overrides` array to a linked
instance. Each entry addresses one child ID and a property path.

```json
[
  {"target":"title","path":["text"],"value":"Welcome"},
  {"target":"badge","path":["layer","fill","color"],"value":"#c40070"},
  {"target":"photo","path":["assetId"],"value":"image-2"}
]
```

The pair of target ID and path is unique within an instance. A target
must belong to the referenced definition. Paint addresses use persistent
layer and gradient stop IDs. Image replacements reference the shared
asset table and keep those resources live until the last reference goes
away. The original child objects remain unchanged. The renderer resolves
the same values for display, export, clipboard copies and detachment.

Three-way merge matches entries by child and path, so concurrent edits
of different fields on one instance can merge. Removing a source child,
layer or stop also discards its obsolete overrides during the edit.
Duplicating a page remaps targets when the definition is copied with it.

### Nested instances

Version 16 allows a definition to own instances of other definitions.
A direct swap changes the selected instance's `instanceOf` while keeping
its ID, geometry and tracks. A local swap uses the existing override
list. In the example below, the first entry replaces the entire leading
button. The second replaces only the icon inside the trailing button.

```json
[
  {"target":"leading-button","path":["instanceOf"],"value":"compact-button"},
  {"target":"trailing-button","path":["instanceOf","icon"],"value":"check-mark"}
]
```

The target and successive IDs after `instanceOf` address real instance
layers in each chosen definition. Each projection forwards the rest of
the path into its own subtree. The outermost explicit choice wins.
Sibling uses of the same original can therefore render different icons.
Each projection starts at the containing layer's local clock.

Both readers validate default references and swap alternatives across
all pages. They reject cycles and paths outside the referenced tree.
Expansion is limited to 32 component levels and 100,000 child objects
per nested definition, counting the largest alternative at each slot.
The limits bound work before rendering or expanding a portable copy.

### Variants

Version 17 adds an optional `variant` on component originals. For example,
a button original can declare the following set and values.

```json
{
  "setId": "buttons",
  "name": "Button",
  "properties": [
    { "id": "state", "name": "State", "value": "Hover" },
    { "id": "size", "name": "Size", "value": "Large" }
  ]
}
```

All members share the set name and ordered property IDs and names.
Property names and IDs are unique per schema. Each tuple of values
identifies one original. Instances store the choice in `instanceOf`
and nested replacements use the existing swap paths. A page copy
allocates new set IDs for copied originals. A file without variants
continues to use the earliest version needed by its other features.

## Vector effects and shapes

Version 34 adds two optional Blend fields and their animation tracks.
`reverseSpine` is a discrete boolean (default false). It reverses the order
and direction of the guide segments before sampling, leaving the source
vectors and their interpolation order intact. `rotationOffset` is an angle
in degrees from −360 to 360 (default 0). It adds to the tangent angle only
when `alignToPath` is enabled. Files without these fields or tracks retain
the earliest version required by their other features.

Version 33 adds optional Blend distribution fields and corresponding animation tracks.
`byDistance` is a discrete boolean (default false). `spacing` ranges from 0.01 to
1,000,000 document pixels (default 50). Both modes retain the stored `steps` count.
The normalized Bézier controls `easeX1`, `easeY1`, `easeX2`, `easeY2` range from
0 to 1 and default to (⅓, ⅓, ⅔, ⅔). Evaluate the curve at the fractional index
to get the fraction of total path length. Geometry and paint use the original index.
Files with no distribution fields or tracks retain their previous version.

Version 32 adds optional boolean `alignToPath` to the `blend` effect and
the discrete track `["vectorEffect", "alignToPath"]`. Either requires version 32.
When enabled, rotate the generated geometry and both endpoint previews about
their respective centers by the local tangent angle relative to the group.
The original nodes and control vectors stay unchanged. Missing means off.

Version 31 adds the `blend` group effect. It stores an integer `steps` from 1 to 128
and group-local offsets `x1`, `y1`, `x2`, `y2` relative to the one-third and
two-thirds points between the source centers. All five fields support numeric
animation tracks under `vectorEffect`.

Two child vectors define the endpoints in paint order. Their contours correspond
by index and must have matching closure flags and at least two nodes each.
A third vector with one open contour can supply the spine for two closed shapes.
In this case the control offsets are ignored. The editor computes intermediate
vectors locally. Only expansion persists them as document objects.

Version 30 adds optional `preset` and `intensity` fields to both envelope
kinds. They occur together. Presets are `Arc`, `Bulge`, `Wave`, `Flag`,
`Fish` and `Perspective`. Intensity is a percentage from −100 to 100.
The preset supplies a cubic displacement relative to the source bounds.
It is added to the control net at render time. The stored point and
handle corrections remain independent of it.

The tracks `["vectorEffect", "preset"]` and `["vectorEffect", "intensity"]`
also require version 30. Preset keys additionally accept `None` to turn
off the preset. Intensity keys use numeric interpolation. Neither track
binds to point indices, so the grid dimensions can still change if there
are no animated mesh points or handles.

Version 29 adds adjustable density and Bézier handles to both kinds of
envelope. Optional `rows` and `columns` are a pair of integers from 2 to 9.
Omitting both gives the original 3×3 grid. Every point requires two
displacements, `xN` and `yN`, with zero-based row-major index N. Optional
handle corrections use the same local units, e.g. `xR1` and `yR1` for the
right handle at point 1. L, R, U and D correspond to left, right, up and
down. Only directions with an adjacent point are valid. A missing
correction is zero. Each coordinate can have a separate animation track.
Grid dimensions are fixed for the duration of a timeline.

Each cell is a bicubic Bézier patch. The automatic tangents use centered
differences in the interior and one-sided quadratic derivatives at the
edges. This reproduces the previous interpolation for 3×3 grids without
handle corrections. Two-point axes use linear interpolation by default.
Static grids without custom density or handle fields, and without handle
tracks, retain their earlier document version.

Version 28 adds `surfaceEnvelope` for text, images, groups, frames and
mixed selections. It uses the same nine coordinate pairs and animation
paths as the vector envelope. The group has at least one source layer.
Its temporary texture and tessellated mesh are computed locally and
never enter document history or collaboration deltas. Rasterizing creates
an ordinary image asset. A single vector or path effect continues to
use the version 27 vector envelope.

Version 27 adds the `envelope` kind to `vectorEffect`. It has one source,
either an open or closed vector, a boolean group or another path effect.
The nine pairs `x0`, `y0` through `x8`, `y8` are displacements in group-local
units. The grid runs left to right and top to bottom. Zero displacements
preserve the original shape. The undeformed grid spans the source bounds.
For a zero-width or zero-height source the missing dimension is half the
other dimension with a minimum of 32 units. Mesh points interpolate
biquadratically. Animation uses the existing vector effect channels,
for example `["vectorEffect", "y1"]` for the top midpoint's vertical offset.
Only documents with envelopes require version 27.

Version 26 adds the optional `vectorEffect` object to ordinary groups.
Its `kind` determines the required numeric fields. The group cannot also
declare a boolean operation, mask, component definition or instance.

| Kind | Fields |
| --- | --- |
| offset | distance |
| outline | width (0 inherits the source stroke) |
| mirror | angle, axis |
| radial | count, sweep, x, y |
| repeat | count, x, y |

Distances use group-local units with magnitude up to 1,000,000. Width is
nonnegative, angles range from −360 to 360 degrees and count is an integer
from 2 to 128. Animation tracks address `["vectorEffect", field]`.
Copy effects require at least one source. Path effects require one closed
vector, boolean group or path effect. Outline also accepts an open vector.
Path effects can serve as boolean operands. Only sources and parameters
are serialized. Documents without vector effects retain the lowest
compatible version.

Version 25 stores live boolean operations on groups. The optional
`operation` is one of `Union`, `Subtract`, `Intersect` or `Exclude`.
At least two direct children must be present. Each is a closed vector or
another boolean group. Masks and components can wrap the group. The
group itself cannot also be a mask container, definition or instance.
Paint order determines operand order. The evaluated contours are
derived at render time and never sent in document deltas.

Version 24 stores optional `primitive` settings on vectors alongside their
editable world-space paths. The kind determines the numeric fields.

| Kind | Fields |
| --- | --- |
| ellipse | start (−360…360°), sweep (1…360°), inner (0…99%) |
| polygon | sides (3…100, integer) |
| star | sides (number of tips, 3…100), inner (0…99%) |
| arrow | head (1…95%), shaft (1…99%) |
| line | The endpoints define the length and direction. |
| path | A converted rectangle stays a free path. |

A plain rectangle uses the existing four-anchor format. The editor derives
placement from the geometry so component, frame and selection transforms
share the same coordinates. Shape tracks use `["primitive", field]`.
SVG and raster output use the evaluated geometry.

Version 23 adds optional numeric `radius` (0–1,000,000 canvas units) and
`smoothing` (0–1) fields on vector anchors. Both default to zero and
can be keyed using the node ID. The document stores the original anchor
and its handles. The renderer derives the rounded path at the sampled
time and limits neighbouring trims to the available edge length.

Version 22 adds an optional `maskId` to a group. It references one direct
child on the same page. Its rendered alpha multiplies the composite of the
other children. Optional `maskInverted: true` uses one minus that alpha.
A hidden source bypasses the mask. Component instances inherit the mask
from the definition. Copies remap the reference along with child IDs.

## Guides and grids

Version 21 stores optional `guides` on pages and `grids` on frame objects.
Each guide has an ID, an axis and a world position. Axis `x` indicates a
vertical guide. Axis `y` indicates a horizontal guide. Frame grids use
local coordinates and follow the frame transform. Each entry has an ID,
a kind (`columns`, `rows` or `square`), count, margin, gutter, size, color
and visibility flag. The last guide or grid removal clears the collection.
Local view toggles are outside the document.

## Document styles

Version 20 adds a document-wide `library`. Entries have stable IDs,
a name unique within their kind and two values. The active theme is
shared. For example, a color variable can have the following values.

```json
{
  "theme": "light",
  "entries": [
    {"id":"accent","name":"Accent","kind":"color","light":"#a00050","dark":"#ff77aa"}
  ]
}
```

A layer's optional `links` array maps each property to at most one entry.
A frame background uses `{"styleId":"accent","path":["color"]}`.
Paint paths use layer and gradient stop IDs. Number variables also support
layout paths such as `["layout","gap"]`. Typography and effects use
`["typography"]` and `["effects"]` respectively. The values for these
styles are character properties without color and ordered effect settings
without layer IDs. Object geometry and paint data retain their resolved
values. Deltas carry a changed library alongside the changed objects.

## Frames

Version 12 stores a frame as a block with a name, background color and clip
flag. Children reference a frame by `parentId` and keep world coordinates.
The object list stores each frame followed by its descendants in paint order.

### Auto layout

Version 19 adds `layout` on frames and optional `sizing` on layers.
For example, this frame follows a horizontal row and hugs its height.

```json
{
  "layout": {
    "direction": "horizontal", "gap": 8,
    "left": 12, "right": 12, "top": 8, "bottom": 8,
    "alignX": 0, "alignY": 0.5
  },
  "sizing": { "x": "fixed", "y": "hug" }
}
```

Directions are `horizontal` and `vertical`. Alignment values are 0, 0.5
and 1 from start to end. Spacing is in document units. The modes are
`fixed`, `fill` and, for layout frames and text only, `hug`. Fill acts
within a layout parent. Visible direct children follow paint order.
The editor measures width before height to account for text wrapping.
Resolved positions and sizes are saved with the rules. A layout parent
supersedes constraints for its direct children.

### Frame constraints

Version 18 adds optional `constraints` on any layer, for example
`{"x":"end","y":"center"}`. Each axis accepts `start`, `end`, `center`,
`stretch` or `scale`. Omission means start on both axes. The rules
apply only while the direct parent is a frame. They travel with the
layer when it moves between parents. Margins come from the geometry at
the start of the resize. A single edit records the new frame dimensions
and updated world geometry of affected descendants together.

## Animation data and frame sampling

Version 11 adds optional `tracks` to each object. Time is in seconds, independent
of playback FPS. Each track targets one property. An object's ID and the path
form a `PropertyAddress`. Nested IDs belong to the object, so a duplicate
can keep its internal paths. Reordering points or paint layers preserves their
addresses. Reversing a contour swaps its left and right handle channels.

The document and individual frames can carry optional `timeline` settings
(`duration` in seconds from 0.1 to 86400, integer `fps` from 1 to 240 and
boolean `loop`). The document defaults to 5 seconds at 30 fps with looping.
A frame samples its own tracks on the parent clock. Its contents inherit that
clock unless the frame has a timeline. Each local clock starts at parent time
zero, wraps at its duration when looping and holds its final pose otherwise.
Sampling rounds down to the local frame rate at each level. The parent still
determines how often the composite is displayed. Changing duration or FPS leaves
all keys intact, including keys outside the playback range.

Frames with a timeline may also carry a `playback` object. Its `start` is a
parent time in seconds (−86400 to 86400), `speed` is a multiplier (0.01 to
100) and `reverse` is a boolean. Defaults are 0, 1 and false. Each boundary
maps parent time to `(parentTime - start) * speed`, then clamps or loops
and samples at local FPS. Reverse subtracts this result from local duration.
Isolated editing bypasses the selected frame's mapping.

The optional frame track `["timeRemap"]` maps parent seconds directly to
local seconds. The editor uses the same numeric keys and outgoing easing as
other tracks. Values are clamped to the local duration and quantized to local
FPS without looping. The flag `remapMuted` retains the keys while restoring
normal clip playback. Call `animation.setTimeRemap(frameId, true)` to seed
the track or resume an existing one.

The editor exposes a typed animation API. For example, this
animates a Bézier handle and renders the halfway frame onto a render surface.

```ts
const animation = editor.animation
const path = ["node", anchorId, "right", "y"]
animation.setKey(objectId, path, { time: 0, value: 0, easing: "easeInOut" })
animation.setKey(objectId, path, { time: 1, value: -80 })
animation.drawFrame(canvas, pixelRatio, 0.5)
```

Use `properties(id)` to discover available paths, current base values, types
and choices. `tracks(id)` returns a copy. `replace(id, tracks)` validates a batch
and commits it as one undoable edit. `removeKey(id, path, time)` also removes
the track when its last key is gone. Track edits preserve the base artwork.

- `transform` channels apply to the entire object. Translation and pivot
  offsets use world units relative to the original center. Rotation uses
  radians. Scale, shear, visibility and opacity apply to the painted result.
- `node` channels use world coordinates for `p` and relative offsets for
  `left` and `right`. Each has independent `x` and `y` keys. Missing handles
  start at zero. Contours can switch between open and closed.
- `layer` paths cover paint and effect properties, including gradient stops,
  texture matrices and assets, dash entries, shadows and blur. A separate
  alpha track overrides the alpha component of an animated color.
- An `appearance` key stores the serialized paint stack as a discrete value.
  It defines layer order, paint kinds and available stops. Matching `layer`
  tracks override its values. Channels missing in the current layout are
  dormant. Image assets referenced by layout keys remain in the document.
- Text width and height constrain paragraph layout. The optional style fields
  `weight`, `fontWidth` and `opticalSize` map to wght, wdth and opsz. Italic,
  kerning and ligature flags also work on individual runs. The block's
  `vertical` alignment defaults to Top.
- Images and text expose block geometry. Plain text supports content keys.
  Rich text exposes typography per run. Image references must resolve to
  document assets, including those used only by keyframes.

Tracks interpolate numbers and RGBA colors. Discrete values hold until
the next key. Outgoing easing accepts `linear`, `hold`, `ease`, `easeIn`,
`easeOut`, `easeInOut` or cubic Bézier controls `[x1, y1, x2, y2]`.
A transform X key may carry a spatial cubic in `motion`, a tuple of finite
offsets `[outX, outY, inX, inY]` relative to the start and end positions.
It applies when both position channels have the same adjacent key times.
X easing controls progress by arc length. With no spatial segment the two
channels keep their independent interpolation.

The optional object boolean `autoOrient` defaults to false. When enabled,
the sampled motion heading in parent coordinates is added to transform
rotation. Only the manual rotation offset is stored in keys.

Deleting a target removes its tracks in the same history entry. Topology changes
such as inserting points are document edits. The normal canvas, SVG clipboard
and SVG export show the base artwork. Native files preserve animation.
