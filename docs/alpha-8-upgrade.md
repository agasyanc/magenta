# Upgrading from alpha.7 and rolling back

[Installation](installation.md) · [Backup and restore](backups.md) · [Package v1](package-v1.md)

The schema remains at `20261224000015`. Both versions support native
document versions 1–35. Servers continue to store document snapshots and
workspace resources. No bulk conversion is required.

**Before changing versions**, ask users to sync, save unsynced edits
separately and close their tabs. Alpha.7 can open a native `.magenta`
JSON export from alpha.8. It cannot open `.magentapack` directly.
Export any packages needed on the old version while alpha.8 is available.
A server backup excludes local files and browser drafts.

## Local Personal

1. Stop the launcher. Keep the original checkout and copy its complete
   `storage/` directory, including SQLite sidecars and uploads. Preserve
   `tmp/local_secret.txt` or the original external secret separately.
2. Install the candidate with the same configuration. Use copies of
   the stopped storage and key, run `bin/rails db:prepare` and start it
   on the same origin. Check the existing local owner, a document, its
   named revision, the embedded images and a new save.
3. For standalone recovery, use a copy of the local SQLite backup in an
   empty storage directory with the matching configuration. Check the
   images in historical versions before resuming edits. The standalone
   backup embeds the resources. The next save can externalize them again.
4. To roll back, stop the new launcher and preserve the upgraded data.
   Reopen the untouched original storage with alpha.7 and its secret.
   Verify the original history and a new save.

## Team with Docker Compose

Block public access and pause all other writers. Record the original
source, Compose project name, volume, overrides and port. Keep a private
copy of the configuration, including `SECRET_KEY_BASE`, separately.
On alpha.7, stop the services and take a verified recovery point.

```sh
docker compose stop web worker
bin/backup backups/before-alpha8.magenta-backup
bin/restore --verify backups/before-alpha8.magenta-backup
```

Copy the archive off the host. In the new checkout keep the same project
name, volume, port, settings and key. Run the upgrade privately.

```sh
bin/install
docker compose ps
docker compose exec -T web bin/rails magenta:resources:check
```

Expect the existing owner and zero resource failures. If the setup wizard
appears, stop and check the volume and project name. Verify allowed and
denied access, a guest document, trash, images, comments, a named revision
and a new save. Have clients reload. Take a separate alpha.8 backup and
verify it. Preserve the pre-upgrade archive.

For disaster recovery, follow the [fresh storage procedure](backups.md)
using the matching source, archive and key. Keep the restored services
private while reviewing accounts, grants, mail and pending jobs.

## Rollback

Stop the upgraded services and retain their volume separately. With the
original alpha.7 code and key, restore the **pre-upgrade archive** into a
new, empty Compose project. Build the matching image before restoring.
Running the installer on an empty volume would initialize it too early.
Start only the web service until access and queued work have been reviewed.

A rollback returns to the backup time. Newer edits and account changes
remain on the upgraded volume. A session revoked after the backup can
become valid again. Invalidate password sessions before reopening access
if credentials or permissions may have changed.

```sh
docker compose exec -T web bin/rails runner 'User.where(local_profile: false).update_all("session_version = session_version + 1")'
```

Check a fresh login, permissions, history, image data and a new save.
Review pending jobs before starting the worker. A job that ran after the
backup can run again after restoring it.

## Rehearsal results

The [reproducible checks](../CONTRIBUTING.md#release-upgrade-checks)
used synthetic data created on tag `v0.1.0-alpha.7` (`343a619`) and the
alpha.8 working tree. The [package fixture](../test/upgrade_package.mjs)
uses the production reader and serializer to import two pages sharing a
PNG and add an asymmetric width point. A separate check reserialized
the resulting 880-byte native JSON with the tagged alpha.7 codec and
obtained identical bytes.

- [Personal](../test/upgrade_personal.rb) retained the local owner and
  two revisions, including the named first revision. A standalone backup
  restored the recent file, all three revisions and embedded image bytes
  in empty storage. Restoring the first revision created a fourth.
  SQLite integrity and foreign-key checks passed. The rollback copy
  matched the original data and accepted a new save on alpha.7.
- [Team](../test/upgrade.mjs) used three isolated Compose projects.
  The original five documents, six revisions, three workspace-scoped
  originals, two accounts, invitations, recovery codes, permissions,
  comments, guest storage, favorites and trash survived the upgrade.
  The queued job completed. Both archives passed verification.
- A fresh alpha.8 volume recovered the third account, recent document,
  seven revisions and three originals. Both imported image IDs referred
  to one existing original. The revoked session remained revoked. The
  restricted file stayed hidden and the editor could save a new revision.
- Restoring the old archive on alpha.7 recovered two accounts, six
  revisions and the original permissions. The pending job ran again.
  The session revoked on alpha.8 was valid at the old recovery point.
  Resetting session versions rejected the old cookies. A fresh password
  login succeeded and the new rollback save was readable.

## Local release verification

All 66 Chrome tests passed without skips. The first 61 covered the 34
functional `bin/check-*` scripts,
the Personal setup and approval variants, and the standalone streaming
format test. Performance measurements are tracked separately.

`ruby script/workspace_benchmark.rb --browser` verified 100 revisions per
workspace after backup and restore. The same 10 MiB image occupied two
independent originals across Personal and Team. The editor restored
version 57 and exported native JSON. Alpha.7, alpha.5, alpha.4 and alpha.2
each opened, edited and exported that document offline with the original
image intact. The local run used Homebrew SQLite and a short temporary
directory after the system CLI failed to open the temporary database.

Two regressions surfaced during verification.

- The npm audit prompted an update to fflate 0.8.4. Its streaming writer
  omitted the data descriptor bit in the ZIP central directory. The
  package writer now matches the local headers. The reader still rejects
  inconsistent flags.
- Selecting a nested instance could reset the pending Swap choice on the
  next paint. The Layers panel now updates the picker during the click.
  The original two-editor scenario and the new immediate selection
  assertion both passed.

`bin/ci` passed with 401 JavaScript tests and 137 Rails tests (1,327
assertions). The workflow's separate Rails database preparation and test
command also passed. RuboCop, TypeScript, Brakeman, both dependency audits
and seed loading passed. `node test/compose.mjs` verified a fresh install,
an online administrator backup, refusal to overwrite populated storage,
recovery on a fresh volume and completion of the queued job.

Check the hosted workflow on the release commit before tagging.
