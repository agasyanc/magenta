# Using Magenta

[Overview](../README.md) · [Document format](document.md) · [Roadmap](../ROADMAP.md)

## Canvas navigation

Pan with two-finger scrolling, the mouse wheel or a middle drag or Space + drag.
Pinch or hold Ctrl/Cmd while scrolling to zoom around the pointer.
Use Ctrl/Cmd with + or - to zoom around the viewport center.
Press Ctrl/Cmd + 0 or click the percentage to reset the view. The pink cross marks
the world origin. The camera resets on reload.

## Documents

Open the Magenta menu in the top left. Cmd/Ctrl+O opens local files.
Cmd/Ctrl+S downloads a .magenta copy by default. Local imports stay in the
browser until you choose to save a server copy. Undo restores the previous
document, selection and save destination. A dot in the tab title marks
unsaved changes. The status beside Animate distinguishes manual saves from
browser drafts. Hover for the destination and last save or draft time.

Undo and redo share a working history of up to 100 steps. Large drawings
can shorten that history. The editor uses a soft budget of 64 MiB for
serialized snapshots and embedded images, counting identical resources
once. It keeps the nearest undo and redo steps even if they exceed the
budget. Server version history is independent of this limit.

For very dense paths, hold Space while dragging or use Hand (H) to hide
point controls while navigating. Return to Move (V) to edit the points.

- Native .magenta files retain editable objects, text styles and images.
- SVG import reads path geometry, basic shapes and Magenta paint metadata.
  Arbitrary SVG styles, images, text, masks and effects are not restored. SVG export outlines text and
  embeds raster assets. Keep a native copy for editing.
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
[alpha.3](alpha-4-upgrade.md), [alpha.2](alpha-3-upgrade.md) or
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

## Frames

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

## Editing

Copy a selection as SVG with Cmd/Ctrl+C. Paste SVG paths or raw path data with Cmd/Ctrl+V.
Magenta preserves its own paint metadata. External SVG support is limited to geometry and basic fill rules.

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
