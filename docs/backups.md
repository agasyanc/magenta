# Back up and restore a Compose installation

[Installation](installation.md) · [Accounts](accounts.md) · [Upgrades](editor.md#upgrading-an-existing-installation)

For a snapshot without stopping the editor, see [Administration](administration.md#backups).
This guide covers a coordinated offline backup.

The unit of recovery is one server. Keep these items together in your recovery
plan, with the secret stored separately from the archive.

- A verified `.magenta-backup` file from `bin/backup`.
- A private copy of the original `.env` and any externally supplied settings,
  especially **SECRET_KEY_BASE**. Keep the key that was active when the
  archive was made. A new key cannot verify the archive.
- The matching source revision or image, Compose overrides and reverse proxy
  configuration. Record the revision with `git rev-parse HEAD` for a clean checkout.

The archive covers all four SQLite databases, any committed WAL changes and
local uploads in the storage volume. This includes documents, named versions,
trash, users, recovery code hashes, guests, workspaces, projects, memberships,
access rules, invitations, discussions, comments, settings, pending jobs,
cache and cable data. The original secret keeps browser cookies readable.
Local files, unsynced edits and browser drafts live on client devices.
Restoring an older archive can reactivate sign-ins and grants revoked after
the snapshot. Review access before reopening the service. See the
[alpha.3 rollback procedure](alpha-4-upgrade.md#rollback) for a session reset.

## Create and verify

Run from the checkout with the installed configuration. Tell users to finish
syncing. Allow downtime for database checks, compression and writing the
archive. Stop any extra processes that write to the volume. Avoid running
deployments, restarts or another maintenance command at the same time.

```sh
bin/backup backups/studio.magenta-backup
bin/restore --verify backups/studio.magenta-backup
docker compose ps
```

With no argument `bin/backup` uses a UTC timestamp under `backups/`. It
stops running Compose services, checks the databases, streams the archive
to a private temporary file and resumes the services on exit. Existing files
are preserved. Use a new filename for each backup. To keep the server offline
during an upgrade, run `docker compose stop` before backing up.

Verification can run while the server is online. It checks the archive's
HMAC-SHA256 with the original secret before extracting to temporary storage.
It checks the schema version, required tables, SQLite integrity and foreign
keys. Allow space for both compressed and expanded data on the Docker host.
**Archives are not encrypted.** Keep them in encrypted, access-controlled
storage off the server. Keep more than one generation and rehearse a restore.

## Restore to a new host or empty volume

1. Check out the matching code. Restore the original configuration and key,
   with file permissions `0600` for `.env`. Leave the old installation intact.
   Keep the replacement isolated from public traffic. Running `bin/install`
   first would initialize the destination and block the restore.
2. Build the matching image and import the archive. For a rehearsal on the
   same host, first export a unique `COMPOSE_PROJECT_NAME` and an unused
   `MAGENTA_PORT` for **every** command, including later starts and stops.

```sh
docker compose build web
bin/restore --verify /secure/studio.magenta-backup
bin/restore /secure/studio.magenta-backup
```

3. Restore refuses a running installation or any populated destination.
   It verifies the backup and checks the extracted files in a staging
   directory before installing them. Services stay stopped. Review mail
   and queued tasks before startup. A restored worker can repeat deliveries
   or cleanup that ran after the snapshot. For a rehearsal, keep the worker
   stopped and disable external delivery.

```sh
docker compose up -d --wait web
docker compose ps
```

4. Sign in, open an existing document, inspect its versions and comments,
   and verify both allowed and denied access with a team member. Check
   guest access from a browser with the original cookie on the original
   origin. Once ready, stop the previous installation, run
   `docker compose up -d --wait` on the replacement and direct traffic to it.

## Rollback and interruptions

For a rollback to alpha.2, use the [pre-upgrade archive](alpha-3-upgrade.md#rollback).
For a rollback to alpha.1, use the [release-specific steps](alpha-2-upgrade.md).
The first release does not include the restore command.

Before an upgrade, stop writes and take a verified archive. To roll back,
stop the upgraded services and follow the restore steps with the earlier
revision, key and archive in a fresh project. Leave the upgraded volume
available for recovery of later edits. Writes after the snapshot are absent
from the restored server.

After an interrupted backup, check `docker compose ps` and restart the
previously running services. Clear a stale `.backup.lock` directory with
`rmdir .backup.lock` only after confirming the backup has exited. After a
hard interruption during restore, use another fresh volume. The entrypoint
blocks startup if a staging directory remains. Never use `down -v` on a
project containing data you want to keep.
