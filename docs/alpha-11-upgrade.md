# Upgrading from alpha.10 to alpha.11

[Installation](installation.md) · [Backups](backups.md) · [Workspace libraries](editor.md#workspace-libraries)

The primary SQLite schema advances from `20261224000015` to
`20261229000016`. The migration creates `style_libraries` and
`style_library_versions`. Existing document styles remain local until
published. No conversion of existing documents or image originals is
required.

Before upgrading, finish synchronization, save any unsynced work locally
and close editor tabs. Keep both versions of the code, a verified backup
from alpha.10 and the original secret. Store the key separately. Backups
do not include local files or browser drafts.

**Use the alpha.10 recovery point for rollback.** Preserve any later
changes in a separate alpha.11 backup. A local package can carry the saved
drawing but does not replace the publication history, accounts and access
rules in a server backup. Keep the upgraded volume intact.

## Personal with the local launcher

1. On alpha.10 create a standalone SQLite backup. Stop `bin/local` and
   preserve the whole stopped `storage/` directory, including SQLite
   sidecars and uploads. Preserve `tmp/local_secret.txt` or the configured
   key and record the local port.
2. Verify the backup in an isolated alpha.10 checkout with the same key.
   Copy it into empty storage as the configured database, normally
   `storage/development.sqlite3`. Check the local owner, a named revision
   and an image. Standalone backups embed the originals.
3. Give alpha.11 a copy of the complete stopped storage and the key.
   Run `bin/rails db:prepare`, then `bin/local` on the original port.
   Check the owner and history. Save an edit, publish a style and create
   a separate backup. Verify it in another empty alpha.11 installation.
4. To roll back, stop alpha.11. Restart the original alpha.10 checkout
   with its preserved storage and key. Check that the old revisions
   open and a new save succeeds.

## Team with Compose

Pause external writers and isolate the installation from public traffic.
Record the Compose project, volume, port, overrides and source revision.
Preserve the original configuration including `SECRET_KEY_BASE`.

Run these commands on alpha.10 and keep an off-host copy of the archive.

```sh
docker compose stop web worker
bin/backup backups/before-alpha11.magenta-backup
bin/restore --verify backups/before-alpha11.magenta-backup
```

Switch to alpha.11 with the same Compose project, storage and configuration.

```sh
bin/install
docker compose ps
docker compose exec -T web bin/rails magenta:resources:check
```

Expect the existing owner, healthy web and worker services and zero
resource failures. If setup appears, stop and check the volume and project
name. Check a restricted project, a denied file, comments, guest access,
trash, history and image data. Verify a new save and library publication.

```sh
bin/backup backups/after-alpha11.magenta-backup
bin/restore --verify backups/after-alpha11.magenta-backup
```

For recovery use [fresh storage](backups.md#restore-to-a-new-host-or-empty-volume)
with alpha.11 and the second archive. Check the publication IDs, both
theme values, version history and revocations before resuming service.

## Team rollback

Stop alpha.11 and retain its storage separately. In a separate alpha.10
checkout with the original configuration, choose a new project name
and unused port for every command. Leave the destination empty until
restore completes. Running the installer first would populate the volume.

```sh
docker compose build web
bin/restore --verify /secure/before-alpha11.magenta-backup
bin/restore /secure/before-alpha11.magenta-backup
docker compose up -d --wait web
```

An older backup can reactivate sessions, guests and permissions revoked
after that backup. Review access while the server is private. To invalidate
all password sessions before accepting traffic, run

```sh
docker compose exec -T web bin/rails runner 'User.where(local_profile: false).update_all("session_version = session_version + 1")'
```

Verify a fresh sign-in and a save. Review restored jobs before starting
the worker with `docker compose up -d --wait`. Previously executed jobs
can run again. Reload clients on the restored origin.

## Rehearsal results

The [release checks](../CONTRIBUTING.md#release-upgrade-checks) used
synthetic installations created on `v0.1.0-alpha.10` (`2fc0202`) and
the alpha.11 working tree. No production data was used.

- [Personal](../test/upgrade_personal.rb) compared a digest of the local
  owner, workspace key, document and both revisions including a named
  revision. The original standalone backup restored into empty storage.
  After migration, a new edit, recent document and two library publications
  survived a second standalone restore. All three revisions retained their
  original PNG bytes. Restoring the first revision created a fourth and
  externalized one original. SQLite integrity and foreign-key checks passed.
  The original stopped copy on alpha.10 matched the original digest and
  accepted another save.
- The [package check](../test/upgrade_package.mjs) exchanged a package with
  two pages, a thumbnail, a variable-width stroke and two image IDs sharing
  one PNG. Both codecs preserved the data. A second document containing
  local style values, opacity and a transformed radial gradient also
  survived the alpha.10 codec. This check covers the local document only.
  Published versions belong to the server database.
- [Team](../test/upgrade.mjs) ran the production web and worker images
  with three isolated Compose projects. The migration preserved checksums
  for 18 tables, including two users, five files, six revisions, three
  originals, invitations, recovery codes, project permissions, trash,
  favorites, comments and settings. Existing sign-ins and guest storage
  worked. A queued job completed and the three browser worker assets loaded.
- Both archives passed verification on their matching builds. Restoring
  alpha.11 on fresh volumes recovered the third user, seven revisions,
  three originals, recent document and two library versions. Public IDs,
  style IDs and published values matched. A request from the member's
  personal workspace could not read the team publication. The revoked
  session remained invalid, denied access held and a new save succeeded.
- Alpha.10 rejected the alpha.11 archive during verification. Restoring
  the pre-upgrade archive recovered the original schema, table checksums,
  permissions and images. A new edit succeeded. The restored queue ran
  the earlier job again. The session revoked on alpha.11 became valid at
  the rollback point. Resetting session versions invalidated all three
  tested password cookies and a fresh login succeeded.

## Local release verification

All 87 Chrome tests passed on macOS on the first run, with no skips or
cancellations. Two isolated copies ran 79 cases across the 39 functional
`bin/check-*` scripts, Personal setup, registration approval and the
standalone streaming package test. [Performance](alpha-11-rendering.md)
was measured separately.

All six shared style cases passed, including concurrent updates, conflicting
versions, history restore, offline editing, access revocation, source
deletion and animated PNG comparisons after reopening. All nine recovery
cases passed. Two HTTPS editors reconnected after a Rails restart. A new
Chrome profile reproduced the complex package's document and frames.

The other eight cases ran via `ruby script/workspace_benchmark.rb --browser`
with Homebrew SQLite. Backup and restore verified 100 revisions in each
workspace and separate originals for the same 10 MiB image. The current
editor restored revision 57 and downloaded a portable document. Alpha.10,
alpha.9, alpha.8, alpha.7, alpha.5, alpha.4 and alpha.2 each opened, edited
and exported this fixture offline. It uses fields supported by those
versions. This check does not cover library metadata in older editors.

### Export

The [128 measurements](alpha-10-export.json) and the
[comparison sheet](alpha-10-export.png) generated on alpha.11 matched the
stored alpha.10 files byte for byte. Chrome decoded PNG, SVG, JPEG and
WebP for eight animation frames at 0.5×, 1×, 2× and 3×. PNG matched the
editor reference exactly. The other formats retained the
[previous error levels](alpha-10-upgrade.md#export).

The offline tests covered preview, background, quality, download sizes,
a 200-file ZIP, cancellation and retry after encoder failure. During a
remote edit the export kept its original snapshot while shared history
continued to update.

### CI

Local `bin/ci` passed in a clean copy with 425 JavaScript tests and
146 Rails tests (1,422 assertions). Both dependency audits, RuboCop,
Brakeman, TypeScript and seed loading passed. Running
`bin/rubocop -f github` and `RAILS_ENV=test bin/rails db:test:prepare test`
separately also passed.

`node test/compose.mjs` passed with a temporary Docker Compose project.
It checked first installation, an online administrator backup through
Solid Queue, refusal to overwrite populated storage and recovery on fresh
volumes. The restored installation retained accounts, a session, teams,
permissions, files, history, comments, an upload and a queued job.

Run the hosted workflow on the release commit before tagging.
