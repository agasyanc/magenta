# Workspace libraries · alpha.11

See the [Libraries guide](editor.md#workspace-libraries) for the workspace interface.
The optional file exchange experiment below is independent of server publication.

## Portable color experiment

1. Open two different documents with `/?canvas&sharedColors`. In the first,
   select a shape and expand **Properties → Styles & variables**. Choose
   a fill color, click **Save as style** and set Light and Dark values.
2. **Publish color** downloads `shared-color.json`. It includes the source
   document and style IDs, a random snapshot ID, the name and two RGBA
   values. It includes no other styles, geometry, assets or credentials.
3. In the second document click **Load color**, choose the file and review
   both values. Click **Add color**, select a matching property and click
   **Apply**. Change the theme in this document independently.
4. Rename the source style or edit a color and publish again. Load the new
   file in the second document. Compare the swatches and choose **Update
   color** or **Cancel**. Undo restores the previous snapshot and artwork.
5. **Unlink** releases a property. **Make local** releases the style from
   its source and keeps all property links and both values. These controls
   remain available on a received style without the experiment flag.

This is manual file exchange. A publication captures the current editor
state, including unsaved edits. Anyone with the file can read or change it.
IDs distinguish snapshots but provide neither authentication nor ordering.
An older snapshot can be deliberately loaded. A copied document with the
same document ID counts as the same source. Choose a different document
for the consumer. A name collision requires renaming the conflicting style.

## Architecture audit

- [Document](../app/javascript/document.ts) stores one library per book
  starting at document version 20. Each entry contains both theme values.
  A layer stores a local style ID, a property path and its resolved value.
  Both themes travel with the file. The renderer needs no remote lookup.
- [Style actions](../app/javascript/styles.ts) intersect editable properties
  across the selection, validate all pages and apply compound styles before
  individual variables. Reconciliation releases a property after a direct
  edit. The prototype adds source metadata once per received color. Updates
  preserve the local ID and use the same all-page application pass.
- [Editor](../app/javascript/editor.ts) wraps a style action in one history
  entry. It reflows inactive pages and restores the previous state on
  validation failure. [History](../app/javascript/history.ts) and document
  serialization bypass some bulk paths whenever a library exists. Profile
  full editor commits separately before optimizing publication lookup.
- [Drawing deltas](../app/javascript/files/delta.ts) and the
  [Rails validator](../app/models/document_delta.rb) transmit the whole
  library when it changes. The server checks basic shape and nonempty color
  strings. The client also checks channels, links and source uniqueness.
  [Merge](../app/javascript/files/merge.ts) handles keyed entries and
  fields. A future remote publication needs an atomic revision check to
  avoid combining fields from different snapshots during concurrent edits.
- Installed Palka 1.5.0 supplies Color parsing and RGBA serialization,
  ColorInput and applyColorChange, Appearance layers, Button and Select.
  Hex display omits alpha, so the file carries RGBA. Registry resolves
  services by class. No published workspace style catalog, revision
  protocol or permission model was found in the installed package.
- [Portable colors](../app/javascript/shared_colors.ts) whitelist fields,
  match document and style IDs across renames and check the previously
  reviewed snapshot before replacement. The [panel](../app/javascript/style_controls.ts)
  reuses LocalStorageAdapter for explicit file selection and download.
  No shared browser store, background requests or schema migration are needed.

## Measurements

Run `node script/shared_color_benchmark.mjs` with dependencies installed.
Node 22.15.1, medians of nine runs after three warmups per case, in ms.
One linked background per frame. Update includes validation and application.
Open and save measure native JSON parsing and serialization. Disk, network,
editor history, layout and drawing are excluded.

| Frames | Color | Bytes | Open | Update | Save |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | Local | 482 | 0.050 | 0.030 | 0.023 |
| 1 | Shared | 580 | 0.047 | 0.037 | 0.024 |
| 1,000 | Local | 215,114 | 4.346 | 1.122 | 3.258 |
| 1,000 | Shared | 215,212 | 3.882 | 0.597 | 3.011 |
| 10,000 | Local | 2,170,164 | 37.113 | 5.951 | 33.653 |
| 10,000 | Shared | 2,170,262 | 38.608 | 5.975 | 33.498 |

The fixture adds 98 bytes per shared entry regardless of link count.
Actual overhead depends on ID lengths. Run `npm test` and `bin/check-styles`
to check rejection, multi-page updates, offline exchange and Undo/Redo.

## Server publication

The [Rails API](../app/controllers/style_libraries_controller.rb) is separate
from the portable prototype. Apply the migration with `bin/rails db:migrate`.
The installation schema advances to `20261229000016`. Keep a pre-upgrade
backup for rollback. The native document version is unchanged.

A saved source file owns one library. Its server-generated UUID survives
renaming, moving between projects, trash and restore. Entry IDs derive from
the library UUID, style kind and original style ID. Renaming a style or
omitting and later including it preserves its ID. Changing its kind gives
it a new ID. Identical drawings saved as different files publish independent
libraries. A version is identified by the library UUID and its positive
sequence number. File revision numbers are separate.

Use the current session, CSRF token for writes and `X-Magenta-Workspace`
on every request. Use the personal workspace key for personal files or
prefix the paths with `/teams/:team_id` and send the membership key.

| Method | Path | Result |
| --- | --- | --- |
| POST | `/server_files/:server_file_id/style_library` | Publish a complete selection, returning the new version and entries |
| GET | `/style_libraries` | One latest summary per visible source |
| GET | `/style_libraries/:id` | Latest publication with entries |
| GET | `/style_libraries/:id/versions?before=5` | Up to 50 summaries, newest first, optionally before a number |
| GET | `/style_libraries/:id/versions/:number` | Exact published version with entries |

Example publication request

```json
{
  "name": "Studio",
  "description": "First palette",
  "lock_version": 7,
  "base_version": 0,
  "style_ids": ["ink", "space"]
}
```

Save first. Send the source file's current `lock_version` and the last
reviewed library number in `base_version`, starting at zero. Each request
replaces the full published selection for the next version. The
[publisher](../app/services/publish_styles.rb) reads both themes from
the stored scene without downloading image originals. It accepts local
colors, numbers, typography and effects. The response includes `id`,
`server_file_id`, `number`, `source_version`, `name`, `description`,
`created_at` and ordered `entries`. Each entry has a stable public `id`,
the source `style_id`, `name`, `kind`, `light` and `dark`. Summaries omit entries.

- **201** creates a read-only snapshot and advances the head atomically.
  Saved document history and image bindings stay unchanged.
- **409** means the file or library changed. Refresh both before retrying.
- **422** rejects empty, duplicate, missing or linked selections and invalid
  publication data. Names are required, up to 120 characters. Descriptions
  are optional, up to 2,000 characters.
- **403** denies guests, incorrect workspace keys or insufficient write
  permission. **404** hides inaccessible sources, libraries and revisions.

Everyone who can read the active source can read its entire publication
history, including entries removed in later versions. Publishing requires
edit access. Project restrictions, direct grants and membership changes
apply to every request. Trashing a source hides its library. Purging
the file deletes its library and versions through foreign keys. Pruning
document history leaves publications intact. There are no version update
or deletion endpoints. The read-only model protects ordinary Rails writes.
Direct database administration remains outside this guarantee.

Run `bin/rails test test/integration/style_libraries_test.rb` for the
[API checks](../test/integration/style_libraries_test.rb).

## Libraries interface

The [Palka dialog](../app/javascript/files/style_libraries.ts) uses the active
server adapter. Requests originate from the visible catalog and file session.
No workspace keys, server URLs or session credentials go into style entries.
Each [connected style](../app/javascript/workspace_styles.ts) stores its
own local ID, both theme values and a source with library UUID, library
name, entry ID and version number. Each entry pins its own revision.
When a name collides, `publishedName` preserves the original for future
comparisons. A `partial` flag keeps skipped additions discoverable even
when every connected style already points to the new revision. The source and destination are rechecked before a switch.

The Chrome scenario in `bin/check-styles` publishes three selections in Team,
opens a second file, simulates denial on the final read, connects an older
version, binds a fill, changes theme and switches versions. It checks the
saved library and layers after reopening and taking the tab offline. The
model test also covers local name collisions, removal, invalid updates and
Undo and Redo. The Updates scenario checks notification, comparison,
direct layer references, partial acceptance, reopening mixed revisions,
then accepting a removal and an addition. Background checks read only
the authorized catalog. Publication details require an explicit review.

## Offline and workspace checks

Run `bin/check-styles` with Chrome. The lifecycle test uses a temporary
Rails database, two signed-in profiles and two teams. It compares document
snapshots and server revisions independently of the notification text.

- Connect a color at v1. Take the consumer tab offline, apply the style to
  a new rectangle, switch to Dark and queue a save. The owner changes Dark
  and publishes v2. Reconnect and verify the saved rectangle still uses v1.
- Review v2, then deny the editor access to the source before applying.
  The final read fails and the destination stays unchanged. Restore the
  grant, trash the source and restore it. Check exact history reads at
  each transition.
- Export a package and reopen it offline. Save a copy in another team
  where the same source document ID, style ID and library name exist with
  a different color at v3. Verify both themes, local bindings and the
  original library UUID. Watch for unexpected publication detail requests.
- Purge the source, switch the copy to Light, check the Personal catalog
  and reopen the Studio consumer. The original consumer retains Dark.

The browser test simulates offline operation in an already loaded editor.
It does not cover launching an uncached editor without a network connection.
The Rails integration suite separately checks membership, project grants,
personal credentials and permanent removal of version rows.

## Concurrent updates and history

The concurrency case in `bin/check-styles` opens one consumer in two
Chrome profiles. The test holds both PATCH requests until they share a
starting revision, then lets the first commit before releasing the second.
It requires real 200 and 409 responses from Rails and compares downloads
from both editors with the server document.

- Both editors accept v2 including the same new color. Newly connected
  styles derive a local key from the publication entry ID. That ID already
  includes the library identity. A numbered suffix protects detached
  copies. Existing local IDs and layer links stay intact.
- After restoring the v1 document, one editor accepts Brand and the other
  accepts Gap. Both changes converge. A third style stays pending until
  explicitly accepted.
- If the document changes during restore confirmation, the editor asks
  for a fresh review. The server also checks the revision on restore.
  A successful restore appends a document revision, retains the preceding
  snapshot and restores the original library pins on both clients.
- When two clients apply incompatible values from v2 and v3, the first
  commit remains on the server. The other canvas disconnects as a local
  copy. The test verifies both the rendered fill property and the version
  reference in the downloaded drawing.

## Layout, instances and animated PNG

Run `bin/check-styles` for the [compatibility scenario](../test/browser/style_compatibility.mjs).
The test publishes four styles through Rails, opens a prepared consumer
linked to v1 and applies v2 through Libraries → Updates. The component
definition is on another page. Its first instance inherits the new fill,
its second retains a green override and a third moves on a frame timeline.
A separate vector animates blur on the linked shadow.

| Property after the update | Light | Dark |
| --- | --- | --- |
| Inherited fill | `#324ee0` | `#f3951c` |
| Instance override | `#00aa55` | `#00aa55` |
| Row gap and left padding | 16 px | 24 px |
| Text size | 24 px | 30 px |
| Base shadow blur | 6 px | 10 px |

The Hug row width must equal the two instance widths, measured label
width, two gaps and both paddings. The test also checks the position of
the second instance and compares style bindings, overrides, component
references, tracks and timeline settings with the original snapshot.

For each theme, export a static frame and samples at 0, 1 and 2 seconds
on a 12 fps frame timeline. Reopen through the team file manager and
offline through both local formats. Decode each downloaded 440 × 200 PNG
with CanvasKit and compare every unpremultiplied RGBA channel in sRGB.
The Chrome run produced 24 identical pairs across 2,112,000 pixel
positions. Separate checks sample inherited and overridden fills, the
moving object and three different shadow edge values. The test writes
the static references to `tmp/style-proof-light.png` and
`tmp/style-proof-dark.png`. This checks one render environment and scale.

## 10,000 linked fills

Run `bin/check-performance --libraries`. The [browser benchmark](../test/browser/library_performance.mjs)
starts a disposable Team installation, publishes two versions of a color
and opens fresh Chrome processes for a local style and a library style.
Both documents have one page, 10,000 visible four-node vectors in a
125 × 80 grid and one fill binding per vector. The light color changes
from `#224466` to `#abcdef`. Only the test bundle exposes timing hooks.

- Opening starts with an in-memory native file and includes reading,
  parsing, installing the document, history and the first CanvasKit
  flush. A flush measures submission to the renderer. The display can
  present the resulting frame later.
- Update measures the editor action through the next flush. The library
  path accepts one selected entry. The benchmark separately reads the
  publication, builds the usage index and rereads the pinned revision.
  It excludes dialog rendering, user input and destination grant checks
  because the edited canvas is local.
- Save builds a native file in memory. Server write uses the full file
  through the Team adapter on localhost. A new page name each round
  forces a new revision. Readback checks the page name, revision, style,
  all 10,000 bindings and resolved colors. Downloads to disk, compressed
  packages and collaborative deltas have different costs.
- Undo and Redo use the editor keyboard handler through the next flush.
  Each step verifies the checkpoint. Repeated cycles reuse history.
  The final stress phase creates 15 more edits in one document by
  alternating the style value or switching between the two publications.
- Chrome DevTools collects garbage before each memory sample. JS heap
  and backing storage refer to the page. On macOS, RSS sums renderer
  processes in the isolated browser. These counters overlap. They exclude
  a dedicated measurement of GPU allocations and Rails process memory.

The first round includes record creation. Use medians of the next five
rounds. Raw samples, first-round timings and memory checkpoints are
written to `tmp/library-performance.json`.

### Results on Intel macOS

[Measurements and samples](performance-alpha11-libraries.json) cover Chrome
159.0.8154.113 with SwiftShader enabled on an i5-8259U. The second run used
`LIBRARY_FIRST=1 bin/check-performance --libraries` to reverse order.
Each column pools ten warm measurements across the two runs.

| Operation | Local median, ms | Library median, ms | Library range, ms |
| --- | ---: | ---: | ---: |
| Open through first flush | 401.5 | 513.5 | 410–782 |
| Apply through first flush | 628.3 | 712.0 | 575–1,039 |
| Apply including source recheck | — | 748.0 | 607–1,103 |
| Prepare native file | 105.1 | 123.7 | 101–306 |
| Prepare and save to Rails | 1,336.9 | 1,639.2 | 1,315–7,027 |
| Undo | 228.4 | 253.4 | 220–953 |
| Redo | 226.3 | 262.8 | 218–425 |

For a library update the median synchronous action occupied 617 ms.
The style pass took 214 ms and the commit including reconciliation,
serialization and history took 311 ms. Preparing the linked-object list
took 3.9 ms. Reading the publication took 37 ms and rechecking it took
40 ms. Medians are calculated independently. Timing ranges overlap,
and one server write took 6.89 s. The observed gaps include system
variability. The library added 179 bytes to a 4,166,902-byte file.

After six rounds the library tabs retained 80.5–80.9 MiB of JS heap.
After 15 additional Undo/Redo pairs they retained 80.5–81.0 MiB and
15.9–16.0 MiB of backing storage. After 15 new version switches, heap
was 70.0–70.5 MiB and backing storage reached 23.9 MiB. The largest
sampled renderer RSS was 372 MiB. Local controls reached 398 MiB.
These short runs do not establish a long-term memory bound.

### Incremental color changes

The editor reuses the committed checkpoint when a style operation begins.
For snapshots of at least 64 KiB with at least 200 affected vectors,
[bulk color history](../app/javascript/color_history.ts) prepares local
color edits, publication switches and theme changes on a detached library.
It checks each affected property before replacing any live appearance.
An affected vector must have one explicit solid fill and one color link.
Mixed property changes, layout, text and compound paints use the general
style and document validation path.

The first eligible change locates the library and resolved fill values
in the editor's serialized checkpoint. It checks the layer ID, visibility
and current color against the corresponding vector. Unchanged JSON forms
a shared template. Subsequent changes to the same set of colors reuse
that template and store the library and palette for each side of the edit.
The template stays internal. Autosave, collaboration and file adapters
receive complete snapshots in the existing format. Rebuilding the string
still depends on the size of the document. An asset-free native export
can reuse the committed result.

For local Undo and Redo the editor can replay fill changes on existing
objects while retaining paths and spatial bounds. A divergent peer edit
continues through the existing three-way history merge. Color changes
invalidate painted tiles. Links, animation tracks and overrides persist.

### Repeat measurements

[Optimized samples](performance-alpha11-libraries-optimized.json) use the
same two orders, scene and warm-up as the [baseline](performance-alpha11-libraries.json).
Each median covers ten measurements. Frame timings end at surface flush.
Validation runs inside the optimized edit, so its standalone timer reads zero.

| Operation | Library before, ms | Library after, ms | Local after, ms |
| --- | ---: | ---: | ---: |
| Open through first flush | 513.5 | 513.5 | 676.5 |
| Synchronous update | 617.3 | 26.7 | 30.6 |
| Apply through first flush | 712.0 | 83.6 | 104.9 |
| Apply including source recheck | 748.0 | 130.6 | — |
| Prepare native file | 123.7 | 24.0 | 31.8 |
| Prepare and save to Rails | 1,639.2 | 1,724.4 | 2,064.8 |
| Undo | 253.4 | 49.2 | 68.0 |
| Redo | 262.8 | 48.5 | 57.3 |

Library edits took 23.2 ms and the remaining commit took 3.4 ms.
Apply through flush ranged from 68.7 to 139.3 ms. Local updates had
an outlier at 722.5 ms. Local opening and both full saves were slower
in these runs. The Rails write alone took 1,294–2,818 ms for the library
case. The file stayed at 4,167,081 bytes.

After collection, library tabs retained 91.8 MiB JS heap and 11.1 MiB
backing storage after six rounds. Both runs measured 91.9 and 11.1 MiB
after 15 Undo/Redo pairs and again after 15 additional version switches.
Backing storage fell, but combined retained memory after the switches
rose from 93.9–94.4 to 103.0 MiB. The highest sampled library renderer
RSS was 382.8 MiB. These measurements exclude server and GPU memory.

### Server writes and inactive document history

The [full revision transport](storage.md#large-full-revisions-in-alpha11)
sends the native Blob directly for large updates. The server reuses the
validated asset list, checks each color target once and allocates sets
for duplicate paths and width samples only when required. Development
SQL logging now uses bound parameters. The timing comparison includes
that development configuration change. It cannot predict a production
speedup or the cost of a live collaboration delta.

When opening another document after a bulk fill edit, the history codec
compresses its shared template with level-one DEFLATE if the template
has at least 262,144 characters and compression saves space. This work
is synchronous and counts toward opening the next file. Returning through
history inflates the template on first use. While a session is inactive,
the draft manager can share these endpoints for the saved and current
versions. IndexedDB still receives full checkpoints. A weak revision
lookup allows evicted history to be collected.

[Raw samples](performance-alpha11-libraries-storage.json) cover the same
two orders and ten warm measurements per case as the preceding run.
All saved revisions were read back and checked for the expected page,
version, bindings and resolved fills. The initial JSON create is a warm-up.

| Operation | Library before, ms | Library after, ms | Local after, ms |
| --- | ---: | ---: | ---: |
| Open through first flush | 513.5 | 555.3 | 575.7 |
| Apply through first flush | 83.6 | 73.6 | 84.9 |
| Prepare native file | 24.0 | 20.3 | 23.4 |
| Write and receive acknowledgment | 1,700.5 | 652.9 | 756.4 |
| Prepare and save to Rails | 1,724.4 | 673.3 | 779.7 |
| Read back | 220.9 | 163.8 | 177.7 |
| Undo | 49.2 | 41.1 | 46.6 |
| Redo | 48.5 | 40.6 | 44.0 |

Library full saves ranged from 567.5 to 845.8 ms. Opening increased
by 41.8 ms at the median. The library file stayed at 4,167,081 bytes.
Both orders retained 33.4 MiB JS heap and 12.1 MiB backing storage after
six rounds, then 33.5 and 12.1 MiB after 15 Undo/Redo pairs and again
after 15 additional version switches. The combined figure fell from
103.0 to 45.6 MiB. This includes all live JS and buffers in the page.
The highest sampled library renderer RSS rose from 382.8 to 396.1 MiB,
with final readings of 341.5 and 300.6 MiB. These are point samples
after garbage collection and exclude GPU and server memory.
