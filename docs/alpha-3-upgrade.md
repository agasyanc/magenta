# Upgrading from alpha.2 and rolling back

[Installation](installation.md) · [Storage migration](storage.md#migrate-the-full-history) · [Backup and restore](backups.md)

Start with `v0.1.0-alpha.2`, schema `20261223000009`. The alpha.3
candidate adds migrations 10–13. Schema preparation and conversion of
existing drawings are separate operations. New saves can write original
files immediately after the schema upgrade. Keep SQLite and
`storage/originals/` together from the first start.

## Before the maintenance window

- Rehearse on a copy. Record the old image or source, project name, volume,
  public origin, configuration and secret. Keep the key separately from
  backups. Leave room for both versions, WAL, archives and temporary copies.
- Let users finish syncing and close the editor. Stop external writes and
  deliveries. Local drafts and unsent edits are outside the server backup.
- Keep automatic version cleanup disabled until the history and both
  recovery points have been checked.

## Compose

Use the original project name, volume and secret throughout the upgrade.
Run the first commands from the **alpha.2** checkout.

```sh
docker compose stop web worker
bin/backup backups/before-alpha3.magenta-backup
bin/restore --verify backups/before-alpha3.magenta-backup
```

Check for schema `20261223000009`. Copy the archive off the server.
In the **alpha.3** checkout with the same configuration, run the following
while public traffic remains paused.

```sh
bin/install
docker compose ps
docker compose exec -T web bin/rails magenta:resources:check
docker compose exec -T web bin/rails magenta:resources:migrate
docker compose exec -T web bin/rails magenta:resources:check
```

The installer should recognize the existing owner. Check the project and
volume if the setup wizard appears. Inspect any failures before continuing.
Repeat the migration after interruption. A completed run should leave zero
pending conversions. Verify an old version with an image, permissions on
a restricted document, comments, guest access, trash and a new save.
[Compaction](storage.md#reclaim-disk-space) is optional.

```sh
bin/backup backups/after-alpha3.magenta-backup
bin/restore --verify backups/after-alpha3.magenta-backup
```

The second archive should report schema `20261223000013`. Keep both
archives. Test the second one with alpha.3 on an empty volume before
resuming writes. Follow the [restore procedure](backups.md) and review
queued work before starting the worker.

## Rollback

Stop the candidate and retain its volume. Later edits exist only on that
volume or in a later backup. Export any needed drawings before cutover.
Use a clean **alpha.2** checkout with the original secret and an unused
Compose project name. Pick an available port and keep the replacement
isolated until verification.

```sh
export COMPOSE_PROJECT_NAME=magenta-alpha2-recovery
export MAGENTA_PORT=3202
docker compose build web
bin/restore --verify /secure/before-alpha3.magenta-backup
bin/restore /secure/before-alpha3.magenta-backup
docker compose up -d --wait web
```

Verify the old schema, accounts, history and permissions. Review queued
jobs and test a save. Start the worker with `docker compose up -d --wait`
when ready. Switch the proxy only after verification. Alpha.2 rejects an
alpha.3 archive. Running down migrations would lose external image bindings.

## Local Personal

Stop the launcher. Save the entire storage directory and
`tmp/local_secret.txt` or the original external secret. Copy them to a
clean alpha.3 checkout. Run `bin/rails db:prepare` and the
[resource commands](storage.md#migrate-the-full-history) locally.
A new Personal admin download embeds the originals for standalone restore.
Test it in an empty storage directory as `storage/development.sqlite3`
with the same key. Keep the stopped installation separately. To roll back,
restore the pre-upgrade directory and key in a clean alpha.2 checkout.
Never mix sidecar files from different SQLite snapshots.

## Rehearsal results

The checks use synthetic data created by the tagged alpha.2 application
(`6be558a`) and isolated copies of the working tree. They do not use
an existing operator's installation, external SMTP or a reverse proxy.

- [Personal](../test/upgrade_personal.rb) compared the local identity,
  workspace key and two revisions before and after conversion. A standalone
  SQLite download contained all three revisions after a new save. Restoring
  the first revision created a fourth and recreated its original file.
  The previous application reopened the original two and saved again.
- [Team](../test/upgrade.mjs) compared 14 populated tables across schema
  preparation and conversion, reconstructing portable content for comparison.
  Five documents included six versions across guest, personal and team
  storage. Shared image data produced three workspace-local originals.
  The original sessions, guest cookie, grants, hidden document restriction,
  discussions, uploaded file and queued job survived the upgrade.
  After adding an account and a revision, the restored alpha.3 installation
  passed a second comparison and accepted another edit on a fresh volume.
  Alpha.2 refused the newer archive during verification. A third Compose
  project restored the pre-upgrade archive with the original schema and
  rows. Later changes were absent and alpha.2 accepted a new edit.
- [Large history](storage.md#upgrade-rehearsal) verified 100 revisions
  after interrupted migration, compaction, backup and restore.

Run the [release checks](../CONTRIBUTING.md#release-upgrade-checks) from
the repository root to repeat these scenarios.
