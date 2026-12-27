# Alpha.8 experiment · Incremental scene updates

[Persistent worker](alpha-8-session.md) · [Raw samples](performance-alpha8-incremental.json) · [Roadmap](../ROADMAP.md)

## Reproduction

Use the [browser prerequisites](../CONTRIBUTING.md#editor-performance).

```sh
bin/check-performance --incremental
node script/prototypes/incremental_report.mjs tmp/performance-incremental.json
```

## Protocol

The [package session](../app/javascript/files/package/session.mjs) accepts a committed
editor checkpoint and its session identity. The first save of a document
sends the entire scene and resource table. Switching editor sessions
resets the scene even if the document ID is unchanged. The full-scene
path remains available for callers without a committed checkpoint.

The [index](../app/javascript/files/package/scene_delta.mjs) splits trusted, compact
history JSON into exact object and page records and the surrounding
document metadata. This preserves order, appearance encoding and number
formatting. The page reuses its index when the checkpoint string matches.
A new checkpoint requires a linear scan. Equal records at the same index
are omitted. Moved records reference old indices, new or modified records
carry their JSON, and the result length accounts for deletions. A format
transition that adds page IDs to all objects can change every record.

Resources use the same [collection diff and apply functions](../app/javascript/files/delta.ts)
as collaboration. Only changed mappings, ordering or removals cross the
boundary along with cache misses. The worker's 16 MiB binary cache still
limits reuse. Evicted originals must be supplied again. No input buffers
are detached. A complete self-contained ZIP is still written on every save.

The [worker](../app/javascript/files/package/mirror.mjs) checks the base
revision and assembles changed records in a candidate snapshot. Both
sides advance the revision only after the destination closes successfully.
Failed writes leave the previous scene and cache intact. Each save
compares against the last successful snapshot even if intervening commits
were skipped. The [tests](../test/javascript/package_session.test.mjs)
exercise reordering, escaped strings, pages, cache eviction, replacement,
failed writes and session switches.

## Measurement

The [browser harness](../test/browser/containers.mjs) alternates two
persistent workers with the same level 1 ZIP writer on the [six scenes](alpha-8-containers.md#workloads).
Each arm runs three times with a fresh browser context. Each run opens
one package and saves it in sequence.

1. Save immediately after opening.
2. Save again without changes.
3. Move one image by 3 document units, or one vector point in Bloom.
4. Where images exist, replace the first asset with a 16 × 16 PNG under
   the same ID. In Duplicate the other ID keeps the initial 10 MiB image.

The [probe](../test/browser/container_probe.mjs) commits edits through
the editor before timing the save. Both arms already pay for history
serialization during commit. The incremental arm reuses that snapshot.
The measurements include diffing, dispatch, assembly, compression and
file close. They exclude editing, worker startup, verification and file
picker latency. The original, unchanged and edited files are checked
against editor exports, including originals. Each edit also has to match
across arms and runs. Timer gaps and memory have the same [sampling
limits](alpha-8-compression.md#method) as before.

## Results

Pairs show **full scene / incremental**. Each value is the median of
three trials. The counts in the raw report cover page-to-worker object
records, resource table entries and original bytes. Control messages,
position references and worker acknowledgements are separate.

### Elapsed time (ms)

| Scene | Open | First | Unchanged | Move | Replace |
| --- | ---: | ---: | ---: | ---: | ---: |
| bloom | 107.9 / 100.9 | 14.0 / 15.3 | 13.8 / 12.3 | 6.7 / 6.8 | — |
| photo | 140.6 / 142.6 | 172.6 / 169.9 | 142.7 / 129.5 | 146.6 / 136.2 | 5.9 / 7.0 |
| references | 147.9 / 145.1 | 170.2 / 177.7 | 150.2 / 139.5 | 165.0 / 146.0 | 7.0 / 7.3 |
| duplicate | 136.6 / 143.6 | 157.1 / 163.2 | 145.6 / 141.9 | 169.1 / 148.6 | 145.3 / 136.1 |
| distinct | 584.5 / 585.2 | 95.9 / 90.9 | 60.8 / 56.1 | 60.1 / 56.7 | 57.2 / 51.6 |
| mixed | 4396.9 / 4317.1 | 360.1 / 246.0 | 343.7 / 198.0 | 320.0 / 235.2 | 346.3 / 193.9 |

### Dispatch (ms)

| Scene | First | Unchanged | Move | Replace |
| --- | ---: | ---: | ---: | ---: |
| bloom | 0.7 / 1.6 | 0.2 / 0.2 | 0.4 / 1.1 | — |
| photo | 9.2 / 9.2 | 0.1 / 0.4 | 0.2 / 0.2 | 0.1 / 0.2 |
| references | 9.3 / 19.7 | 0.2 / 0.4 | 0.3 / 1.3 | 0.3 / 0.2 |
| duplicate | 9.0 / 9.3 | 0.2 / 0.4 | 0.1 / 0.3 | 0.2 / 0.2 |
| distinct | 7.6 / 9.2 | 1.8 / 1.8 | 1.9 / 4.5 | 1.9 / 1.3 |
| mixed | 56.4 / 33.7 | 51.8 / 1.7 | 49.9 / 28.0 | 49.6 / 1.7 |

### Longest page timer interval (ms)

| Scene | First | Unchanged | Move | Replace |
| --- | ---: | ---: | ---: | ---: |
| bloom | 4.7 / 4.8 | 4.9 / 4.4 | 4.9 / 4.6 | — |
| photo | 9.4 / 9.4 | 4.7 / 4.9 | 23.0 / 4.7 | 4.4 / 4.8 |
| references | 9.4 / 19.8 | 4.7 / 5.0 | 4.9 / 5.0 | 4.5 / 4.7 |
| duplicate | 9.1 / 9.5 | 5.1 / 5.1 | 25.4 / 24.2 | 5.3 / 5.1 |
| distinct | 7.8 / 9.3 | 5.6 / 5.7 | 5.7 / 5.1 | 5.8 / 5.2 |
| mixed | 56.6 / 33.9 | 51.8 / 5.8 | 49.9 / 28.1 | 49.7 / 5.2 |

### Memory on save after moving one object (MiB)

| Scene | Peak RSS | Retained RSS | Peak page heap | Retained page heap |
| --- | ---: | ---: | ---: | ---: |
| bloom | 290.4 / 291.6 | 290.4 / 291.6 | 6.1 / 6.2 | 6.1 / 6.1 |
| photo | 354.7 / 353.9 | 354.6 / 353.8 | 5.7 / 5.7 | 5.7 / 5.7 |
| references | 356.7 / 356.3 | 357.2 / 356.2 | 6.0 / 6.0 | 5.9 / 5.9 |
| duplicate | 354.8 / 356.0 | 354.8 / 355.9 | 5.7 / 5.7 | 5.7 / 5.7 |
| distinct | 401.9 / 403.6 | 401.8 / 403.1 | 7.8 / 8.3 | 7.7 / 7.7 |
| mixed | 591.0 / 577.1 | 584.9 / 572.9 | 26.0 / 25.9 | 22.2 / 22.4 |

## Findings

Mixed benefited most. After one move, the page sent one object instead
of 6,000, no resource mappings instead of 1,200 and zero original bytes
in both arms. After one replacement it sent no objects, one mapping and
119 bytes. Repeating a save sent no records or original bytes. All 138
writes matched the expected contents, and corresponding file sizes matched.

Mixed save time after a move fell 26.5%, from 320 to 235 ms. The timer gap
fell from 50 to 28 ms. Saving without edits and replacing only an original
both reduced dispatch to 1.7 ms. The first-save gain includes reuse of
the editor's serialized checkpoint even though every row is sent.
Sampled peak renderer RSS after a move fell from 591 to 577 MiB on Mixed.
Other scenes showed small changes in both directions. Three trials are
insufficient to attribute small differences to the protocol.

Dispatch can take longer on smaller workloads. On Distinct, moving one
image raised dispatch from 1.9 to 4.5 ms. On Mixed the remaining 28 ms
of dispatch is above a 60 Hz frame budget. The [indexed update experiment](alpha-8-indexed.md)
uses changed indices for eligible geometry commits while retaining the
full scan for skipped revisions and structural edits.
