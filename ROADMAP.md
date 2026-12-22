# Magenta roadmap

[Overview](README.md) · [Editor guide](docs/editor.md) · [Contributing](CONTRIBUTING.md)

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

## Next · Protect work in progress

The first milestone is simple to test. Close a tab unexpectedly, open Magenta
again and recover the last draft without overwriting a newer server copy.

- [ ] Show the active destination, unsaved changes and the last successful save.
- [ ] Save local recovery drafts and offer restore, download or discard on return.
- [ ] Queue server saves while offline and retry when connectivity returns.
- [ ] On a conflicting edit, preserve both copies and let the user choose.
- [ ] Add named versions, previews and restore as a new revision.

## Next · Workspaces and projects

- [ ] Keep a direct path to a blank canvas and local files without signing in.
- [ ] Add accounts, recovery and a way to claim existing browser-owned files.
- [ ] Create personal and team workspaces with invitations and owner, editor and viewer roles.
- [ ] Organize projects and documents with thumbnails, search, recent files, favorites and trash.
- [ ] Add pages within a document and shared libraries for colors, type and components.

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

- [ ] Share links with view or comment permissions, expiry and revocation.
- [ ] Pin comments to frames and objects, reply in threads and resolve discussions.
- [ ] Show presence, cursors and selections, with an option to follow a teammate.
- [ ] Synchronize concurrent edits and preserve individual undo history.

## Later · Extend the editor

- [ ] Add layout constraints, reusable components and instance overrides.
- [ ] Add a timeline, playback, keyframe editing, motion paths and easing curves.
- [ ] Package large documents with separate assets, previews and a manifest.
- [ ] Add import and export adapters and optional server-side conversion jobs.
- [ ] Expose a documented automation API and extension permissions.

## Later · Desktop

- [ ] Run the same editor offline with native file access and optional workspace sync.
- [ ] Check shortcuts, clipboard, trackpad, pen input and high-density displays.
- [ ] Replay the same editing sessions on web and desktop and compare saved documents.
- [ ] Test recovery, installer signing and updates before distribution.
