# Magenta roadmap

[Overview](README.md) · [Architecture](docs/architecture.md) · [Editor guide](docs/editor.md) · [Contributing](CONTRIBUTING.md)

Magenta should open straight to a canvas. A designer can keep a file on one
device, move it to a team’s own server or choose a paid, managed workspace.
The same editable document should travel between all three.

This is a working list. The order reflects current priorities. Dates, pricing
and plan limits are open questions.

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
- [ ] Reduce the cost of dense, overlapping curve controls at low zoom.
- [ ] Share embedded resources across stored server revisions.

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

- [ ] Add console and token-protected web setup and remote Personal provisioning.
- [x] Convert a local Personal owner to Team while retaining the workspace.
- [x] Add Palka account dialogs, email/password sign-in and explicit guest file claiming.
- [x] Enforce open, invite-only, approval and closed signup policies with revocable invitations.
- [ ] Provision users directly through administration in closed mode.
- [x] Add optional mail, verification, recovery codes and password reset.
- [ ] List devices and revoke individual sessions remotely.
- [ ] Manage system roles, ownership transfer, audit events and instance settings.
- [ ] Support account export and deletion with a 30-day cancellation period.

## Phase 3 · Workspaces and projects

- [x] Add [team workspaces](docs/teams.md), creation policies, invitations and five membership roles.
- [x] Inherit and override access at workspace, project and document levels.
- [x] Organize documents with [projects, previews, name search, favorites and trash](docs/editor.md#file-manager).
- [ ] Track recently opened documents across devices.
- [ ] Add pages within a document and shared libraries for colors, type and components.

## Phase 4 · Storage and lifecycle

- [ ] Extract resources into Active Storage with workspace-local deduplication and portable export.
- [ ] Meter documents, retained versions, trash and unique resources against quotas.
- [ ] Add configurable hourly, daily and weekly pruning with named revision protection.
- [x] Restore trashed documents and purge after 30 days by default.

## Deployment and service

### Self-hosted

- [ ] Package a single-instance installation with persistent storage and a health check.
- [ ] Document configuration, first-owner setup and invitation-only registration.
- [ ] Ship backup and restore commands and test upgrades against existing documents.
- [ ] Offer local disk storage by default and optional object storage for larger libraries.
- [ ] Add storage quotas, request limits and an administration view.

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

- [ ] Add layout constraints, reusable components and instance overrides.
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
- [ ] Package large documents with separate assets, previews and a manifest.
- [ ] Add import and export adapters and optional server-side conversion jobs.
- [ ] Expose a documented automation API and extension permissions.

## Later · Desktop

- [ ] Run the same editor offline with native file access and optional workspace sync.
- [ ] Check shortcuts, clipboard, trackpad, pen input and high-density displays.
- [ ] Replay the same editing sessions on web and desktop and compare saved documents.
- [ ] Test recovery, installer signing and updates before distribution.
