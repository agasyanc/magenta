# Alpha.8 experiment · Streaming ZIP output

[Baseline](alpha-8-containers.md) · [Raw samples](performance-alpha8-compression.json) · [Roadmap](../ROADMAP.md)

## Reproduction

Use the [browser prerequisites](../CONTRIBUTING.md#editor-performance) and
run the following commands on an idle machine.

```sh
bin/check-performance --compression
node script/prototypes/compression_report.mjs tmp/performance-compression.json
```

The first command replaces the local report. The second checks sample
counts, stable sizes and write counts before printing median tables.
Renderer RSS is collected on macOS only.

## Method

The [six baseline workloads](alpha-8-containers.md#workloads) each run
three times per variant, with a fresh browser context for each trial.
The starting variant rotates across workloads and rounds. JSON and
synchronous ZIP at level 1 run again as controls. All times include
reading through the first editable detail frame or saving through file
close. Verification runs outside the timing window. Input scenes may
normalize during import. Size tables measure the output files.

The [worker](../script/prototypes/pack_worker.mjs) receives an OPFS file
handle, the serialized scene and the current asset array via structured
clone. Each save includes a cold worker start with the script served
by Playwright. Scene snapshot serialization still runs on the main thread.
The worker owns the writable stream and closes it before reporting success.
The benchmark terminates the worker after each save.

The [encoder](../app/javascript/files/package/stream.mjs) uses ZIP STORE at 0 and
DEFLATE at 1, 6 or 9 for the scene. The manifest always uses level 1.
Binary originals always use STORE, with identical Base64 strings mapped
to one entry. Streaming ZIP adds data descriptors. Entry sizes can also
differ from synchronous ZIP due to compression block boundaries.
The encoder feeds up to 128 KiB of UTF-8 or Base64 input per step and
awaits each 256 KiB output write before reusing its buffer. The last
write may be smaller. The source strings, resource map, compression state
and ZIP directory still require memory. Opening still reads the whole file.

The [browser probe](../test/browser/container_probe.mjs) starts a 4 ms
interval just before snapshot serialization and includes the final gap
to save completion. Its largest observed gap per trial estimates main
thread responsiveness. Gaps include normal timer scheduling and are
neither exact long-task durations nor measured input latency. The worker
time includes startup, cloning, compression and file I/O. Raw writeMs
only counts awaited chunk writes, excluding creation and close.

[Memory sampling](alpha-8-containers.md#method) uses the page's CDP
session for JS heap and backing storage, excluding the worker isolate.
Renderer RSS covers the worker in the renderer process and excludes
the GPU process. Short-lived peaks can escape sampling. The tables show
absolute sampled peaks and medians across three runs per variant.

### Saved bytes

| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 15,569 | 4,878 | 15,882 | 4,902 | 4,721 | 4,721 |
| photo | 13,981,289 | 10,486,328 | 10,486,454 | 10,486,376 | 10,486,376 | 10,486,376 |
| references | 13,995,970 | 10,487,084 | 10,501,135 | 10,487,132 | 10,486,987 | 10,486,987 |
| duplicate | 27,962,448 | 10,486,355 | 10,486,583 | 10,486,403 | 10,486,403 | 10,486,403 |
| distinct | 2,797,145 | 2,089,388 | 2,249,271 | 2,108,746 | 2,108,842 | 2,108,843 |
| mixed | 5,921,998 | 2,420,555 | 5,374,124 | 2,440,758 | 2,345,944 | 2,335,953 |

### Open (ms)

| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 107.5 | 117.7 | 104.5 | 109.1 | 113.7 | 106.2 |
| photo | 321.4 | 201.0 | 179.8 | 200.1 | 181.8 | 192.4 |
| references | 334.8 | 198.1 | 204.6 | 204.0 | 191.7 | 205.8 |
| duplicate | 548.6 | 187.2 | 186.0 | 188.4 | 200.8 | 192.0 |
| distinct | 658.0 | 668.9 | 635.2 | 631.7 | 644.0 | 674.6 |
| mixed | 4672.1 | 4709.3 | 4589.8 | 5235.6 | 4514.0 | 5569.2 |

### Save (ms)

| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 5.1 | 13.8 | 27.6 | 30.2 | 36.0 | 32.1 |
| photo | 211.8 | 169.3 | 207.3 | 237.6 | 235.5 | 217.3 |
| references | 236.8 | 234.2 | 220.5 | 224.3 | 212.4 | 226.5 |
| duplicate | 458.4 | 166.6 | 245.2 | 254.2 | 284.4 | 261.4 |
| distinct | 54.5 | 65.8 | 100.9 | 109.6 | 116.6 | 120.5 |
| mixed | 167.8 | 253.2 | 250.1 | 334.4 | 358.2 | 355.2 |

### Longest main-thread timer gap during save (ms)

| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 4.6 | 9.3 | 4.9 | 5.3 | 5.0 | 5.0 |
| photo | 108.4 | 78.6 | 12.6 | 12.8 | 12.7 | 12.5 |
| references | 109.9 | 143.3 | 12.7 | 12.8 | 13.1 | 13.0 |
| duplicate | 229.2 | 74.7 | 36.6 | 36.1 | 40.9 | 39.8 |
| distinct | 28.1 | 46.0 | 8.3 | 7.8 | 8.2 | 8.3 |
| mixed | 119.3 | 232.3 | 81.3 | 82.2 | 82.5 | 84.6 |

### Sampled peak renderer RSS on open (MiB)

| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 279.9 | 280.0 | 280.8 | 280.9 | 281.4 | 280.7 |
| photo | 360.0 | 356.7 | 355.2 | 357.4 | 356.4 | 357.1 |
| references | 362.2 | 358.1 | 359.4 | 359.7 | 359.5 | 357.1 |
| duplicate | 375.7 | 357.2 | 355.1 | 359.3 | 355.6 | 357.8 |
| distinct | 379.4 | 395.3 | 385.1 | 387.1 | 389.3 | 380.8 |
| mixed | 524.6 | 538.8 | 535.1 | 538.9 | 537.6 | 541.0 |

### Sampled peak renderer RSS on save (MiB)

| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 280.5 | 281.1 | 283.2 | 285.4 | 284.4 | 283.8 |
| photo | 392.1 | 367.0 | 375.6 | 376.8 | 377.1 | 377.8 |
| references | 395.1 | 348.5 | 380.6 | 379.7 | 379.3 | 377.0 |
| duplicate | 418.9 | 367.7 | 388.3 | 393.0 | 390.4 | 394.7 |
| distinct | 375.3 | 392.1 | 389.9 | 392.3 | 394.9 | 385.3 |
| mixed | 511.8 | 522.0 | 533.3 | 533.6 | 533.8 | 531.6 |

### Sampled peak main-thread JS heap on save (MiB)

| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 5.8 | 6.2 | 5.8 | 6.1 | 6.1 | 5.9 |
| photo | 32.3 | 19.1 | 19.0 | 19.0 | 19.0 | 19.0 |
| references | 32.6 | 19.4 | 19.3 | 19.3 | 19.3 | 19.3 |
| duplicate | 45.6 | 19.2 | 19.0 | 19.0 | 19.0 | 19.0 |
| distinct | 12.3 | 11.1 | 9.9 | 9.9 | 9.9 | 9.9 |
| mixed | 26.3 | 24.2 | 23.9 | 23.9 | 23.9 | 23.9 |

### Sampled peak main-thread backing storage on save (MiB)

| Scene | JSON | Sync 1 | Worker 0 | Worker 1 | Worker 6 | Worker 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 9.6 | 10.1 | 9.6 | 9.6 | 9.6 | 9.6 |
| photo | 9.6 | 30.0 | 9.6 | 9.6 | 9.6 | 9.6 |
| references | 9.6 | 30.1 | 9.6 | 9.6 | 9.6 | 9.6 |
| duplicate | 9.6 | 30.0 | 9.6 | 9.6 | 9.6 | 9.6 |
| distinct | 9.6 | 14.2 | 9.6 | 9.6 | 9.6 | 9.6 |
| mixed | 10.1 | 23.5 | 10.1 | 10.1 | 10.1 | 10.1 |

## Findings

Use worker level 1 as the next prototype baseline. Compared with STORE
on Mixed, it cuts the file by 54.6% for 84 ms of extra save time. Level 9
saves only another 4.3% over level 1. On Distinct, level 1 was both smaller
and faster than 6 or 9. On Photo the three compressed outputs have identical
sizes. Three runs are insufficient to rank close timings.

The main benefit is responsiveness. On Mixed, the median longest timer
gap fell from 232 ms with synchronous ZIP to 82 ms with worker level 1.
Saving took 81 ms longer. Snapshot serialization still occupied 73 ms
on the page. On Photo the gap fell from 79 to 13 ms, while elapsed save
time rose from 169 to 238 ms. On Duplicate the gap was 36 ms. Both
original strings reach the worker before it identifies duplicate content.

Streaming removes the full output allocation from the main thread.
Worker level 1 still increased sampled peak renderer RSS during save by
about 10 MiB on Photo and 12 MiB on Mixed compared with synchronous ZIP.
The [persistent worker experiment](alpha-8-session.md) uses binary
originals, reuses the worker and moves scene serialization off the main thread.

### Mixed opening variability

Observed ranges in milliseconds across the three trials. The open path
uses the same reader for every ZIP. Worker creation only starts on save.

| Variant | Read + decode | First detail render | Total open |
| --- | ---: | ---: | ---: |
| JSON | 20–30 | 3,906–4,549 | 4,461–5,250 |
| Sync 1 | 66–68 | 3,979–4,225 | 4,597–4,836 |
| Worker 0 | 36–42 | 3,944–4,030 | 4,504–4,609 |
| Worker 1 | 68–98 | 3,978–4,818 | 4,573–5,422 |
| Worker 6 | 61–66 | 3,864–4,064 | 4,447–4,647 |
| Worker 9 | 58–69 | 3,835–5,672 | 4,417–6,712 |

The variation in first-frame rendering outweighs the differences in file
read and decode time. Avoid ranking compression levels by total open time
on this workload.
