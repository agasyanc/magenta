# Release notes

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
