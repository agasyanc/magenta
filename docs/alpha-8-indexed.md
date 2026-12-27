# Alpha.8 experiment · Indexed worker updates

[Incremental saves](alpha-8-incremental.md) · [Raw samples](performance-alpha8-indexed.json) · [Roadmap](../ROADMAP.md)

## Reproduction

Use the [browser prerequisites](../CONTRIBUTING.md#editor-performance).

```sh
bin/check-performance --indexed
node script/prototypes/incremental_report.mjs tmp/performance-indexed.json
```

## How records are selected

The [editor](../app/javascript/editor.ts) exposes a committed package
checkpoint with document session, revision identity and the vertex
indices tracked by history. For a single selected block or an active
vector, the editor can also suggest its index in the serialized object
array, accounting for preceding pages. A selection alone cannot prove
which records changed. The single-image and single-point benchmark edits
exercise this candidate path. Separate [tests](../test/javascript/package_session.test.mjs)
exercise vertex indices, including reversal and skipped revisions.

The [session](../app/javascript/files/package/session.mjs) checks the source revision
against the last save acknowledged by the worker. The [indexed update](../app/javascript/files/package/scene_delta.mjs)
locates the old records by their lengths, reads only the suggested new
rows and compares the intervening and surrounding text exactly. This
avoids walking every character in JavaScript and rebuilding the full
row map. Native string comparisons still depend on document size.
The worker receives just the replacement records. The cached resource
table is reused only while every asset identity and position matches
and the worker still holds each binary. The asset check is linear.

Missing or unsorted indices, structural changes outside the suggested
rows and skipped revisions use the existing complete comparison.
A different session receives a fresh full snapshot. Editing multiple
records or a very large path can still exceed the single-edit budget.
The normal file menu and server protocol are unchanged.

## Measurement

The [same six scenes and edits](alpha-8-incremental.md#measurement)
run in alternating order against both implementations. There are three
fresh contexts per arm per workload. The browser test requires every
indexed move to use the fast path, checks transferred record counts
and verifies each archive against the editor export and the other arm.

The **5 ms target** is synchronous dispatch for a single move after
an acknowledged save. It includes checkpoint lookup, index selection,
span checks, resource handling and posting to the worker. It excludes
the edit and history commit that precede saving, asynchronous worker
time and file I/O. First save still builds the full index. The longest
interval of a 4 ms timer also includes timer scheduling, background
work and normal waiting. It does not directly measure CPU time.
See [memory and timer limitations](alpha-8-compression.md#method).

## Results

Pairs show **full comparison / indexed update**. Values are medians
of three runs. Individual dispatch and timer observations follow.

### Elapsed time (ms)

| Scene | Open | First | Unchanged | Move | Replace |
| --- | ---: | ---: | ---: | ---: | ---: |
| bloom | 109.5 / 103.2 | 15.2 / 15.7 | 10.3 / 15.1 | 11.1 / 5.7 | — |
| photo | 146.5 / 135.2 | 199.4 / 180.3 | 171.2 / 146.0 | 179.4 / 159.6 | 8.0 / 7.3 |
| references | 164.7 / 167.7 | 241.2 / 211.7 | 169.2 / 174.1 | 156.5 / 155.8 | 6.8 / 6.5 |
| duplicate | 101.6 / 102.2 | 117.8 / 115.4 | 95.7 / 106.2 | 113.4 / 118.2 | 95.1 / 99.9 |
| distinct | 467.6 / 468.0 | 76.0 / 73.2 | 44.6 / 43.1 | 45.2 / 40.9 | 39.1 / 40.5 |
| mixed | 3922.5 / 3999.0 | 211.3 / 224.9 | 165.2 / 167.4 | 222.8 / 176.1 | 162.7 / 160.6 |

### Dispatch (ms)

| Scene | First | Unchanged | Move | Replace |
| --- | ---: | ---: | ---: | ---: |
| bloom | 1.7 / 1.8 | 0.2 / 0.2 | 1.3 / 0.6 | — |
| photo | 9.1 / 9.3 | 0.4 / 0.3 | 0.3 / 0.4 | 0.2 / 0.3 |
| references | 20.9 / 20.1 | 0.4 / 0.3 | 1.2 / 0.6 | 0.2 / 0.3 |
| duplicate | 7.3 / 7.3 | 0.3 / 0.2 | 0.2 / 0.4 | 0.2 / 0.3 |
| distinct | 7.4 / 7.5 | 1.6 / 0.4 | 3.3 / 0.5 | 0.9 / 1.0 |
| mixed | 29.0 / 26.8 | 1.5 / 0.5 | 30.8 / 1.2 | 2.0 / 1.9 |

### Longest page timer interval (ms)

| Scene | First | Unchanged | Move | Replace |
| --- | ---: | ---: | ---: | ---: |
| bloom | 4.9 / 5.1 | 4.6 / 4.9 | 4.6 / 4.9 | — |
| photo | 9.3 / 9.4 | 5.0 / 4.9 | 4.9 / 4.7 | 4.5 / 4.9 |
| references | 21.0 / 20.3 | 4.8 / 4.6 | 4.7 / 5.1 | 4.6 / 4.6 |
| duplicate | 7.4 / 7.4 | 4.8 / 4.6 | 20.2 / 18.3 | 4.7 / 4.8 |
| distinct | 7.5 / 7.5 | 5.0 / 4.9 | 4.6 / 4.9 | 5.1 / 4.6 |
| mixed | 29.1 / 27.0 | 5.0 / 4.7 | 31.3 / 4.7 | 4.7 / 5.0 |

### Memory on save after moving one object (MiB)

| Scene | Peak RSS | Retained RSS | Peak page heap | Retained page heap |
| --- | ---: | ---: | ---: | ---: |
| bloom | 291.1 / 289.6 | 291.0 / 289.6 | 6.2 / 6.1 | 6.1 / 6.1 |
| photo | 351.6 / 354.1 | 352.1 / 354.0 | 5.7 / 5.7 | 5.7 / 5.7 |
| references | 355.8 / 355.5 | 355.7 / 355.4 | 6.0 / 6.0 | 5.9 / 5.9 |
| duplicate | 354.7 / 354.0 | 354.6 / 354.0 | 5.7 / 5.7 | 5.7 / 5.7 |
| distinct | 408.9 / 401.8 | 408.1 / 401.6 | 8.3 / 7.8 | 7.7 / 7.8 |
| mixed | 497.5 / 493.4 | 481.0 / 493.2 | 25.9 / 22.5 | 22.4 / 22.4 |

### Indexed moves across all trials (ms)

| Scene | Dispatch | Timer gap | Dispatch ≤ 5 ms |
| --- | ---: | ---: | ---: |
| bloom | 0.6, 0.6, 0.6 | 4.9, 5.2, 4.9 | 3 / 3 |
| photo | 0.4, 0.6, 0.4 | 4.7, 4.7, 5.1 | 3 / 3 |
| references | 0.4, 0.8, 0.6 | 4.8, 5.1, 5.1 | 3 / 3 |
| duplicate | 0.4, 0.3, 0.4 | 19.4, 16.5, 18.3 | 3 / 3 |
| distinct | 0.5, 0.5, 0.4 | 5.0, 4.7, 4.9 | 3 / 3 |
| mixed | 1.2, 1.3, 1.1 | 4.7, 6.1, 4.7 | 3 / 3 |

## Findings

All 18 indexed moves met the 5 ms dispatch budget. On Mixed, dispatch
fell from 30.8 to 1.2 ms and the median longest timer interval fell
from 31.3 to 4.7 ms. The three indexed dispatches took 1.2, 1.3 and
1.1 ms. The worker received one object and no image bytes per move.
All 138 saves passed content checks. The file layout stayed unchanged.

The improvement applies to incremental dispatch. The first Mixed save
still spent 26.8 ms on the page. A timer interval exceeded 5 ms in one
Mixed run and all three Duplicate runs. Duplicate showed similar delays
in the control even though dispatch stayed below 1 ms. The timer alone
does not identify their cause.

Mixed end-to-end move saves ranged from 165 to 303 ms with the index
and 184 to 331 ms without it. Median elapsed time improved, but three
observations with substantial variation do not establish a stable speedup
for complete saves. Sampled renderer RSS moved in both directions. The
main result is lower synchronous work when preparing the worker message.
