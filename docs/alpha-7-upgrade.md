# Upgrading from alpha.6 and rolling back

[Installation](installation.md) · [Backup and restore](backups.md) · [Document format](document.md)

The database schema stays at `20261224000015`. Alpha.6 and alpha.7 share native versions 1–35. No document migration or
server protocol change is required. Rendering caches are transient.

## Before the upgrade

1. Ask editors to sync, save separate copies of unsynced work and close their
   tabs. Keep an alpha.6 copy of any document that must open in both editors.
2. Pause public access and other writers. Record the original commit, Compose
   project, storage volume and configuration. Store the secret separately.
3. In the alpha.6 checkout stop both services and verify a recovery point.
   Copy it off the host.

```sh
docker compose stop web worker
bin/backup backups/before-alpha7.magenta-backup
bin/restore --verify backups/before-alpha7.magenta-backup
```

## Upgrade a Compose installation

Use the same Compose project, volume, overrides and secret in the new checkout.

```sh
bin/install
docker compose ps
docker compose exec -T web bin/rails magenta:resources:check
```

Expect the existing owner. If setup starts, check the project and volume before
continuing. Verify a recent file, named revision, image, comment and restricted
project. Open a copy of an existing document, add a width point to a stroke, save and reopen it.
Check that a second editor receives the update. Reload clients before allowing
writes. Keep the pre-upgrade backup when creating subsequent backups.

## Rollback

**Use the pre-upgrade archive.** Both releases use the same schema number, so
a successful archive verification alone cannot establish that the older editor
can read the documents inside. Preserve the upgraded storage separately.
Changes after the original backup stay on that volume.

Stop writers and services. With the original alpha.6 code, secret and an empty,
separate storage volume, follow the [restore procedure](backups.md). Start the
web service privately first. The snapshot can reactivate old credentials and
permissions. Review grants, invitations and recovery codes. Invalidate password
sessions before reopening access if they could have changed since the backup.

```sh
docker compose exec -T web bin/rails runner 'User.where(local_profile: false).update_all("session_version = session_version + 1")'
```

Check a fresh login, document history, image data and a new save. Review queued
work before starting the worker. Keep the upgraded volume until recovery has
been verified.

## Local Personal

Stop the launcher. Preserve the entire storage directory, including SQLite
sidecars and image originals, and `tmp/local_secret.txt` or the external
secret. Use copies in a clean alpha.7 checkout, run `bin/rails db:prepare`
and check the local owner and document history. To roll back, reopen the
unchanged original data with alpha.6 and its original secret.

## Rehearsal results

The [upgrade checks](../CONTRIBUTING.md#release-upgrade-checks) used the
tagged alpha.6 source (`294510b`) and synthetic data in isolated directories
and Compose projects.

- Personal retained the local owner and two revisions. A standalone backup
  restored a two-page file with an asymmetric width point. Restoring an old
  revision and saving on the original code after rollback both worked.
- Team retained users, sessions, guest storage, grants, comments, revision
  history, trash, three isolated image originals and a pending job.
  Fresh storage recovered the new version 35 file and session revocation.
  Rollback recovered the original rows and accepted a write from alpha.6.
- The [animated width fixture](../test/fixtures/files/alpha6-width.magenta)
  was exported by alpha.6 and saved by the candidate. Opening the result
  again with the tagged editor reproduced the original parsed document,
  including keyframes for position, left width and right width.

## Local release verification

- `bin/ci` passed in an isolated checkout of the candidate. It covered
  dependency installation, build, RuboCop, gem and npm audits, Brakeman,
  TypeScript, 368 editor tests, 137 Rails tests and seeds. The editor tests
  passed again after adding the SVG export and Redo assertions.
- `node test/compose.mjs` passed a clean installation, online backup,
  verification and recovery with a fresh storage volume.
- All 31 browser suites passed (52 tests). The first session run timed out
  opening the guest recovery dialog after logout. The previous page also
  clears the avatar before navigation. The test now waits for navigation
  and a bound Palka control. All three session cases passed on rerun.
- A pending resize was exercised with picking, cancellation, Undo/Redo,
  native export, SVG export and a shared change. The final pixels matched
  a direct draw. Shared changes here use the editor merge entry point.
  Separate browser suites exercise real network delivery.
- Hosted CI remains a release-commit check.
