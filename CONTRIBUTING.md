# Contributing to Magenta

[Overview](README.md) · [Roadmap](ROADMAP.md) · [Editor guide](docs/editor.md)

A small reproducible document, a clearer explanation of a tool or a regression
test can be as useful as a code change.

## Set up a checkout

Install the versions in [`.ruby-version`](.ruby-version) and [`.node-version`](.node-version)
with Bundler and npm. From the project root, run

```sh
bin/setup --skip-server
bin/dev
```

Open [localhost:3000](http://localhost:3000). The development process watches
the editor bundle. Reload the page after a rebuild. The renderer and fonts
are served locally.

## Find the relevant code

| Area | Starting point |
| --- | --- |
| Canvas, camera and startup | [application.ts](app/javascript/application.ts) |
| Drawing gestures, selection and history | [editor.ts](app/javascript/editor.ts), [keys.ts](app/javascript/keys.ts) |
| Geometry and nested frames | [geometry.ts](app/javascript/geometry.ts), [frames.ts](app/javascript/frames.ts) |
| Paint and effects | [appearance.ts](app/javascript/appearance.ts), [effects.ts](app/javascript/effects.ts) |
| Document validation and animation | [document.ts](app/javascript/document.ts), [animation.ts](app/javascript/animation.ts) |
| File formats and storage adapters | [formats.ts](app/javascript/files/formats.ts), [storage.ts](app/javascript/files/storage.ts) |
| Server file access | [Controller](app/controllers/server_files_controller.rb), [model](app/models/server_file.rb) |
| Interface and styles | [Editor view](app/views/editor/show.html.erb), [stylesheet](app/assets/stylesheets/application.css) |

## Check a change

```sh
npm run build
npm run typecheck
npm test
bin/rails test
```

### Browser recovery and offline saves

With Chrome installed locally and dependencies installed via `bin/setup`,
run `bin/check-recovery`. This optional check builds the editor, starts a
Personal server on a temporary loopback port and uses a disposable SQLite
database and browser profiles. It deliberately crashes test tabs and
simulates connection loss. The test only changes connectivity in its own
browser contexts. A browser restart reuses the temporary profile to check
persistence across launches. See the [scenarios](test/browser/recovery.mjs).

### Live editing

Run `bin/check-collaboration` with the same browser prerequisites. It creates
an isolated Team server with two temporary accounts and opens a shared drawing
in separate browser profiles. The [browser checks](test/browser/collaboration.mjs)
hold competing writes at the network boundary to exercise stale revisions
against Rails. Each comparison reads the saved file and downloads both
canvases. Use [the manual demo](docs/teams.md#test-with-two-users-locally)
to inspect the interactions yourself.

Run `bin/check-https` with Chrome and an OpenSSL CLI supporting `req -addext`.
It builds a temporary production copy with separate SQLite databases,
Solid Cable and a loopback TLS proxy. Chrome trusts the temporary certificate
by public key for this run. The proxy preserves Host, sets X-Forwarded-Proto
to https and forwards WebSocket upgrades on `/cable`.

Two Chrome profiles open the same team document. The test stops the Rails
process while both tabs stay open, checks that each profile retains its own
edit during HTTP 503 responses, then starts a new process with the same
databases and secret. It checks WSS reconnection, presence, live previews,
merged objects and the saved revision in a fresh browser profile.

### Team access

Run `bin/check-access` with the same prerequisites. Two browser profiles
exercise workspace switching, a restricted project, role changes and removal
from an open drawing. The check compares a local download with the owner's
server copy. Rails also checks workspace boundaries in
[WorkspaceIsolationTest](test/integration/workspace_isolation_test.rb).

### Accounts

Run `bin/check-admin` to test account management, policies and local snapshots in Chrome.
The Compose test also exercises online backups through Solid Queue.

Run `bin/check-setup` for Team and `bin/check-setup --personal` for Personal.
Each run migrates an empty temporary database and exercises the first-owner
wizard in Chrome without SMTP. Two concurrent submissions compete for the
same setup code. A second browser profile recovers the owner account using
one of the five downloaded codes.

Run `bin/check-smtp` with Chrome and an OpenSSL CLI supporting `req -addext`.
It starts a fresh Team instance and a loopback SMTP receiver with a temporary
certificate. The development job adapter delivers mail over STARTTLS.
The check follows the delivered links for owner and member verification,
registration, workspace access and password reset. It checks that the old
session, password and used reset link all fail. No external mailbox or
system trust store changes are required.

Run `bin/check-accounts` to check invitation links, registration, recovery
codes and owner-assisted password resets in two Chrome profiles. Run
`bin/check-accounts --approval` to check manual approval with guest editing
disabled. Each run creates a temporary database and disables SMTP.
The [Rails account tests](test/integration/accounts_test.rb) use the test
mailbox for invitation, verification and reset links.

### File manager

Run `bin/check-recent` to exercise the start screen with independent Chrome
profiles, cross-workspace opens and removal from the synced list.

Run `bin/check-sessions` to revoke one live browser session and then all
others, including an offline profile. It checks local download after
revocation, recovery across account changes and membership removal while
a save is queued and the live connection is closed.

Run `bin/check-library` with the same Chrome prerequisites. It uses a
temporary Personal workspace, exercises projects, search, favorites, trash
and history, then generates a large PNG and verifies the reopened document.
The [size test](test/integration/file_size_test.rb) checks the exact server
limit with a padded JSON document.

### Storage benchmark

Run `ruby script/storage_benchmark.rb v0.1.0-alpha.2` from the repository
root with the release tag, Ruby dependencies, SQLite CLI and tar available.
Use a trusted local commit. The benchmark boots its production code from
a temporary Git archive. Keep at least 6 GiB free for the database, archive,
restore and scratch files. It prints one JSON record per scenario. Use `ruby script/storage_benchmark.rb --working-tree` to overlay local application and schema edits on HEAD.
On macOS with Homebrew SQLite, use
`PATH="$(brew --prefix sqlite)/bin:$PATH" ruby script/storage_benchmark.rb v0.1.0-alpha.2`
if the system CLI cannot open the WAL database read-only. See the
[measurement method and baseline](docs/storage.md#alpha2-baseline).

Run `ruby script/workspace_benchmark.rb` for two consecutive image series
in the same installation. It verifies both histories after restoring the
backup and checks reuse by additional documents. Add `--browser` to restore
version 57 in the current editor and open its export offline in the
`v0.1.0-alpha.2` editor. This requires Chrome, the release tag, Ruby gems
for both lockfiles and installed JavaScript dependencies. Both checkouts
build their own bundles. The benchmark writes JSON to stdout and browser
test output to stderr.

### Editor performance

Run `bin/check-performance` with Chrome and the browser prerequisites above.
Keep the machine on a consistent power setting and avoid concurrent workloads.
The check uses generated local files and a disposable Personal database.
It writes measurements to `tmp/performance.json` and a separate CPU profile
of panning over 1,000 objects to `tmp/performance-cpu.json`. On macOS it also
samples resident memory of the test browser's renderer processes.

Run `bin/check-performance --image-opens` to isolate the image import
measurement. Five fresh Chrome contexts open the same scene of 240
placements using 24 PNGs. The durations and median are written to
`tmp/performance-images.json`. See the [alpha.4 results](docs/alpha-4-browser.md).

Compare results on the same hardware, renderer, viewport and Chrome version.
The check fails on missing redraws or playback errors. Timing values are
observations without a fixed pass threshold. See the
[alpha measurements](docs/alpha-audit.md#editor-performance) for context.

### Editing checks

For editing changes, try the interaction at different zoom levels and verify
cancel, undo and redo. Use [Bloom](examples/bloom.magenta) as a starting
document. For file changes, test older documents and check that saving and
reopening preserves editable content. Record format changes in the
[document guide](docs/document.md).

## Share a report or patch

- Describe the task, steps to reproduce it and what you expected to happen.
- Include the revision, operating system, browser and input device for gesture bugs.
- Use a synthetic example. Native files and SVGs can include complete source
  images, even when only a small crop is visible.
- Keep a patch focused. Describe user-visible changes, tests and remaining
  limitations. Include a small screenshot when the interaction is easier to show.
- Keep credentials, cookies and private workspace data out of public reports.

## Docker Compose

With Docker Engine and Compose running locally, run `node test/compose.mjs`
from the repository root. The test builds the production image, provisions
an owner, saves a document and queues a job with the worker stopped. It
verifies a backup, restores it onto fresh storage and checks account data,
sessions, versions, permissions, comments, uploads and job completion.
The Rails backup tests require the sqlite3 and tar command-line tools.
It uses a random project name, ephemeral loopback port and temporary key,
then deletes its own containers, image and volume.

## Release upgrade checks

Run `ruby test/upgrade_resources.rb` with the alpha.2 tag available to
exercise production schema migration, interrupted conversion, compaction
and restore of 100 image-heavy revisions. Use the same SQLite CLI and free
space as the [storage benchmark](#storage-benchmark). The script uses a
temporary checkout. Save timings and original sizes describe alpha.2.
Backup, upload and restore measurements describe the migrated installation.


From the repository root with the `v0.1.0-alpha.3` tag available, run
`ruby test/upgrade_personal.rb --alpha3` with the project gems installed and
`node test/upgrade.mjs --alpha3` with the Docker prerequisites above. The first
check uses isolated local Rails checkouts. The second builds the tagged
source and current checkout with the same Dockerfile, then tests HTTP
access, database migration and recovery across three temporary Compose
projects. Both scripts remove their own test data on exit. See the
[upgrade guide](docs/alpha-4-upgrade.md) for the manual procedure.
Omit the flag for alpha.2 or pass `--alpha1` for the older baseline.
