# Upgrading from alpha.3 and rolling back

[Installation](installation.md) · [Backups](backups.md) · [Account sessions](accounts.md#devices-and-sessions)

Start from `v0.1.0-alpha.3` (schema `20261223000013`). The two migrations
create recent document history and a login registry. The second also adds
a flag to users for closing previously unseen legacy sessions. Existing
external images keep their workspace bindings. These migrations do not
require a new image conversion.

## Compose upgrade

1. Rehearse on an isolated copy. Record the original commit, Compose project
   name, volume, public origin and overrides. Keep the original secret and
   environment file separately from the archive.
2. Let users finish syncing and close editor tabs. Pause public access
   and other writers. Browser drafts and pending client saves stay on their
   devices. Review scheduled cleanup and queued jobs before restarting.
3. In the alpha.3 checkout, stop the services and verify a recovery point.

```sh
docker compose stop web worker
bin/backup backups/before-alpha4.magenta-backup
bin/restore --verify backups/before-alpha4.magenta-backup
```

Check for schema `20261223000013` and copy the archive off the server.
In the candidate checkout keep the same project, volume, configuration and
secret. Run the following while the public endpoint is still closed.

```sh
bin/install
docker compose ps
docker compose exec -T web bin/rails magenta:resources:check
```

The installer should find the existing owner. If the setup wizard appears,
stop and check the volume and project name. Check web and worker health,
a named revision, an image, a guest document, a restricted project and a
new save. Recent history starts empty. Open a file to populate it. Existing
signed-in profiles appear on the device list on their first authenticated
request. End an extra test session and confirm that it loses access.

```sh
bin/backup backups/after-alpha4.magenta-backup
bin/restore --verify backups/after-alpha4.magenta-backup
```

Expect schema `20261224000015`. Keep both archives. Verify the newer archive
on a separate empty candidate volume using the [restore guide](backups.md).

## Rollback

**Restoring the old archive returns accounts and privileges to their earlier
state.** A session revoked after the backup can work again in alpha.3.
Keep traffic closed while reconciling changes to credentials, permissions,
invitations and pending jobs. Export any new drawings you need before
cutover. Stop the candidate and retain its volume and newer backup.

Use a clean alpha.3 checkout with the original secret, a distinct project
name and an unused port. Restore the **pre-upgrade** archive into an
empty volume. Alpha.3 rejects the newer schema. Do not start it on the
upgraded volume.

```sh
export COMPOSE_PROJECT_NAME=magenta-alpha3-recovery
export MAGENTA_PORT=3203
docker compose build web
bin/restore --verify /secure/before-alpha4.magenta-backup
bin/restore /secure/before-alpha4.magenta-backup
docker compose up -d --wait web
```

Review the restored accounts before reconnecting the proxy. The following
command invalidates existing password sessions in the restored alpha.3
installation. Everyone using a password will need to sign in again.
Guest cookies and the automatic local owner are separate.

```sh
docker compose exec -T web bin/rails runner 'User.where(local_profile: false).update_all("session_version = session_version + 1")'
```

Check login with a password, version history, original files and a new save.
Review the queue before starting the worker with `docker compose up -d --wait`.
Keep the previous volume until the restored instance is verified.

## Local Personal

Stop the launcher. Save the whole storage directory including originals
and preserve `tmp/local_secret.txt` or the external secret. Copy these into
a clean candidate checkout and run `bin/rails db:prepare`. Check the local
owner, existing document and version history. For rollback reopen the
unchanged pre-upgrade copy with the original alpha.3 source and secret.
Keep each SQLite database and its sidecar files together.

## Rehearsal results

Both tests start from the published `v0.1.0-alpha.3` tag (`bd6ac48`) with
synthetic data and upgrade to the alpha.4 working tree.

- [Personal](../test/upgrade_personal.rb) preserved the local owner, workspace
  key and two revisions. Restoring a standalone SQLite backup kept the recent
  entry and third revision. Restoring an earlier image revision created a
  fourth revision. The original copy reopened in alpha.3 and accepted a save.
- [Team](../test/upgrade.mjs) compared row counts and checksums for 18 tables
  across the Compose upgrade. The fixture included two users, five documents,
  six revisions and three separate image originals. Guest access, project
  restrictions, trash, invitations, comments and pending work survived.
  Running resource migration again converted zero revisions.
- Restoring the alpha.4 archive on an empty volume matched all 20 checked
  tables, including recent documents and login sessions. SQLite integrity
  and foreign keys passed. All seven revisions read successfully. The
  revoked session stayed blocked and an authorized user could still save.
- Alpha.3 rejected the newer archive. Restoring the original archive on a
  third volume matched the original 18 tables and allowed a new save.
  The previously revoked cookie worked again until the session reset above.
  After the reset all three old password sessions failed and a fresh login
  succeeded.
