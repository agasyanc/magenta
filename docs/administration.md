# Administration

Open the account menu and choose **Administration**, or visit `/admin`.
The panel opens in a separate tab so the editor can keep the current drawing.

| Action | Owner | Server administrator |
| --- | --- | --- |
| Search Team accounts and approve registrations | Yes | Yes |
| Create regular users, reset their access and suspend or resume them | Yes | Yes |
| Appoint, demote or suspend administrators | Yes | No |
| Set server policies and inspect administrative activity | Yes | No |
| Inspect storage and manage resource migration | Yes | No |
| Preview cleanup and manage version retention | Yes | No |
| Create, download and delete snapshots | Yes | No |

Server roles are separate from workspace roles. Being a workspace owner
does not grant administration rights on the server. Being a server
administrator does not grant access to users’ documents. The installation
owner can download a backup of all data. Treat that role as trusted.

## Users

Team mode supports **Add user** even with closed registration. Enter the
name and email, then share the single-use password link privately with the
intended recipient after verifying their identity. It expires in 30 minutes.
Use **Reset link** and confirm your own password to issue a fresh one.
The user chooses a password and signs in. With SMTP enabled the user must
also verify the address. Create recovery codes in the account menu after
signing in. Team membership is handled in [Workspaces](teams.md).

Suspension preserves documents and memberships. It invalidates existing
sessions and outstanding password reset links, and revokes unused invitations
issued by the suspended user. Restoring access allows a fresh sign-in.
Changing a server role also invalidates existing sessions. The panel cannot
suspend or demote the installation owner.

## Server and activity

In Team mode set registration to invitation only, open, approval required
or closed. Choose who can create teams. Both modes support guest editing,
guest storage and trash retention. Disabling guest editing stops guest
access without removing files. Reducing retention may permanently remove
older files during the next cleanup.

[Environment overrides](architecture.md#settings-and-setup) are read-only.
Reload the editor to pick up changes to its menus. The **Activity** tab
shows the most recent 100 recorded administrative actions, including
account changes, policy edits and backup requests, downloads and deletions.
It does not display passwords, reset tokens or document contents.

## Storage

The installation owner can open **Administration → Storage**. Search by
workspace name, type or ID and choose **View**. Empty guest workspaces
are omitted. Documents outside the owner's normal file permissions show
only an ID. The panel does not grant access to drawings or original files.

- **Documents** includes the current scene of each active document once.
  **History** on a row shows individual versions and their linked bytes.
- **Past versions** counts earlier scenes of active documents.
- **Trash** includes the current and historical scenes of deleted documents.
- **Resources** lists originals by size with document and revision counts.
  Two asset IDs can link to one original. Linked bytes on a document or
  revision are informational and cannot be summed across rows.

Embedded originals count toward scene bytes until migration. The separate
disk line reports the primary SQLite file, its reusable pages, WAL and
admin snapshots. These overlap logical usage. They exclude other databases,
external backup archives and filesystem overhead.

### Migration controls

1. Choose **Check storage** to inspect embedded images and verify external
   revisions. The worker reports how many revisions are eligible.
2. Keep a verified [backup](backups.md) and choose **Migrate resources**.
   This processes the entire installation, including trash. Confirm with
   the current owner password unless using a password-free local profile.
3. You can close the tab. Return to see the latest run. **Pause** may allow
   the current revision to finish. **Resume** continues a paused run.
   **Stop** ends it without undoing completed conversions. If a worker
   stopped unexpectedly, restart it, then pause and resume the run.
4. Check again after completion. Inspect the reported IDs if there are issues.
   The panel shows up to ten examples. Correct the underlying problem and
   rerun the operation. For details see [resource migration](storage.md#migrate-the-full-history).

Only one panel or queued operation can be active at a time. Owner commands
are logged in Activity. The synchronous command-line migration runs
independently. SQLite compaction remains an offline maintenance command.

## Version retention

Open **Storage → Manage retention** as the installation owner. The policy
covers every workspace. Automatic cleanup starts disabled. Keep a verified
installation backup before enabling it or deleting versions manually.

| Age with the default settings | Versions kept per document |
| --- | --- |
| First 24 hours | All |
| Through day 7 | Latest in each UTC hour |
| Through day 30 | Latest in each UTC day |
| Older | Latest in each UTC week starting Monday |

The three boundaries are editable. Current and named versions always survive.
Files in trash retain all history until restored or permanently deleted.
After restoration the next cleanup uses the original version dates.

1. Adjust the windows and optionally select **Automatic cleanup every 24 hours**.
2. Choose **Preview cleanup**. Review affected documents, revision counts,
   scene bytes and unique originals that would lose their final reference.
3. Confirm **Save policy** to apply changed settings. The scheduler can run
   on its next hourly check. Choose **Disable automatic cleanup** to stop
   future automatic pruning immediately.
4. For a one-time run, preview the saved settings and confirm **Clean up now**.
   This also works with automation off. A preview expires after 15 minutes.
   Refresh and preview again if candidates or settings change.

Account owners confirm changes with their password. Removed versions cannot
be recovered in the editor. Existing backups remain unchanged. New backups
omit removed revisions and can still include originals pending deletion.
SQLite reuses freed pages internally. The file may only shrink after
compaction. Unused originals wait at least 24 hours before a final reference
check, even when automatic pruning is off. Reusing an original cancels its
pending release.

Solid Queue checks hourly in production. The local launcher checks at startup
and hourly while running. Automatic pruning waits 24 hours after any cleanup.
Finish pending backup jobs and finish or cancel active or paused resource
migrations before pruning.

## Backups

**Create backup** queues a job. In Compose, the web service and Solid Queue
worker share the separate `backups` volume. The worker takes a consistent
snapshot of each SQLite database in sequence, copies uploads and verifies
the resulting archive before making it available for download. This does
not pause editing. The databases and uploads may reflect slightly different
times. Before an upgrade use the [offline procedure](backups.md) to freeze
all writes together.

Download a copy to encrypted storage off the server and keep the original
Rails secret separately. The archive itself is unencrypted. Use
`bin/restore --verify` and `bin/restore` on a fresh installation. The web
panel cannot replace running databases. Deleting a snapshot removes that
server copy permanently. Host archives made with `bin/backup` remain
separate. Existing snapshots are excluded from new ones.

In local development the panel creates a standalone `.sqlite3` file with
originals embedded in all revisions. Allow extra space for these copies.
It includes server documents, accounts and access rules. Use the original local secret and a clean, stopped checkout to
restore it. Browser-only drafts and local files stay on their devices.
A password-free local owner has no additional password prompt. Keep
the local listener private.
