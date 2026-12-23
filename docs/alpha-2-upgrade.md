# Upgrading from alpha.1 and rolling back

[Installation](installation.md) · [Backups](backups.md) · [First alpha audit](alpha-audit.md)

The starting point is [v0.1.0-alpha.1](https://github.com/agasyanc/magenta/tree/v0.1.0-alpha.1)
at `c974344`, schema `20261223000007`. The alpha.2 candidate adds setup
fields in migration 8, then account state and administrative history in
migration 9. Existing accounts start with session version zero. Preserve
the original secret so signed sessions and guest workspace cookies survive.

## Before changing anything

Finish pending saves and stop writes, including background workers. Record
the release, the storage location, all configuration overrides, the public
origin and the exact secret in use. Keep the old source or runnable image.
Keep a separate offline copy of storage and a private copy of the secret.
Test with a copy before upgrading the only working installation.

## Local Personal

Preserve the entire `storage/` directory, including SQLite sidecar files,
and `tmp/local_secret.txt` or the secret you supplied externally. Use a
fresh checkout with the same configuration. Copy the stopped storage and
secret into place before the first Rails command, then follow the
[local setup steps](editor.md#upgrading-an-existing-installation). Existing
Personal profiles should open directly. Check the original workspace,
documents and history before making new edits.

To roll back, stop the candidate and keep its data separately. Start the
old code with the original storage snapshot and original secret in a clean
directory. Never mix SQLite sidecar files from different snapshots.

## Single-server Team

Alpha.1 did not ship Compose or the maintenance commands. The following
steps assume the original production databases and uploads are already
on the local volume used by the candidate Compose project. For a manual
installation, first copy the stopped production storage to an empty
volume with write access for the container user. Keep the original data
intact. Check the intended volume and project name before proceeding.
Use the original `SECRET_KEY_BASE` and settings on every invocation.
Do not start the candidate against unverified data.

With the old deployment stopped, use the **candidate** checkout to build
the maintenance image. Building it does not run database migrations.

```sh
docker compose build web
bin/backup backups/before-alpha2.magenta-backup
bin/restore --verify backups/before-alpha2.magenta-backup
```

Check that the reported schema is `20261223000007`. If a database is
missing, stop and locate the correct storage. Copy the archive off-site.
Run `bin/install` only after verification. Web startup runs `db:prepare`.
The original owner should still be able to sign in and setup should stay
closed. If an unexpected setup code appears, stop and recheck the selected
storage and secret before creating any account.

For rollback, stop both upgraded services. Preserve the upgraded volume.
Use the candidate maintenance image to restore the **pre-upgrade** archive
on a separate empty volume. Follow the [restore steps](backups.md#restore-to-a-new-host-or-empty-volume)
through import only. Start the saved **alpha.1** application image against
the restored storage with its original configuration. Check reads, writes,
access rules and versions before reconnecting traffic. Review queued jobs
before running a worker because previously delivered work may be replayed.

**Rollback returns to the snapshot time.** Later edits and new accounts
remain only on the upgraded volume. Switching the image alone does not
undo migrations. A snapshot taken after the update is unsuitable for
starting the old release.

## Reproducing the rehearsal

From the repository root with the alpha.1 tag available locally, run
[the Personal check](../test/upgrade_personal.rb) with the development
dependencies installed and [the Team check](../test/upgrade.mjs) with
Node.js, a local Docker Engine and Compose.

```sh
ruby test/upgrade_personal.rb --alpha1
node test/upgrade.mjs --alpha1
```

Both checks create synthetic data using the tagged application and compare
it with the current working tree. Personal uses temporary local storage
and Rails integration requests. Team uses the candidate Dockerfile and
Compose configuration for both application revisions, a loopback port,
a generated secret and disposable volumes. The rehearsal covers the app
and its data. It does not exercise the historical Dockerfile, an external
reverse proxy, SMTP delivery or a real installation's storage layout.

## Rehearsal results

The alpha.2 working tree upgraded both installations from schema
`20261223000007` to `20261223000009`. Personal retained the local owner,
workspace key, Bloom document and two revisions. A third revision could
be saved. Restoring the original snapshot returned the document to two
revisions and preserved the local access restriction.

Team retained every original field across 13 populated tables, including
two accounts, five documents, six versions, recovery code hashes, an
invitation, comments, favorites, trash and access rules. Existing owner,
member and guest cookies worked. The member could edit the restricted
project while an explicit denial still hid a document. Setup stayed
closed, the owner could access administration and the member could not.
The worker finished a job queued before the upgrade.

Restoring the pre-upgrade Team archive into an empty volume returned
alpha.1 to its original schema, table digests and test upload. SQLite
integrity and foreign key checks passed. The new account and third document
revision created in alpha.2 were absent. The original member successfully
saved and reopened a new edit using the restored alpha.1 application.
