# Alpha.8 experiment · Binary originals and a persistent worker

[Compression experiment](alpha-8-compression.md) · [Raw samples](performance-alpha8-session.json) · [Roadmap](../ROADMAP.md)

## Reproduction

Use the [browser prerequisites](../CONTRIBUTING.md#editor-performance).

```sh
bin/check-performance --session
node script/prototypes/session_report.mjs tmp/performance-session.json
```

The [benchmark](../test/browser/containers.mjs) opens the same level 1 ZIP
in each arm. It alternates order and runs three fresh contexts per arm on
each of the [six workloads](alpha-8-containers.md#workloads). Each context
saves twice without edits. Both writes include closing the OPFS file.
After each save, the reader checks the output against the editor export,
the input originals and the other trials. Verification is outside the
timings. This is a trusted-input prototype, with no change to default
local saves, server documents or the package layout.

## What changes

- The control re-creates Base64 on import, serializes the scene on the
  page and starts a worker per save. The second arm starts one worker
  before opening, reports its startup time separately and closes it
  after the second save. Both compress at level 1 and use the same
  [streaming writer](../app/javascript/files/package/stream.mjs).
- The [binary adapter](../app/javascript/binary_asset.ts) holds a shared
  Uint8Array per archive original. Rendering and history use the binary
  payload directly. The compatibility getter generates Base64 for legacy
  callers such as JSON export without retaining the resulting string.
  Existing JSON imports and new images from legacy tools still use strings.
- The [session](../app/javascript/files/package/session.mjs) encodes Palka paint
  stacks before structured clone drops their prototypes. Dispatch includes
  that conversion, building the resource list and posting the scene.
  The [worker](../app/javascript/files/package/mirror.mjs) runs the editor's
  snapshot serializer, including document version selection, page flattening,
  numeric validation and JSON encoding. History checkpoints remain synchronous.
- The first save clones each unique original once, leaving the editor's
  buffers intact. The worker keeps up to 16 MiB of originals from its
  last successful save. Payload identity determines cache keys so replacing
  an original under the same asset ID invalidates it. A failed write leaves
  the prior cache usable. All these fixtures fit the cap and the harness
  checks that the second save sends zero image bytes. Every save still
  writes the complete archive.

## Results

Pairs show **previous worker / persistent worker**. Values are medians
of three trials. Gaps are the largest observed intervals of a 4 ms page
timer per save. The [sampling limits](alpha-8-compression.md#method)
apply here. Page memory excludes the worker isolate. Process RSS includes
the worker and excludes GPU memory. The retained RSS reading follows
page garbage collection while the persistent worker is still alive.

### Elapsed time (ms)

| Scene | Open | First save | Repeat save | First gap | Repeat gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| bloom | 113.2 / 102.4 | 30.2 / 14.7 | 29.6 / 14.0 | 5.2 / 4.7 | 4.9 / 4.8 |
| photo | 182.7 / 143.4 | 197.7 / 166.6 | 183.5 / 144.3 | 13.1 / 11.9 | 11.9 / 4.8 |
| references | 199.6 / 144.0 | 229.6 / 168.3 | 215.5 / 146.2 | 12.7 / 9.6 | 12.2 / 4.7 |
| duplicate | 191.5 / 146.6 | 231.5 / 183.2 | 225.2 / 151.3 | 36.5 / 9.2 | 35.0 / 4.7 |
| distinct | 597.8 / 594.0 | 105.2 / 92.6 | 99.8 / 60.8 | 8.0 / 7.8 | 7.6 / 5.2 |
| mixed | 4321.8 / 4785.8 | 307.5 / 404.2 | 327.7 / 353.1 | 79.6 / 58.2 | 79.8 / 53.8 |

### Renderer RSS (MiB)

| Scene | Open peak | First peak | Repeat peak | After repeat |
| --- | ---: | ---: | ---: | ---: |
| bloom | 282.4 / 282.4 | 285.4 / 284.0 | 288.6 / 286.2 | 288.4 / 286.1 |
| photo | 357.5 / 346.2 | 377.4 / 348.2 | 383.3 / 349.7 | 343.2 / 349.6 |
| references | 357.5 / 346.5 | 377.1 / 348.2 | 382.8 / 350.0 | 342.7 / 350.0 |
| duplicate | 360.8 / 346.1 | 397.3 / 348.1 | 400.0 / 349.7 | 346.4 / 349.7 |
| distinct | 380.2 / 378.1 | 385.1 / 382.9 | 388.5 / 391.1 | 384.2 / 391.0 |
| mixed | 531.8 / 535.0 | 531.0 / 521.4 | 542.8 / 480.4 | 525.2 / 474.3 |

### Page memory after repeat and GC (MiB)

| Scene | Heap | Backing storage |
| --- | ---: | ---: |
| bloom | 6.0 / 6.0 | 9.6 / 9.6 |
| photo | 19.0 / 5.7 | 9.6 / 19.6 |
| references | 19.2 / 5.9 | 9.6 / 19.6 |
| duplicate | 19.0 / 5.7 | 9.6 / 19.6 |
| distinct | 9.7 / 7.6 | 9.6 / 11.5 |
| mixed | 19.2 / 17.1 | 10.1 / 11.9 |

### Persistent worker only

| Scene | Startup ms | First dispatch ms | Repeat dispatch ms | Repeat serialization ms | Cache MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| bloom | 25.6 | 0.6 | 0.2 | 0.3 | 0.0 |
| photo | 26.5 | 11.8 | 0.1 | 0.0 | 10.0 |
| references | 29.8 | 9.4 | 0.3 | 0.3 | 10.0 |
| duplicate | 28.7 | 9.0 | 0.2 | 0.1 | 10.0 |
| distinct | 28.1 | 7.6 | 1.8 | 2.5 | 1.9 |
| mixed | 30.4 | 58.0 | 53.8 | 53.6 | 1.9 |

## Findings

The persistent worker reduced median repeat-save time on five workloads.
On Photo, retained page heap fell by 13.3 MiB and backing storage rose
by 10 MiB. Peak renderer RSS on repeat fell by 33.6 MiB, but retained
RSS rose by 6.4 MiB with the worker and its cache still live. Startup
adds 26–30 ms once per session and can outweigh the first-save gain on
small scenes. Package sizes matched across both arms and both saves.

Mixed regressed by 96.7 ms on the first save and 25.4 ms on repeat.
The repeat timer gap dropped by 26 ms. Preparing and cloning all objects
still costs 53.8 ms on the page before another 53.6 ms of serialization
on the worker. The [incremental experiment](alpha-8-incremental.md)
tests scene updates with a full resync on document switches.

Mixed open time rose by 464 ms. Median first-frame rendering alone
increased from 3,759 to 4,201 ms. Repeat-save RSS peaks in the new arm
ranged from 463 to 562 MiB. With three samples, avoid treating the
difference in median RSS as a stable memory saving for this workload.
