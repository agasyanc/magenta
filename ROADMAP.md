# Magenta roadmap

[Overview](README.md) · [Architecture](docs/architecture.md) · [Editor guide](docs/editor.md) · [Contributing](CONTRIBUTING.md)

Magenta should open straight to a canvas. A designer can keep a file on one
device, move it to a team’s own server or choose a paid, managed workspace.
The same editable document should travel between all three.

This is a working list. The order reflects current priorities. Dates, pricing
and plan limits are open questions.

## Released · 0.1.0-alpha.11 · Shared styles and variables

Publish selected styles from a design document. Apply them to two other
files in the same workspace. Publish a new palette, preview the changes
and update one file. The other file keeps its previous appearance.

### Implementation order

1. **[Style audit and portable color prototype](docs/alpha-11-shared-colors.md).**
   Tested explicit file exchange with both themes and measured model
   operations up to 10,000 links.
2. **[Server publication and history](docs/alpha-11-shared-colors.md#server-publication).**
   Publish selected styles from the current saved revision with stable IDs
   and source permissions.
3. **[Libraries in Palka](docs/editor.md#workspace-libraries).** Browse and
   publish selected styles in Personal and Team workspaces.
   Require edit access to publish from the source, read access to fetch
   entries and edit access on the destination to apply changes. Explain
   that copied values remain readable by anyone who can open the destination.
4. **[Version pinning](docs/alpha-11-shared-colors.md#libraries-interface).**
   Connect colors, numbers, typography and effects with both themes.
   Preserve local bindings on a version switch and support detaching.
5. **[Library Updates](docs/editor.md#workspace-libraries).** Announce
   newer releases, compare both themes and show linked layers. Apply
   selected styles in one undoable edit. Preserve removed entries as local values.
   Recheck permissions and the destination revision before committing.
6. **[Offline and workspace checks](docs/alpha-11-shared-colors.md#offline-and-workspace-checks).**
   Exercise queued edits, restored connections, unavailable sources,
   revoked reads and package transfers between teams.
   Prevent automatic reconnection to unrelated installations.

### Release checks

- [ ] Rename an entry without breaking links. Update one of two consumers,
      undo, redo and restore a historical version with its original values.
- [x] [Verify both themes, layout reflow, overrides and animation](docs/alpha-11-shared-colors.md#layout-instances-and-animated-png).
      Compare PNG exports after reopening server files and both local formats offline.
- [x] [Check simultaneous updates and conflicting versions](docs/alpha-11-shared-colors.md#concurrent-updates-and-history),
      denied reads, revoked access and isolation across workspaces.
- [x] [Compare 10,000 linked layers against a local style](docs/alpha-11-shared-colors.md#10000-linked-fills)
      for open, update, save, Undo/Redo and memory.
- [x] [Share serialized geometry across bulk color edits and Undo/Redo](docs/alpha-11-shared-colors.md#incremental-color-changes)
- [x] [Reduce full revision upload time and retained history across documents](docs/alpha-11-shared-colors.md#server-writes-and-inactive-document-history)
- [x] [Compare editor interactions, Resize and document switching against alpha.10](docs/alpha-11-rendering.md).
- [x] [Profile Resize from input capture and reduce first submission latency](docs/alpha-11-rendering.md#resize-follow-up).
- [ ] Recheck occasional Resize delays above 750 ms under controlled load.
- [x] [Compare SVG import fidelity, editing and performance against alpha.10](docs/alpha-11-svg.md).
- [x] [Reuse clipboard geometry and compare gradient and clip imports in alternating builds](docs/alpha-11-svg.md#paired-runs).
- [x] [Profile SVG GPU submission, garbage collection and mask preparation](docs/alpha-11-svg.md#gpu-garbage-collection-and-mask-preparation).
- [ ] Reduce clipped SVG Open latency and long frame intervals on repeated clipped Paste.
- [x] [Verify Personal and Team upgrade, backup, restore and rollback from alpha.10](docs/alpha-11-upgrade.md#rehearsal-results).
- [x] [Run browser regression, export checks and local CI](docs/alpha-11-upgrade.md#local-release-verification).

Defer shared components, nested dependencies, cross-workspace publishing
and public links. Keep existing document-only styles available offline.

## Released · 0.1.0-alpha.10 · Editable SVG import

Drop an SVG illustration onto an existing canvas, edit a point, change a
gradient and replace a label. Undo the whole insertion in one step. Open
the same file as a new document and save an editable Magenta copy offline.

### Implementation order

1. **[Audit and fixtures complete](docs/alpha-10-svg-import.md).** Compared
   17 examples including two alpha.9 exports. Measured opening, paste and
   repeated Undo, reviewed Palka 1.5.0 and proposed an adapter contract.
2. **[Shared import adapter implemented](docs/alpha-10-svg-import.md#implemented-in-alpha10).**
   Prepare editable paths, binary textures, anchor bounds and diagnostics
   offline. Preserve raw path paste and Magenta clipboard metadata.
   Limit input bytes, nesting, elements, commands and decoded pixels.
3. **[SVG geometry and hierarchy implemented](docs/alpha-10-svg-import.md#geometry-and-hierarchy).**
   Preserve viewport alignment, nested groups, transforms and paint order.
   Expand local references into editable copies with depth and size limits.
   Reject cycles. Convert rounded rectangles into editable cubic paths.
4. **[SVG Appearance implemented](docs/alpha-10-svg-import.md#svg-appearance).**
   Import inherited styles, colors, opacity, fill rules, stroke settings
   and editable linear and radial gradients. Verify stop and handle edits,
   persistence and the rendered result.
5. **[SVG content and clipping implemented](docs/alpha-10-svg-import.md#svg-content-and-clipping).**
   Import embedded raster images, editable text with styled spans and local
   clip paths as native masks. Report font substitutions and unsupported
   sources. Keep outlined text editable as paths.
6. **Palka interface connected.** Open creates a new document. Place, canvas drop and
   paste insert into the active page or isolated group. Select the inserted
   artwork together. Review known omissions before committing. Extend the
   warnings as additional SVG features become available.
7. **[Geometry worker implemented](docs/alpha-10-svg-import.md#geometry-worker).**
   Decode paths off the main thread. Show progress and stop an active
   import with Cancel or Escape. Reuse the loaded runtime offline.

### Release checks

- [ ] Compare rendered pixels and editable structure on independent examples
      and alpha.9 exports. Check nested transforms, gradients, images and clips.
- [x] Verify Open, Place, drop, clipboard, one-step Undo/Redo, cancellation
      and failure without partial objects. Check [concurrent edits and role
      changes](docs/alpha-10-svg-import.md#resilience-and-shared-editing).
- [x] Verify [offline save/reopen and draft recovery](docs/alpha-10-svg-import.md#offline-svg-recovery)
      and preserve local package and server destinations after placement.
- [x] Exercise malformed XML, scripts, external URLs, reference cycles and
      resource limits. Verify zero external requests from the imported artwork.
- [x] Measure 1,000 and 10,000 paths, [repeated imports and memory](docs/alpha-10-svg-import.md#repeated-imports-and-memory)
      after Undo and history eviction. Set latency and responsiveness targets.
- [x] [Profile SVG conversion, commit and rendering](docs/alpha-10-svg-import.md#import-phase-timings)
      separately and repeat the large scene measurements after optimization.
- [x] [Reduce cold startup time and profile serialization and first-frame
      drawing](docs/alpha-10-svg-import.md#cold-startup-and-first-frame).
- [x] [Reuse compiled CanvasKit for curves and split first-frame preparation
      into cancellable batches](docs/alpha-10-svg-import.md#compiled-module-reuse-and-frame-preparation).
- [x] [Stage vector checkpoints and batch repeated shapes on the GPU](docs/alpha-10-svg-import.md#staged-checkpoints-and-texture-strips).
- [x] [Measure 10,000 unique curves with gradients, strokes and clipping](docs/alpha-10-svg-import.md#unique-curves-and-gradient-clipping).
- [x] [Prepare gradient and stroke geometry in the worker and draw large
      SVG imports progressively](docs/alpha-10-svg-import.md#progressive-svg-rendering).
- [x] [Overlap SVG traversal, worker geometry and native path preparation](docs/alpha-10-svg-import.md#pipelined-svg-preparation).
- [x] [Parse XML in the SVG worker and measure main-thread tree assembly](docs/alpha-10-svg-import.md#worker-xml-parsing).
- [x] [Warm WebGL shaders and adapt progressive SVG drawing to measured frame time](docs/alpha-10-svg-import.md#shader-warmup-and-adaptive-drawing).
- [ ] Bring complete imports of 10,000 unique painted curves below one second.
- [ ] Reduce remaining main-thread timer gaps toward 50 ms on large imports.
- [x] [Compare editor performance with alpha.9](docs/alpha-10-rendering.md),
      including Resize accuracy and memory across 48 document switches.
- [x] [Verify Personal and Team upgrade, backup, recovery and rollback
      from alpha.9](docs/alpha-10-upgrade.md).
- [x] [Run browser regression, export checks and local CI](docs/alpha-10-upgrade.md#local-release-verification).

Defer full CSS, arbitrary masks and filter graphs, embedded web content,
animated SVG, PDF and server-side conversion. Keep shared workspace
libraries and link sharing as separate milestones.

## Released · 0.1.0-alpha.9 · Export artwork and frames

Select two frames and download both at 1× and 2× in one ZIP. Preview the
exact output size, keep transparent padding and continue editing offline.
Exporting must leave the active file, server destination and history intact.

### Implementation order

1. **[Baseline and design](docs/alpha-9-exports.md).** Measured SVG and PNG
   sizes, visible bounds on four probes, timing and sampled renderer memory.
   Compare both outputs against the live canvas when implementing targets.
2. **[Export targets implemented](docs/alpha-9-exports.md#exportplan-implementation).**
   SVG and PNG share a synchronous plan for selection, frame and page
   at the playhead. Preserve clipboard trimming and frame padding for
   file output. Verify complex alpha coverage before batch export.
3. **[Single PNG panel implemented](docs/editor.md#export-artwork).** Preview and
   download the same bytes. Set the name, dimensions, scale and background.
   Check pixel limits before allocating the surface.
4. **[Additional formats implemented](docs/editor.md#export-artwork).** Export
   SVG, JPEG and WebP for all targets. JPEG and WebP have separate quality
   controls. Verify the encoder output before offering the download.
5. **[Batch frame export implemented](docs/editor.md#export-artwork).** Select frames and scales, preview generated names,
   resolve collisions and stream a ZIP with progress and cancellation.
   Render sequentially to bound memory. Keep settings local for this release.

### Release checks

- [x] [Compare decoded pixels and dimensions](docs/alpha-9-exports.md#frame-export-fidelity) at 0.5×, 1×, 2× and 3×. Cover
      transparent margins, shadows, text, image fills, nested components,
      masks and an animated frame. Use tolerances for lossy output.
- [x] [Export 100 frames at two scales and verify all 200 entries](docs/alpha-9-exports.md#batch-regression). Measure
      peak memory and UI responsiveness. Test oversized requests, failure,
      cancellation and retry without stale files or retained render surfaces.
- [x] [Verify offline and concurrent export](docs/alpha-9-exports.md#concurrent-edits-and-recovery),
      Undo/Redo, drafts and save destinations.
- [x] Measure preview latency and retained dialogs across repeated exports
      on large documents. Compare quick commands with alpha.8.
- [x] [Move panel and batch raster exports to a worker](docs/alpha-9-exports.md#worker-measurements)
      with progress, cancellation and reuse of the prepared scene.
- [x] [Optimize the first PNG and large SVG previews](docs/alpha-9-exports.md#optimized-first-preview),
      limit worker caches and measure peak renderer memory and the switch to WebP.
- [x] [Compare editor performance with alpha.8](docs/alpha-9-rendering.md),
      including Resize accuracy and memory across 48 document switches.
- [x] [Verify upgrade, backup, recovery and rollback from alpha.8](docs/alpha-9-upgrade.md)
      in Personal and Team installations with existing data.
- [x] [Run browser regression and local CI](docs/alpha-9-upgrade.md#local-release-verification).

Defer richer SVG import, PDF, server conversion jobs and animation file
formats until the still-image workflow is reliable.

## Released · 0.1.0-alpha.8 · Portable documents with separate assets

Open an image-heavy file offline, edit it and send a single self-contained
copy to another device. Preserve the existing [JSON format](docs/document.md)
as the default and keep an explicit export path for alpha.7 users.

### Implementation order

1. **Measure first.** [Prototype and baseline](docs/alpha-8-containers.md)
   cover Bloom, a 10 MiB original, repeated references, duplicate and
   distinct originals and a 6,000-object scene. The [streaming experiment](docs/alpha-8-compression.md)
   compares four compression levels. The [persistent worker experiment](docs/alpha-8-session.md)
   compares binary originals, worker serialization and repeated saves.
   The [incremental experiment](docs/alpha-8-incremental.md) covers scene
   and resource changes between saves. The [indexed update experiment](docs/alpha-8-indexed.md)
   checks the 5 ms single-edit dispatch target. See the production adapter results below.
2. **Package v1 frozen.** The [`.magentapack` specification](docs/package-v1.md),
   [manifest schema](docs/package-v1.schema.json) and [reference file](test/fixtures/files/package-v1.magentapack)
   define the ZIP layout, native scene, shared originals and optional PNG preview.
3. **Local read and write integrated.** The [async adapter](app/javascript/files/package.ts)
   runs in a persistent worker. The editor stages CanvasKit decoding
   before switching documents. See [measurements with validation and previews](docs/alpha-8-packages.md).
4. **Editor connected.** [Package operations](docs/editor.md#documents)
   support picking, dropping, saving, exporting and cancellation.
   [Browser checks](test/browser/packages.mjs) cover offline use, recovery
   and keeping the server destination when exporting a copy.
5. **Previews and server boundaries verified.** Package saves render a
   PNG preview. Two browser profiles transfer a 1,024-object document
   through Team storage and reopen the exported package offline. The
   32 MiB expanded JSON limit is checked before queueing a server copy.
   Larger uploads and third-party conversion jobs remain separate work.

### Release checks

- [x] [Measure validated packages and preview generation](docs/alpha-8-packages.md).
      Image workloads saved 23–62% of file size. [Incremental previews](docs/alpha-8-previews.md)
      reduced Mixed preview time after a move from 1,657 to 46 ms.
      [Viewport tile reuse](docs/alpha-8-tiles.md) reduced the Mixed first
      preview from 1,858 to 176 ms and first save from 2,195 to 498 ms.
      Uncovered scenes still require direct rendering.
      [Worker PNG encoding and batched preparation](docs/alpha-8-save-latency.md)
      reduced the median longest page timer gap during first save on
      Mixed from 88.3 to 23.7 ms. The full save took 502 ms.
- [x] [Round-trip two pages](test/browser/package_compatibility.mjs) with
      nested components and overrides, image fills, text, variable-width
      animation and nested timelines. All 16 captures matched pixel for
      pixel in Chrome. The alpha.7 document codec reserialized the exported
      JSON byte for byte.
- [x] [Verify rejected files and interrupted operations](test/browser/packages.mjs)
      preserve the current document, Undo/Redo, IndexedDB drafts and
      local or Team save destination.
- [x] Exercise [local → Team → local and offline recovery](test/browser/packages.mjs),
      [version restore, concurrent edits and access revocation](test/browser/package_team.mjs)
      with two browser profiles.
- [x] [Compare editor performance with the alpha.7 tag](docs/alpha-8-rendering.md).
      Resize reached full detail in 443–455 ms. Both builds retained
      9.3 MiB of JS heap after 48 document visits. Track slower large
      JSON opens and higher mid-run renderer RSS on alpha.8.
- [x] [Rehearse Personal and Team upgrade, backup, restore and rollback
      from alpha.7](docs/alpha-8-upgrade.md). Both installations accepted
      writes after recovery and rollback.
- [x] [Run browser regression and local CI](docs/alpha-8-upgrade.md#local-release-verification).
      All 66 Chrome tests passed, including five recovery and compatibility checks.
- [x] [Pass hosted CI](https://github.com/agasyanc/magenta/actions/runs/52182285645)
      before tagging alpha.8.

## Released · 0.1.0-alpha.7 · Navigation and editing in large scenes

Keep the canvas responsive while navigating, editing and undoing changes
in documents with thousands of distinct objects. Keep the existing file
format and server protocol. Use the [alpha.6 measurements](docs/alpha-6-performance.md#unique-artwork)
as the baseline.

### Implementation order

1. **Measure redraws.** [Diagnostics and tile design](docs/alpha-7-rendering.md) cover the initial baseline. Extend the [browser benchmark](CONTRIBUTING.md#editor-performance)
   to distinguish input, first submitted preview and final full-detail
   submission. Record frame intervals, cache hits, evictions, bytes and
   time spent on filters, text and images. Compare cold and warm runs.
2. **Pan and zoom.** [Camera previews](docs/alpha-7-rendering.md#camera-previews) reuse the last rendered scene during gestures.
   [Progressive tiles](docs/alpha-7-rendering.md#progressive-tiles) cover
   exposed areas and refine the view from the center after zoom. A new
   gesture cancels pending work. Controls stay on the live camera.
3. **Local redraws.** [Paint bounds](docs/alpha-7-rendering.md#local-redraws)
   cover moves, transforms, Undo/Redo and shared changes. Extend coverage
   to masks, stacking order, backdrop blending and animated edits while
   preserving full redraws for uncertain dependencies.
4. **Large edits.** [Progressive release](docs/alpha-7-rendering.md#progressive-release)
   retains the matrix preview during tile replacement after bulk transforms.
   [Keyboard edits](docs/alpha-7-rendering.md#keyboard-edits) reuse the
   selection bitmap while keeping individual history steps.
   [Dense curves](docs/alpha-7-rendering.md#dense-curves) use screen-space
   marker thinning with full-resolution picking at low zoom.
5. **Memory and correctness.** Bound combined preview and tile memory.
   [Memory and WebGL checks](docs/alpha-7-rendering.md#memory-and-webgl-recovery)
   cover document switches, texture disposal, context recovery during
   editing and pixel comparisons at three zooms and device scales.
   Repeat on additional GPUs before generalizing the results.

### Performance targets

Use the same reference machine and viewport as alpha.6. Report the median
of three runs plus p95 frame intervals. Measure pan and zoom independently.
Track first response separately from the final full-detail submission.

| Metric | Alpha.6 | Alpha.7 target |
| --- | ---: | ---: |
| Pan / zoom, 3,000 unique objects | 1.9 / 1.8 FPS | ≥ 45 FPS each |
| Pan / zoom, 6,000 unique objects | 0.6 / 0.5 FPS | ≥ 30 FPS each |
| Resize release to full detail, 6,000 objects | 2,465 ms | ≤ 750 ms |
| Nudge / Undo / Redo, 6,000 objects | 1,958 / 4,095 / 4,595 ms | ≤ 500 ms each |
| Move and resize previews, 6,000 objects | 60 FPS | ≥ 55 FPS each |

### Release checks

- [x] Record [three-run medians](docs/alpha-7-rendering.md#optimized-release-targets)
      for plain, repeated and unique artwork and [peak memory observations](docs/alpha-7-rendering.md#extended-release-checks).
      The medians met the targets. With 6,000 objects selected, resize took
      739 ms to full detail (677–888 ms) and isolated arrow, Undo and Redo
      actions took 251, 199 and 190 ms respectively.
- [x] Verify immediate picking, cancellation, Undo/Redo, native and SVG
      export and shared updates during progressive rendering in the
      [editor suite](test/javascript/editor.test.mjs).
- [x] Verify [alpha.6 compatibility, Personal and Team upgrades, backup,
      restore and rollback](docs/alpha-7-upgrade.md#rehearsal-results).
- [x] Run local CI and the clean Compose installation and recovery test.
- [x] Run all 31 browser regression suites (52 passing tests after the
      guest-page readiness fix in the sessions test).
See [hosted CI results](https://github.com/agasyanc/magenta/actions/workflows/ci.yml) for the release commit.

## Released · 0.1.0-alpha.6 · Variable-width strokes and large scenes

- [x] Add the [Width Tool](docs/editor.md#width-tool), editable profiles,
      one-sided adjustments, tapers, dashes and dots on open and closed paths.
- [x] Animate the position and both sides of each point. Preserve edits
      through reversal and duplication. Check SVG, PNG and Outline Stroke.
- [x] Merge width edits from two editors after an offline interval and verify
      the result in a new session.
- [x] Reduce the memory cost of [bulk editing](docs/alpha-6-performance.md#bulk-editing)
      and speed up [mixed selections](docs/alpha-6-performance.md#mixed-selections),
      [pointer release](docs/alpha-6-performance.md#pointer-release-and-sync)
      and [repeated layers](docs/alpha-6-performance.md#raster-cache).
- [x] Measure [unique artwork](docs/alpha-6-performance.md#unique-artwork)
      and [document switching](docs/alpha-6-performance.md#document-switching-after-history-eviction).
      Navigation and final resize remain slow with thousands of distinct filters.
- [x] Verify [upgrade, recovery and rollback](docs/alpha-6-upgrade.md) from alpha.5.
- [x] Run [browser regression](docs/alpha-6-performance.md#browser-regression) and require a passing CI run before tagging.

## Released · 0.1.0-alpha.5 · Document organization and vector editing

- [x] Add [pages and scene ownership](docs/document.md#pages-and-scene-ownership),
      independent animation, local navigation and collaborative page edits.
- [x] Add a [layer tree](docs/editor.md#layers) with selection, search, hierarchy, visibility and locking.
- [x] Add [nested groups](docs/editor.md#groups), isolation and shared transforms.
- [x] Add a shared [property inspector](docs/editor.md#properties) for geometry, alignment and animated transforms.
- [x] Add [document components and linked instances](docs/editor.md#components) across pages.
- [x] Support [instance overrides](docs/editor.md#instance-overrides) for text, images, paints, effects and visibility.
- [x] Support [nested components and Instance Swap](docs/editor.md#nested-components-and-instance-swap).
- [x] Add [component variants](docs/editor.md#variants) with custom properties and selectable instance states.
- [x] Add [frame constraints](docs/editor.md#constraints) for individual axes and nested frames.
- [x] Add [auto layout](docs/editor.md#auto-layout) with rows, columns, spacing, alignment and Fixed, Hug and Fill sizing.
- [x] Add [document styles and variables](docs/editor.md#styles-and-variables) for colors, numbers, typography, effects and light and dark themes.
- [x] Add [rulers, page guides and frame grids](docs/editor.md#rulers-guides-and-layout-grids) with snapping and local visibility controls.
- [x] Extend envelope editing to live text, images, frames and mixed groups with shared mesh animation and PNG rasterization.
- [x] Add six envelope presets with signed intensity and animation independent of manual mesh edits.
- [x] Add [Blend](docs/editor.md#blend) with step and distance spacing, editable easing, appearance interpolation, editable curves, spine reversal, tangent alignment and rotation offset, Auto Key and vector expansion.
- [x] Add [Envelope Distort](docs/editor.md#envelope-distort) with adjustable row and column counts, animated points and Bézier handles, and editable curve expansion.
- [x] Add [live vector effects](docs/editor.md#vector-effects) with animated offsets, stroke outlines, symmetry and repeats.
- [x] Add [live boolean groups](docs/editor.md#boolean-operations) with nested animated operands, release and flattening.
- [x] Add [non-destructive alpha masks](docs/editor.md#alpha-masks) with inversion and SVG export.
- [x] Add a [knife and endpoint tools](docs/editor.md#knife-and-endpoints) for splitting, joining and merging paths.
- [x] Add [editable corners](docs/editor.md#editable-corners) with per-anchor radii and smoothing.
- [x] Add [parametric shapes](docs/editor.md#parametric-shapes), animated controls and conversion to paths.
- [x] Run [browser regressions and large-scene measurements](docs/alpha-5-browser.md).
- [x] [Verify upgrade and rollback from alpha.4](docs/alpha-5-upgrade.md#rehearsal-results) in Personal and Team.

## Released · 0.1.0-alpha.4 · Continue work across devices

**Goal** — Open a team document on one computer, find it in **Recent**
on another and end the first session remotely. A collaborator can remove
access at any point. The editor must preserve unsynced work without
publishing it to a different account.

### Implementation order

1. **Recent documents in Palka.** Add a personal **Recent** view to the
   file manager across accessible workspaces. Show the workspace, project,
   preview and last open time. Record a successful editor open once per
   user and file. Previews, autosaves and history reads must leave the
   order unchanged. Let the user remove an entry without deleting the file.
   Keep local files and guest activity out of account history.
2. **Access changes.** Resolve current permissions before returning any
   metadata or preview. Hide trash and revoked documents. Recheck access
   on open and after reconnect. Test a moved file, project restriction,
   workspace removal and account switch in the same browser.
3. **Sessions in Palka.** List signed-in browser sessions with a browser
   label, last activity and a current-session marker. Support ending one
   other session or all other sessions. Preserve the current sign-in and
   local Personal mode. Define how existing alpha.3 sessions are handled
   before deploying the session registry.
4. **Disconnect and recover.** Enforce revocation on HTTP requests, live
   connections and reconnects. Pause offline uploads. Keep pending edits
   scoped to their original identity. Resume only after authentication,
   a fresh access check and the existing revision conflict check.

### Acceptance checks

- [x] Two browser profiles see the same recent server files for one account.
      A different user has an independent history. Opening a file leaves
      its revision number and modified time unchanged.
- [x] After revocation, the next listing omits the title and thumbnail.
      A stale entry cannot reopen a document or fetch an original.
- [x] Revoke one live session and all other sessions, including an offline
      profile. Verify blocked requests, local download and continued editing
      in the current profile.
- [x] Verify presence removal, queued edits after losing team access and
      draft isolation across sign-out, account switching and recovery.
- [x] Exercise fresh Personal and Team setup without mail, recover the owner
      with a downloaded code and verify invitations, email confirmation and
      password resets through a local SMTP receiver with STARTTLS.
- [x] Run two editors through a local HTTPS proxy with WebSockets, restart
      production Rails during collaboration and verify both edits survive.
- [x] [Repeat the image benchmark in Personal and Team](docs/storage.md#alpha4-workspace-isolation).
      Export a restored revision and reopen it offline in alpha.2.
- [x] Run [browser regressions and the large-scene benchmark](docs/alpha-4-browser.md).
- [x] [Verify upgrade and rollback from alpha.3](docs/alpha-4-upgrade.md#rehearsal-results) in Personal and Team.
- [x] Run CI.

**Later** — Consider restoring the last viewport per user and document.
Keep quotas, ownership transfer, account deletion, public links and shared
libraries as separate milestones.

## Released · 0.1.0-alpha.3 · Storage and version history

**Goal** — Editing a curve in an image-heavy file should add a revision
without storing another copy of every original. Keep local files self-contained
and let users see what occupies space before they decide what to remove.

### Implementation order

1. **[Measure the baseline](docs/storage.md#alpha2-baseline).** Save 100 revisions of one drawing with a 10 MiB
   image on alpha.2, changing only a point. Record database and upload bytes,
   backup size, save time and restore time. Repeat on the same machine after
   migration. Separate image storage from the cost of the scene JSON.
2. **[Separate originals from revisions](docs/storage.md#storage-schema).** Use Active Storage on local disk.
   Deduplicate identical bytes within each workspace. Keep document asset IDs
   stable and resolve references through authorized files and revisions. Cover
   image fills, patterns and assets referenced only by animation keys. Start
   with the existing save API and portable export format.
3. **[Upgrade existing installations](docs/storage.md#migrate-the-full-history).** Read both representations before
   enabling an interruptible, resumable migration of current files and history.
   Verify reconstructed documents before retiring embedded copies. Preserve
   revision numbers, labels, timestamps, permissions and offline save behavior.
4. **[Show usage in Palka](docs/administration.md#storage).** Give owners a storage breakdown for live files,
   history, trash and shared originals. Count each original once. Start with
   advisory limits and show how much a proposed cleanup would actually free.
5. **[Make retention optional](docs/administration.md#version-retention).** Keep all revisions by default. Offer a preview
   of hourly, daily and weekly retention. Always protect current and named
   versions. Recheck references before collecting unused originals, including
   references from trash and concurrent saves. Document how pruning affects
   recovery and backup size.

**Optional after storage passes** — Add per-user recent documents across
devices. Filter by current access and hide trashed files. Keep hard quotas,
external object storage, paid plans and a new portable file format for later.

### Release checks and follow-up

- [x] Record the [alpha.2 storage baseline](docs/storage.md#alpha2-baseline) and verify both restored histories.
- [x] Route full documents, previews, history, retries and team deltas through [one snapshot service](docs/storage.md#implemented-snapshot-boundary).
- [x] [Measure one original across 100 revisions](docs/storage.md#alpha3-working-tree) and verify both restored histories.
- [ ] Repeat the full benchmark in another workspace and test access revocation.
- [ ] Open a pre-upgrade file, restore an old revision as a new one and export
      a portable copy. Reopen it offline in alpha.2 with original images intact.
- [x] [Interrupt and resume conversion](docs/storage.md#upgrade-rehearsal), preserve in-flight saves and verify all restored versions and originals on empty storage.
- [x] Restore from trash, preview cleanup and verify protected revisions remain readable.
- [x] [Rehearse rollback](docs/alpha-3-upgrade.md#rehearsal-results) using a pre-upgrade alpha.2 snapshot.
- [ ] Finish the open alpha.2 installation, proxy and mail checks below.
      Run CI, browser regressions and the large-scene benchmark.

## Released · 0.1.0-alpha.2

**Goal** — A designer or small team can install Magenta on one server,
create the first owner, invite a collaborator and recover the installation
on a fresh machine. Preserve password-free local Personal use and guest
editing. Keep the portable document format compatible with alpha.1.

### Release scope, in order

1. **First owner.** Add `bin/rails magenta:setup` and a Palka setup screen
   unlocked by a single-use console token. Support remote Personal and Team,
   owner credentials, recovery codes, registration and guest settings.
   Both entry points must close after setup, including concurrent attempts.
   Existing installations must keep their owner and documents.
2. **Single-server installation.** Provide a Compose example with persistent
   SQLite databases and storage, a stable secret, the web process and a
   working job queue. Document HTTPS, WebSockets, the existing `/up` check,
   worker verification and optional SMTP. Test restarts and upgrades.
3. **Backup and recovery.** Ship backup and restore commands, document what
   to preserve separately and rehearse rollback. Check the original files,
   versions, memberships, grants and comments after restoring to fresh storage.
4. **Owner controls.** Show registration, guest access and team creation
   policies in Palka. Label environment overrides as read-only. Let an admin
   create accounts when signup is closed. Record administrative changes.
5. **Release rehearsal.** Run the checks below against a packaged build and
   record results alongside the [alpha.1 baseline](docs/alpha-audit.md).

### Acceptance checks

- [ ] Complete fresh local and remote Personal setup and a Team install
      without SMTP. Confirm that a second setup attempt cannot take ownership.
- [ ] Invite an editor, edit from two profiles through the production proxy,
      restart the service and verify that both profiles can reopen the result.
- [ ] Exercise invitation, verification and reset delivery through the
      production worker using a test mailbox.
- [x] Upgrade a populated alpha.1 installation, restore on a clean volume
      and verify document contents, permissions and history. Rehearse rollback.
- [ ] Pass CI, browser regressions and the existing large-scene benchmark.
      Compare navigation and playback on the same hardware as the baseline.

**If time permits**, add recent documents across devices and improve dense
curve navigation. Plan server asset deduplication and retention as a separate
storage milestone with its own migration and restore tests. Keep public links,
billing and desktop packaging outside this release.

## Available today

- [x] Infinite canvas, vector drawing, direct point editing and transforms.
- [x] Nested frames, styled text, images, layered paints and effects.
- [x] Portable documents with embedded originals, SVG export and PNG clipboard.
- [x] Local and server file adapters, manual saves and stale-write detection.
- [x] Animation tracks and frame sampling through the [editor API](docs/document.md#animation-data-and-frame-sampling).

## Large documents

- [x] Cache reusable paths and batch anchor and handle rendering.
- [x] Index object bounds for picking, marquee selection and snapping.
- [x] Share repeated image payloads and budget local undo memory.
- [x] Add a [repeatable editor benchmark](CONTRIBUTING.md#editor-performance).
- [x] Reduce the cost of [dense, overlapping curve controls](docs/alpha-7-rendering.md#dense-curves) at low zoom.
- [x] Share embedded resources across stored server revisions.

## Available · Protect work in progress

The first milestone is simple to test. Close a tab unexpectedly, open Magenta
again and recover the last draft without overwriting a newer server copy.

- [x] Show the active destination, unsaved changes and the last successful save.
- [x] Save local recovery drafts and offer restore, download or discard on return.
- [x] Queue server saves while offline and retry when connectivity returns.
- [x] On a conflicting edit, preserve both copies and let the user choose.
- [x] Add named versions, previews and restore as a new revision.

## Phase 1 · Identity and ownership

- [x] Integrate Devise and model users, workspaces and memberships.
- [x] Resolve instance settings from environment, database and defaults.
- [x] Start a local Personal profile on a dedicated loopback listener.
- [x] Migrate browser files and preserve history and offline queue identity.
- [x] Keep a direct path to a blank canvas and local files without signing in.

## Phase 2 · Accounts and administration

- [x] Issue a console code and provision Personal or Team through the [first-owner wizard](docs/accounts.md#first-owner-on-a-server).
- [x] Convert a local Personal owner to Team while retaining the workspace.
- [x] Add Palka account dialogs, email/password sign-in and explicit guest file claiming.
- [x] Enforce open, invite-only, approval and closed signup policies with revocable invitations.
- [x] Provision users directly through administration in closed mode.
- [x] Add optional mail, verification, recovery codes and password reset.
- [x] [List devices and revoke sessions remotely](docs/accounts.md#devices-and-sessions).
- [x] Manage system roles, audit events and instance settings in [Administration](docs/administration.md).
- [ ] Transfer ownership with recipient confirmation.
- [ ] Support account export and deletion with a 30-day cancellation period.

## Phase 3 · Workspaces and projects

- [x] Add [team workspaces](docs/teams.md), creation policies, invitations and five membership roles.
- [x] Inherit and override access at workspace, project and document levels.
- [x] Organize documents with [projects, previews, name search, favorites and trash](docs/editor.md#file-manager).
- [x] Track [recently opened documents](docs/editor.md#file-manager) across devices.
- [x] Add [pages within a document](docs/editor.md#pages).
- [ ] Add shared libraries for colors, type and components.

## Phase 4 · Storage and lifecycle

- [x] Extract resources into Active Storage with workspace-local deduplication and portable export.
- [x] Show workspace, document, revision, trash and resource usage and control migration in [Storage](docs/administration.md#storage).
- [ ] Meter documents, retained versions, trash and unique resources against quotas.
- [x] Add configurable hourly, daily and weekly pruning with named revision protection.
- [x] Restore trashed documents and purge after 30 days by default.

## Deployment and service

### Self-hosted

- [x] Package a [single-server installation](docs/installation.md) with persistent storage and web and worker health checks.
- [x] Test first-owner setup, sessions, saved files and queued work across container replacement.
- [x] Document configuration, first-owner setup and invitation-only registration.
- [x] Ship [backup, verification and restore commands](docs/backups.md). Verify accounts,
      permissions, comments, file history, uploads and queued work after a clean restore.
- [x] [Rehearse upgrades and rollback](docs/alpha-2-upgrade.md) against an existing alpha.1 installation.
- [ ] Offer local disk storage by default and optional object storage for larger libraries.
- [x] Manage verified online backups from the owner panel.
- [ ] Add storage quotas and configurable request limits.

### Managed hosting

- [ ] Offer hosted personal and team workspaces with managed upgrades and backups.
- [ ] Add subscription management, invoices and visible storage usage.
- [ ] Let owners download a complete workspace and move it to their own installation.
- [ ] Define retention, cancellation and deletion policies before accepting paid customers.

## Later · Work together

- [ ] Share private, workspace, link and public documents with view, comment or edit grants.
- [x] Pin comments to canvas points, frames and objects, reply in threads and resolve discussions.
- [x] Show team presence, live cursors, selections and discussion updates.
- [ ] Follow a teammate’s viewport.
- [x] Synchronize committed drawing edits with gesture previews and individual undo.
- [ ] Merge concurrent text ranges and keyframes within the same track.
- [x] Transfer only changed objects and reuse unchanged image assets.
- [ ] Merge offline edits and support revocable, expiring links with optional passwords.

## Later · Extend the editor

- [x] Add a document timeline, playback, keyframe editing and easing presets.
- [x] Record object movement, resizing and rotation on the canvas with Auto Key.
- [x] Record contour anchors and Bézier handles with Auto Key.
- [x] Record fills, strokes, gradients, effects and layer changes.
- [x] Animate paragraph dimensions, text styles and variable font axes.
- [x] Edit custom easing curves in the timeline.
- [x] Edit motion paths and spatial Bézier handles on the canvas.
- [x] Orient objects along their motion paths with an animated angle offset.
- [x] Support independent playback inside nested frames.
- [x] Adjust frame start, speed and direction from the parent timeline.
- [x] Remap nested frame time using keyframes and interpolation curves.
- [x] Package large documents with separate assets, previews and a manifest.
- [ ] Add import and export adapters and optional server-side conversion jobs.
- [ ] Expose a documented automation API and extension permissions.

## Later · Desktop

- [ ] Run the same editor offline with native file access and optional workspace sync.
- [ ] Check shortcuts, clipboard, trackpad, pen input and high-density displays.
- [ ] Replay the same editing sessions on web and desktop and compare saved documents.
- [ ] Test recovery, installer signing and updates before distribution.
