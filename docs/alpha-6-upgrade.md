# Upgrading from alpha.5 and rolling back

[Installation](installation.md) · [Backup and restore](backups.md) · [Document format](document.md)

The database schema stays at `20261224000015`. Existing documents need no
batch conversion. Alpha.6 reads native versions 1–35. A file with width
points requires version 35. Alpha.5 reads up to version 34. This also applies
to saved revisions and pending browser drafts. Keep older copies for rollback.

## Before the upgrade

1. Ask editors to sync, save separate copies of unsynced work and close their
   tabs. Keep an alpha.5 copy of any document that must open in both editors.
2. Pause public access and other writers. Record the original commit, Compose
   project, storage volume and configuration. Store the secret separately.
3. In the alpha.5 checkout stop both services and verify a recovery point.
   Copy it off the host.

```sh
docker compose stop web worker
bin/backup backups/before-alpha6.magenta-backup
bin/restore --verify backups/before-alpha6.magenta-backup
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

Stop writers and services. With the original alpha.5 code, secret and an empty,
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
secret. Use copies in a clean alpha.6 checkout, run `bin/rails db:prepare`
and check the local owner and document history. To roll back, reopen the
unchanged original data with alpha.5 and its original secret.

## Rehearsal results

The [upgrade checks](../CONTRIBUTING.md#release-upgrade-checks) started from
tag `v0.1.0-alpha.5` (`0e6379d`) with synthetic data. Each rollback used a
separate copy of the pre-upgrade data.

- **Personal.** The owner, workspace, image and two versions survived the
  upgrade. A standalone backup restored a two-page version 35 document with
  an asymmetric width point. Restoring an older revision created a fourth
  version. The original installation accepted a new save after rollback.
- **Team.** The Compose upgrade preserved grants, guest storage, sessions,
  comments, history, three isolated image originals and a queued job.
  A fresh volume restored the exact version 35 file and honored a session
  revocation. After rollback, the old editor could write again. Resetting
  session versions invalidated pre-backup cookies and a new login succeeded.
- **File compatibility.** The editor round-tripped a version 34
  [Blend document](../test/fixtures/files/alpha5-blend.magenta) generated
  by the tagged alpha.5 editor without changing its parsed contents.
  The [workspace benchmark](../script/workspace_benchmark.rb) verified 100
  revisions per workspace after restore and two separate originals of the
  same 10 MiB image. The editor restored revision 57 and exported a portable
  copy for older clients.
  Alpha.5, alpha.4 and alpha.2 each opened, edited and exported that copy
  offline. This file did not contain width points.
