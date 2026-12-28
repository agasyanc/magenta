# Upgrading from alpha.8 and rolling back

[Installation](installation.md) · [Backup and restore](backups.md) · [Package v1](package-v1.md)

The database schema remains at `20261224000015`. Both versions support
native document versions 1–35 and package v1. The export changes require
no document conversion. Before switching releases, finish sync, save
unsynced work locally and close open tabs. Server backups exclude browser
drafts and local files. Reload the editor after switching versions.

## Local Personal

1. On alpha.8, create a standalone SQLite backup. Stop the launcher.
   Preserve the original checkout, the entire stopped `storage/` directory
   including SQLite sidecars and uploads, and the original secret
   (`tmp/local_secret.txt` or the configured external key). Protect the
   secret separately.
2. Verify the backup on an isolated copy of alpha.8. Place it in an empty
   storage directory as the configured SQLite database. Use the same key
   and check the owner, named revision and image content.
3. For the upgrade, use a copy of the complete stopped storage and key on
   alpha.9. Run `bin/rails db:prepare` and start the launcher on the
   original origin. Check the local owner and history, save a new edit,
   then create and verify a separate standalone backup on alpha.9.
   Standalone backups embed image originals. Saving a restored revision
   can externalize them again.
4. To roll back, stop alpha.9 and retain its storage separately. Restart
   alpha.8 with the untouched original data and key. Check that the old
   revisions are readable and a new save succeeds.

## Team with Docker Compose

Block public access and pause external writers. Record the source revision,
project name, volume, port and Compose overrides. Preserve the configuration
and `SECRET_KEY_BASE` separately. On alpha.8, run the following from the
installation directory.

```sh
docker compose stop web worker
bin/backup backups/before-alpha9.magenta-backup
bin/restore --verify backups/before-alpha9.magenta-backup
```

Keep a copy off the host. Use the same project name, volume, port and
configuration for the upgrade. On alpha.9 run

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
bin/backup backups/after-alpha9.magenta-backup
bin/restore --verify backups/after-alpha9.magenta-backup
```

To recover alpha.9, follow the [fresh storage procedure](backups.md)
with the matching code, post-upgrade archive and key. Review accounts,
permissions, delivery settings and queued jobs before resuming service.

## Rollback

Stop the upgraded services and preserve their volume. Restore the
**pre-upgrade archive** using alpha.8 and its original key in a fresh
Compose project. Set a distinct project name and unused port for every
command. Build the image first. Running the installer before restoring
would populate the empty destination.

```sh
docker compose build web
bin/restore --verify /secure/before-alpha9.magenta-backup
bin/restore /secure/before-alpha9.magenta-backup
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
synthetic data created on tag `v0.1.0-alpha.8` (`5bb9f06`) and the
alpha.9 working tree. Existing user installations were left untouched.

- [Personal](../test/upgrade_personal.rb) compared the local owner,
  workspace key, document and both revisions including the named first
  revision. The standalone alpha.8 backup restored in empty storage.
  The upgrade accepted a new save. Restoring the alpha.9 backup recovered
  the recent document, all three revisions and embedded images. Restoring
  the first revision created a fourth and externalized one original.
  SQLite integrity and foreign-key checks passed. The rollback copy
  matched the original data and accepted a new save on alpha.8.
- The [package check](../test/upgrade_package.mjs) saved a two-page
  document with two image IDs sharing a PNG and an asymmetric width
  point. Alpha.8 opened the alpha.9 package and wrote one back. The
  thumbnail and 880-byte native document matched in both directions.
- The HTTP check on the upgraded production server fetched the
  fingerprinted export and package worker scripts. Both returned HTTP
  200 with JavaScript content types.
- [Team](../test/upgrade.mjs) used three isolated Compose projects.
  The upgrade preserved two accounts, five files, six revisions, three
  workspace originals, guest storage, access rules, comments, favorites,
  trash, settings, invitations, recovery codes and uploads. The queued job
  completed. Both archives passed verification.
- Recovery on a fresh alpha.9 volume restored the third account, recent
  document, seven revisions and three originals. Both imported image IDs
  resolved to the existing team original. The revoked session remained
  invalid, the restricted file remained hidden and a new save succeeded.
- Restoring the earlier archive on alpha.8 recovered the initial data and
  permissions. The queued job ran again. The session revoked on alpha.9
  became valid again. Resetting session versions rejected the old cookies.
  A fresh login succeeded and the user could read the new rollback save.

## Local release verification

All 71 Chrome tests passed with no skips or cancellations. The 36
functional `bin/check-*` scripts, Personal setup, registration approval
and the standalone streaming package test accounted for 65 tests. This
includes the [batch regression](alpha-9-exports.md#batch-regression),
112 decoded export comparisons, offline recovery and two HTTPS editors
reconnecting after a production server restart.

The remaining six tests ran via `ruby script/workspace_benchmark.rb --browser`.
The storage check verified 100 revisions in each of two workspaces after
backup and restore. The same 10 MiB image occupied two separate originals.
The current editor restored version 57 and downloaded a portable document.
Alpha.8, alpha.7, alpha.5, alpha.4 and alpha.2 each opened, edited and
exported it offline with the original image intact. The same clients
checked the timeline and nested timeline fixtures.

Local `bin/ci` passed with 409 JavaScript tests and 137 Rails tests
(1,327 assertions). Both dependency audits, RuboCop, TypeScript, Brakeman
and seed loading passed. The workflow's separate Rails database preparation
and test command also passed. `node test/compose.mjs` verified installation,
an online administrator backup, refusal to overwrite populated storage,
recovery on an empty volume and completion of the restored job.

These results cover the local working tree. Verify the hosted workflow
on the release commit before tagging.
