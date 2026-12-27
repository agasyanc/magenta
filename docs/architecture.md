# Magenta architecture

[Overview](../README.md) · [Roadmap](../ROADMAP.md) · [Document format](document.md)

This is the design for local, self-hosted and managed installations. The
[roadmap](../ROADMAP.md) tracks which features ship. The [account guide](accounts.md) covers the implemented authentication,
registration, invitations, recovery and guest file transfer flows. The
[administration panel](administration.md) covers users, policies, snapshots and activity.

## Installation and identity

One Rails application and one document format serve two modes.

| Mode | Identity and interface |
| --- | --- |
| Personal | One designer owns the instance and a personal workspace. Combine account and administration settings. Hide membership, invitations, switching and presence controls. |
| Team | One instance owner, optional administrators and users. Everyone gets a personal workspace and can join team workspaces. |

For local Personal use, run `bin/setup` once and `bin/dev` thereafter.
The web process uses `bin/local` on 127.0.0.1 and the configured PORT.
The first visit creates a single credential-free local owner and workspace.
Use only on a trusted single-user machine. Every local client can act as
the owner. Never forward, tunnel or reverse proxy this listener. The regular
`bin/rails server` launch has no local sign-in privilege, even on localhost.

Remote Personal and all Team accounts require a unique email and password.
An editable display name is independent of email. To move a local profile
online, set credentials first. Changing mode alone must never expose the
local account. Preserve the user, workspace, projects, settings and history
on conversion. Return to Personal only after resolving team ownership and
reducing the instance to one user. Personal can publish links, while live
multi-user editing requires Team.

### Settings and setup

Resolve each setting from environment, then the database, then defaults.
Show overrides as read-only with “Managed by environment”. Store secrets,
SMTP credentials and connection details exclusively outside the database.
The initial settings are available through `InstanceSetting.current`.

| Environment | Default | Values |
| --- | --- | --- |
| MAGENTA_MODE | personal | personal, team |
| MAGENTA_REGISTRATION | invite | open, invite, approval, closed |
| MAGENTA_GUEST_ACCESS | true | true, false |
| MAGENTA_GUEST_STORAGE | false | true, false |
| MAGENTA_TEAM_CREATION | everyone | everyone, admins, disabled |
| MAGENTA_TRASH_DAYS | 30 | 1–36500 days |

Personal always closes registration. Team supports self-registration,
invitation, approval or administrator creation only. Invitations expire
after seven days by default, are revocable and can be single-use and bound
to an email. Copy links directly or deliver through configured mail.

Run `bin/rails magenta:setup` to unlock the [Palka wizard](accounts.md#first-owner-on-a-server)
at `/setup`. Only a digest and a 30-minute expiry are stored. A conditional
write consumes the code in the transaction that creates the owner, personal
workspace, recovery codes and access settings. Validation failures roll back
the entire transaction. Public signup never grants ownership. The local
launcher still creates a fresh Personal profile by default. Instance naming,
mail configuration in the wizard and console recovery remain planned.

Future settings cover branding, email verification, invitations, storage,
upload limits, retention, team creation and sharing. Administrators can
manage users, invitation links, quotas, activity and recovery. Only the
owner changes instance settings, appoints admins or transfers ownership.
Require password confirmation and recipient acceptance for transfer.
Demote the former owner to admin. Prevent blocking or deleting the sole
owner. Audit administrative actions and role changes. System roles grant
no implicit document access.

### Accounts and recovery

Use Devise for password authentication. Add Palka dialogs over the active
editor for registration, sign-in and recovery. Preserve canvas state.
Support remembered sessions, device lists, remote revocation, rate limits,
temporary lockout and CSRF protection. SMTP is optional. With mail enabled,
verify addresses, including previously unverified addresses, before
trusting them. Never treat a typed email as proof of ownership.
Support expiring single-use reset links, one-time recovery codes displayed
once and stored as hashes, and administrator-assisted recovery after
identity checks. Allow code download, rotation and session revocation.

Account deletion requires password confirmation and ends all sessions.
Offer an export first. Allow cancellation for 30 days, then purge personal
data, personal files, versions and orphaned resources. Require transfer of
instance and team ownership first. Keep team documents and anonymize
attribution as “Deleted user”.

## Workspaces and access

A browser cookie identifies a guest workspace. The server stores its digest.
The digest also scopes the offline queue and is never a credential.
Migration preserves file IDs, versions, lock counters and request tokens.
The default preserves legacy cookies and unsent saves through `/guest`.
Explicitly setting guest storage to false also blocks legacy guest storage.
Re-enabling storage restores access for holders of the original cookie. Explicit
claiming after sign-in moves only the consenting browser's files,
preserving open handles and history. Never upload local drafts as part of
claiming. Keep queues isolated across identities and reject mismatched
requests. Guest editing, local files, recovery, import and export remain
available by default. Server storage for new guests is opt-in.

Personal and team workspaces use memberships. The [file manager](editor.md#file-manager)
groups documents into projects, Unfiled, Favorites and Trash. Favorites
belong to the current personal or guest workspace. In [team workspaces](teams.md)
each membership owns its favorites, grants and sync scope. Team creation
defaults to all registered users in Team mode, with admin-only and disabled
options. Shared libraries, participant limits and quotas remain planned.

| Workspace role | Cumulative capabilities |
| --- | --- |
| Viewer | Read |
| Commenter | Read, comment, reply, resolve and reopen threads |
| Editor | Edit and create files, manage projects |
| Admin | Manage members and workspace settings |
| Owner | Transfer ownership or delete workspace |

Inherit workspace permissions through projects to documents. Allow explicit
grants and restrictions, closed projects, private files and direct document
invitations without sibling access. Preserve workspace owner control.
Check permissions on every read, write, version, asset and live connection.

Sharing modes are private, workspace, unlisted link and public. Links can
grant viewing by default, commenting or editing. Support passwords, expiry,
revocation, rotation, download, export and copy controls. Instance policy
can restrict anonymous editing. Give guests temporary names, colors and IDs.

## Storage and lifecycle

See the [alpha.2 storage measurements and alpha.3 resource design](storage.md).
The [portable package v1](package-v1.md) is a local exchange format.
It preserves the native scene model and leaves the server protocol unchanged.

New revisions store scene data in SQLite and share private Active Storage
originals by SHA-256 within a workspace. Earlier inline revisions remain
readable. Exports include all originals. See the [storage schema](storage.md#storage-schema)
for the current disk layout and recovery rules.

Count current documents, retained versions and unique resources toward
workspace quotas, including trash. Count the current revision once. Start
with unlimited personal storage and document count, 100 MB guest storage
when enabled and 100 MB per resource. These are planned limits. The current
serialized file limit is 32 MiB. Warn at 80%. At capacity block growth,
preserve edits, local drafts, downloads, deletion and manual version cleanup.

[Version retention](administration.md#version-retention) is opt-in. Keep current and named versions
indefinitely. Keep all revisions for 24 hours, then the last per hour through
day seven, the last per day through day 30 and the last per week thereafter.
Allow disabling pruning. Trash keeps all revisions and pauses pruning for
30 days by default. Restore to the original project when available. Support
manual emptying and recalculate quotas after final removal.

## Collaboration and delivery

Action Cable carries team presence, cursor positions and selection IDs.
Document subscriptions check effective access on entry, on permission
signals and periodically. A discussion event tells clients to fetch the
current threads through the authorized HTTP endpoint. Proxies must forward
WebSocket upgrades on `/cable`. Development uses a single process. Production
uses the Solid Cable database, where messages follow the configured retention
period. Presence is excluded from saved documents and their versions.

Editors send temporary path previews over the document channel. Team files
use the same versioned HTTP writes as manual saves. After commit, Rails
broadcasts a revision number. Clients check the current version after
reconnection and every 20 seconds to recover missed events. Unchanged
revisions omit the document body.

Team clients send a delta against the acknowledged lock version. Both object
and asset collections support replacements or additions by ID, removal by
ID and an optional ID list for paint order. Timeline settings travel only
when changed. Editing a node sends its containing vector. Moving an image
reuses the asset already present on both clients.

For incremental reads the server compares the requested historical version
with the current snapshot. This covers missed updates in one response.
Opening a file, missing history, replacing a document or upgrading a legacy
drawing can require a full snapshot. Explicit offline queue entries remain
self-contained. The server shares identical originals across revisions.

On stale writes the client merges the acknowledged base, local checkpoint
and latest server document. Object, contour and node lists use stable IDs.
Unkeyed lists are atomic. Conflicting edits to a value, incompatible ordering
or invalid merged geometry leave the local drawing separate. Undo and redo
reapply the difference between the two checkpoints of a local edit to the
current revision. Offline queued saves retain their existing conflict flow.

Keep self-hosting and local editing available under MIT. The [single-server
installer](installation.md) runs Rails and Solid Queue against a shared
local volume. [Backup and restore](backups.md) covers the entire storage volume.
Upgrade rehearsals, optional
managed subscriptions and workspace export remain planned. A desktop client can use the same local identity and
explicitly connect to a remote account.
