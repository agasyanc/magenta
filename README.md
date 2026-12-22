# Magenta

An infinite canvas built with Rails 8.1.4.1, SQLite, TypeScript, esbuild,
[Palka](https://github.com/agasyanc/palka) and CanvasKit.

The editor uses `@agasyanc/palka/ui` for toolbars, menus, typography controls,
dialogs, tooltips and notifications. The build copies Palka's CSS into Rails
assets. Magenta sets the theme in `app/assets/stylesheets/application.css`.

See the [roadmap](ROADMAP.md) for web and desktop milestones.

## Local development

Use the Ruby and Node versions in `.ruby-version` and `.node-version`,
with Bundler and npm installed. Run `bin/setup` on first launch, then
`bin/dev` for subsequent sessions. Open http://localhost:3000 in a modern
browser with WebGL enabled. CanvasKit's WASM binary is served locally.

Pan with two-finger scrolling, the mouse wheel or a middle drag or Space + drag.
Pinch or hold Ctrl/Cmd while scrolling to zoom around the pointer.
Use Ctrl/Cmd with + or - to zoom around the viewport center.
Press Ctrl/Cmd + 0 or click the percentage to reset the view. The pink cross marks
the world origin. The camera resets on reload.

## Checks

```sh
npm run build
npm run typecheck
npm test
bin/rails test
```

Released under the [MIT license](LICENSE).

## Documents

Open the Magenta menu in the top left. Cmd/Ctrl+O opens local files.
Cmd/Ctrl+S downloads a .magenta copy by default. Local imports stay in the
browser until you choose to save a server copy. Undo restores the previous
document, selection and save destination. Save before closing the tab.
There is no autosave yet.

- Native .magenta files retain editable objects, text styles and images.
- SVG import reads path geometry, basic shapes and Magenta paint metadata.
  Arbitrary SVG styles, images, text, masks and effects are not restored. SVG export outlines text and
  embeds raster assets. Keep a native copy for editing.
- PNG, JPEG, WebP and GIF open as image objects. UTF-8 TXT opens as text.
- Server files → Save new copy creates a SQLite record and makes that record
  the active save destination. Opening an existing server file does the same.
  A stale update fails instead of overwriting another tab's changes. Use
  Download .magenta copy for a local backup. Server writes are limited to
  32 MiB per serialized document.

The server workspace is identified by an encrypted browser cookie. There
are no accounts or cross-device recovery. Clearing cookies or changing the
Rails secret can remove access to stored files. Anyone who can reach the
app can create a workspace. Before public deployment configure authentication,
rate limits and storage quotas at the deployment boundary. Run
`bin/rails db:prepare` when upgrading an existing installation.

Storage adapters in `app/javascript/files/storage.ts` move named blobs.
Formats in `app/javascript/files/formats.ts` convert those blobs to native
documents and optionally export them. New importers can register a file
extension without changing the Rails controller or editor interactions.

Version 12 reads versions 1 through 11 and uses JSON with a `format` marker (`magenta`), `version`, document
`id`, `name`, an ordered `objects` array (back to front) and an
`assets` array for embedded originals. Image objects reference a shared
asset ID and store their center, dimensions, rotation in radians and optional
vertical reflection or shear. Each vector object has a
stable ID, type `vector`, paint settings and one or more paths. Each path
stores its closed flag and ordered anchors. Positions are in world units,
with Bézier controls stored as offsets from their anchor. The camera, tools,
selection and undo stack stay in the editor session.

### Frames

Press **F** and drag to draw a frame. Hold Shift for a square or Alt to
draw from the center. A click creates a 100 × 100 frame. Drawing around
existing objects adopts fully enclosed siblings. Frames can nest.

- Use **Cmd/Ctrl+Alt+G** to wrap the selection and **Cmd/Ctrl+Shift+G**
  to remove a frame while keeping its contents.
- Drag the name above a frame to move it with its children. Select a child
  directly to edit it. Dragging its center across the frame boundary changes
  its parent. Resizing a single frame keeps child geometry in place.
- The Frame panel edits name, width, height, background color, opacity and
  **Clip content**. Clipping is on by default and also applies to SVG and PNG.
- Delete removes the full subtree. Alt-drag and Cmd/Ctrl+D duplicate it.
  Copy and paste use editable frame data in browsers that preserve custom
  clipboard formats, with SVG as the plain-text representation.

Version 12 stores a frame as a block with a name, background color and clip
flag. Children reference a frame by `parentId` and keep world coordinates.
The object list stores each frame followed by its descendants in paint order.

### Animation data and frame sampling

Version 11 adds optional `tracks` to each object. Time is in seconds, independent
of playback FPS. Each track targets one property. An object's ID and the path
form a Palka `PropertyAddress`. Nested IDs belong to the object, so a duplicate
can keep its internal paths. Reordering points or paint layers preserves their
addresses. Reversing a contour swaps its left and right handle channels.

The editor exposes a TypeScript API for a future timeline. For example, this
animates a Bézier handle and renders the halfway frame onto a CanvasKit canvas.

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

Palka tracks interpolate numbers and RGBA colors. Discrete values hold until
the next key. Outgoing easing accepts `linear`, `hold`, `ease`, `easeIn`,
`easeOut`, `easeInOut` or cubic Bézier controls `[x1, y1, x2, y2]`.
Deleting a target removes its tracks in the same history entry. Topology changes
such as inserting points are document edits. The normal canvas, SVG clipboard
and SVG export show the base artwork. Native files preserve animation.

## Editing

Copy a selection as SVG with Cmd/Ctrl+C. Paste SVG paths or raw path data with Cmd/Ctrl+V.
Only path geometry and basic fill rules are imported.

Use **Cmd/Ctrl+Shift+C** or **Magenta → Copy selection as PNG** to copy selected
objects as one transparent image. The editor includes entire objects, even when
only some anchors are selected. It trims empty outer pixels and renders at one
pixel per document unit regardless of zoom. Large selections scale down to fit
8192 pixels per side and 16 megapixels. Image clipboard access requires HTTPS
or localhost and browser permission.

Bindings use physical keys. Mod means Cmd on macOS or Ctrl. Use H for
the hand or hold Space temporarily. With the hand, Mod-click zooms in,
Mod-Shift-click zooms out and Mod-drag fits a rectangle.

### Appearance

Select a vector to edit its fills and strokes. The top row paints last.
Click a layer name to toggle visibility. Arrows reorder layers. Each layer has
a color, opacity and blend mode. Stroke widths use document units. When stacks differ,
only shared layers are shown, matched from the top by kind. Reorder layers
when their stacks match. Bracket keys adjust the top visible stroke.
The text toolbar colors a block, selected characters or the next typed text.
Color inputs accept hex, RGB and a separate opacity percentage. Editing RGB
preserves the alpha of each target. Native files retain editable layers.
SVG draws each visible layer separately and outlines text with its colors.

### Effects

Select one or more vectors and click **+ Effect** in Appearance. Drop shadow
and Inner shadow use X and Y offsets, blur radius, color and opacity.
Layer blur softens the whole painted shape. The radius is in document units
and corresponds to twice the Gaussian standard deviation.

Effects run from bottom to top after all fills and strokes. Click Effect to
toggle visibility, use the arrows to reorder or × to remove. Native files retain
editable effects and SVG export uses filters.

### Stroke settings

Each stroke has its own settings in Appearance.

- Position places the stroke inside, centered on or outside a closed shape.
  If any contour is open, the stroke stays centered.
- Cap sets the ends of lines and dashes to Butt, Round or Square.
- Join sets corners to Miter, Round or Bevel. The miter limit controls when
  sharp corners switch to a bevel.
- Line offers Solid, Dashed, Dotted and Custom. Offset shifts the pattern
  along the path. For Custom, enter alternating dash and gap lengths separated
  by spaces or commas. Odd-length lists repeat twice, as in SVG.
  Try `40 24 0 24` with Round caps for alternating dashes and dots.

### Image fills and patterns

In Appearance choose Image or Pattern on a fill or stroke. Choose a file,
pick an image from the document or drop an image on the layer. Dropping
on the canvas creates an independent image. The document shares identical
image data across objects. Replace changes the selected layer's source.

- Image supports Cover, Contain, Stretch and Original size. Changing the fit
  resets the manual transform. Pattern repeats on both axes, X, Y or neither.
- Select a single vector. Press I for the top visible bitmap layer, or use
  Edit on canvas on a specific layer. The frame outlines one image or tile.
- Drag to pan, drag a square corner to scale, or hold Alt/Option to scale
  about the center. Rotate with the round handle. Shift snaps to 15°.
  Arrow keys nudge the paint. Reset restores the default transform.
- Escape cancels an active drag. Enter, Escape or Done exits editing.
  Delete during editing removes the paint layer. Cmd/Ctrl+Z restores it.
- Magenta files, SVG exports and vector clipboard copies embed the source
  images, including portions outside the path. Crop sensitive images before
  import if those portions must stay private.

### Gradients

Select one vector and choose Linear, Radial or Conic for a fill or stroke.
G toggles the top visible gradient. It creates a linear gradient when the
selection has only solid paint. Use Edit on canvas to target a specific layer.

- Drag inside the shape to draw a new axis. White handles move the endpoints,
  center, radius or angle. Shift snaps linear and conic angles to 45°.
- Click the axis to sample and insert a stop. Drag a colored marker to change
  its position. The panel edits the selected stop's color, opacity and offset.
- Delete removes a stop while keeping at least two. Escape during a drag
  cancels the gesture. Escape or Enter exits gradient editing.
- Handles are relative to the shape's axis-aligned bounds. Native files and
  copies between Magenta documents retain editable stops. SVG exports use
  linearGradient and radialGradient. Conic paint is embedded as a PNG pattern
  with a 1024-pixel longest side, keeping the path geometry editable.

### Text

Press T and click for auto width, drag horizontally for a column with auto
height, or draw a rectangle for a fixed size. A live frame previews the block.
Switch modes in the floating text panel. Text remains visible beyond the frame.

Drag either side to rewrap text. Drag the top or bottom to set a fixed height
without scaling the type. Double-click the top or bottom for auto height, or
either side for auto width. Drag a corner to resize a fixed frame or scale
the type in an automatic mode.

Double-click inside a block or press Enter with it selected to edit it.
Escape or Cmd/Ctrl+Enter finishes editing. An empty block is removed.

Select a range while editing to change its font family, weight, size, line
height or letter spacing. Double-click a word while editing to select it.
Cmd/Ctrl+B toggles bold. With the caret alone, changes affect subsequent
typing. Outside editing, the panel applies changes to the whole block.
Alignment always applies to the block. The panel shows mixed values when
the selection spans different styles. Line height and letter spacing use
percentages of the font size. Numeric fields accept expressions such as
`+=2` and `*2` across mixed values. Enter commits the edit and Escape cancels it.

Cmd/Ctrl+Z undoes individual edits and formatting changes during typing.
Once editing ends, the session is one document history step. Text
participates in mixed selections, rotation,
Alt-drag duplication and document history.

Cmd/Ctrl+Shift+O converts selected text blocks to editable outlines. During
typing it converts the entire current block. Each visible glyph becomes one
vector object, including its inner contours. The editor switches to V with
the points ready to drag. Undo restores the original styled text.
[opentype.js](licenses/opentype.js.txt) reads the outlines from the same
font files used for layout.

CanvasKit lays out and draws the text with locally served fonts. The font
licenses are included for [Inter](licenses/Inter.txt) and
[Noto Serif](licenses/NotoSerif.txt).

### Images

Paste PNG, JPEG, WebP or GIF files with Cmd/Ctrl+V at the viewport center,
or drop files onto the canvas at the pointer. Animated images are stills.
Large images initially fit within 80% of the viewport. The original bytes
stay in the document at full resolution, encoded as base64.

- Click or drag inside an image with V to select or move it.
- Drag a corner or edge to resize. Hold Shift to maintain proportions
  or Alt to resize around the center. Cross an edge to reflect the image.
- Drag just outside a corner to rotate. Shift snaps to 45° increments.
  Shift+R turns by 90°, and Shift+H or Shift+V mirrors the image.
- Use arrows to nudge, Cmd/Ctrl+D to duplicate, Delete to remove and
  Escape to cancel a gesture.
- Shift-click images and vector points to toggle them in the same selection.
  A marquee includes fully enclosed images. Cmd/Ctrl+A selects everything.
  Drag inside the shared frame to move, or start with Alt to drag a copy.
  Resize at the edges or rotate outside a corner around the shared center.

### Drawing

- P starts the pen. Click for a corner, drag for handles. Shift places
  the next point at 45° increments or locks a handle to an axis. Alt
  separates handles. Click either end to extend it, the opposite end to
  close or a segment to split it. Backspace steps back along an open path.
  Escape between gestures starts a new contour without leaving the pen.
- B draws with a round brush. [ and ] change the diameter by 5, or 10
  with Shift. The default is 100 document units.
- R draws rectangles and L draws ellipses. Hold Shift for equal sides
  or Alt to draw from the center. Combine both for centered circles.
- Escape during a drag restores geometry and selection. Undo with Mod+Z
  and redo with Mod+Shift+Z. A completed gesture is a single history step.

### Selection and transforms

- V selects anchors and Bézier handles independently. Drag a marquee across
  paths. Shift adds to the marquee or toggles a point. Mod+A selects all.
  Tab and Shift+Tab cycle through points.
- Click a segment to select its endpoints and controls. Double-click to
  select the contour. Double-click an anchor to toggle smoothing.
  Alt-click a straight edge to add controls. Drag a curve to adjust it.
  With multiple curves selected, Shift pulls along their respective normals.
- Shift constrains movement to 45° steps. Mod disables snapping. Start a
  Mod-drag on part of an unstroked path to extrude it. Start with Alt to
  duplicate. Press Alt during a drag to detach handles.
- Arrows move by 1, Shift+arrows by 10, Mod+Shift+arrows by 100.
- Drag frame edges or corners to scale. Shift preserves proportions and
  Alt scales from the center. Start with Mod to skew (Shift snaps to 5°).
  Drag outside a corner to rotate (Shift snaps to 45°).
- At 100% zoom or higher, drag an inner circle to adjust corner radius.
  Shift rounds to tens. Alt adjusts tension. Mod limits each radius separately.
- Shift+H and Shift+V reflect the selection. Shift+R rotates clockwise
  by 90°, Alt+Shift+R counterclockwise.
- C joins endpoints or toggles closure in V. X reverses direction.
  Shift+B breaks one fully selected segment. Shift+J merges two adjacent
  anchors or open ends within 6 screen pixels, keeping the first selected point.
- Shift+X toggles stroke mode in V. [ and ] adjust the stroke by 2
  or by 10 with Shift.
- Delete or Backspace removes selected points or the active shape.
  Deleting a control removes the handle pair on its segment.
  Mod+C, Mod+X and Mod+D work on selected contour sections.
