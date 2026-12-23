# First alpha installation and upgrade audit

The baseline is [332bf36](https://github.com/agasyanc/magenta/commit/332bf36c34f6f0d03f63b1d010c3faac9f7f8208),
the published master at the time of the check. There was no previous release
tag. The candidate uses schema version `20261223000007`. Checks ran locally
on macOS with Ruby 3.4.13, Node 22.15.1, Rails 8.1.4.1 and SQLite.

## Findings

- The workspace migration printed old guest keys and derived workspace
  identifiers in SQL. It now uses named parameters. A second migration from
  the original backup found neither value in command output or the SQL log.
  [The regression test](../test/models/workspace_upgrade_test.rb) checks
  migration output, ownership, file data and version records.
- Guest access depends on both the original browser cookie and the Rails
  secret. Moving the database alone can leave files inaccessible. Follow the
  [upgrade instructions](editor.md#upgrading-an-existing-installation).
- The browser requested a missing favicon. The layout now points to the
  bundled SVG.

## Checks performed

| Check | Result |
| --- | --- |
| Clean setup | Copied tracked and new source files without ignored build output, credentials keys, databases or installed packages. Ran `bin/setup --skip-server` with an empty bundle directory and npm cache. |
| Local startup | Started `bin/local` on loopback. Checked `/up` and Personal mode. Drew a rectangle in Chrome, saved it, reloaded and reopened the file. |
| Upgrade | Created three documents through the old HTTP interface in two browser sessions, with revision counters 0, 1 and 2. Applied seven migrations to a SQLite backup with the original Rails secret. |
| Data integrity | The schema dumps matched. SQLite integrity and foreign key checks passed. IDs, filenames, content, timestamps and revision counters matched. Each browser saw its own files and received 404 for the other browser's file. |
| History | Checked the initial snapshot for each migrated file, saved a change, received 409 for a stale save and restored the snapshot as a new revision. Reopened a migrated document in Chrome using the old encrypted cookie. |
| Rollback | Restored the pre-upgrade backup to another database and read all three original documents through the old application with their original cookies. |
| Automated checks | 190 JavaScript tests and 56 Rails tests passed. Type checking, editor build, production asset compilation, autoload checks and Ruby lint passed. Brakeman, the updated gem advisory database and npm audit reported no findings. |

## Scope

This checks local Personal and guest workflows. Production asset compilation
used a temporary build secret. A deployed production instance, outgoing mail,
remote hosting, other operating systems and hosted CI remain separate checks.
The upgrade fixture exercises saved documents. Browser recovery drafts and
offline queues have automated coverage but were not migrated in this browser
exercise.

## Recovery and offline saves

Run [bin/check-recovery](../bin/check-recovery) with the local browser
setup described in [Contributing](../CONTRIBUTING.md#browser-recovery-and-offline-saves).
The browser checks use the actual Personal server, IndexedDB and a temporary
database. They compare downloaded documents and persisted server data.

- After a renderer crash, the recovery dialog offered the drawing and text
  still being edited. A second tab did not offer the active tab's draft.
  Saving the recovered copy cleared the draft.
- Two offline saves before the first upload produced one server revision.
  After another offline save and a crash, the server received the three
  explicitly saved objects. A later fourth object remained in the recovered
  local copy.
- A second browser profile changed the same document. The original profile
  could download its conflicting edit and save a separate file while
  preserving the remote version.
- Dropping the first response after a successful creation caused a retry
  with the same request identifier. Only one file was created.
- Blocking IndexedDB showed a storage warning. The drawing remained
  available for manual download.
- After restarting Chrome with the same temporary profile, the queued file
  synced once. Its objects, embedded PNG bytes and timeline matched the
  downloaded reference. A subsequent edit remained in the local draft.

The crash checks start after the draft or queue status confirms the write.
The most recent edits can still be lost before that confirmation. Opening
the application from scratch still requires a connection.

## Real-time collaboration

[The collaboration check](../bin/check-collaboration) ran with two Chrome
profiles, an owner and an editor, in a temporary Team workspace. Both opened
the same document through the file manager. The test read the saved drawing
through Rails and compared its objects and assets with downloads from each
editor after synchronization.

| Scenario | Observed result |
| --- | --- |
| Presence and preview | Both participants appeared. The peer saw a cursor and a preview during the gesture. The revision advanced only after release. |
| Concurrent insertions | Both rectangles survived. Undo removed only the author's insertion and redo restored the merged drawing. |
| Different nodes on one path | Both node movements survived the merge. |
| Temporary disconnection | One profile drew offline while the other saved a new shape. Both drawings converged after reconnecting. |
| Embedded image | Moving the image sent one changed object in both directions. The original PNG was reused. Deleting the image removed the unused asset. |
| Same node, different positions | The server retained the first accepted position. The second participant saw a warning and could download the conflicting drawing locally without changing the server version. |

For the three concurrent cases, both requests used the same base revision.
The test delayed the second request until Rails accepted the first. Rails
returned HTTP 409 for the stale write, so each case exercised the client's
conflict handling. The session ended at revision 13. This covers two active
editors on one server. It does not measure load capacity or convergence
across multiple server processes.

## Team access and isolation

[The Rails checks](../test/integration/workspace_isolation_test.rb) used two
teams with matching project names, file names and drawing IDs. Each library
returned its own files and membership-specific favorites. File reads, previews,
history, comments, incremental changes and writes stayed within their workspace.
A direct commenter grant exposed one document in a restricted project without
revealing its parent. Removing the grant hid the discussion. An instance
administrator without membership had no team access.

[The browser check](../bin/check-access) used two Chrome profiles on a
temporary server. The same participant edited in Studio and viewed in Lab.
The restricted Lab project stayed hidden. Saving a viewer edit downloaded
the drawing and reopening the server file returned the original.

The check exposed stale save status after live permission changes. After
the fix, switching an editor to viewer and back updated the open drawing's
save status without a content change. Removing the participant cleared live
presence and switched the canvas to a local copy. Its download contained
both rectangles, while the owner's file still had one and its revision
was unchanged. Revocation cannot recall data already delivered to a client.

## Accounts and recovery

[The account checks](../bin/check-accounts) ran in two isolated Chrome
profiles with temporary databases and SMTP disabled.

| Scenario | Observed result |
| --- | --- |
| Invitations | The owner revoked an email-bound link. The user could register only with the replacement and received a regular account. |
| Recovery codes | The downloaded file contained the five displayed codes. Replacing the set invalidated the previous codes. A new code allowed a password reset and sign-in. |
| Owner-assisted recovery | The owner confirmed their password and issued a link. The user reset their password, signed in, reloaded and signed out. |
| Manual approval | With guest editing disabled, the applicant could open the editor only after the owner approved the request. Sign-out returned to the locked screen. |

Rails tests covered open and closed registration, guest file transfer and
conversion of a local profile to Team mode. The converted owner kept the
same workspace, file contents and versions. Automatic login ended.

The Rails test mailbox received invitation, verification and password reset
messages. The tests followed the links, checked verification expiry and
confirmed the new password opened the original workspace. The old password,
used reset link and previous recovery codes were rejected. External SMTP
delivery and the production job worker remain untested.

## File manager and large documents

[The browser check](../bin/check-library) ran in Chrome against a temporary
Personal workspace.

| Scenario | Observed result |
| --- | --- |
| Organization | Creating and renaming a project, starring a drawing and moving it from Unfiled preserved its revision. Search matched across letter case. |
| Trash | Trashing the open drawing left a local canvas. Restore kept its project and favorite. Deleting the project returned the drawing to Unfiled. Confirming Empty trash removed the trashed file. |
| History | Restoring the named first version created a third revision. The second version remained downloadable with both shapes. |
| Large image | A document with a generated 2240 × 2240 PNG measured 23,018,626 bytes locally. After saving and reloading the page, the card showed a preview. Reopening and downloading preserved the objects and embedded PNG bytes. |

Rails returned 52 history entries across two pages without gaps or duplicates.
Restoring the oldest entry created revision 53. A padded JSON document of
exactly 32 MiB saved successfully. An update one byte over the limit returned
HTTP 413 and left the existing revision intact.

These checks used a local server. They do not measure upload time on slow
connections or disk usage over prolonged editing. Each stored revision
includes a full copy of embedded assets.

## Editor performance

[The benchmark](../bin/check-performance) used a fresh browser context for
each local document in headless Chrome 159 on macOS, with a 1280 × 800
viewport at device scale 1. WebGL reported ANGLE Metal on Intel Iris Plus
655. The machine had a Core i5-8259U and 8 GiB of RAM.

Opening starts at the file input change and ends at the first canvas flush
after loading. Each navigation sample sends one wheel event per browser
animation frame. Zoom uses Ctrl+wheel. The test observes the zoom label
update after each CanvasKit flush and excludes the first 400 ms. These
rates describe frame submission. GPU completion and display latency were
not measured. Each sample runs for at least 2.6 seconds and extends up to
roughly 15 seconds for slow scenes. Treat single-run results, especially
percentiles from very few frames, as indicative.

### Measurements after optimization

| Scene | Open (ms) | Pan (fps) | Zoom (fps) | Hand pan (fps) | Pan p95 (ms) | JS heap (MiB) | Renderer RSS (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Empty | 12.7 | 60 | 60 | — | 18.1 | 5.3 | 278.3 |
| 100 rectangles | 59.7 | 60 | 60 | — | 17.2 | 5.9 | 209.5 |
| 1,000 rectangles | 90.7 | 59.6 | 60 | 60 | 18.7 | 7.7 | 293.9 |
| 5,000 rectangles | 324.3 | 51 | 54 | 60.1 | 25.1 | 12.5 | 303.9 |
| 240 images | 1318.8 | 60 | 60.1 | — | 18.4 | 6.1 | 385.1 |
| 500 animated rectangles | 143.9 | 60 | 60 | — | 18.6 | 15.1 | 243.7 |
| 10,000 curve nodes | 576.9 | 56.6 | 60.1 | 60 | 25.8 | 10.7 | 203.4 |
| 40,000 curve nodes | 1123.4 | 23.5 | 19.2 | 60 | 66.5 | 26.4 | 220 |

Playback of 500 rectangles with 3,000 keys for translation and rotation
submitted 28.8 fps at a target of 30, with a 48 ms p95 interval. The pan
and zoom columns measure navigation before opening the timeline.

### Baseline on the same machine

| Scene | Open (ms) | Pan (fps) | Zoom (fps) | Hand pan (fps) | Pan p95 (ms) | JS heap (MiB) | Renderer RSS (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Empty | 10.3 | 60 | 60 | — | 17.6 | 5.3 | 282.3 |
| 100 rectangles | 41.7 | 60 | 59.9 | — | 17.8 | 5.8 | 282.4 |
| 1,000 rectangles | 124.6 | 20 | 19.9 | 41.9 | 54.4 | 6.1 | 227.7 |
| 5,000 rectangles | 1161.6 | 1.7 | 2.2 | 4.9 | 701.3 | 8.9 | 203.4 |
| 240 images | 3619.4 | 41.5 | 55.5 | — | 67 | 5.9 | 302.4 |
| 500 animated rectangles | 184.5 | 28.6 | 36.4 | — | 47.1 | 14.6 | 337.4 |
| 10,000 curve nodes | 754.3 | 2.2 | 1.6 | 4.1 | 487.2 | 9.6 | 257.6 |
| 40,000 curve nodes | 4118.6 | 0.5 | 0.4 | 2.2 | 2919.5 | 22.1 | 447.3 |

The animation scene uses 500 rectangles with position and rotation tracks
(3,000 keys total). Playback submitted 29.6 fps at a target of 30, with a
37.6 ms p95 interval. Its pan and zoom measurements were taken before
opening the timeline. Each curve has 500 cubic nodes with two handles each.
For windows with fewer than three usable intervals the benchmark reports
frames divided by total time, including warmup, and omits the percentile.

The initial CPU profile over 1,000 rectangles included marker rectangle
drawing in 21% of samples. The editor now draws controls from an atlas and
batches handle lines. It caches CanvasKit paths, uses Palka's spatial index
to narrow picking and snap candidates, and skips offscreen geometry with
conservative bounds. Text overflow, effects and frame clipping require
special treatment. During a live gesture the editor checks mutable geometry
instead of relying on the last committed viewport index.

Navigation improved most on large vector scenes. With 40,000 curve nodes,
zoom still showed stalls. The Hand tool hid the controls and reached 60 fps
while panning. Playback was slightly slower in this run. Short runs varied
with machine load.

### Memory under repeated image loads

Each image scene places 24 distinct 1024 × 1024 PNGs ten times each.
In one tab the test alternated between the image document and an empty
document four times. Each measurement followed a forced JavaScript garbage
collection.

| Measurement (MiB) | Fresh | First image scene | Blank 1 | Blank 2 | Blank 3 | Blank 4 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| V8 backing storage before | 8.9 | 40.5 | 40.5 | 72.0 | 103.6 | 128.6 |
| V8 backing storage after | 8.9 | 40.5 | 40.5 | 40.5 | 40.5 | 40.5 |
| JS heap after | 4.6 | 6.1 | 5.5 | 5.6 | 5.7 | 5.8 |
| Renderer RSS after | 270.0 | 385.1 | 384.1 | 343.7 | 343.5 | 344.2 |

Opening a file preserves the previous document in undo history. Repeated
payloads now share encoded data and decoded images. Local history has a
64 MiB soft budget for snapshot content and assets, with a 100-step cap.
The nearest undo and redo entries remain available even over budget.
The short run cannot rule out leaks over longer sessions.

Renderer RSS is the sum of resident sizes of the benchmark browser's
renderer processes at sample time. It varies with OS paging and excludes
the separate GPU process. The V8 measurements overlap with RSS. These
figures should not be added together or interpreted as peak usage.
