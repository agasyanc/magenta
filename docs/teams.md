# Team workspaces

[Accounts](accounts.md) · [File manager](editor.md#file-manager) · [Architecture](architecture.md)

## Create and switch

On a Team installation, sign in and open the workspace selector beside the
avatar. Choose **New workspace**, give it a name and select **Create workspace**.
The creator becomes its owner. The selector remembers the workspace in this
tab. Open **Magenta → Server files** to browse the selected workspace. Use
**Save new copy** to place a copy of the current canvas there. Switching
alone leaves the canvas open and never moves or uploads it.

Personal installations keep the single-user interface. See the
[account guide](accounts.md#local-owner-and-team-mode) before converting.
The instance setting `MAGENTA_TEAM_CREATION` accepts `everyone` (default),
`admins` (instance owner and administrators) or `disabled`. This setting
controls creation. Existing memberships remain usable.

## Invite and manage

Choose **•••** beside a workspace and **Invite member**. Pick a role, optionally
restrict the link to an email, and copy it or send it through configured mail.
Links are revocable, single-use and expire in seven days. A signed-in recipient
can open the link or use **Join with a link**. New users can register through
the invitation subject to the server's signup policy. With invite-only signup,
only links issued by an instance owner or administrator can also create a
server account. Other team links remain available after separate registration.
Approval and email verification still apply. Closed registration requires an
existing account.

| Role | Capabilities |
| --- | --- |
| Viewer | Open documents, previews, versions and discussions. Download and edit local copies. |
| Commenter | Add [comments](editor.md#comments), reply, resolve and reopen discussions. |
| Editor | Save changes, create documents, manage projects and versions, trash and restore files. |
| Admin | Also invite users, manage ordinary members and grants on accessible resources, and rename the workspace. |
| Owner | Always has access. Can also appoint admins, restrict inheritance, move across permission boundaries, purge trash, transfer ownership and delete an empty workspace. |

Workspace and instance roles are independent. Server administrators have
no automatic access to team files. To change a role or remove a member,
open their row in workspace management. Existing item overrides survive role
changes. Removing a member clears grants, favorites and invitations they
issued. Members can leave. The owner must transfer ownership first.
Transfer requires the owner's password and makes them an admin. Deletion
requires the owner's password and a workspace with no projects or files,
including trashed files.

## Project and document access

In **Server files**, open a project's **… → Project access** or a file's
**••• → Document access**. Use **Restrict access** to stop inheriting permissions.
The owner retains control. Select an individual role and press **Apply**.
**None** blocks access and **Inherit** clears the override. An explicit
document rule takes precedence over a project rule. Existing direct grants
survive restriction of their parent. Restricting a project therefore leaves
previously shared individual files accessible.

Use **Invite to project** or **Invite to document** for a new collaborator.
A new limited member gets only the granted items. A file shared directly
appears in All files even if its parent is hidden. The editor omits the
inaccessible project name and siblings. Granting a full workspace role to
a limited member expands their access.

Only the owner can move documents across restricted or customized project
boundaries or remove a customized project containing files. Editors can
move editable documents between projects that inherit ordinary workspace
access. File favorites are private to each membership.

## Saving and revocation

The server evaluates current permissions on reads, previews, saves, version
operations and trash actions. A viewer can edit a local copy. Cmd/Ctrl+S
downloads it. The live editor updates the save status when the role changes.
When the editor receives an access revocation, it disconnects and keeps the
open drawing as a local copy. Cmd/Ctrl+S downloads subsequent edits. Reopen
Server files to refresh the available library actions. Access revocation cannot recall copies already opened
or downloaded. A stale queued save never silently changes workspaces.
Retries are scoped to one membership and rejoining creates a fresh queue
identity. The editor still uses optimistic locking for conflicting saves.

## Live editing

Open a team file as an owner, admin or editor. Drawing changes are saved
automatically. Other participants see a colored preview during a gesture
and the committed artwork after release. Finish editing a text block to
share its changes. Remote changes wait while a local gesture or text edit
is active. The server keeps a version for each successful save.

Independent changes to objects, properties and curve nodes merge by ID.
Undo and redo apply your own changes to the current document. If two edits
conflict, the first accepted version stays on the server. The other editor
keeps a local copy and receives a warning. Choose **Magenta → Server files →
Save new copy** under a distinct name before reopening the shared version.

Viewers and commenters receive changes while their copy is clean. Their
own drawing edits stay private and pause incoming artwork. Reopen the team
file to resume. Personal workspaces and local files retain manual saving.

## Presence and live discussions

Open the same server document in a team workspace to see participant initials,
named cursors and colored selection outlines. Zoom and pan are independent.
A partial vector selection also shows selected nodes. Up to 100 objects and
100 nodes are shared per selection. Each client draws highlights over its own
copy. Press **M** for [live discussions](editor.md#comments).

Leaving a document or switching workspaces removes your cursor. If a browser
loses its connection, peers discard stale cursors after about 22 seconds.
Personal and guest workspaces do not publish cursor positions.

## Test with two users locally

After installing dependencies and building the frontend, run `bin/team-demo`.
It starts a loopback-only Team instance with a fresh SQLite database in
`tmp/`, creates two demo accounts and prints a random shared password.
Each start uses a new directory. You can remove the directory after stopping
the demo. The main Personal profile keeps its settings and files.

1. Open [the demo](http://localhost:3199) in two separate browser profiles,
   or in a regular window and a private window. Ordinary tabs share a login.
2. Sign in as `alex@example.test` in one and `mira@example.test` in the other.
3. On the start screen in each window, select **Studio** under Workspace and open **Review**. From the canvas, choose **Personal → Studio**, then **Magenta → Server files → Review**.
4. Draw a shape in each window and undo one. Check that the other shape remains.
5. Select a square, move the cursor and zoom the other view. Press **M** in
   both windows and start a discussion in one. The other receives updates
   without reloading.

Use disposable data only. The demo accounts share a password and the
development server is intended for local testing.
