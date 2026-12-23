# Accounts and recovery

[Editor](editor.md) · [Architecture](architecture.md) · [Roadmap](../ROADMAP.md)

## Local owner and Team mode

With the default local launcher, the avatar beside Animate opens the
Personal profile. It has no password and signs in automatically on this
trusted machine. To invite others, choose **Enable Team mode**, enter your
name, email and a password of at least 12 characters (at most 72 UTF-8 bytes).
This changes the instance to Team, gives credentials to the existing owner
and preserves their workspace, documents and versions. Save the recovery
codes immediately. The switch ends automatic sign-in. There is no reverse
switch in the UI yet. A mode fixed by MAGENTA_MODE disables this action.

Bootstrap on the trusted machine before deploying Team mode with the same
database. Never expose the local listener. Use the regular Rails server
behind HTTPS for remote access. Changing an environment setting alone
does not provision an owner. First-owner setup on a remote instance is
still planned.

## Joining and leaving

**Sign in** opens an account dialog over the canvas. Personal closes signup.
Team uses MAGENTA_REGISTRATION with the following options.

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
