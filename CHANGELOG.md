# Release notes

## 0.1.0-alpha.11 · Shared styles and variables

- Publish selected colors, numbers, typography and effects from a saved document in a Personal or Team workspace.
- Connect another document to a published version. Compare values, inspect affected layers and accept updates selectively. Both themes stay editable offline.
- Reduce memory use for bulk color edits and Undo/Redo, speed up Resize and reuse geometry when pasting the same SVG again.

**Upgrade and rollback.** Back up alpha.10 and keep the original secret separately. The migration adds two tables for libraries and published versions. Existing styles stay local until published. To roll back, restore the alpha.10 backup. Preserve later changes in a separate alpha.11 backup.

**Scope.** Libraries are limited to one workspace. Portable documents carry saved styles. Publication history and access rules require a server backup.

[Workspace libraries](docs/editor.md#workspace-libraries) · [Upgrade and rollback](docs/alpha-11-upgrade.md) · [Performance](docs/alpha-11-rendering.md) · [SVG import](docs/alpha-11-svg.md)

## 0.1.0-alpha.10 · Editable SVG import

- Open an SVG as a local document or use **Place SVG**, paste or drag and drop to add it to the current page. Undo the insertion in one step.
- Edit points, nested groups, fills, strokes, linear and radial gradients, text, embedded images and clip paths. Local `<use>` references become independent copies.
- Review unsupported content before importing. Follow progress on large files and cancel with Escape. XML parsing, geometry and paint preparation run in a background worker.

**Upgrade and rollback.** Back up your installation before upgrading. The database schema and package v1 are unchanged. Restore the pre-upgrade backup to roll back. Saving newer artwork in alpha.9 can discard object opacity, radial gradient focus and gradient transforms. Keep newer edits separately for alpha.10.

**Known limits.** Complex CSS, filters, SVG masks and text on paths can lose detail. External images and fonts are skipped. Very large imports can still pause the editor.

[Editor guide](docs/editor.md#documents) · [Upgrade and rollback](docs/alpha-10-upgrade.md) · [SVG import measurements](docs/alpha-10-svg-import.md) · [Export comparison](docs/alpha-10-export.png)

## 0.1.0-alpha.9 · Artwork and frame export

- Export a page, selection or frame as PNG, JPEG, WebP or SVG. Preview the current animation frame and adjust dimensions, scale, background and image quality.
- Download multiple frames at several scales in one ZIP. The editor preserves frame padding and resolves duplicate file names.
- Export offline or during a shared editing session. The panel captures the artwork when it opens. Reopen it to include later edits.
- Follow rendering progress, cancel an export and retry. A background worker reuses the prepared scene across formats on supported browsers.
- Update Nokogiri to 1.19.8 to address three security advisories.

**Compatibility.** The database schema, native document format and package v1 remain compatible with alpha.8. Back up your installation before upgrading.

**Known limits.** Raster output is limited to 8,192 pixels per side and 16,777,216 pixels overall. Large SVGs use a scene preview by default. Choose **View SVG** to inspect the actual file. Complex filters can slow down that view.

[Export guide](docs/editor.md#export-artwork) · [Upgrade and rollback](docs/alpha-9-upgrade.md) · [Export measurements](docs/alpha-9-exports.md)

## 0.1.0-alpha.8 · Portable documents

- Save a self-contained `.magentapack` with an editable scene, a PNG preview and a single copy of each unique image. Open packages offline from the file menu or by dragging them onto the canvas.
- Track progress and cancel an operation. Failed imports leave your current document, undo history and save destination intact.
- Export a local copy of a shared document and keep saving changes to the same server file.
- Reuse rendered tiles for previews and move packaging to a background worker. In the image benchmarks, packages took 23–62% less space than native JSON.
- Fix a timing issue that could reset a nested component selection before Swap.

**Compatibility.** Native `.magenta` JSON remains the default. Export it for alpha.7, which cannot open packages directly. The database schema is unchanged. Back up your installation before upgrading.

**Known limits.** Server copies must fit the 32 MiB expanded JSON limit. Large JSON files can open more slowly than in alpha.7.

[Upgrade and rollback](docs/alpha-8-upgrade.md) · [Package format](docs/package-v1.md) · [Measurements](docs/alpha-8-packages.md)

## 0.1.0-alpha.7 · Navigation and editing in large scenes

- Pan and zoom large scenes using cached previews. The editor restores full detail progressively and redraws affected tiles after edits.
- Move and resize large selections, nudge objects with the arrow keys and replay Undo and Redo with less waiting.
- Edit dense curves at low zoom with fewer overlapping markers. Picking still uses the original geometry.
- Recover from WebGL context loss without reloading the document.

**Performance.** On the reference machine, a scene with 6,000 distinct objects reached a median 60 FPS during pan and zoom. The first frame after resize took 17 ms. Full detail took 739 ms, down from 1,230 ms in the initial alpha.7 measurements. Individual runs ranged from 677 to 888 ms. Large scenes with many effects can still take time to settle.

**Compatibility.** Alpha.7 keeps the alpha.6 document format, database schema and server protocol. Back up your installation before upgrading.

[Upgrade and rollback](docs/alpha-7-upgrade.md) · [Measurements](docs/alpha-7-rendering.md#optimized-release-targets)

## 0.1.0-alpha.6 · Variable-width strokes and large scenes

- Press **W** to edit [stroke width](docs/editor.md#width-tool) on the canvas.
  Drag one side with Alt/Option, apply editable presets and adjust dashed
  strokes, dots, caps and dash offset.
- [Animate width points](docs/editor.md#animate-stroke-width) with Auto Key.
  Position and both sides have independent tracks. Keep the centerline
  editable or expand Outline Stroke into paths.
- Move and resize large selections using a matrix preview. The editor shares
  repeated painted layers and text layouts, stores compact geometry history
  and can send changes for just the affected objects.

**Compatibility.** Width points require native version 35. Older files
without them keep the existing version selection rules. Before upgrading,
save a backup for rollback to alpha.5. The database schema is unchanged.

**Known limitation.** Thousands of distinct shadows and blurs can make pan,
zoom, keyboard edits and the final redraw after resizing slow. On the test
machine, resizing 6,000 mixed objects reached 60 FPS during the gesture and
took 2.46 seconds to submit the final frame after release.

[Upgrade and rollback](docs/alpha-6-upgrade.md) · [Measurements](docs/alpha-6-performance.md#unique-artwork)

## 0.1.0-alpha.5 · Document organization and vector editing

- Split work into [pages](docs/editor.md#pages) with independent timelines.
  Collaborators can edit different pages of the same file. Find, lock, hide,
  reorder and group layers, then edit their properties in one inspector.
- Reuse [components](docs/editor.md#components) across pages. Override individual
  properties, swap nested instances and choose variants without detaching.
- Combine constraints, auto layout, rulers, guides and grids. Share colors,
  typography, effects and numbers through styles and light and dark themes.
- Edit parametric shapes and individual corner radii. Cut and join paths,
  mask artwork and combine shapes with live boolean operations.
- Animate [vector effects](docs/editor.md#vector-effects), including repeat,
  mirror, offset, stroke outlines, envelope distortion and blends along a path.

**Compatibility.** Alpha.5 reads native versions 1–34. Alpha.4 reads through
version 12. New features may raise the saved version. Back up before upgrading
and keep the old archive for rollback, even though the database schema is unchanged.

[Upgrade and rollback](docs/alpha-5-upgrade.md) · [Editor guide](docs/editor.md) · [Document format](docs/document.md) · [Browser and performance results](docs/alpha-5-browser.md)

## 0.1.0-alpha.4 · Continue work across devices

Signed-in users now start in the file manager and can open a blank
canvas immediately. Guests can still start drawing without an account.

- Find recent server documents across devices and workspaces. Removing
  an entry keeps the document intact. Local files stay out of this history.
- Open **Devices and sessions** to see last activity and sign out another
  browser or all other sessions. Existing alpha.3 sessions appear as they
  reconnect.
- Keep offline edits with the account that made them. If access changes,
  uploads pause and you can download a local copy. Reconnecting checks
  permissions and document revisions before syncing.

**Upgrading from alpha.3** — Pause writes, verify a full backup and keep
the original secret. Compose applies both migrations on startup. Existing
images need no conversion.

**Rollback** — Restore the pre-upgrade backup on an empty alpha.3 volume.
Keep the upgraded volume for later edits. The old backup can reactivate
revoked sessions and access grants. Reset password sessions and review
permissions before reopening access.

[Upgrade and rollback](docs/alpha-4-upgrade.md) · [Devices and sessions](docs/accounts.md#devices-and-sessions) · [Browser and performance results](docs/alpha-4-browser.md)

This is an alpha release. Keep independent copies of important work.

## 0.1.0-alpha.3 · Storage and version history

This preview reduces storage use for image-heavy documents and gives
installation owners control over version history.

- Reuse originals across documents and revisions within each workspace.
  Portable `.magenta` files still include their images.
- Inspect storage by workspace, document, history, trash and original
  in **Administration → Storage**. Check, pause and resume conversion of
  existing files and their history.
- Preview cleanup before removing versions. Automatic retention is off
  by default. Current and named revisions and all history in trash are
  protected. Unused originals get a 24-hour grace period.
- Restore installation archives with original files and verify their
  contents. Local Personal SQLite downloads embed originals.

**Upgrading from alpha.2** — Stop writes, save the original secret and
verify a full backup before upgrading. Keep the whole storage volume,
including `storage/originals/`. Schema upgrades run on startup in Compose.
Start conversion of existing documents separately in Storage. To roll
back, restore the pre-upgrade backup with alpha.2 on an empty volume.
Keep the upgraded volume for later edits.

[Upgrade and rollback](docs/alpha-3-upgrade.md) · [Storage migration](docs/storage.md) · [Administration](docs/administration.md) · [Backups](docs/backups.md)

This is an alpha release. Keep independent copies of important work.
Production proxy collaboration and email delivery still need end-to-end testing.

## 0.1.0-alpha.2 · Self-hosting and recovery

This preview adds tools for running Magenta on a single server.

- Install the web app and background worker with Docker Compose using
  `bin/install`. SQLite databases and uploads persist across restarts.
- Set up the first owner in Palka, choose Personal or Team mode and
  configure registration and guest access.
- Manage accounts, permissions for server administrators and access
  recovery from the new administration panel. Owners can review activity,
  change policies and manage backups.
- Create and verify a full backup, then restore it to empty storage.

**Upgrading from alpha.1** — Stop writes and save the original secret and
storage before starting the new application. Verify a pre-migration backup.
Rollback restores the snapshot and excludes later edits. Keep the upgraded
volume separately. The upgrade and rollback were tested with populated
Personal and Team installations.

[Installation](docs/installation.md) · [Administration](docs/administration.md) · [Backup and restore](docs/backups.md) · [Upgrade guide](docs/alpha-2-upgrade.md)

This is an alpha release. Keep independent copies of important work.
Production proxy collaboration and email delivery still need end-to-end testing.

## 0.1.0-alpha.1 · First alpha

This first preview is intended for testing with copies of your work.
[Run locally](README.md#run-locally) or open the [editor guide](docs/editor.md)
to try a drawing, import an image and animate a selection.

### Highlights

- Draw and edit Bézier paths on an infinite canvas. Arrange images, formatted
  text and nested frames. Add gradients, patterns, layered strokes and effects.
- Animate transforms, points, paints and text with keyframes. Edit easing,
  motion paths and nested frame timing directly in the editor.
- Open and save portable documents locally. Recover browser drafts, queue
  offline saves and restore named versions of server files.
- Organize files in projects, use favorites and recover documents from trash.
- Invite collaborators, set access by project or document, leave pinned
  comments and edit together with live cursors and change merging.
- Navigate large scenes with cached paths, indexed geometry and batched
  point controls. Repeated images share data in the editor's undo history.

### Before upgrading

The database migration changes document ownership and cannot be reversed
in place. Back up the database, the matching cookie secret and important
drawings. Follow the [upgrade and rollback guide](docs/editor.md#upgrading-an-existing-installation)
before running setup. Keep the local Personal listener on loopback.
Read [account setup](docs/accounts.md) before enabling Team mode.

### Known limits

- Server documents are limited to 32 MiB after serialization. Each server
  revision stores a full snapshot, including images.
- Wait for draft or sync confirmation before closing a tab. A fresh start
  still needs a connection to the server. Keep an independent backup.
- Simultaneous changes to the same point may require saving a local copy.
  Review the [collaboration notes](docs/teams.md#live-editing) before testing.
- Dense curves with many overlapping controls can slow navigation. Use the
  Hand tool to hide the controls temporarily.
- [Validation](docs/alpha-audit.md) covers a local server. Hosted production
  deployments, real email delivery and multi-server editing need further testing.

When reporting a problem, include the browser, operating system, editor mode
and steps to reproduce it. Use a synthetic document and omit account links,
recovery codes and private images.
