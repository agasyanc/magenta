# Using Magenta

[Overview](../README.md) · [Document format](document.md) · [Roadmap](../ROADMAP.md)

## Canvas navigation

Pan with two-finger scrolling, the mouse wheel or a middle drag or Space + drag.
Pinch or hold Ctrl/Cmd while scrolling to zoom around the pointer.
Use Ctrl/Cmd with + or - to zoom around the viewport center.
Press Ctrl/Cmd + 0 or click the percentage to reset the view. The pink cross marks
the world origin. The camera resets on reload.

## Rulers, guides and layout grids

Use the ruler button beside the zoom controls or **Shift+U**. The rulers
show page coordinates and adapt to pan and zoom. Drag from the left ruler
for a vertical guide or from the top ruler for a horizontal guide. Hold
**Alt** for hundredths of a unit. Move a guide by its blue tab, press
**Escape** to cancel, or drag it back over the ruler it came from to remove
it. **Properties → Page guides** also accepts exact coordinates, including
negative ones. Duplicating a page creates independent guides.

Select a frame and click **+** in **Properties → Layout grids**. Stack
several grids to combine columns, rows and squares. Columns and rows
stretch between equal margins. Set their count and the gap between bands.
The square grid starts at the top left of the frame. Use **Tint** to
adjust color and opacity. **Hide** changes that grid for everyone.

The grid button or **Shift+G** toggles all layout grids locally.
Visibility of the ruler overlay is also local. Hidden references stop
snapping. Visible guides work across the page. A frame's grid provides
targets for drawing inside it and moving or resizing direct children.
Hold **Cmd/Ctrl** to bypass snapping. At low zoom, dense square grids
show and snap to a coarser subset. Guides and grids stay out of artwork
exports.

## Pages

Click **Page 1** next to **Animate**. Click a page name to switch, or use
**+ New page** to insert a blank canvas after the current page. Use the
arrows to reorder pages. **Duplicate** copies nested frames and animation
with independent object IDs. **Delete** asks for confirmation and keeps
at least one page. Undo and redo include page edits.

Switching pages remembers pan and zoom for this session, clears selection
and starts the page clock at zero. Collaborators can stay on different
pages. If someone deletes your current page, the first remaining page opens.

Save a separate copy before introducing pages if you need to keep working
in alpha.4. [Version 13](document.md#pages-and-scene-ownership) requires
an updated editor and server. Downloading a native document includes all
pages. **Export SVG** uses the current page. When the timeline is open,
SVG and **Copy selection as PNG** sample the displayed time, including
nested frame clocks. Close the timeline to export the base pose.

## Layers

Use the stacked sheets button next to the page name to open **Layers**.
The frontmost object appears first. Expand groups and frames to see their contents.
Search includes the ancestors of matching names. Clear the query before
reordering. The panel renders only the rows near the visible area.

- Click a name to select the object. Cmd/Ctrl-click toggles individual
  objects. Shift-click selects a range. A selected frame includes its
  children in transforms. In Animate, click a layer to focus its timeline.
- Double-click a name to rename it. Renaming a text layer leaves the
  actual text intact.
- Drag a row above or below another row to change paint order. Drop on
  the middle of a group or frame row to nest the layer, or on **Move to page root**
  at the bottom to detach it. The base geometry stays in world coordinates.
  Frame clipping and animation can change the visible result.
- Use the eye to hide a subtree from the canvas and image exports.
  Use the lock to keep it visible and prevent direct editing. A locked
  child still follows its parent when you transform or delete the frame.
  Unlocking or showing a frame restores its children's individual flags.

Layer changes support undo and sync with collaborators. Search and folded
branches stay local. Hiding or locking an object, or naming a non-frame
layer, upgrades a legacy document to version 13. These settings are editing
aids. Anyone with file access can still read the underlying objects.

## Parametric shapes

Choose a tool, drag to draw, then edit the shape in **Properties**. Hold
Shift for a square bounding box or a 45° direction. Alt draws from the
center. Pink controls change parameters directly on the canvas.

| Tool | Shortcut | Controls |
| --- | --- | --- |
| Rectangle | R | Width, height and [independent corners](#editable-corners) |
| Ellipse | L | Start angle, sweep and inner radius. Drag the center out to make a ring. |
| Polygon | Y | Drag the upper control horizontally to set 3–100 sides. |
| Star | S | Drag the upper control to set 3–100 points and the inside control to adjust the valleys. |
| Line | N | Drag either endpoint or set length and angle. Edit the stroke in Appearance. |
| Arrow | Shift + N | Head length as a percentage of the entire arrow and shaft thickness as a percentage of head width. |

Transforming a shape preserves its parameters. **Convert to path**
(Ctrl/⌘ + Shift + O) makes the base geometry editable as ordinary Bézier
points, including rounded corners. A free point edit that no longer fits
the shape also drops its parametric controls. Conversion removes tracks
for parameters that no longer exist. Undo restores the original.

In Animate, change the selected shape's parameters in Properties or drag a
pink control to record keys. Counts interpolate in whole steps. Line
length and angle edits key the end point. Corner radius and smoothing
are available on the timeline as point properties.

## Editable corners

Select a vector or individual corner anchors, then open **Properties → Corners**.
**R** sets the radius in canvas units. **Smooth** sets smoothing from 0 to
100%. On straight edges, 0% draws a circular arc and higher values ease
the transition into the arc. On curved edges the editor trims the original
Bézier segments and adjusts the tangent handles of the connecting curve.

Use **Independent** to edit each corner in path order. Hover a field to locate
its anchor on the canvas. **Reset** clears both parameters for the selection.
When neighbouring radii compete for a short edge, the renderer reduces
their trims proportionally. Enlarging the shape recovers the saved radii.

At 100% zoom or above, drag an inner circle on a selected corner. Hold
Ctrl/⌘ to change only that corner, Shift for steps of 10, or Alt/Option
to adjust smoothing. Select one anchor to isolate overlapping controls.
When several shapes are selected, the transform grips take priority.
The canvas hides unused corner grips with less than 8 screen pixels of
available radius. Zoom in, select one shape or use the Corners panel.
Imported circular arcs keep their existing curve and tension controls.

The original anchors and handles remain editable. The knife and segment
tools act on this underlying path. SVG exports the rendered curves and
native clipboard copies keep the parameters. Radius and smoothing are
also available as point properties in the timeline.

## Width Tool

Select a path with a stroke. If it only has a fill, click **+ Stroke**
in Appearance. Choose **Width profile** in the stroke settings.

- **Taper start** and **Taper end** narrow one end of an open path to zero.
- **Pointed** narrows both ends, or pinches a closed loop at its first anchor.
- **Bulge**, **Waist** and **Wave** vary the weight along the path.
- **Uniform** clears the profile. A modified preset shows as **Custom**.

Presets create editable points on every selected path. Press **W** and
drag across the centerline of an open or closed stroke to
create a width point. Drag either side handle to change both sides, or
hold **Alt/Option** to edit just that side. Drag the center dot along the
path to reposition it. A point on a loop can cross the first anchor. **Escape** cancels a drag.
**Delete** removes the selected width point. Removing the last one
restores a uniform stroke.

Changing the stroke weight in Appearance scales the profile. A path shares
its profile across all stroke layers. Width points stay on the original
path, even in a gap between dashes. Choose presets outside Animate.
Use [Auto Key](#animate-stroke-width) to animate individual points. Use Outline Stroke to turn the visible
profile into editable geometry. SVG export draws the expanded outline.
Save a native document to keep the width controls.

## Knife and endpoints

Press **K** or choose **Knife**. Click a segment or an interior anchor to
split the path there. Drag a straight line to cut every editable vector
it crosses in the current group or page. Hold Shift to constrain the
blade to 45° increments. Pink dots preview the cuts. Escape cancels a drag.

The pieces are open subpaths in the original layer. A plain filled shape
switches to an outline when its last closed contour opens. Custom Appearance
layers keep their paints. The editor returns to Select with the new ends
selected. Drag a coincident pair to pull one end away. Undo reverses the
entire cut in one step.

Select two anchors in the same container to use the Properties commands.

- **Join ends** (Ctrl/⌘ + J) connects two open paths or closes one.
- **Merge points** (Ctrl/⌘ + Shift + J) merges adjacent anchors or open
  ends at the first selected anchor, regardless of distance. When joining
  layers, the first selected anchor's layer supplies the appearance.
- **Shift + J** keeps the six-screen-pixel distance limit. **Shift + B**
  removes a selected segment, including its handles.

## Alpha masks

Place a shape, image, text layer or group above the artwork. Select both
and choose **Use as mask** in Properties, or press **Ctrl/⌘ + Alt/Option + M**.
The top selected layer controls the opacity of all other selected layers.
A solid black shape works just as well as a white one. An outline reveals
only its stroke. The group keeps the full bounds of its children.

- **Edit mask** selects the source inside the group. Edit its points,
  text or appearance, then press Escape to return to the group.
- **Invert** reveals the opposite area. In Layers, hide the source marked
  with a half-shaded circle to temporarily see all the artwork.
- **Release** or the same shortcut restores the layers. A main component
  stays grouped so its instances remain linked.
- To move the artwork independently, select a child in Layers. Reordering
  children keeps the mask. Moving the source out of the group or deleting
  it removes the mask.

Masks can nest. Select the whole group to copy the masked result as PNG.
SVG export preserves the mask.

## Vector effects

Select whole layers with the same parent and open **Properties → Vector effects**.
Click an effect to wrap the selection. Applying another effect wraps the
current result, so the order of the groups determines the order of effects.

| Effect | Controls |
| --- | --- |
| Blend | Interpolate shapes along a straight line or an editable path. |
| Envelope Distort | Drag the nine grid points to bend vectors, live text, images or a whole selection. |
| Offset Path | Positive distance expands a closed path. Negative distance insets it. Corners are rounded. |
| Outline Stroke | Converts the top visible stroke into a fill, including dashes, caps, joins and alignment. Width 0 follows the source. Without a stroke, the initial width is 4 px and the paint comes from the fill. |
| Mirror | Set the angle of the reflection axis in degrees and its signed distance from the source center. The default axis is vertical. |
| Radial | Set the pivot relative to the source center, total count and signed sweep. Each step rotates by sweep divided by count. |
| Repeat | Set the horizontal and vertical step and total count. |

Offset Path and Outline Stroke take one vector, live boolean or path effect.
Outline Stroke also accepts open paths. Mirror, Radial and Repeat work with
mixed selections including images, text and groups. Count includes the
original and ranges from 2 to 128. For nested repeats the renderer draws
only the source of inner effects when the combined count exceeds 1,024.

With the Move tool, select the effect group to show its pink handles on
the canvas. Drag the mirror line to move it or the ring at its end to
rotate it. Drag the radial ring to move the pivot. For Repeat, drag the
center of the first copy to change the step. The side handle adjusts
Offset Path distance or Outline Stroke width.

Hold Shift to constrain pivot or step movement to one local axis, snap
mirror rotation to 15° or round distances and widths to 10 px. The same
handles work in Animate with Auto Key. Escape cancels a drag.

Use **Edit source** to adjust the original, then Escape to leave the group.
**Release** removes the effect and returns the original layers. **Expand**
(Ctrl/⌘ Shift O) converts a path result to editable points or creates a group
of independent layers. Expansion uses the base geometry outside Animate
and can add up to 10,000 layers per action. In Animate, edit the numeric
controls with Auto Key to animate the live effect.

### Blend

Select two whole vector layers under the same parent and choose **Properties → Vector effects → Blend**.
Both shapes need the same number of contours. Pair open contours with open ones and closed
contours with closed ones. Their point counts and drawing directions can differ.

- Set **Steps** to 1–128 intermediate shapes. The default is six.
- Choose **Distance** to set a target center spacing in document pixels (default 50).
  The editor rounds the path length divided by this value to the nearest whole number
  of intervals, keeping 1–128 intermediate shapes. Both endpoints remain fixed.
  Switch back to **Steps** to use the previous count.
- **Easing** redistributes positions along the path while keeping the progression
  of shapes and colors in order. **Linear** spaces centers evenly. Choose **In**,
  **Out** or **In-out**, or drag the two handles. The dots preview the distribution.
  Focus a handle and press an arrow key for a small adjustment, or hold Shift for a larger one.
- Drag either pink handle to bend the transition. Hold **Shift** to constrain the drag to one axis.
- To use an existing path, select two closed shapes and one open path together before choosing Blend.
  The lower shape follows the start of the path and the upper one follows its end.
  The path stays editable through **Edit source**. Its stroke is hidden in the result.
- Enable **Align to path** to rotate every shape, including both endpoints, along
  the tangent. The positive horizontal axis follows the path direction. The
  original angle of each shape acts as an offset. At an exact corner the incoming
  segment determines the angle. A collapsed path leaves the angle unchanged.
- **Reverse spine** starts the transition at the opposite end of the guide.
  Easing follows the new direction. The guide, its handles and the layer order stay
  intact. With alignment enabled, shapes turn to face the new direction of travel.
- With **Align to path** enabled, set **Offset** from −360° to 360° to add a rotation
  relative to the tangent. Positive values turn clockwise. Disabling alignment keeps
  the offset for the next time you enable it.
- **Animate** records reversal, rotation offset, alignment, spacing mode, count, distance, easing and path handles.
- **Release** restores the original layers in place. **Expand** creates a group of editable vectors
  at the displayed positions and removes the guide. SVG export writes the generated vectors.

Blend mixes solid colors, gradient stops, opacity, stroke width and compatible dashes.
Textures, effects, caps, joins and stroke alignment follow the nearer endpoint.
Matching fill and stroke layers are paired from the top of each appearance stack.

### Envelope Distort

Select one or more layers with the same parent and choose **Properties → Vector effects → Envelope Distort**.
Choose a preset in the inspector to add a bend to the existing mesh.
The first choice starts at 60%. Switching presets retains the intensity.

| Preset | Shape |
| --- | --- |
| Arc | Bows the center up or down |
| Bulge | Pushes all four sides outward or inward |
| Wave | Bends the two halves in opposite directions |
| Flag | Holds the left edge still and ripples the free end |
| Fish | Tapers one end and curves the sides |
| Perspective | Narrows the top and widens the base, or reverses the taper |

Scrub **Intensity** from −100% to 100%. Zero shows the manual mesh.
**None** removes the preset and keeps all edits to points and handles.
**Reset grid** clears both. In Animate, Auto Key records the preset choice
and its intensity. For a smooth transition between different shapes,
bring intensity to zero, switch presets and raise it again.

The initial grid has three rows and three columns. Set **Rows** and
**Columns** independently from 2 to 9 points. A density change samples
the existing deformation onto the new grid. Fewer points can smooth
away detail. Undo restores the previous grid exactly.

Drag a pink point to deform the artwork. Interior points leave the
boundary fixed, so moving the center of a plain rectangle can leave
its outline unchanged. Select a point to reveal its Bézier handles.
Drag a white handle to bend the adjacent segment. Opposite handles move
together. Hold Alt (Option) to move one independently, or Shift to
constrain movement to a local axis. **Reset handles** restores automatic
tangents without moving the points.

**Hide grid** gives the usual selection handles priority for moving,
resizing and rotating the group. **Show grid** resumes mesh editing.
**Reset grid** clears the deformation and keeps the selected density.
In Animate, drag points or handles to key their coordinates. Resetting
also records keys for changed coordinates. Choose density outside Animate,
before adding grid keys. Once a point or handle has animation tracks,
the grid size is locked so keys keep targeting the same points.

For a single path or live boolean, **Expand** produces editable Bézier
curves. SVG export keeps the result vector-based. Paints and stroke widths
use the usual appearance settings. To bend a stroke's silhouette, apply
Outline Stroke first.

For images, text, frames, groups and mixed selections, one mesh bends the
composited artwork. Use **Edit source** to work on the original layers
without the warp. Edit text with Enter, then leave the group to see the
updated distortion. **Release** keeps the editable layers. **Rasterize**
(Ctrl/⌘ Shift O) replaces the group and sources with a single PNG at the
base pose. Undo restores the original group. SVG embeds a PNG for this
group only. Other layers keep their usual export format.

The temporary surface uses up to 4,096 pixels per side and about eight
megapixels total. Artwork extending more than 32 local units outside the
source bounds, such as a wide shadow, can be clipped.

## Boolean operations

Select two or more whole closed vectors or boolean groups that share
a parent. Choose an operation in **Properties**. The resulting group keeps
the original layers, their parameters, styles and animation tracks. Select
the group to switch operations without rebuilding the selection.

| Action | Result |
| --- | --- |
| Union | Every area covered by at least one layer |
| Subtract | The bottom layer with all upper layers cut out |
| Intersect | The area common to every layer |
| Exclude | Areas covered by an odd number of layers |

The lowest visible layer supplies the appearance. Change its fill, stroke
or effects to style the result. Strokes and effects do not change the
geometry used for the operation. Reorder layers to change the subtraction
base or hide an operand to temporarily omit it.

- Choose **Edit shapes**, press Enter or double-click the result. Outlines
  show the sources, including subtracted areas. Edit points or shape
  parameters, then press Escape to return to the group.
- An empty intersection remains editable in Layers. It can become visible
  after a move or during playback. Motion and shape keys on operands are
  evaluated before the group's own transform.
- **Release** ungroups the original layers. If the group loses its second
  operand, an operand opens or an incompatible child is added, it becomes
  a regular group.
- **Flatten** or **Ctrl/⌘ + Shift + O** replaces the group with a single
  editable path at its base geometry. The source layers and their keys are
  removed. An empty result cannot be flattened. Undo restores the group.
- Shift-click an operation on a new selection for an immediate path in one
  undo step. The bottom layer keeps its ID. SVG and PNG output render the
  combined result without flattening the document.

## Components

1. Select artwork and click **Component** in **Layers**, or press
   Cmd/Ctrl+Alt+K. An existing group becomes the original. Other selections
   are wrapped in a new group. Double-click its layer name to rename it.
2. On any page, choose a component in the Layers dropdown and click **Insert**.
   A linked instance appears next to the selected original or at the center
   of the view. Alt-dragging the original also creates an instance.
3. Double-click the original on the canvas to edit its contents in isolation.
   Press Escape to leave. Changes to the contents appear in every instance.
   Double-click an instance or use **Go to original** to find its source.
4. Move, resize, rotate or animate each instance separately. Artwork fits
   the instance bounds. Internal animation plays on the receiving timeline.
   The original group's own transform keys affect only its placement.
5. Use **Detach** or Cmd/Ctrl+Alt+B to convert the instance to an editable
   group. Removing the original or its page detaches surviving instances.
   Undo restores the link.

Copying a single original or instance within the same document preserves
the link when the clipboard supports native data. A different document
receives an editable group. Duplicating a page remaps links to originals
on that page and keeps references to originals on other pages.

Basic linked components require a [version 14](document.md#components)
reader and server. Keep a separate copy for older installations.

## Variants

Select a component original in **Layers** and click **Variants**.

- **Button states** creates Default, Hover, Pressed and Disabled. The
  originals start with identical artwork. Edit each on the canvas and
  use **Original** to jump between them. States are chosen manually.
- **Add variant** copies the selected original. To use artwork you already
  have, select several independent originals and **Combine as variants**.
  Their names become the initial State values.
- Name the set and edit the **Property** and **Value** columns. Names
  apply to the set, values to one original. Use **Add property** for
  another dimension such as Size. Each combination must be unique.
  **Remove from set** keeps that original and its linked instances.

Insert an instance and open **Variants** to choose its values. For example,
change State to Hover while keeping Size at Large. If that combination
is missing, the menu shows the closest available choice and lists any
other changes. For a nested instance in one copy, select its layer in
**Overrides** and use the properties under **Instance Swap**.

Switching directly within a set keeps the top-left corner, rotation,
animation and manually resized dimensions. Other dimensions follow the
new original. Overrides carry over to matching layers by hierarchy, type,
name and sibling order. Give similar layers distinct, consistent names.
Unmatched edits are dropped. Undo restores the previous state.

## Nested components and Instance Swap

To build a button with an icon, insert an instance of the icon. Select
it together with the button artwork and click **Component** in **Layers**.
You can also enter an existing original and insert an instance there.
Keep originals separate. Their instances can sit inside groups and frames
and reference components on other pages.

- **Change one copy.** Select the outer instance and click **Overrides**.
  In **Component layer**, choose the nested instance. For a deeper layer
  follow its path, such as **Button / Icon**. Pick a replacement in
  **Instance Swap**. The curved arrow restores the current default.
- **Change the default.** Select the nested instance inside the original
  in **Layers**, choose a component from the library and click **Swap**.
  Copies inherit the new choice unless they have a local replacement.
  You can also use **Swap** on a standalone instance.

When swapping between unrelated components, the slot keeps its position, dimensions, orientation and animation.
The replacement fits those bounds. A direct swap between unrelated components clears overrides on
the replaced instance. Undo restores them. A local swap leaves the
original's overrides intact. Changes targeting layers that no longer
exist are discarded. Detaching the outer copy keeps its nested instances
linked. SVG and cross-document clipboard copies contain expanded artwork.

Nested instances require a [version 16](document.md#nested-instances)
reader and server. A component cannot include itself, even indirectly.

## Instance overrides

Select one linked instance in design mode and click **Overrides** in
**Layers**, or open **Properties**. Choose a child in **Component layer**.
A dot marks layers with local changes. Changes apply to the selected
instance across all collaborators.

- Enter text and press Enter to commit. Shift+Enter adds a line and
  Escape cancels. Font, size, weight, italic, line height, tracking,
  alignment and color apply to the whole text layer.
- Choose **Replace…** or drop an image on the image row to replace a
  bitmap, image fill or pattern. The original placement stays intact.
- Adjust fill and stroke colors, individual gradient stops, opacity
  (0 to 1), stroke width, shadows, blur, frame background and clipping.
  **Hidden** controls layer visibility.

The curved arrow resets one property to the original's current value.
**Reset all** removes every override on this instance. In Animate,
a local value takes precedence over its corresponding property track.
Other channels continue playing. Detaching preserves the resolved artwork.

Without nesting, a file with overrides requires a
[version 15](document.md#instance-overrides) reader and server. Removing
the last override returns a flat component document to version 14.

## Properties

Click the sliders button beside **Layers** to open **Properties**. Select
a layer, several objects, or individual path points. Enter a value and
press Enter. Each edit is one undo step.

- **X / Y** locate the top-left corner in canvas coordinates. A single
  block uses its rotated corner and local dimensions. Paths and mixed
  selections use the canvas-aligned bounds of the selected points,
  handles and block corners.
- **W / H** resize from that corner. **Keep proportions** links both
  dimensions. A single text block reflows at the new width. Setting
  its height gives it a fixed height. Resizing a group scales its
  contents. Resizing a single frame applies its children’s [constraints](#constraints).
- **Rotation** sets a block's angle in degrees. **By** rotates paths
  and multiple objects around the selection center and resets to zero.
- Select two or more objects to align their edges or centers. With
  three or more, distribute them horizontally or vertically to make
  equal gaps while keeping the first and last objects in place.
- In **Animate**, focus a layer to edit its position offsets, scale
  percentages and rotation in its current timeline. Changes create or
  update transform keys at the playhead. Automatic motion heading
  adds to the rotation value.

## Styles and variables

Open **Properties → Styles & variables**. The library belongs to the whole
document. Switching **Theme** between **Light** and **Dark** updates linked
artwork on every page for everyone editing the file. The editor interface
keeps its own colors.

1. Select a layer, choose a **Property** and click **Save as style**.
   Both themes start with that value. Name the entry, for example
   `Surface / Primary`. To start without a selection, choose a type and
   click **New**.
2. Choose a property on another layer, pick the entry in **Library style**
   and click **Apply**. Selecting several layers shows their common
   properties. **Unlink** keeps the current value on the selected layers.
3. Edit a library value to update linked layers. For colors and numbers
   both theme values appear together. For typography and effects, edit
   the active theme or use **Copy to dark** or **Copy to light**.
   **Update from layer** takes the selected property's current value.
4. **Delete style** removes its links and leaves the current artwork in
   place. Undo restores the library and links.

| Type | Supported properties |
| --- | --- |
| Color | Text, frame backgrounds, solid fills and strokes, gradient stops and shadows |
| Number | Type size, weight, tracking, line height, stroke width, paint opacity, effect offsets and blur, layout gaps and padding |
| Typography | Whole text blocks, including font family, size, weight, slant, spacing and type settings captured from the first run |
| Effects | A vector's ordered stack of drop shadows, inner shadows and blurs |

Both theme values must fit the linked property. For example, paint
opacity accepts 0 through 1. Typography leaves text colors independent.
Explicit variables take precedence over a property in a compound style.
A direct change to a linked value releases that link. Instance overrides
and animation keys retain their own values. Layout frames reflow after
a theme change. Page duplicates share the library. Portable clipboard
artwork and SVG exports keep the resolved appearance.

### Workspace libraries

Open **Magenta → Libraries…** or **Properties → Styles & variables →
Libraries…** while signed in. The dialog uses the current Personal or
Team workspace. Switch workspaces before opening it.

1. Save a source document to the workspace. In **Publish**, enter a name
   and optional description. Check individual local styles or **Select all**.
   Review the Light and Dark columns and click **Publish version 1**.
   Each publication is a complete selection. The next publication starts
   with the styles from the previous one that are still available.
2. Open another document and choose **Browse**. Search by library name or
   description. Open a card and use **Published version** to inspect an
   earlier release. **Older versions** loads the next history page.
3. Click **Connect library**. The selected version's colors, numbers,
   typography and effects appear under **Library style**. Select a layer,
   choose a matching property and style, then click **Apply**. Existing local
   styles keep their names. Collisions receive a numbered suffix.
4. Save the destination as usual. Both themes are stored in the document,
   so the artwork remains editable offline. Changing the destination theme
   leaves the source alone. Everyone who can open the destination can read
   these copied values.
5. The catalog shows the latest and connected versions. Choose **Use
   version** to switch explicitly. Linked properties follow the new values.
   Removed styles become local and keep their links. Undo reverses the
   switch in one step. **Make local** detaches a single style and keeps
   its links. **Unlink** detaches only the selected property.

**Libraries → Updates** lists newer releases available in the active
workspace. While online, the editor checks the catalog about once a minute
in a visible tab and on focus or reconnection. A notification announces a
new release. Opening Libraries also refreshes the list.

Open a release to compare current and published names and both theme
values. Expand **Linked objects** for the page, layer name and object
number of each direct binding, including layers on other pages. The list
excludes indirect layout changes. Check individual styles or **Select all**,
then **Apply selected**. Both themes update together in one undoable edit.
Skipped changes remain available after saving and reopening. Accepting a
removal keeps the style and its links local. When replacing every style,
select at least one new style to keep the library connected. **Mark up to
date** advances a publication with identical styles. **Browse → Use
version** still switches the entire library.

**Two editors and version history.** Accepting the same new style together
creates one entry. Updates to separate styles can merge. If two versions
conflict, the first successful save stays on the server. The other editor
gets a local copy. Save that copy separately before reopening the shared
file. Restoring a document revision also restores its saved style values,
links and publication versions. A newer publication remains available in
Updates. If a collaborator changes the file during confirmation, reopen
version history and review the current revision before restoring.

**Offline and unavailable libraries.** Use saved styles and switch themes
in **Styles & variables** while offline. Reopen Libraries after reconnecting.
If access ends, the source goes to trash or you switch workspaces, Updates
shows how many connected libraries are unavailable. Existing values stay in
the document. Restoring the original source and read access makes its
versions available again. Permanent deletion removes publication history.
Use **Make local** to edit a saved style independently.

A downloaded document or package includes the copied values and source
references. Saving it in another workspace does not publish those styles
or connect a library with a matching name. Anyone with the copy can read
the values even after access to the source ends.

Publishing requires edit access and a synced source. Connecting requires
read access to the source and edit access on a server destination. A
local document can also receive a library. The source and destination
must be different files. Connections are never refreshed automatically.
See [publication and access rules](alpha-11-shared-colors.md#server-publication).

## Documents

Open the Magenta menu in the top left. **Open local file…** or Cmd/Ctrl+O
accepts both native `.magenta` documents and [`.magentapack` packages](package-v1.md).
You can also drop one package onto the canvas or file manager. Dropping
ordinary images onto the canvas still inserts them into the current scene.

| Action | Result |
| --- | --- |
| Cmd/Ctrl+S | Downloads a local copy in the current format or saves to the current server destination. New local documents default to JSON. |
| Save as .magentapack | Downloads a package and makes it the local format for future saves. |
| Export .magentapack copy | Downloads a package without changing the destination or clearing unsaved changes. |
| Download .magenta copy | Downloads the original JSON format, including embedded images, for older installations. |

Local saving uses browser downloads. The editor cannot overwrite the
file you opened. Package operations show progress. Choose **Cancel**
or press Escape to stop before the download starts or the canvas changes.
The editor validates the package and decodes images before opening it.
Recovered local drafts remember package mode.

Saved and exported packages include a 480 × 300 PNG preview of the first
page with visible layers. It fits the artwork independently of zoom, pan,
selection and the current page. Empty documents have a transparent preview.

To move a package to a workspace, open it locally and save a new copy in
**Server files…**. To bring it back, open the server document and choose
**Export .magentapack copy**. The server counts the expanded JSON, including
Base64 for each image ID. A small archive can exceed the 32 MiB limit even
when several IDs share one original. In that case the editor leaves the local
document open, skips the upload queue and offers local saving.

Local imports stay in the browser until you choose to save a server copy.
Undo restores the previous
document, selection and save destination. A dot in the tab title marks
unsaved changes. The status beside Animate distinguishes manual saves from
browser drafts. Hover for the destination and last save or draft time.

Undo and redo share a working history of up to 100 steps. Large drawings
can shorten that history. The editor uses a soft budget of 64 MiB for
snapshots, coordinate buffers, selection records and embedded images.
Large moves can share the unchanged part of a snapshot across steps.
The budget counts shared buffers and identical resources once. It keeps the nearest undo and redo steps even if they exceed the
budget. Server version history is independent of this limit.

During a large move, resize, rotation or skew, the editor can show the
selection as one temporary layer. Point markers disappear during the
gesture. The bounding box and snap guides remain visible. At high
magnification the preview may look softer. Release to apply the exact
transform in one history step, or press Escape to cancel.

Images, text, groups, frames and styled paths can share this preview when
they are consecutive siblings. Select a whole group or frame to include
its contents. For a single text block, corner scaling can use a preview.
Dragging a text edge still reflows the text. Resizing a single populated
frame keeps constraints and Auto Layout live. Strokes and effects can
look scaled during the gesture and return to their specified widths and
blur values when released.

For very dense paths, hold Space while dragging or use Hand (H) to hide
point controls while navigating. Return to Move (V) to edit the points.

- Native .magenta files retain editable objects, text styles and images.
- **Files → Open local file…** opens an SVG as a new local document.
  **Files → Place SVG…** inserts one file at the center of the current view.
  Paste SVG markup, a file or raw path commands with Cmd/Ctrl+V, or drop
  the SVG on the canvas to center its viewport at the pointer. Without a
  viewport the anchors determine the center. Undo removes the insertion in
  one step. Longer imports show **Import SVG** with the file name, stage
  and progress. During XML parsing the count shows elements read so far.
  Choose **Cancel** or press Escape to stop before the
  document changes. The next import can restart offline in the loaded tab.
- Open preserves an explicit SVG viewport as a transparent frame. Nested
  SVGs and referenced symbols have their own frames. Move selects the
  inserted top-level objects together. Double-click a group to edit its
  children. Individual paths keep editable points and handles. Each local
  `<use>` is an independent copy. Editing it leaves the other copies intact.
- SVG fills, strokes and gradients open in **Appearance**. Import resolves
  inherited colors, currentColor, inline styles and simple embedded selectors.
  Stroke caps, joins, miter limits, dash spacing and offsets remain editable.
  Group opacity applies once to overlapping children.
- Choose **Edit on canvas** to change a linear or radial gradient. Drag its
  endpoints or stops. An offset focus appears as a pink dot away from the
  radial center. Drag it to change the focus. The native file retains
  elliptical gradients and their focal points.
- Embedded PNG, JPEG, WebP and GIF images become editable image objects.
  Slice cropping uses a transparent frame. Identical images share storage.
  The editor skips external image URLs and never downloads fonts from SVGs.
- Select an imported text block and press Enter to edit it. Inline spans
  retain formatting. Positioned spans become separate blocks. Missing fonts
  use Inter or Noto Serif. Text converted to outlines stays editable as paths.
- Local SVG `clipPath` references become [alpha masks](#alpha-masks).
  Choose **Properties → Edit mask** to change the clipping shape. **Release**
  restores the underlying objects.
- External styles, SVG masks, text on paths and effects may be lost. Repeating
  gradients and nonuniform stroke scaling are approximated.
  When a partial import dialog appears, review the omissions
  and choose **Import supported layers** or **Cancel**. Keep a native copy
  for editing.
- PNG, JPEG, WebP and GIF open as image objects. UTF-8 TXT opens as text.
- Server files → Save new copy creates a server record and makes that record
  the active save destination. Opening an existing server file does the same.
  A stale update fails instead of overwriting another tab's changes. Use
  Download .magenta copy for a local backup. Server writes are limited to
  32 MiB per serialized document.

With `bin/dev`, the local Personal profile owns new server files. On a
regular Rails server guests can edit and download locally. New guest server
storage is disabled by default. Choose **Sign in** to access an [account](accounts.md).
Use [instance settings](architecture.md#settings-and-setup) to configure access.

### Upgrading an existing installation

Follow the upgrade and rollback guide for your starting version,
[alpha.10](alpha-11-upgrade.md),
[alpha.9](alpha-10-upgrade.md), [alpha.8](alpha-9-upgrade.md), [alpha.7](alpha-8-upgrade.md), [alpha.6](alpha-7-upgrade.md), [alpha.5](alpha-6-upgrade.md), [alpha.4](alpha-5-upgrade.md), [alpha.3](alpha-4-upgrade.md), [alpha.2](alpha-3-upgrade.md) or
[alpha.1](alpha-2-upgrade.md). The steps below
cover the earlier transition to workspace storage.

1. Finish pending saves, download important documents and stop the server
   and workers before upgrading. Keep the old source revision available.
2. Back up the SQLite database and the secret used to encrypt browser
   cookies. For the default local setup, preserve `tmp/local_secret.txt`
   outside the checkout in a private location. Keep any configured
   `SECRET_KEY_BASE` or Rails credentials and their decryption key unchanged.
   Keep the same browser profile, scheme, host and port.
3. For a local checkout, update the source and run `bin/setup --skip-server`.
   It installs dependencies, builds the editor and runs `bin/rails db:prepare`.
   Leave the reset option off. Allow space for a snapshot of every stored
   document and for SQLite to rebuild tables.
4. Start `bin/dev`. In Personal mode, choose **Magenta → Server files →
   Open previous browser files and pending saves**. Confirm that the guest
   workspace opens and check a document before resuming edits. The first
   history entry is the last saved revision from the previous installation.

The workspace migration is irreversible. To roll back, stop the new processes,
keep a separate copy of the upgraded database, and restore the old source,
dependencies, database backup and matching secret together. Changes made
after the backup are absent from the restored database. Local drafts remain
in the browser. See the [first alpha audit](alpha-audit.md) for the tested path.

### File manager

Signed-in users and local Personal profiles start in the Palka file manager.
Select **Blank canvas** or press Escape to draw immediately. Bookmark
`/?canvas` to skip this screen. Guests start on the canvas. Recovery prompts
and account links take priority over the start screen.

**Recent** lists up to 50 server documents opened by this account across
personal and team workspaces. Open a card to switch to its workspace.
The list refreshes when the window regains focus, after reconnecting and
every 20 seconds while Recent is visible. The × on a card removes the
entry for this account on all devices. The document remains in its project.
Only successful opens count. Previews, saves, version browsing, guest
activity and local files stay out of this history. Documents in trash and
documents you no longer have permission to see are hidden.

From the canvas, choose **Magenta → Server files**. For [team workspaces](teams.md), select
the workspace beside your avatar first. All files starts with the most recently
modified documents. Filter by name, sort alphabetically, or select a
project, Favorites or Unfiled. Click a preview to open a document. The
browser fetches visible documents on demand and builds small previews
using the SVG exporter. A blank or unavailable preview does not prevent
opening a file.

- Press **+** beside Projects to create a project. With a project selected,
  **Save new copy** puts the new document inside it. In All files, Favorites
  and Unfiled, new copies have no project. Normal Save keeps the destination.
- Use the star to toggle a favorite. Use **•••** on a card to move, rename
  or trash the document. Renaming creates a revision. Moving and starring
  keep the current revision unchanged.
- Use **…** beside a project to rename or delete it. Deleting a project
  leaves its documents in Unfiled. Documents in Trash stay there.
- Trashing an open document leaves a local copy on the canvas. Restore
  returns its history and favorite status to the original project when
  available. Open the restored card to resume saving to that server file.
- **Delete…** and **Empty trash…** permanently remove documents and versions
  after confirmation. Empty trash includes files hidden by search. Refresh
  the manager and review the list if another tab changes trash.

Trash retention defaults to 30 days. Set `MAGENTA_TRASH_DAYS` to a positive
integer to override the instance setting. The production scheduled worker
checks hourly. Opening the file manager also clears expired documents in
the current workspace, including on installations without a worker.
Project management requires a connection. Local downloads, drafts and
queued saves remain available offline.

### Version history

Open a server file online and choose **Magenta → Version history**. Select
a revision to preview its SVG rendering, give it a name or download the
original editable file. A blank name removes the label. Save and sync any
pending changes before choosing **Restore → Confirm restore**. Restoration
creates a new revision with the selected file name and contents. If another
tab saved a newer revision, reopen the file first.

Each changed server save stores a full snapshot in SQLite, including embedded
images. History currently has no automatic cleanup. Monitor disk usage and
back up the database separately. Existing files start with the revision
available at upgrade. Local drafts and intermediate offline edits that
were never sent to the server do not appear in history.

### Offline server saves

Keep the editor open while offline. For a server document, press Cmd/Ctrl+S.
For a local document, use **Server files → Save new copy** to request an
upload explicitly. Local Save still downloads a file. The editor never
uploads local recovery drafts automatically.

The sync badge shows how many saves are waiting in IndexedDB. Further
saves of the same open document replace unsent work. After a lost response,
Magenta retries the original request before applying a newer save. Edits
made after the last Save stay in the local recovery draft.

The queue runs on reconnect, on return to the tab and when Magenta next
opens in the same browser workspace. Transient errors retry with increasing
delays. A closed tab cannot send updates. Loading the editor from scratch
still requires access to the server. Keep the workspace cookie and browser
storage until sync finishes.

Click the badge or open **Magenta → Server sync**. **Open copy** opens a
separate local document. **Download** saves a portable copy. If another
editor has changed the server version, automatic retries stop. Choose
**Save as new** to keep both versions or download your work before choosing
**Cancel sync** to drop the pending upload. Cancellation cannot recall a
request already received by the server.

### Recovery drafts

The first edit starts an IndexedDB write immediately. Subsequent edits are
batched for up to 400 ms. Drafts include embedded images, animation and text
being typed. Each open file session has its own draft. Drafts stay in this
browser profile on this origin. They do not update a server file.

The recovery list follows the signed-in account across its workspaces.
Sign back in with the same account and browser profile to recover edits
after a session ends. Guest drafts and older drafts without account
information remain in the guest recovery list where guest editing is
available. Local browser storage is shared by the profile.

If a team update is denied after reconnecting, the queue keeps the saved
checkpoint for download. The current drawing becomes a local draft,
including edits made after that checkpoint. Download a copy before closing
the tab if you have lost access to the team.

After an interruption, choose **Restore** to open a local copy, **Download**
to keep a native file, or **Discard** and confirm to remove a draft. Closing
the dialog keeps the drafts. Return through **Magenta → Recovery drafts**
or click the status beside Animate. A recovered server document opens as a
local copy to avoid overwriting newer work.

A durable queued save replaces its matching draft in browser storage. Local
Save marks the document clean when the browser starts a download. Check
that it finished, since the browser cannot report a cancelled download to
the editor. SVG exports and downloading a separate copy leave the save
status unchanged.

Changes still awaiting a write can be lost in a crash. If storage is full
or blocked, save manually. Clearing site data, private browsing and browser
storage eviction can remove drafts. Anyone using the same browser profile
on this site may be able to open them.

## Shared drawings

[Team files](teams.md#live-editing) automatically share changes with other
participants. Open the same document from the same workspace to draw together.
Use Cmd/Ctrl+Z to undo your own action. A conflicting local copy can be
downloaded or saved as a new document.

## Comments

Open a saved server file with your account or the local Personal profile.
Press **M** or choose the speech bubble. Click the canvas to start a thread.
When targets overlap, the list starts with the frontmost object and includes
frames under the pointer. Choose **Canvas** for a fixed point. **Post comment**
or Cmd/Ctrl+Enter sends the message. Escape closes the dialog or leaves
comment mode. Hold Space and drag to pan.

Select a numbered pin to read and reply. The list also centers the view
on a discussion. **Resolve** hides a thread from the open list. Choose
**Show resolved** and **Reopen** to continue it. Viewers can read discussions.
Commenters and higher roles can participate and resolve or reopen them.

Pins follow object transforms. If a target is missing, the pin falls back to
the original canvas point. Save new objects before commenting so other
participants can see them. Comments require a connection. The list and the
open thread update when someone posts, replies, resolves or reopens a thread.
A reply in progress stays in its field. When the live connection drops, the
editor checks for changes every 15 seconds while visible.

Discussions belong to the server file across version restores. Exports,
downloads and new copies omit them. Moving a file to trash hides discussions
until restoration. Permanent deletion removes them.

## Groups

Select objects and press **Cmd/Ctrl+G** or click **Group** in Layers.
A group has no background or clipping. Its bounds follow the contents.
Groups can contain other groups, frames, paths, text and images.

- Move, resize, rotate or reflect the selection as one object. Alt-drag or
  Cmd/Ctrl+D copies the whole tree and reuses the same image originals.
- Double-click a group on the canvas or press Enter with it selected to
  isolate it. The area outside its bounds dims. Select a child in Layers
  to edit it directly. Drawing and Select All stay inside the current group.
- Press Esc or click the group name above the tools to return one level.
  Isolation stays local to your editor. Removing the last child removes
  the empty group.
- **Cmd/Ctrl+Shift+G** or **Ungroup** removes the selected container and
  keeps its children, their base geometry and their own animation tracks.
  Tracks on the removed group disappear with it. Undo restores them.

In Animate, select a group to key its transform or opacity. Its children
inherit the surrounding clock. Use a frame for an independent timeline.
Creating a group upgrades the document to version 13.

## Auto layout

Select a frame and press **Shift+A** or click **Add auto layout** in
**Properties**. An existing frame keeps its dimensions. Selecting artwork
or several layers creates a new frame that hugs the selection. The initial
direction and order follow the positions of the selected objects.

- Choose **Horizontal** or **Vertical**. **Gap** is the distance between
  neighbors. Set the four **Padding** fields for the left, right, top and
  bottom edges. The nine dots align the contents inside the padded area.
- Drag an item past another on the canvas or reorder the layers in
  **Layers**. Hidden children take up no space. Groups and instances
  occupy one slot each. Nest layout frames to combine rows and columns.
- Choose sizing independently for width and height in **Properties**.
  **Fixed** keeps a dimension. **Hug** fits a layout frame to its visible
  children, gaps and padding, or fits text to its contents. **Fill** is
  available on direct children. Along the flow, Fill items split the
  remaining space equally. Across it, they span the available dimension.
- Choosing Fill inside a hugging parent fixes the parent's current size
  on that axis. Choosing Hug on the parent fixes its Fill children there.
  For wrapping text, use Fill width and Hug height. Entering a dimension
  manually switches that axis to Fixed.
- **Remove** keeps the frame and the current positions. Direct children
  of ordinary frames use [constraints](#constraints) again.

For a toolbar, select the buttons and press **Shift+A**. Choose Horizontal,
set a fixed width, keep Hug height and choose middle left alignment. Give
the title Fill width to keep the controls together at the right edge.

## Constraints

Select one or more direct children of a frame and open **Properties**.
Use the pin diagram or choose a rule independently for each axis.
A mixed selection shows **Mixed**. Changing one axis preserves each
object’s setting on the other axis.

| Horizontal | Vertical | When the parent resizes |
| --- | --- | --- |
| Left | Top | Keep the starting margin and size. This is the default. |
| Right | Bottom | Keep the ending margin and size. |
| Center | Center | Maintain the offset from the frame center. |
| Left & right | Top & bottom | Keep both margins by stretching the object. |
| Scale | Scale | Resize and position proportionally to the frame. |

For a button in the lower right, choose **Right** and **Bottom**.
For a heading that wraps as the frame narrows, choose **Left & right**
and **Top**. In the diagram, turning on the opposite edge pins both.
Turn off one of the two pins to keep only the other.

Drag an edge or corner, or enter dimensions in **Frame** or **Properties**.
Hold **Cmd/Ctrl** during a resize drag to leave the artwork in place.
Axes follow the parent’s rotation. Groups and instances resize as a unit.
Nested frames apply their own children’s rules recursively. Text wraps
within its new box and retains its font size. Constraints apply to a
single frame resize. Scaling a multi-selection or animating a transform
still transforms the entire selection.

## Frames

Press **F** and drag to draw a frame. Hold Shift for a square or Alt to
draw from the center. A click creates a 100 × 100 frame. Drawing around
existing objects adopts fully enclosed siblings. Frames can nest.

- Use **Cmd/Ctrl+Alt+G** to wrap the selection and **Cmd/Ctrl+Shift+G**
  to remove a frame while keeping its contents.
- Drag the name above a frame to move it with its children. Select a child
  directly to edit it. Dragging its center across the frame boundary changes
  its parent. Resize the frame to apply [constraints](#constraints).
- The Frame panel edits name, width, height, background color, opacity and
  **Clip content**. Clipping is on by default and also applies to SVG and PNG.
- Delete removes the full subtree. Alt-drag and Cmd/Ctrl+D duplicate it.
  Copy and paste use editable frame data in browsers that preserve custom
  clipboard formats, with SVG as the plain-text representation.

## Export artwork

Open **Magenta → Export…**. The panel captures the current page and
displayed animation time. Reopen it to include subsequent edits.

- Choose **Current page**, **Selection** or a visible **Frame**. A single
  selected frame is the default. Frame export keeps transparent margins
  and clips to the frame even when Clip content is off.
- Pick 1×, 2× or 3×, or enter a scale, width or height. Press Enter or
  leave the field to update the preview. Width and height stay proportional.
  Raster files are limited to 8,192 px per side and 16,777,216 pixels
  overall. SVG uses the chosen dimensions with the original logical viewBox.
- **Transparent** leaves unpainted areas clear. **Color** adds a background
  behind the artwork. Use the picker, hex value and opacity to adjust it.
  The frame's own fill remains part of the artwork.
- Edit the file name and choose **Download** for the selected format. The panel
  shows the file dimensions and encoded size. Export works offline and leaves
  the current save destination and undo history intact.

The preview displays the encoded file by default. For SVG files over 2 MiB
or 16,777,216 pixels, **Scene preview** shows a raster rendering of the
same artwork. Choose **View SVG** to inspect the actual file in the browser.
Complex filters may make this slower. **Download** saves the full SVG in
either view.

The preview reports preparation, drawing and encoding separately. Its bar
tracks objects drawn during rendering. Choose **Stop preview** to interrupt
the current job and **Retry** to rebuild the same snapshot with the selected
settings. Closing the panel discards the snapshot. Changing quality or
switching formats with the same scale and painted background reuses the
last raster. JPEG applies its default white background during encoding.

On browsers with module workers and OffscreenCanvas, rendering and encoding
run in a dedicated worker. The editor keeps its renderer and font resources
available for offline retries in the same tab. On browsers without worker
canvas support, the compatibility renderer runs on the main thread and
cancellation can be delayed until a synchronous draw returns.

Choose **Multiple frames…** under **Export area** to download a ZIP.
The list starts with selected frames checked, or all visible frames on the
current page when the selection contains no frames. Use **All frames** to
toggle the list. Choose any combination of 0.5×, 1×, 2× and 3×. The
format, quality and background apply to every file.

Review file names beside each frame before clicking **Download ZIP**.
For example, two frames called Card produce `Card@2x.png` and
`Card (2)@2x.png` at 2×. The export replaces path separators and numbers
duplicate names even when they differ only in case. This leaves layer
names unchanged.

Frames render sequentially. **Stop export** discards unfinished output
and keeps the settings for another attempt. If a file exceeds the size
limit, adjust the scales or deselect its frame and retry. Each ZIP must
contain fewer than 65,535 files and fit within ZIP32 and browser Blob limits.

| Format | Output | Background |
| --- | --- | --- |
| PNG | Lossless raster | Transparent or color with opacity |
| JPEG | Photo-oriented raster, .jpg, default quality 90% | White or opaque color |
| WebP | Raster, default quality 85% | Transparent or color with opacity |
| SVG | Vector artwork with outlined text, embedded images and rasterized surface envelopes | Transparent or color with opacity |

For JPEG and WebP, adjust **Quality** from 1 to 100%. The preview and file
size update after encoding. Each format remembers its own value while the
panel is open. If the browser lacks a requested encoder, choose another
format. **Export SVG** in the menu still exports the current page directly.

## Editing

Copy a selection as SVG with Cmd/Ctrl+C. Paste SVG paths or raw path data with Cmd/Ctrl+V.
Magenta preserves its own paint metadata. Review warnings before accepting a partial SVG import.

Use **Cmd/Ctrl+Shift+C** or **Magenta → Copy selection as PNG** to copy selected
objects as one transparent image. The editor includes entire objects, even when
only some anchors are selected. It trims empty outer pixels and renders at one
pixel per document unit regardless of zoom. Large selections scale down to fit
8192 pixels per side and 16 megapixels. Image clipboard access requires HTTPS
or localhost and browser permission.

Bindings use physical keys. Mod means Cmd or Ctrl. Use H for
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
- With a width profile, Dash and Gap measure distance along the original
  centerline. Each cap uses the width at that end of its dash. Round and
  Square caps extend into the gap, so increase Gap if adjacent strokes touch.
  A zero-length dash with a Butt cap is invisible.
- On a closed path, a dash crossing the first anchor continues through the
  join. For very dense patterns exceeding 100,000 dash and gap intervals on
  one contour, the editor draws the continuous profile instead.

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

W and H set the block dimensions. Side grips reflow lines without changing
the glyph size. Top, Middle and Bottom position the paragraph inside a fixed
height. The variable axes are independent of the block dimensions.

- Both families support weight (`wght`, 100–900) and italic faces.
- Inter supports optical size (`opsz`, 14–32).
- Noto Serif supports glyph width (`wdth`, 62.5–100).
- AV toggles kerning and fi toggles standard ligatures.

Cmd/Ctrl+Z undoes individual edits and formatting changes during typing.
Once editing ends, the session is one document history step. Text
participates in mixed selections, rotation,
Alt-drag duplication and document history.

Cmd/Ctrl+Shift+O converts selected text blocks to editable outlines. During
typing it converts the entire current block. Each visible glyph becomes one
vector object, including its inner contours. The editor switches to V with
the points ready to drag. Undo restores the original styled text.
The editor uses the same local font files for layout and outline conversion.
See the [outline library license](../licenses/opentype.js.txt) and the
[sans](../licenses/Inter.txt) and [serif](../licenses/NotoSerif.txt) font licenses.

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
- [Shape tools](#parametric-shapes) include rectangles (R), ellipses (L), polygons (Y),
  stars (S), lines (N) and arrows (Shift+N). Hold Shift for equal sides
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
- When moving a selection, vector points, images, text and frames snap to
  one another within six screen pixels. Blocks use their transformed corners,
  edge midpoints and center. Mixed selections move as a unit. Frame contents
  move with their parent and do not attract it to their previous locations.
- Hold Alt (Option) and hover over another object to measure the gaps from
  the selection. Diagonal gaps show both axes. Hover over the selection or
  its frame background to see all four insets. Measurements follow the
  current animation pose. Release Alt to hide them. Alt-drag still duplicates.
- Move a whole selection between two neighboring objects to equalize the
  gaps, or extend a row or column with the same spacing. Drag a bounding
  edge to match a gap while resizing. Pink measurements show both distances
  in document units until release. Spacing compares visible siblings in
  the same frame and uses the outer bounds of a mixed selection.
- Shift constrains movement to 45° steps. Mod disables snapping. Start a
  Mod-drag on part of an unstroked path to extrude it. Start with Alt to
  duplicate. Press Alt during a drag to detach handles.
- Arrows move by 1, Shift+arrows by 10, Mod+Shift+arrows by 100.
- Drag selection edges or corners to scale. The moving edge or corner snaps
  to the same targets within six screen pixels, including during text box
  resizing and Auto Key. Shift preserves proportions during scaling. Alt
  keeps the center fixed and lets either side snap. Hold Mod after starting
  the drag to disable snapping. Start with Mod to skew (Shift snaps to 5°).
  Drag outside a corner to rotate (Shift snaps to 45°).
- At 100% zoom or higher, drag an inner circle to adjust corner radius.
  Shift rounds to tens. Alt adjusts smoothing. Mod isolates one [corner](#editable-corners).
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

## Animation timeline

Open [the example document](timeline.magenta) from the file menu and click
**Animate**. Drag across the ruler to preview a frame. The diamonds mark key
times for each animated object. The top edge resizes the panel. Use the slider
or Ctrl/Cmd + wheel over the timeline to zoom in time.

Space plays or pauses. Left and Right step one frame, or ten with Shift.
Drag the two range handles or press I and O to set playback boundaries.
Home and End jump to these boundaries. Escape cancels a drag, clears the key
selection or returns to drawing when nothing is selected.

Duration, frame rate and loop settings are saved with the document.
The playhead, zoom and playback boundaries are temporary. Pan and zoom on the
canvas while editing keys in the panel.

### Nested frame timelines

Open [the nested example](nested-timelines.magenta) and choose **Animate**.
The document moves Stage over six seconds. Stage moves Card every three
seconds. Inside Card, Tile spins once per second at 12 fps.

- Choose **Document** or a frame in the menu beside the playback controls.
  Each frame path opens its contents. Animate the frame itself in its parent.
- Frames inherit timing until you enable **Independent** or change duration,
  FPS or loop. Turn **Independent** off to inherit again. Keys keep their times.
- When editing a frame, its surroundings pause. The ruler, keyframes, Auto Key
  and playback use local seconds. A nested frame with independent timing has
  its own list of tracks. The menu shows its duration alongside its name.
- Switch back to **Document** to preview the whole scene. The editor remembers
  each playhead, playback range and zoom during the session.

### Frame playback in the parent timeline

Select a frame with contents in its parent timeline. Drag the purple strip
to shift its start. Drag the handle at the end of the first cycle to stretch
or compress playback. Both gestures snap to parent frames. Escape cancels.

**Start** accepts seconds, including negative values for a head start.
**Speed** ranges from 0.01× to 100×. At 2×, three local seconds take 1.5
parent seconds. **Reverse** starts at the last pose. Before the start the
first playback pose stays visible. After a cycle, playback loops or holds
the final pose according to the frame's loop setting.

Retiming an inherited frame gives it independent timing. The frame's own
transform still uses parent time. Opening the frame lets you edit its keys
in local seconds. **Reset** restores normal playback without changing local
timing or keys. Turning off **Independent** also clears parent playback settings.

### Time Remap

Select a frame on its parent timeline and click **Time Remap**. Two keys
initially describe the visible part of one playback cycle. The graph's
horizontal axis is parent time and its vertical axis is local time in seconds.
Drag a diamond horizontally to retime it or vertically to select a local frame.
The initial drag direction locks the axis. You can also type a local time.

Press **K** to insert a key at the playhead. A rising line plays forward,
a falling line rewinds and a flat line freezes the frame. Use **Hold** to
jump between poses or **Curve** to shape the transition. For example, set
local times 0, 2, 2 and 0 at parent seconds 0, 1, 2 and 3 to play two seconds
in one, pause for a second and rewind.

While enabled, the track replaces Start, Speed, Reverse and Loop in the
parent. Before and after the keys the nearest keyed pose stays visible.
Values are limited to the frame duration and sampled at its FPS. Open the
frame to edit its original local timeline. Switching Time Remap off restores
the clip settings and keeps the remap keys for reuse.

### Interpolation curves

Select a diamond or click between two keys on a property lane, then open
**Curve** beside the easing menu. The highlighted interval starts at the
selected key. Selecting the last key shows the preceding interval.

Drag the handles or enter X1, Y1, X2 and Y2. X is normalized time from 0 to 1.
Y is progress and can go below 0 or above 1 for overshoot. Scrub into the
interval to preview edits on the canvas. The dot follows playback.
Escape cancels a drag. A completed drag is one undo step.

Choose **Linear** for constant speed or **Hold** to jump at the next key.
Choose a continuous preset to resume editing handles. Discrete properties
always step. Custom curves are edited one interval at a time.

### Motion paths

Open **Animate**, select an object and enable **Path**. If the object has no
position keys yet, move the playhead forward and drag the object. Blue circles
mark position keys in the parent frame. Small dots divide the active interval
into equal time steps. The overlay hides during playback.

- Click a waypoint to seek to its key. Drag it to change the position.
- Click a segment to scrub to it. Drag the segment to bend it, or drag
  either of the active interval's handles for finer control.
- Shift constrains a waypoint or handle to 45° increments. Alt while dragging
  a handle mirrors the adjacent handle. Alt-click a curved segment or handle
  to straighten it. Escape cancels the gesture.
- Use **Curve** to adjust speed along the path. Editing a spatial segment
  pairs its X and Y keys and gives them a shared easing curve. Dragging
  either key in time also moves its partner. Hold intervals have no handles.
- To insert a waypoint, select Position X or Y, seek inside a curved segment
  and press K. The editor splits the path and its timing when progress is
  inside the segment.

The path shows local translation in the parent's current coordinate system.
Parent animation and changes to an object's geometry are separate channels.

### Auto orientation

Select an object in **Animate** and enable **Auto orient** next to **Path**.
The object's positive X axis follows the direction of travel in its parent.
The path overlay can stay hidden. The original artwork keeps its own angle.
Use **Rotation** or drag the rotation grip to add an angle offset, for example
90° for artwork that initially points up. Auto Key records only this offset.

At a corner the object faces the outgoing segment. During a pause it keeps
the last direction, or the first upcoming direction before motion starts.
Reversing direction turns the object around. With no movement the angle is
unchanged. Turning off **Auto orient** preserves manual rotation keys.

### Auto Key on the canvas

Open **Animate** and move the playhead to a later time. Canvas edits now
record keys automatically. Click or drag inside a shape to select or move
the whole object. Drag a side or corner of the selection to resize it or use
the round handle above it to rotate. Shift constrains movement and rotation
to 45° steps or keeps the aspect ratio. Alt scales from the center.

The first change to a transform channel after time zero also records its
original value at zero. Editing an existing key keeps its easing. Release to
record all changed channels in one undo step, or press Escape to cancel.
The base artwork stays unchanged. Drag empty canvas to pan. Recording pauses
during playback and ends when the panel closes.

### Animate a contour

Drag an anchor, a Bézier handle or a segment directly on the canvas. A straight
segment moves both endpoints. Pulling a curve edits its handles. When a selection
grip covers a point, hold Shift to grab the point or click empty canvas to
clear the transform box first. The timeline selects the edited channel.

- Shift-click adds or removes points and handles within the current object.
- Shift-drag constrains movement or the handle angle in 45° steps.
- Alt-drag a handle to detach it from its partner. Alt-drag an anchor with
  existing handles to move the anchor while keeping the handles in place.
- Alt-drag a corner without handles to pull out a symmetric pair.

Anchor coordinates and handle offsets have separate keys. Moving an anchor
with its handles leaves their offsets unchanged. The shape can be animated
inside a transformed frame. Adding or removing anchors still changes the base
contour and is done outside Animate.

### Animate stroke width

Open **Animate**, move the playhead and press **W** or click **Width** in
the timeline. If the Width Tool was already active it stays active.
Press **V** to return to moving objects and editing anchors.

- Drag a center dot along the contour to key **Position**. The timeline
  shows distance from the start as a percentage of the total path length.
- Drag a side handle to key both sides. Hold **Alt/Option** to key only
  **Left** or **Right**. Each side uses half the stroke weight as 100%.
- Drag across a stroke to add a point and record its width in one
  undo step. The new point belongs to the base profile at every time,
  which can change interpolation between its neighbors. For an existing
  profile, edit its current points to preserve the original artwork.

Each channel has its own keys and easing. The first edit after time zero
also records the initial value at zero. **Escape** cancels a drag.

To animate marching dashes, choose **Dashed** with a Dash of 20 and a Gap
of 30. Set Offset to 0, open **Animate**, move the playhead to one second
and change Offset to 50. The pattern travels one cycle while the profile
stays in place. Use a negative offset to reverse direction. Dash and Gap
also accept numeric keys. Cap changes switch at the key.

### Record appearance and text

While Animate is paused, select a vector and edit Appearance as usual.
Use **Edit on canvas** to animate the gradient axis, radius and stop positions.
Changing layer order, adding a stop or switching paint types records a discrete
Appearance key. Colors, widths, stop offsets and effect parameters interpolate
between keys. One drag creates one undo step.

Select a text block to record typography, variable axes, sizing and alignment.
Drag a side grip to animate line wrapping. A transform scale track stretches
the rendered result separately. Formatting in Animate applies to the whole
block and keeps existing run identities. Edit individual run tracks in the
timeline. Numeric axes interpolate. Font family, italic, kerning, ligatures
and alignment switch at keys.

### Create and edit keys

1. Select an object before opening Animate or choose one in the object list.
2. Choose Position X. At zero, click **Add key** or press K.
3. Move the playhead to another time, enter a new value and press Enter.
   This creates a second key. Press Space to preview the motion.
4. Click a diamond to edit its value or choose how it transitions to the next
   key. Rotation uses degrees. Scale, opacity and alpha use percentages.

K samples the current value between keys. Editing a value at an existing key
updates that key. Discrete properties hold their value until the next key.

Shift-click or drag a selection box across tracks to select multiple keys.
Drag the selection to move it, or hold Alt when starting a drag to copy it.
Mod+A selects all visible keys, Mod+D duplicates a selection and Delete removes
it. Mod+C and Mod+V copy and paste keys within the current document on their
original tracks, starting at the playhead. Conflicting edits are rejected.
A single undo reverses the entire group edit.
