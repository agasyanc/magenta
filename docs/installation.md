# Single-server installation

[Overview](../README.md) · [First owner](accounts.md#first-owner-on-a-server) · [Accounts and recovery](accounts.md)

Use a Linux host with local disk, Git, OpenSSL, Docker Engine and the Docker
Compose plugin with `up --wait` support. The installer uses a POSIX shell.
The image builds Ruby, JavaScript and production assets without a host Ruby
or Node installation. Use a user with access to the Docker daemon.

## Install

```sh
git clone https://github.com/agasyanc/magenta.git
cd magenta
bin/install
```

The installer generates a private `.env` with a random `SECRET_KEY_BASE`,
builds the image, prepares SQLite, waits for the web and worker health
checks and prints a one-time code in the terminal. Keep the terminal
private. To supply your own stable key, provide it in `.env` before
installation or export it for every Compose command.

By default the port is available only on the server's loopback interface.
For initial access from your workstation, keep this SSH session open.

```sh
ssh -N -L 3300:127.0.0.1:3000 user@your-server
```

Open [the wizard](http://127.0.0.1:3300/setup) on your workstation.
Enter the code within 30 minutes, choose Personal or Team, set guest
and registration policies, create the owner and save the recovery codes.
See [first-owner setup](accounts.md#first-owner-on-a-server). With SMTP
enabled, open the wizard at your public HTTPS address instead.

If the code expires, generate another from the checkout on the server.

```sh
docker compose exec web bin/rails magenta:setup
```

The previous code stops working. A normal restart never issues a code.
Running `bin/install` again preserves the owner and skips setup once configured.

## Services and data

| Service | Purpose | Health check |
| --- | --- | --- |
| web | Runs database preparation before starting Rails and Puma | HTTP GET `/up` on port 3000 |
| worker | Runs Solid Queue, including mail delivery and recurring trash cleanup | Recent worker heartbeat from this container in SQLite |

Both services use the same image and the named volume `magenta_storage`
mounted at `/rails/storage`. It holds the primary database with accounts,
documents and versions, the queue, cache and cable databases, and local
uploads. A separate `magenta_backups` volume holds [online snapshots](administration.md#backups).
Keep the volume on a local filesystem on one host. Keep the
Compose project name stable. A different project name selects a different volume.

```sh
docker compose ps
curl -fsS http://127.0.0.1:3000/up
docker compose logs --tail=80 web worker
```

Both services should show **healthy**. With mail configured, send a test
invitation to yourself and check the worker logs for delivery. If the
installer times out, inspect the logs, fix the cause and rerun `bin/install`.

## HTTPS and optional mail

For shared access configure a TLS reverse proxy on the same host. For
example, point your DNS record at the server and use this Caddyfile with
Caddy running on the host.

```caddyfile
editor.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

Allow HTTPS and WebSocket upgrades for `/cable`. Preserve the original Host
and set X-Forwarded-Proto to https. Keep request limits large enough for
JSON-encoded documents. Test presence with two browsers in the same team
document. Keep the Rails port on loopback.

Append `MAGENTA_PUBLIC_URL=https://editor.example.org` to `.env`. To use
another local port, set `MAGENTA_PORT` and update the proxy and SSH tunnel.
[Optional mail](accounts.md#optional-mail) uses the same file. Leave SMTP
unset to use recovery codes alone. [Policy overrides](architecture.md#settings-and-setup)
in the environment are read-only in the wizard. Recreate both services
after changes with `docker compose up -d --wait`.

## Restart and update

See [upgrading from alpha.10](alpha-11-upgrade.md),
[upgrading from alpha.9](alpha-10-upgrade.md),
[upgrading from alpha.8](alpha-9-upgrade.md),
[upgrading from alpha.7](alpha-8-upgrade.md),
[upgrading from alpha.6](alpha-7-upgrade.md), [upgrading from alpha.5](alpha-6-upgrade.md), [upgrading from alpha.4](alpha-5-upgrade.md),
[upgrading from alpha.3](alpha-4-upgrade.md),
[upgrading from alpha.2](alpha-3-upgrade.md) or
[upgrading from alpha.1](alpha-2-upgrade.md) before running the installer.

Use `docker compose down` followed by `docker compose up -d --wait` to
replace containers while keeping storage. **Never use `down -v` on an
installation you want to keep.** Before updating, stop both services,
[create and verify a backup](backups.md) and keep a private copy of the original `.env`
or external secret. The key is required to keep existing sessions and
guest cookies readable. Record the current revision. Follow the
[upgrade precautions](editor.md#upgrading-an-existing-installation),
check out the target release and run `bin/install`. Check both services,
sign in and reopen a saved file. To roll back a schema change, restore
the matching code, volume and secret together.

For older documents with embedded originals, follow the
[resource migration and verification steps](storage.md#migrate-the-full-history)
after updating the application. This also covers history and trash.
