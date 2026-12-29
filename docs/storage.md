# Resource storage

[Roadmap](../ROADMAP.md) · [Architecture](architecture.md#storage-and-lifecycle) · [Portable document](document.md) · [Backups](backups.md)

Alpha.2 stores the full portable document in
both `server_files.content` and every `server_file_versions.content`.
`ServerFile#record_version` copies the current string on creation and on
each revision. A team delta saves network traffic but the server applies
it to a full snapshot before recording the result.

## Large full revisions in alpha.11

The editor sends a full update of at least 256 KiB as a PATCH with
`Content-Type: application/octet-stream`. The body contains the exact UTF-8
portable document. Forward `X-Magenta-Revision` (decimal lock version) and
`X-Magenta-Name` (percent-encoded UTF-8 file name) through the proxy along
with the existing workspace, CSRF and optional idempotency headers. The
server rejects requests mixing this body with JSON update fields.
Creation, small writes and collaboration deltas keep the JSON transport.
The existing JSON full update remains available for older clients.

Both full update paths enforce the same workspace permissions, 32 MiB
limit, validation, optimistic locking and exact-content retry check.
Snapshot storage reuses the asset list from validation when the bytes
still match. Head and revision writes remain in one transaction. No data
migration is required. Development uses prepared statements to keep
document literals out of SQL logs. Existing logs may contain old documents.

## Alpha.2 baseline

[Reproduce the benchmark](../CONTRIBUTING.md#storage-benchmark) ·
[Raw results](storage-alpha2.jsonl) · [Benchmark source](../script/storage_benchmark.rb)

Measured `v0.1.0-alpha.2` (`6be558a`) on Intel macOS with Ruby 3.4.13,
Rails 8.1.4.1 in production mode and SQLite CLI 3.53.0. Two isolated
Personal workspaces start with separate empty databases. Both save Bloom
once and change one point 99 times. The second includes one unchanged
2048 × 1706 RGB PNG of exactly 10 MiB. Seeded noise limits compression,
so archive sizes are specific to this workload. No user files are read.

| Saved revisions | Bloom, MiB | Bloom + PNG, MiB |
| ---: | ---: | ---: |
| 0 | 0.227 | 0.227 |
| 1 | 0.250 | 26.945 |
| 10 | 0.395 | 147.199 |
| 50 | 1.020 | 681.652 |
| 100 | 1.801 | 1349.723 |

These are primary SQLite file lengths after a truncating WAL checkpoint.
Both cases wrote zero separate upload bytes. The PNG takes 13,981,016
bytes in Base64. With 100 versions plus the current copy, 101 copies of
the payload alone account for 99.77% of the final image database.
A new edit costs about 13.35 MiB even when the image never changes.

| Metric | Bloom | Bloom + PNG |
| --- | ---: | ---: |
| First save | 16.28 ms | 375.08 ms |
| Update median | 2.16 ms | 136.75 ms |
| Update p95 | 26.70 ms | 234.03 ms |
| Full archive | 41,009 bytes | 1,071,503,409 bytes |
| Backup | 0.106 s | 81.655 s |
| Restore | 0.087 s | 17.615 s |
| Verified revisions | 100/100 | 100/100 |

The save timer covers Active Record validation, writes and version creation.
It excludes generating JSON, network traffic, controller work, hashing in
the harness and explicit checkpoints. The median and nearest-rank p95
cover the 99 updates. Backup and restore timings are one run each using
`InstallationBackup` against all four databases with Rails stopped. Restore
includes authentication, extraction and SQLite checks. A separate untimed
pass compares every version number and SHA-256 digest and checks the head.
Repeat runs on the same host before drawing conclusions about latency.

## Alpha.3 working tree

[Raw results](storage-alpha3.jsonl) from the same fixture on the same host.
The restored application read the head and all 100 revisions byte-for-byte
in both scenarios. The pre-commit benchmark records the base commit plus
a working tree marker. Backup and restore use the production file layout.

| 100 revisions with the 10 MiB PNG | Alpha.2 | Alpha.3 candidate |
| --- | ---: | ---: |
| Primary SQLite | 1349.72 MiB | 1.86 MiB |
| Separate originals | 0 | 10 MiB |
| Primary plus originals | 1349.72 MiB | 11.86 MiB |
| Full archive | 1021.87 MiB | 10.06 MiB |
| Median update | 136.75 ms | 111.45 ms |
| Backup | 81.65 s | 0.52 s |
| Restore | 17.61 s | 0.22 s |

This run saved about 99.1% of the primary and original bytes. The control
also used 1.86 MiB of SQLite. The control's median update rose from
2.16 to 4.38 ms in these single runs. Latency varies with machine load.

## Alpha.4 workspace isolation

[Raw results](storage-alpha4.jsonl) · [Reproduction](../CONTRIBUTING.md#storage-benchmark)

The same installation saves 100 revisions of Bloom with the 10 MiB PNG
in Personal, then repeats the series in a team workspace. Each revision
changes a vector point. The database sizes below are cumulative and include
the initial 0.33 MiB of schema and account data.

| Completed series | Primary SQLite | Originals | Original files | Revisions |
| --- | ---: | ---: | ---: | ---: |
| Personal | 1.91 MiB | 10 MiB | 1 | 100 |
| Personal and Team | 3.50 MiB | 20 MiB | 2 | 200 |

The two originals have the same digest and distinct Active Storage blob IDs.
The primary database plus originals occupy 23.50 MiB. The full installation
archive is 20.09 MiB. After restoring it, the benchmark compared both heads
and all 200 revisions with their original SHA-256 digests. Creating a second
document in each workspace after measurement left the blob count at two.

All three runs produced identical sizes. Median update times ranged from
146.42 to 147.31 ms for Personal and 139.71 to 150.64 ms for Team. Backup
took 1.06–1.13 s and restore took 0.39–0.40 s. The two series share a
database and run in a fixed order, so these timings do not establish a
speed difference between workspace types.

### Offline compatibility with alpha.2

After restoring the backup, the current editor restored version 57 of
Bloom as version 101. The new head matched the original bytes of version
57. The downloaded v12 document contained the original PNG and the vector
point from that revision. The test loaded the editor built from
`v0.1.0-alpha.2` (`6be558a`) in a separate Chrome profile, switched the
profile offline and opened the local file. Re-exporting produced the same
JSON after parsing and stringifying. Adding a rectangle and exporting again
preserved the image bytes. The [timeline](timeline.magenta) and
[nested timelines](nested-timelines.magenta) examples also survived
export from the current editor and offline import and export in alpha.2.
This check covers portable files. Alpha.2 uses a separate empty database.

## Boundary

Keep the existing portable document and HTTP API. The client continues
to own document-local asset IDs. Store the original bytes once per workspace
and preserve every entry in the ordered `assets` array, even if an image
appears only in a paint or an animation keyframe. Two IDs may refer to
the same bytes. Replacing the bytes behind one ID must leave earlier
revisions intact.

Start with images on the existing local volume. Use Active Storage for
binary I/O and SQLite for ownership and references. The initial change
saves disk space. Full saves, downloads and IndexedDB drafts still contain
embedded Base64. Keep the 32 MiB limit on the reconstructed document.
Separate upload protocols, hard quotas and remote storage can follow.

## Implemented snapshot boundary

Use [DocumentSnapshots](../app/services/document_snapshots.rb) through
`file.snapshots` on an authorized ServerFile. Controllers own workspace
selection, access checks, request parsing and HTTP statuses. The service
owns portable content and revision writes.

| Operation | Entry point |
| --- | --- |
| Open or preview | `read` |
| Read history | `read_version(version)` checks the parent file |
| Create or save | `write!(name:, content:)` |
| Retry a committed request | `matches?(name:, content:)` compares original bytes |
| Collaborative edits | `apply_delta!(delta)` and `changes_since(number)` |
| Rename or restore | `rename!(name)` and `restore!(version)` |

The file save callback invokes `persist!` inside the transaction
so a failed history insert rolls back the file update. Explicit restores
always create a revision. A missing delta base yields a full read.
Metadata lists, version labels and unchanged polling bypass content reads.

## Storage schema

| Record | Purpose |
| --- | --- |
| `workspace_resources` | Unique workspace and SHA-256 pair. The private Active Storage blob FK is unique. The blob holds the size and random disk key. |
| `server_file_versions` | Immutable scene and portable digest. A null digest means inline JSON. |
| `revision_assets` | Version, document-local ID, byte insertion offset and resource. Unique per version and ID, and per version and offset. Version deletion cascades to bindings. |
| `server_files` | Scene and digest for the current revision. On external reads, resolve the head via the file ID and lock version. |

The default local disk service writes to `storage/originals`. Never expose
this directory through a web server. Generic Active Storage routes are
disabled. Each resource owns a blob by direct foreign key. Do not purge
blobs based on the absence of Active Storage attachments.

## Reads and writes

1. Validate the full document. Extract canonical Base64 strings in asset
   order and check the resulting scene against the parsed asset list.
   Preserve ambiguous or noncanonical documents inline.
2. Update the file with optimistic locking. In the same SQLite transaction,
   create the version, reuse or upload each distinct original, and insert
   bindings. The unique workspace and digest index protects reuse. A failed
   transaction removes its new uploads. Initial disk writes hold SQLite's
   writer lock. Measure contention before introducing remote storage.
3. Check workspace ownership on binding and read. Verify each downloaded
   original and the complete reconstructed document by SHA-256. Missing or
   damaged originals fail the request. Reassemble before computing team
   deltas. Restore and rename reuse existing resources.
4. Guest claiming moves all resources and rebinds duplicates to the
   destination inside the claim transaction. Trash retains bindings.
   Permanent file deletion releases unreferenced resources in that workspace
   and schedules blob removal after commit.

## Migration and recovery

Before upgrading, keep the [verified backup](backups.md) and original
secret together with a record of the old application version. On a local
installation preserve the stopped storage directory and local secret.
Run `bin/rails db:prepare` and restart the app and worker on the new code.
Compose prepares the schema on web startup. The following data migration
is an explicit operation. Both encodings remain readable throughout.

### Migrate the full history

Owners can use the [Storage panel](administration.md#migration-controls)
to run checks and manage conversion. The following commands support local
maintenance and automation.

Run these commands from the checkout in the environment you are upgrading.
With Compose, prefix each command with `docker compose exec -T web`.

```sh
bin/rails magenta:resources:check
bin/rails magenta:resources:migrate
bin/rails magenta:resources:check
```

For a production server with Solid Queue, you can replace the middle
command with `bin/rails magenta:resources:enqueue`. Wait for the worker log
to report completion before running the final check. Choose one execution
mode. Schedule large histories during quieter hours because each version
uses SQLite's writer lock during binding and verification.

- **Check** scans inline snapshots, verifies the digests of external
  revisions and originals, and compares each head with its numbered
  revision. This reads all document data. Expect `pending=0` and
  `failures=0` after migration. Versions without assets stay inline.
- **Migrate** traverses IDs in batches of 25, including named revisions,
  guest files and trash. Each version has its own transaction. The worker
  rechecks the original bytes, workspace and current revision and compares
  the reassembled portable bytes before commit. No editor save is emitted.
  IDs, timestamps, optimistic locks, labels and creation tokens stay intact.
- **Resume** by running the same command after an interruption. Already
  migrated versions are skipped. Unsupported asset encodings, mismatched
  heads and failed resource verification are reported by record ID. The
  affected transaction rolls back. Check the original backup before repair.
  A nonzero exit indicates an incomplete operation. Storage or database
  errors can stop a run before the last batch.

### Reclaim disk space

SQLite reuses free pages internally. The database and raw backup may
remain large after migration. Optional `bin/rails magenta:resources:compact`
runs SQLite VACUUM and integrity checks. Run it with the editor and workers
stopped, a verified backup and spare disk space for temporary copies.
For Compose, finish the migration first, then use an offline window.

```sh
docker compose stop web worker
docker compose run --rm --no-deps web bin/rails magenta:resources:compact
docker compose run --rm --no-deps web bin/rails magenta:resources:check
docker compose up -d --wait
```

Inspect the results before reconnecting traffic. Always preserve the whole
storage volume. A local admin SQLite download embeds originals again so
it can stand alone. To downgrade, restore the pre-upgrade backup and
matching secret on separate storage. Retain the upgraded volume for later edits.

### Upgrade rehearsal

The [repeatable upgrade check](../test/upgrade_resources.rb) starts with
100 versions from the alpha.2 tag, stops after 25 conversions, resumes
and repeats the migration. In the rehearsal 75 remaining versions were
converted, then zero. All 100 referred to one 10 MiB original. The primary
file shrank from 1,415,380,992 bytes to 1,966,080 bytes after compaction on schema
`20261223000013`. The archive measured 10,547,249 bytes. Every restored
revision and the head matched the original portable bytes. See the
[installation upgrade and rollback procedure](alpha-3-upgrade.md).

## Version retention and accounting

[Owner controls](administration.md#version-retention) default to keeping all
versions. VersionCleanup ranks each document's older snapshots by creation
time and revision number within UTC calendar buckets. A missing head excludes
the entire document. Preview and execution use the same query. The server
signs the proposed settings, policy generation, candidate metadata and
eligible resource sizes for 15 minutes. A manual run recomputes the plan
inside the deletion transaction and rejects stale confirmations.

The estimate adds stored scene bytes to the unique original bytes for which
every binding belongs to a candidate. It excludes database overhead, WAL
and backups. Deleting revisions cascades to their bindings. The same
transaction marks newly unused originals and records the last run. They
remain in storage totals during the grace period. PruneVersionsJob rechecks
references after 24 hours and queues blob deletion after commit. Reusing
an original clears its release timestamp. Never purge arbitrary unattached
blobs because workspace resources reference blobs directly.
