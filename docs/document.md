# Document format

[Overview](../README.md) · [Editor guide](editor.md)

Storage adapters in `app/javascript/files/storage.ts` move named blobs.
Formats in `app/javascript/files/formats.ts` convert those blobs to native
documents and optionally export them. New importers can register a file
extension without changing the server controller or editor interactions.

Version 12 reads versions 1 through 11 and uses JSON with a `format` marker (`magenta`), `version`, document
`id`, `name`, an ordered `objects` array (back to front) and an
`assets` array for embedded originals. Image objects reference a shared
asset ID and store their center, dimensions, rotation in radians and optional
vertical reflection or shear. Each vector object has a
stable ID, type `vector`, paint settings and one or more paths. Each path
stores its closed flag and ordered anchors. Positions are in world units,
with Bézier controls stored as offsets from their anchor. The camera, tools,
selection and undo stack stay in the editor session.

## Frames

Version 12 stores a frame as a block with a name, background color and clip
flag. Children reference a frame by `parentId` and keep world coordinates.
The object list stores each frame followed by its descendants in paint order.

## Animation data and frame sampling

Version 11 adds optional `tracks` to each object. Time is in seconds, independent
of playback FPS. Each track targets one property. An object's ID and the path
form a `PropertyAddress`. Nested IDs belong to the object, so a duplicate
can keep its internal paths. Reordering points or paint layers preserves their
addresses. Reversing a contour swaps its left and right handle channels.

The editor exposes a typed API for a future timeline. For example, this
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
- Images and text expose block geometry. Plain text supports content keys.
  Rich text exposes typography per run. Image references must resolve to
  document assets, including those used only by keyframes.

Tracks interpolate numbers and RGBA colors. Discrete values hold until
the next key. Outgoing easing accepts `linear`, `hold`, `ease`, `easeIn`,
`easeOut`, `easeInOut` or cubic Bézier controls `[x1, y1, x2, y2]`.
Deleting a target removes its tracks in the same history entry. Topology changes
such as inserting points are document edits. The normal canvas, SVG clipboard
and SVG export show the base artwork. Native files preserve animation.
