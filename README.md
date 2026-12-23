# Magenta

[![Magenta — Open-source visual editor. A bloom of overlapping pink, orange and purple petals.](docs/cover.svg)](examples/bloom.magenta)

Magenta is an open-source visual editor with an infinite canvas. Draw Bézier
curves, set type, combine images and arrange work in nested frames. Open the
editor without an account and keep editable files on your own device.

[Editor guide](docs/editor.md) · [Roadmap](ROADMAP.md) · [Architecture](docs/architecture.md) · [Document format](docs/document.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

**0.1.0-alpha.1 preview** · [Release notes](CHANGELOG.md) · [Test results](docs/alpha-audit.md)

Keep a separate copy of important work. Before updating an existing
installation, follow the [backup and upgrade steps](docs/editor.md#upgrading-an-existing-installation).

Try [two local users](docs/teams.md#test-with-two-users-locally) to draw together with live cursors, selections and comments.

## Choose where your work lives

| Mode | Availability | How it works |
| --- | --- | --- |
| Local files | Available | Open a file in the browser and download a portable `.magenta` copy. You decide when to send it to a server. |
| Self-hosted | Early preview | Run your own instance and save files to its database. Manage [team workspaces](docs/teams.md), invitations and project or file access. |
| Managed hosting | Planned | An optional paid service for people who want Magenta to handle hosting, updates and backups. |

The editor and native file format are shared across modes. The plan is to
keep local editing and self-hosting available under the [MIT license](LICENSE).

## Run locally

From a checkout, install the runtime versions in [`.ruby-version`](.ruby-version)
and [`.node-version`](.node-version) with their package managers, then run

```sh
bin/setup
```

This installs dependencies, builds the editor, prepares the database and starts
the local Personal server. Open [127.0.0.1:3000](http://127.0.0.1:3000)
in a browser with WebGL enabled. Use `bin/dev` for subsequent starts.
This listener automatically opens the local owner's workspace for all
clients on this machine. Only run it on a trusted device. Never proxy or
forward its port. Use `bin/rails server` for the regular guest editor.
To turn an existing local owner into a Team account, open the avatar next
to Animate and choose **Enable Team mode**. This changes the installation
and ends automatic sign-in. Read the [account guide](docs/accounts.md)
before inviting anyone.

Magenta saves [recovery drafts](docs/editor.md#recovery-drafts) in this
browser. [Offline server saves](docs/editor.md#offline-server-saves) retry
when the editor reconnects. Keep a separate copy of important work.
Before updating, follow the [upgrade and rollback guide](docs/editor.md#upgrading-an-existing-installation).
The workspace migration is irreversible. Preserve both SQLite and the
original Rails secret to keep access to guest documents. Read [storage and access limits](docs/editor.md#documents)
before sharing an installation.

## Try the cover

Download [bloom.magenta](examples/bloom.magenta), then choose **Magenta → Open
local file**. The cover is an editable example. Click a petal to change its
fill, double-click the title to edit it, or select the **Bloom** frame and
turn off **Clip content** to reveal the rest of the flower.

## What you can do today

| Task | Start here |
| --- | --- |
| [Draw and reshape paths](docs/editor.md#drawing) | Use **P** for the pen, **B** for the brush and **V** to edit points and handles. |
| [Build a layout](docs/editor.md#frames) | Draw a frame with **F**, nest artwork and clip overflow. |
| [Set and outline text](docs/editor.md#text) | Create a block with **T** and format individual ranges. |
| [Style artwork](docs/editor.md#appearance) | Combine fills, strokes, gradients, patterns, shadows and blur. |
| [Place images](docs/editor.md#images) | Paste or drop images, then scale, rotate and duplicate them. |
| [Share the result](docs/editor.md#editing) | Export SVG or copy a selection as a transparent PNG with **Cmd/Ctrl+Shift+C**. |

## Development

Start with [the contribution guide](CONTRIBUTING.md) for a map of the source,
test commands and ways to report a problem. The [roadmap](ROADMAP.md) separates
the next priorities from longer-term ideas. Dependency notices are in
[licenses](licenses/).
