# Administration

Open the account menu and choose **Administration**, or visit `/admin`.
The panel opens in a separate tab so the editor can keep the current drawing.

| Action | Owner | Server administrator |
| --- | --- | --- |
| Search Team accounts and approve registrations | Yes | Yes |
| Create regular users, reset their access and suspend or resume them | Yes | Yes |
| Appoint, demote or suspend administrators | Yes | No |
| Set server policies and inspect administrative activity | Yes | No |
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

In local development the panel saves the current SQLite database only
as a `.sqlite3` file. It includes server documents, accounts and access
rules. Use the original local secret and a clean, stopped checkout to
restore it. Browser-only drafts and local files stay on their devices.
A password-free local owner has no additional password prompt. Keep
the local listener private.
