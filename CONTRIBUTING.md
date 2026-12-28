# Contributing to Magenta

[Overview](README.md) · [Roadmap](ROADMAP.md) · [Editor guide](docs/editor.md)

A small reproducible document, a clearer explanation of a tool or a regression
test can be as useful as a code change.

## Set up a checkout

Install the versions in [`.ruby-version`](.ruby-version) and [`.node-version`](.node-version)
with Bundler and npm. From the project root, run

```sh
bin/setup --skip-server
bin/dev
```

Open [localhost:3000](http://localhost:3000). The development process watches
the editor bundle. Reload the page after a rebuild. The renderer and fonts
are served locally.

## Find the relevant code

| Area | Starting point |
| --- | --- |
| Canvas, camera and startup | [application.ts](app/javascript/application.ts) |
| Drawing gestures, selection and history | [editor.ts](app/javascript/editor.ts), [keys.ts](app/javascript/keys.ts) |
| Geometry and nested frames | [geometry.ts](app/javascript/geometry.ts), [frames.ts](app/javascript/frames.ts) |
| Paint and effects | [appearance.ts](app/javascript/appearance.ts), [effects.ts](app/javascript/effects.ts) |
| Document validation and animation | [document.ts](app/javascript/document.ts), [animation.ts](app/javascript/animation.ts) |
| File formats and storage adapters | [formats.ts](app/javascript/files/formats.ts), [storage.ts](app/javascript/files/storage.ts) |
| Server file access | [Controller](app/controllers/server_files_controller.rb), [model](app/models/server_file.rb) |
| Interface and styles | [Editor view](app/views/editor/show.html.erb), [stylesheet](app/assets/stylesheets/application.css) |

## Check a change

```sh
npm run build
npm run typecheck
npm test
bin/rails test
```

### Browser recovery and offline saves

With Chrome installed locally and dependencies installed via `bin/setup`,
run `bin/check-recovery`. This optional check builds the editor, starts a
Personal server on a temporary loopback port and uses a disposable SQLite
database and browser profiles. It deliberately crashes test tabs and
simulates connection loss. The test only changes connectivity in its own
browser contexts. A browser restart reuses the temporary profile to check
persistence across launches. SVG cases exercise offline native and package
downloads, placement, image reuse, recovery in a second loaded tab and
reconnection with distinct queued and draft revisions. See the [scenarios](test/browser/recovery.mjs).

### Live editing

Run `bin/check-primitives` to verify shape editing, conversion and undo across two editors.

Run `bin/check-corners` to verify independent radii, smoothing, reset and undo across two editors.

Run `bin/check-width` to verify shared width edits, deletion, undo and animated dash settings in two editors.

Run `bin/check-knife` to verify path cuts, merging and undo across two editors.

Run `bin/check-masks` to verify mask creation, inversion and release across two editors.

Run `bin/check-blend` to verify step and distance modes, easing handles, spine reversal, tangent alignment and rotation offset, expansion and undo in two browser sessions.

Run `bin/check-vector-effects` to verify preset intensity, mesh density, Bézier handle edits,
nested effects, parameter updates and expansion in a shared document with two editors.

Run `bin/check-booleans` to check live operation changes, operand edits,
flattening, release and undo in two browser sessions.

Run `bin/check-grids` to test ruler gestures, page guides, frame grids
and local visibility across two editors.

Run `bin/check-styles` to check document themes, linked colors, effects
and unlinking across two editors.

Run `bin/check-layout` to test wrapping, direction, alignment and sizing
across two editors.

Run `bin/check-constraints` to check pin synchronization and frame resizing
through both property panels in two browsers.

Run `bin/check-variants` to check shared properties, state changes and
nested variant overrides across two editors.

Run `bin/check-instance-swap` to test local substitutions, reset and
changes to the default nested instance across two editors.

Run `bin/check-overrides` to test text, paint and image replacement,
individual resets and asset cleanup in two browser sessions.

Run `bin/check-components` to check cross-page insertion, original navigation
and detaching a shared instance from a second editor.

Run `bin/check-inspector` to check numeric edits, alignment, distribution,
undo and animation key persistence in Chrome.

Run `bin/check-groups` to check nested isolation, keyboard commands and
remote ungrouping while a collaborator is inside a group.

Run `bin/check-layers` to exercise shared layer names, nested frames,
drag and drop, visibility, locking and timeline selection in two profiles.

Run `bin/check-pages` to verify independent navigation, camera and timeline
settings, comments, presence, simultaneous drawing, duplication and remote
page deletion with two browser profiles.

Run `bin/check-collaboration` with the same browser prerequisites. It creates
an isolated Team server with two temporary accounts and opens a shared drawing
in separate browser profiles. The [browser checks](test/browser/collaboration.mjs)
hold competing writes at the network boundary to exercise stale revisions
against Rails. Each comparison reads the saved file and downloads both
canvases. Use [the manual demo](docs/teams.md#test-with-two-users-locally)
to inspect the interactions yourself.

Run `bin/check-package-team` to exercise an imported package in two
isolated Chrome profiles. The [Team test](test/browser/package_team.mjs)
forces competing writes on separate pages, compares the merged document
on both clients, adds a new PNG and restores the imported version. It
downloads the superseded revision and checks the original image bytes.
The owner then restricts the file during live editing and again with a
save queued offline. Both the local package and the blocked queue entry
must remain downloadable. Restoring access must leave the owner's edits
intact until someone explicitly resolves the queued save.

Run `bin/check-https` with Chrome and an OpenSSL CLI supporting `req -addext`.
It builds a temporary production copy with separate SQLite databases,
Solid Cable and a loopback TLS proxy. Chrome trusts the temporary certificate
by public key for this run. The proxy preserves Host, sets X-Forwarded-Proto
to https and forwards WebSocket upgrades on `/cable`.

Two Chrome profiles open the same team document. The test stops the Rails
process while both tabs stay open, checks that each profile retains its own
edit during HTTP 503 responses, then starts a new process with the same
databases and secret. It checks WSS reconnection, presence, live previews,
merged objects and the saved revision in a fresh browser profile.

### Team access

Run `bin/check-access` with the same prerequisites. Two browser profiles
exercise workspace switching, a restricted project, role changes and removal
from an open drawing. The check compares a local download with the owner's
server copy. Rails also checks workspace boundaries in
[WorkspaceIsolationTest](test/integration/workspace_isolation_test.rb).

### Accounts

Run `bin/check-admin` to test account management, policies and local snapshots in Chrome.
The Compose test also exercises online backups through Solid Queue.

Run `bin/check-setup` for Team and `bin/check-setup --personal` for Personal.
Each run migrates an empty temporary database and exercises the first-owner
wizard in Chrome without SMTP. Two concurrent submissions compete for the
same setup code. A second browser profile recovers the owner account using
one of the five downloaded codes.

Run `bin/check-smtp` with Chrome and an OpenSSL CLI supporting `req -addext`.
It starts a fresh Team instance and a loopback SMTP receiver with a temporary
certificate. The development job adapter delivers mail over STARTTLS.
The check follows the delivered links for owner and member verification,
registration, workspace access and password reset. It checks that the old
session, password and used reset link all fail. No external mailbox or
system trust store changes are required.

Run `bin/check-accounts` to check invitation links, registration, recovery
codes and owner-assisted password resets in two Chrome profiles. Run
`bin/check-accounts --approval` to check manual approval with guest editing
disabled. Each run creates a temporary database and disables SMTP.
The [Rails account tests](test/integration/accounts_test.rb) use the test
mailbox for invitation, verification and reset links.

### File manager

Run `bin/check-recent` to exercise the start screen with independent Chrome
profiles, cross-workspace opens and removal from the synced list.

Run `bin/check-sessions` to revoke one live browser session and then all
others, including an offline profile. It checks local download after
revocation, recovery across account changes and membership removal while
a save is queued and the live connection is closed.

Run `bin/check-library` with the same Chrome prerequisites. It uses a
temporary Personal workspace, exercises projects, search, favorites, trash
and history, then generates a large PNG and verifies the reopened document.
The [size test](test/integration/file_size_test.rb) checks the exact server
limit with a padded JSON document.

### Storage benchmark

Run `ruby script/storage_benchmark.rb v0.1.0-alpha.2` from the repository
root with the release tag, Ruby dependencies, SQLite CLI and tar available.
Use a trusted local commit. The benchmark boots its production code from
a temporary Git archive. Keep at least 6 GiB free for the database, archive,
restore and scratch files. It prints one JSON record per scenario. Use `ruby script/storage_benchmark.rb --working-tree` to overlay local application and schema edits on HEAD.
On macOS with Homebrew SQLite, use
`PATH="$(brew --prefix sqlite)/bin:$PATH" ruby script/storage_benchmark.rb v0.1.0-alpha.2`
if the system CLI cannot open the WAL database read-only. See the
[measurement method and baseline](docs/storage.md#alpha2-baseline).

Run `ruby script/workspace_benchmark.rb` for two consecutive image series
in the same installation. It verifies both histories after restoring the
backup and checks reuse by additional documents. Add `--browser` to restore
version 57 in the current editor and open its export offline in the
`v0.1.0-alpha.9`, `v0.1.0-alpha.8`, `v0.1.0-alpha.7`, `v0.1.0-alpha.5`,
`v0.1.0-alpha.4` and `v0.1.0-alpha.2` editors. This requires Chrome, all six release
tags, Ruby gems for the lockfiles and installed JavaScript dependencies. All checkouts
build their own bundles. The benchmark writes JSON to stdout and browser
test output to stderr.

### Portable package

Read the [frozen v1 contract](docs/package-v1.md) before changing the
codec. Run `node --test test/javascript/package_format.test.mjs` for the
reference file and malformed archives. With Chrome installed, run
`node --test test/browser/package_format.mjs` to verify streaming output
and decode the originals and preview in the browser.
Run `bin/check-packages` for the integrated editor workflow with temporary
Team accounts, including offline use, drop, cancellation and recovery.
It verifies generated thumbnails and moves 1,024 placements of a 10 MiB
PNG between two profiles and back to a local package. Two IDs share a
single original. A third ID exceeds the expanded server limit and must
leave local saving available. The test checks the original by SHA-256.

Run `bin/check-package-compatibility` with Chrome for a two-page visual
round trip. It opens native JSON, records the canvas, saves a package,
closes the profile and opens the package in a fresh profile. Both use
SwiftShader at device scale 1. Capture waits for file notifications to
clear. Every RGBA pixel in the 920 × 410 artwork region must match.
The test also checks that different times produce different frames on
each clock, resets instance overrides and checks Undo. It writes the
sample package and JSON to `tmp/package-compatibility.*` and sample
screenshots to `tmp/package-reference.png` and `tmp/package-reopened.png`.
Mismatched captures are saved under `tmp/before-*` and `tmp/after-*`.

Run `bin/check-export` to exercise the [export panel](docs/editor.md#export-artwork)
in Chrome. This checks offline downloads in four formats, encoder fallback,
quality, transparent margins, size limits, background color and opacity,
a narrow viewport and exact preview bytes. The batch scenario checks
cancellation and retry, name collisions, and the dimensions of all 200 PNGs
in a ZIP of 100 frames at two scales. It forces a JPEG encoder failure
after the first archive entry, checks a retry with a changed selection
and waits for the worker to close after each download.
The [pixel comparison](docs/alpha-9-exports.md#frame-export-fidelity)
checks 128 decoded exports against editor draws, including an imported SVG
with object opacity and a transformed radial gradient. It saves a 1× comparison
sheet and raw measurements under `tmp/`.

Run `bin/check-export-team` to check a remote edit during JPEG encoding,
re-rendering from the same snapshot, server revisions and author-specific
Undo/Redo. Run `bin/check-recovery` for offline export with separate queued
and draft revisions, including crash recovery and subsequent sync.

Run `bin/check-svg-import` for editable SVG opening, placement, clipboard,
drop, cancellation, texture reuse, point editing and Undo/Redo in Chrome.
The cancellation test holds a real geometry batch, verifies worker shutdown
through Cancel and Escape and restarts the import offline.
This also checks SVG style inheritance, stroke settings, gradient stop
and handle edits, image deduplication, text edits, clipping masks and native
save and reopen.

Run `bin/check-svg-resilience` for real artwork, rendering differences,
resource limits and external requests. Run `bin/check-svg-team` for imports,
concurrent edits, Undo/Redo and a role change in a shared document.
See [fixtures and measurements](docs/alpha-10-svg-import.md#resilience-and-shared-editing).

### Editor performance

Run `bin/check-performance --svg-import` separately from other browser tests
for the [SVG import baseline](docs/alpha-10-svg-import.md). Chrome checks
file open, clipboard and drop, renders a comparison sheet and times grids
of 1,000 and 10,000 paths. It verifies object counts and samples memory
after GC. One tab opens 20 large SVGs then evicts them from history with
105 small edits. Another tab performs ten large paste and Undo cycles.
For each cubic fixture (1,000 and 10,000 paths), three fresh tabs open the
drawing twice. Check that straight grids skip worker WASM initialization
and each pair of curved imports shares one worker instance of CanvasKit
using the editor's compiled module. Frame preparation is included in
`placementMs`. The `slices` and `maxSliceMs` fields measure its individual
batches. For staged checkpoints, `encodeMs` is part of placement and
`serializeMs` measures final assembly during commit. The `copies` and
`runs` counters report repeated shapes and texture strip draws. These
are application calls, not driver-level GPU measurements.
See `tmp/performance-svg-import.json` and `tmp/svg-import.png`.
Use `CHECK_SVG_PROFILE=1 bin/check-performance --svg-import` for fresh
[phase timings](docs/alpha-10-svg-import.md#import-phase-timings) only.
This skips repeated imports and the comparison sheet.
The visual probes report compatibility gaps without requiring future
versions to reproduce them. Only use trusted fixtures in the image decoder.

Run `bin/check-performance --svg-complex` for the
[10,000 unique curves benchmark](docs/alpha-10-svg-import.md#unique-curves-and-gradient-clipping).
The suite compares identical geometry with solid fill, gradient fills and
strokes, then group clipping. It verifies the downloaded object structure,
worker reuse, paste and Undo. Results go to `tmp/performance-svg-complex.json`.
Compare `previewMs` (first submitted portion) and `firstMs` (complete
submission, retained for comparison with single-frame reports). The
`frameMs` and `flushMs` fields sum all `frames` in the capture.
`longestFrameMs` measures the slowest individual draw including flush.
The timer runs through the final submission. For the
[worker XML parser](docs/alpha-10-svg-import.md#worker-xml-parsing),
`xmlMs` measures XML parsing and dispatch in the worker. Older pipeline
reports measured synchronous DOMParser time here. `xmlChunks` counts
messages and `maxXmlSliceMs` measures the longest main-thread assembly
callback. `waitWorkerMs` counts time blocked on geometry replies. These
intervals are already included in `prepareMs`. Check `prefetched`
for raw command matches, `overlapped` for batches submitted before assembly
of the previous reply and `preloaded` for native paths reused at placement.
For [adaptive drawing](docs/alpha-10-svg-import.md#shader-warmup-and-adaptive-drawing),
`warmups` counts scratch submissions. `warmMs` includes them all and
`maxWarmMs` records the slowest. These costs already contribute to end-to-end
time. `previewFrameMs` includes `previewFlushMs`. `maxBatches` reports
the most drawing batches combined in one submitted frame.
Run `bin/check-svg-import`
for pixel equivalence and Undo during progressive drawing.
Run `CHECK_SVG_PROFILE=1 bin/check-performance --svg-complex` separately to
open the clipped fixture first in a new Chrome process. This writes
`tmp/performance-svg-complex-first.json`.

Run `bin/check-performance --exports` for the [SVG and PNG baseline](docs/alpha-9-exports.md).
Chrome exercises the menu commands without changing the system clipboard.
Results go to `tmp/performance-exports.json`. Renderer RSS sampling uses
`ps` on macOS and is omitted on other platforms.

Run `bin/check-performance --export-panel` for three preview cycles per
6,000-object scene. This records the time to decoded preview, largest
16 ms timer interval, renderer RSS and memory after forced GC. The check
fails if closed dialogs survive collection or if changing formats triggers
an extra raster pass. A final untimed cycle interrupts a mixed-scene draw
after progress begins, times the UI response and worker closure separately,
then measures WebP directly after a PNG retry. The check also downloads
the mixed scene's SVG and counts its images and filters. Results go to
`tmp/performance-export-panel.json`. Run separately from other browser tests.

Run `bin/check-performance --packages` for the integrated editor with
validation and preview rendering. Allow several minutes for 36 fresh
contexts and two download bursts. Use `node script/package_report.mjs`
to check and summarize `tmp/performance-packages.json`.
See [package measurements](docs/alpha-8-packages.md),
[incremental previews](docs/alpha-8-previews.md) and
[viewport reuse](docs/alpha-8-tiles.md). For [save latency](docs/alpha-8-save-latency.md)
run `node script/package_report.mjs tmp/performance-packages.json docs/performance-alpha8-tiles.json`.
The harness checks the worker PNG against CanvasKit outside timing.
Compare a tile run with
`node script/package_report.mjs tmp/performance-packages.json docs/performance-alpha8-previews.json`.
Each package trial ends with an untimed cold render after a move.
Direct previews require identical archives. For GPU tiles the test
compares every decompressed entry byte for byte except the thumbnail.
At most 16 of its 144,000 pixels may differ by up to 2 levels in
premultiplied RGBA. Unchanged saves always require identical archives.

Run `bin/check-performance --containers` to compare the native JSON reader
and writer with the experimental ZIP package. Allow several minutes for
three paired trials on each of six scenes. The run replaces
`tmp/performance-containers.json`. See [measurement details and results](docs/alpha-8-containers.md).

Run `bin/check-performance --compression` to include worker saves with
streaming output and scene compression levels 0, 1, 6 and 9. Use
`node script/prototypes/compression_report.mjs` to summarize the resulting
`tmp/performance-compression.json`. See [streaming measurements](docs/alpha-8-compression.md).

Run `bin/check-performance --session` for the [persistent worker comparison](docs/alpha-8-session.md).
Use `node script/prototypes/session_report.mjs` to validate and summarize
`tmp/performance-session.json` after the benchmark finishes.

Run `bin/check-performance --incremental` for the [incremental save comparison](docs/alpha-8-incremental.md).
Use `node script/prototypes/incremental_report.mjs` to validate and summarize
`tmp/performance-incremental.json` after the benchmark finishes.

Run `bin/check-performance --indexed` for the [indexed update comparison](docs/alpha-8-indexed.md).
Use `node script/prototypes/incremental_report.mjs tmp/performance-indexed.json`
to check the record counts and print the individual 5 ms budget results.

Run `bin/check-performance --targets` three times on an idle machine.
Save each `tmp/performance-targets.json` before the next run. This measures
navigation on plain, repeated and unique artwork plus 6,000-object changes.
Run `CHECK_PIXELS=1 bin/check-performance --targets` separately to compare
the settled 6,000-object resize with a direct GPU draw. The readback
changes the cache state and overwrites the targets report.
Use `SWITCH_ROUNDS=12 bin/check-performance --switch` for 48 large file
visits in the same tab. Use `bin/check-performance --unique` for sustained
keyboard edits and history replay.

Run `bin/check-performance --render` to capture per-frame timings and
object cache counters. Use `node test/javascript/tile_benchmark.mjs` to
estimate viewport tile memory. See [render diagnostics](docs/alpha-7-rendering.md).

Run `bin/check-performance` with Chrome and the browser prerequisites above.
Keep the machine on a consistent power setting and avoid concurrent workloads.
The check uses generated local files and a disposable Personal database.
It writes measurements to `tmp/performance.json`. The width scene has 1,000
cubic paths with two width points each, split evenly between solid and dashed
strokes. After the timed navigation runs, the harness separately profiles pan
over 1,000 rectangles (`tmp/performance-cpu.json`), 5,000 rectangles, 40,000
curve nodes and 1,000 profiled strokes (`tmp/performance-cpu-{large,dense,widths}.json`).
On macOS it also samples resident memory of the browser's renderer processes.
See the [alpha.6 measurements](docs/alpha-6-performance.md).

Run `bin/check-performance --drags` to sample continuous movement and
corner scaling of 5,000 selected rectangles at 100% zoom. This test sends
one pointer move per animation frame and records the submission rate
and p95 frame interval in `tmp/performance-drags.json`. It checks the
exported position after each release. Compare the [matrix preview
measurements](docs/alpha-6-performance.md#continuous-transforms).

Run `bin/check-performance --mixed-drags` for the same gestures on
2,000 selected items with 800 children. This checks exported positions,
parent links and block sizes and writes `tmp/performance-mixed-drags.json`.
See [mixed selections](docs/alpha-6-performance.md#mixed-selections).

Run `bin/check-performance --release` for pointer release timing on both
scenes. It writes `tmp/performance-release.json` with handler duration,
first submission, full detail and tile builds per frame. The check waits
for detail before Undo and verifies the first preview builds no tiles. Run
`node test/javascript/sync_benchmark.mjs` to compare patch preparation
with and without coordinate change indices. See [release and sync
measurements](docs/alpha-6-performance.md#pointer-release-and-sync).

Run `bin/check-performance --unique` for two scenes with distinct artwork,
a sustained edit and Undo/Redo loop, and repeated document opens. Allow
several minutes on an idle machine. The harness writes checkpoints to
`tmp/performance-unique.json`. Check for `complete: true` before using the
results. Run `bin/check-performance --unique-filters` separately to compare
pan with different subsets of the effects (`tmp/performance-unique-filters.json`).
Run `bin/check-performance --switch` to compare memory before and after
evicting documents from Undo (`tmp/performance-switch.json`). Each visit
includes a distinct large JPEG. The test counts live WebGL textures.
Run `bin/check-performance --gpu` with hardware acceleration and
`WEBGL_lose_context` for context recovery and pixel comparisons at three
device scales (`tmp/performance-gpu.json`). See the
[measurement limits](docs/alpha-7-rendering.md#memory-and-webgl-recovery).
See [unique artwork](docs/alpha-6-performance.md#unique-artwork).

Run `bin/check-performance --dense` for 40,000 Bézier nodes and 80,000
handles at 20% zoom. This checks exported node and tangent positions after
dragging and records hover, drag and pan measurements in
`tmp/performance-dense.json`. See [dense curves](docs/alpha-7-rendering.md#dense-curves).

Run `bin/check-performance --edits` for Select All, scaling, moving,
eight nudges, Undo/Redo and marquee selection on 5,000 rectangles at 90%.
The test checks all 20,000 vertices after a nudge, then verifies eight
repeated arrow events, eight undos and eight redos without waiting for
frames between keys in each burst. See the [keyboard measurements](docs/alpha-7-rendering.md#keyboard-edits).
It saves timings and
memory in `tmp/performance-edits.json` and the Select All and drag CPU profile
in `tmp/performance-cpu-edits.json`. Compare runs on the same idle machine.

Run `bin/check-performance --image-opens` to isolate the image import
measurement. Five fresh Chrome contexts open the same scene of 240
placements using 24 PNGs. The durations and median are written to
`tmp/performance-images.json`. See the [alpha.5 results](docs/alpha-5-browser.md).

Compare results on the same hardware, renderer, viewport and Chrome version.
The check fails on missing redraws or playback errors. Timing values are
observations without a fixed pass threshold. See the
[alpha measurements](docs/alpha-audit.md#editor-performance) for context.

### Editing checks

For editing changes, try the interaction at different zoom levels and verify
cancel, undo and redo. Use [Bloom](examples/bloom.magenta) as a starting
document. For file changes, test older documents and check that saving and
reopening preserves editable content. Record format changes in the
[document guide](docs/document.md).

## Share a report or patch

- Describe the task, steps to reproduce it and what you expected to happen.
- Include the revision, operating system, browser and input device for gesture bugs.
- Use a synthetic example. Native files and SVGs can include complete source
  images, even when only a small crop is visible.
- Keep a patch focused. Describe user-visible changes, tests and remaining
  limitations. Include a small screenshot when the interaction is easier to show.
- Keep credentials, cookies and private workspace data out of public reports.

## Docker Compose

With Docker Engine and Compose running locally, run `node test/compose.mjs`
from the repository root. The test builds the production image, provisions
an owner, saves a document and queues a job with the worker stopped. It
verifies a backup, restores it onto fresh storage and checks account data,
sessions, versions, permissions, comments, uploads and job completion.
The Rails backup tests require the sqlite3 and tar command-line tools.
It uses a random project name, ephemeral loopback port and temporary key,
then deletes its own containers, image and volume.

## Release upgrade checks

Run `ruby test/upgrade_resources.rb` with the alpha.2 tag available to
exercise production schema migration, interrupted conversion, compaction
and restore of 100 image-heavy revisions. Use the same SQLite CLI and free
space as the [storage benchmark](#storage-benchmark). The script uses a
temporary checkout. Save timings and original sizes describe alpha.2.
Backup, upload and restore measurements describe the migrated installation.


From the repository root with the `v0.1.0-alpha.9` tag available, run
`ruby test/upgrade_personal.rb --alpha9` with the project gems and npm dependencies installed and
`node test/upgrade.mjs --alpha9` with the Docker prerequisites above. The first
check uses isolated local Rails checkouts. The second builds the tagged
source and current checkout with the same Dockerfile, then tests HTTP
access, variable-width saves and recovery across three temporary Compose
projects. Both checks import the reference package, save a native document
with two image IDs sharing one PNG, object opacity and a transformed radial
gradient, and check it again after recovery.
The Personal check also exchanges packages with the tagged codec and
reports paint fields lost on an older save. It restores standalone backups
from both versions. Both scripts remove their own test data on exit. See the
[upgrade guide](docs/alpha-10-upgrade.md) for the manual procedure.
Use `--alpha8` for alpha.8, `--alpha7` for alpha.7, `--alpha6` for alpha.6, `--alpha5` for alpha.5, `--alpha4` for alpha.4, `--alpha3` for alpha.3, omit the flag for alpha.2 or pass `--alpha1` for alpha.1.
