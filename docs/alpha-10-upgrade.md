# Upgrading from alpha.9 and rolling back

[Installation](installation.md) · [Backup and restore](backups.md) · [Package v1](package-v1.md)

The database schema remains at `20261224000015`. Both versions support
native document versions 1–35 and package v1. Existing documents need
no conversion. Before switching releases, finish sync, save
unsynced work locally and close open tabs. Server backups exclude browser
drafts and local files. Reload the editor after switching versions.

**Roll back from the alpha.9 backup.** The alpha.9 editor can open a
document saved on alpha.10 and silently drop object opacity
(`compositeOpacity`), the radial gradient focal point (`focal`) and its
matrix (`transform`) on save. Keep later edits in a separate alpha.10
backup or local package and reopen them with alpha.10. Do not point the
old server at the upgraded volume.

## Local Personal

1. On alpha.9, create a standalone SQLite backup. Stop the launcher.
   Preserve the original checkout, the entire stopped `storage/` directory
   including SQLite sidecars and uploads, and the original secret
   (`tmp/local_secret.txt` or the configured external key). Protect the
   secret separately.
2. Verify the backup on an isolated copy of alpha.9. Place it in an empty
   storage directory as the configured SQLite database. Use the same key
   and check the owner, named revision and image content.
3. For the upgrade, use a copy of the complete stopped storage and key on
   alpha.10. Run `bin/rails db:prepare` and start the launcher on the
   original origin. Check the local owner and history, save a new edit,
   then create and verify a separate standalone backup on alpha.10.
   Standalone backups embed image originals. Saving a restored revision
   can externalize them again.
4. To roll back, stop alpha.10 and retain its storage separately. Restart
   alpha.9 with the untouched original data and key. Check that the old
   revisions are readable and a new save succeeds.

## Team with Docker Compose

Block public access and pause external writers. Record the source revision,
project name, volume, port and Compose overrides. Preserve the configuration
and `SECRET_KEY_BASE` separately. On alpha.9, run the following from the
installation directory.

```sh
docker compose stop web worker
bin/backup backups/before-alpha10.magenta-backup
bin/restore --verify backups/before-alpha10.magenta-backup
```

Keep a copy off the host. Use the same project name, volume, port and
configuration for the upgrade. On alpha.10 run

```sh
bin/install
docker compose ps
docker compose exec -T web bin/rails magenta:resources:check
```

Expect the existing owner and zero resource failures. If the setup wizard
appears, stop and verify the volume and project name. Check team grants,
denied access, a guest document, trash, comments, images, a named revision
and a new save. Create and verify a separate post-upgrade archive.

```sh
bin/backup backups/after-alpha10.magenta-backup
bin/restore --verify backups/after-alpha10.magenta-backup
```

To recover alpha.10, follow the [fresh storage procedure](backups.md)
with the matching code, post-upgrade archive and key. Review accounts,
permissions, delivery settings and queued jobs before resuming service.

## Rollback

Stop the upgraded services and preserve their volume. Restore the
**pre-upgrade archive** using alpha.9 and its original key in a fresh
Compose project. Set a distinct project name and unused port for every
command. Build the image first. Running the installer before restoring
would populate the empty destination.

```sh
docker compose build web
bin/restore --verify /secure/before-alpha10.magenta-backup
bin/restore /secure/before-alpha10.magenta-backup
docker compose up -d --wait web
```

Keep the server private. Later edits and account changes remain on the
upgraded volume. A revoked session can become valid at the old recovery
point. Review permissions and invalidate password sessions before reopening
access if credentials or grants changed.

```sh
docker compose exec -T web bin/rails runner 'User.where(local_profile: false).update_all("session_version = session_version + 1")'
```

Check a fresh login, permissions, history, image data and a new save.
Review pending jobs before starting the worker. Restoring a queue can
repeat work completed after the backup.

## Rehearsal results

The [release checks](../CONTRIBUTING.md#release-upgrade-checks) used
synthetic data created on tag `v0.1.0-alpha.9` (`6c3d97c`) and the
alpha.10 working tree. Existing user installations were left untouched.

- [Personal](../test/upgrade_personal.rb) compared the local owner,
  workspace key, document and both revisions including the named first
  revision. The standalone alpha.9 backup restored in empty storage.
  The upgrade accepted a new save. Restoring the alpha.10 backup recovered
  the recent document, all three revisions and embedded images. Restoring
  the first revision created a fourth and externalized one original.
  SQLite integrity and foreign-key checks passed. The rollback copy
  matched the original data and accepted a new save on alpha.9.
- The [package check](../test/upgrade_package.mjs) saved a two-page
  document with two image IDs sharing a PNG and an asymmetric width
  point. Alpha.9 opened the alpha.10 package and wrote one back. The
  thumbnail and 880-byte native document matched in both directions.
  Adding the three new paint fields and a gradient produced a 1,354-byte
  document. Its alpha.10 package round trip preserved the thumbnail and
  document. Personal and Team compared the complete document after
  restoring the alpha.10 backups. Re-saving through the alpha.9 codec
  dropped all three fields.
- The HTTP check on the upgraded production server fetched the
  fingerprinted SVG import, export and package worker scripts. All three
  returned HTTP 200 with JavaScript content types.
- [Team](../test/upgrade.mjs) used three isolated Compose projects.
  The upgrade preserved two accounts, five files, six revisions, three
  workspace originals, guest storage, access rules, comments, favorites,
  trash, settings, invitations, recovery codes and uploads. The queued job
  completed. Both archives passed verification.
- Recovery on a fresh alpha.10 volume restored the third account, recent
  document, seven revisions and three originals. Both imported image IDs
  resolved to the existing team original. The revoked session remained
  invalid, the restricted file remained hidden and a new save succeeded.
- Restoring the earlier archive on alpha.9 recovered the initial data and
  permissions. The queued job ran again. The session revoked on alpha.10
  became valid again. Resetting session versions rejected the old cookies.
  A fresh login succeeded and the user could read the new rollback save.

## Local release verification

All 80 Chrome tests passed after targeted reruns, with no skipped or
cancelled tests. The 39 functional `bin/check-*` scripts, Personal setup,
registration approval and the standalone streaming package test covered
73 cases. The [performance comparison](alpha-10-rendering.md) ran separately.

The initial isolated copies lacked the cover and example documents.
The SVG resilience and recent files tests passed with those fixtures.
The circular clip warning timed out once and passed on rerun. After two
width timeouts the Constraints test now waits for the selected frame's
panel before editing the shared width input. It passed three consecutive
runs. These checks used Chrome on macOS.

All nine recovery cases passed, including offline SVG placement,
unsynced drafts and a renderer crash. Two HTTPS editors reconnected
after a production server restart. Reopening a complex package in a
new profile reproduced all 16 captures.

The remaining seven tests used `ruby script/workspace_benchmark.rb --browser`
with the Homebrew SQLite CLI. The system CLI failed to open the WAL
database read-only. Backup and restore verified 100 revisions per
workspace, with two distinct originals for the same 10 MiB image.
The current editor restored version 57 and downloaded a portable document.
Alpha.9, alpha.8, alpha.7, alpha.5, alpha.4 and alpha.2 each opened,
edited and exported it offline. This fixture uses compatible fields.
The [rollback limitation](#upgrading-from-alpha9-and-rolling-back) still applies.

### Export

[Comparison sheet](alpha-10-export.png) · [128 measurements](alpha-10-export.json)

The pixel suite compared eight editor frames at 0.5×, 1×, 2× and 3×
in PNG, SVG, JPEG and WebP. The new scene passes through the SVG worker
and combines object opacity, a stroke and a transformed radial gradient
with an offset focal point. All 16 new samples passed the existing limits.

Drawing translucent PNG pixels through a second browser canvas introduced
rounding in RGB. The test now decodes PNG samples directly in CanvasKit.
Chrome still decodes each image and checks its dimensions. The table shows
maximum per-frame mean absolute errors on a 0–255 scale for premultiplied
RGB and alpha. The last column counts pixels with any channel error above
32 in the worst frame.

| Format | Samples | RGB | Alpha | Pixels above threshold |
| --- | ---: | ---: | ---: | ---: |
| PNG | 32 | 0 | 0 | 0% |
| SVG | 32 | 0.8304 | 2.4921 | 2.7344% |
| JPEG | 32 | 2.2176 | 0 | 1.5495% |
| WebP | 32 | 1.5275 | 0 | 1.1719% |

The batch test checked 200 files from 100 frames, cancellation, encoder
failure and retry. A remote edit during encoding preserved the export
snapshot and shared history.

### CI

Local `bin/ci` passed with 416 JavaScript tests and 137 Rails tests
(1,327 assertions), both dependency audits, RuboCop, Brakeman, TypeScript
and seed loading. The separate workflow command
`RAILS_ENV=test bin/rails db:test:prepare test` also passed.
`node test/compose.mjs` verified installation, online administrator backup,
refusal to overwrite populated storage, fresh recovery and the restored job.

Run the hosted workflow on the release commit before tagging.
