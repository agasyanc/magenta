# Accounts and recovery

[Editor](editor.md) · [Architecture](architecture.md) · [Roadmap](../ROADMAP.md)

See [Administration](administration.md) to manage accounts, server settings and snapshots.

## Local owner and Team mode

With the default local launcher, the avatar beside Animate opens the
Personal profile. It has no password and signs in automatically on this
trusted machine. To invite others, choose **Enable Team mode**, enter your
name, email and a password of at least 12 characters (at most 72 UTF-8 bytes).
This changes the instance to Team, gives credentials to the existing owner
and preserves their workspace, documents and versions. Save the recovery
codes immediately. The switch ends automatic sign-in. There is no reverse
switch in the UI yet. A mode fixed by MAGENTA_MODE disables this action.

Before deploying a database with a local profile, complete this conversion
on the trusted machine. Never expose the local listener.

## First owner on a server

For Docker Compose, follow the [installation guide](installation.md).
For a manual installation, use the regular Rails server behind HTTPS. Run these commands with the same
Rails environment and database as the web process, before opening access to
other people.

```sh
bin/rails db:prepare
bin/rails magenta:setup
```

1. Open `/setup` and enter the private code printed in the terminal. The
   homepage leads here while the code is active. The code expires after
   30 minutes. Running the command again invalidates the previous code.
2. Choose **Personal** for one owner with registration closed, or **Team**
   for multiple accounts. Team defaults to invitation only. Choose whether
   visitors may edit without an account and whether they may save guest
   files on the server. Guest storage requires guest access. Settings
   [set in the environment](architecture.md#settings-and-setup) are read-only.
3. Enter the owner's name, email and password. Use at least 12 characters
   and at most 72 UTF-8 bytes. The owner gets a personal workspace in either
   mode. Create shared workspaces separately in Team mode.
4. Save the five single-use recovery codes offline before leaving the page.
   Without SMTP the owner is signed in immediately. With mail enabled, use
   the verification link in your inbox. Signing in requests a new link if needed.

The wizard is available even when guest access is disabled. Once an owner
exists, both the command and wizard close. Use account recovery if you
lose access. Upgrading an existing installation preserves its owner.

## Joining and leaving

**Sign in** opens an account dialog over the canvas. Personal closes signup.
Team uses the saved registration policy unless MAGENTA_REGISTRATION overrides it.

| Value | Registration |
| --- | --- |
| invite | Default. Open an invitation link or paste it into **Use invitation**. |
| open | Choose **Create account**. |
| approval | Create an account and wait for an admin to approve it under **Registration requests**. |
| closed | Existing accounts can sign in. Public registration is disabled. |

Owners and admins can create and revoke single-use invitation links under
**Invitations**. Optionally enter an email to restrict acceptance. Links
expire after seven days. The browser shows the full link once. Invitations
grant a regular account with its own personal workspace. For access to existing projects and documents use
[team invitations](teams.md#invite-and-manage).

After signing in, use **Move files** to transfer guest server documents
from this browser or **Later** to defer. The avatar offers the action again.
If a guest save is queued, finish syncing in **Open guest workspace** first.
Moving files preserves IDs and version history. Local files and IndexedDB
drafts stay on the device. Sign-out disconnects server destinations. With
guest editing enabled, the document stays open locally. Other editor tabs
must reload to reconnect. On a shared computer, close tabs and use separate
browser profiles to protect local drafts and downloads.

## Recovery

Save or download the five one-time recovery codes displayed at registration.
**Replace recovery codes** requires your password and invalidates the old set.
Use **Forgot password?** with your email and one code. Without a code, an
owner or admin can use **Help a user recover access** for regular users after
checking identity and re-entering their own password. Share the generated
reset link privately. It expires in 30 minutes. Resetting by link invalidates
the old codes. Create a fresh set after signing in. Keep owner codes offline,
especially when running without mail.

## Optional mail

Set MAGENTA_PUBLIC_URL to the public HTTPS origin for copied links. Enable
mail with the following environment settings and a running job worker.

```dotenv
MAGENTA_PUBLIC_URL=https://editor.example.org
MAGENTA_MAIL_FROM=accounts@example.org
SMTP_ADDRESS=smtp.example.org
SMTP_PORT=587
SMTP_USERNAME=accounts@example.org
SMTP_PASSWORD=replace-with-secret
```

Restart the web process and workers. Production uses Solid Queue. Check
delivery before converting a local profile. Mail enables sending invitations
and requesting password resets for verified addresses. New sign-ins require
email verification. A successful password check on an unverified account
requests a new verification link. Confirm within 24 hours. Never share
invitation, verification or recovery links publicly.
