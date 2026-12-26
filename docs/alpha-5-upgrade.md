# Upgrading from alpha.4 and rolling back

[Installation](installation.md) · [Backup and restore](backups.md) · [Document format](document.md)

The database schema stays at `20261224000015`. Existing documents need no
batch conversion. Alpha.5 reads native versions 1–34 and chooses the earliest
format that supports the saved features. Adding a page, grouping objects or
using other new features can move a file past version 12. Alpha.4 cannot
open these documents. This also applies to revisions and pending browser drafts.

## Before the upgrade

1. Ask editors to sync, save separate copies of unsynced work and close their
   tabs. Keep an alpha.4 copy of any document that must open in both editors.
2. Pause public access and other writers. Record the original commit, Compose
   project, storage volume and configuration. Store the secret separately.
3. In the alpha.4 checkout stop both services and verify a recovery point.
   Copy it off the host.

```sh
docker compose stop web worker
bin/backup backups/before-alpha5.magenta-backup
bin/restore --verify backups/before-alpha5.magenta-backup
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
project. Open a copy of an existing document, add a page, save and reopen it.
Check that a second editor receives the update. Reload clients before allowing
writes. Keep the pre-upgrade backup when creating subsequent backups.

## Rollback

**Use the pre-upgrade archive.** Both releases use the same schema number, so
a successful archive verification alone cannot establish that the older editor
can read the documents inside. Preserve the upgraded storage separately.
Changes after the original backup stay on that volume.

Stop writers and services. With the original alpha.4 code, secret and an empty,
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
secret. Use copies in a clean alpha.5 checkout, run `bin/rails db:prepare`
and check the local owner and document history. To roll back, reopen the
unchanged original data with alpha.4 and its original secret.

## Rehearsal results

Both checks started with synthetic data on tag `v0.1.0-alpha.4` (`a69258b`).
The tests use separate copies for rollback. See [running the checks](../CONTRIBUTING.md#release-upgrade-checks).

- [Personal](../test/upgrade_personal.rb) retained the local owner, workspace
  key, image and two original revisions. A standalone SQLite backup restored
  a third revision with two pages and a recent entry. Restoring an earlier
  image revision created a fourth revision. The original alpha.4 copy accepted
  a new save without the later edits.
- [Team](../test/upgrade.mjs) checked the original rows, permissions, guest storage,
  discussions, sessions, named versions, three separate image originals and
  a pending queue job. A fresh volume restored the alpha.5 two-page save and
  preserved session revocation. A separate alpha.4 volume restored the old
  archive. Resetting sessions rejected the old cookies, then a fresh password
  login and a new save succeeded.

A separate [workspace test](../script/workspace_benchmark.rb) verified 100
revisions in each of two workspaces after restore. A shared 10 MiB image
occupied one original per workspace. The editor restored revision 57 as a
new head and exported a version 12 copy. Both alpha.4 and alpha.2 opened,
edited and exported the file offline. The unedited round trips had identical
SHA-256 digests. Both editors also reopened the exported timeline examples.
