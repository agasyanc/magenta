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
