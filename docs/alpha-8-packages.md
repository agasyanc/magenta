# Alpha.8 · Package performance in the editor

[Raw samples](performance-alpha8-packages.json) · [Package v1](package-v1.md) · [Roadmap](../ROADMAP.md)

These are the original full-render measurements. See the
[incremental preview results](alpha-8-previews.md) for the updated editor.

## Reproduction

Use the [browser prerequisites](../CONTRIBUTING.md#editor-performance).

```sh
bin/check-performance --packages
node script/package_report.mjs tmp/performance-packages.json
```

The [benchmark](../test/browser/package_benchmark.mjs) uses Chrome
159.0.8154.113, macOS x64, Core i5-8259U, 8 GiB RAM and the Metal backend
on Intel Iris Plus Graphics 655. The viewport is 1280 × 800 at DPR 1.
Each format runs three times per scene in fresh browser contexts. JSON
runs first in rounds one and three. The second round starts with the
package. The page, fonts and WebGL are ready before timing starts.
The browser may have cached scripts and the OS may have cached files.

The [six fixtures](../test/browser/containers.mjs) match the previous
experiments. Bloom has 17 objects. Photo uses one 10 MiB PNG. References
places that PNG 128 times using one ID. Duplicate uses two IDs with the
same bytes. Distinct has 1,200 different 128 × 128 PNGs. Mixed combines
those PNGs with 1,200 text blocks and 3,600 vectors with fills, strokes
and effects.

The [probe](../test/browser/package_probe.mjs) calls the file controller
directly in a disposable build. It leaves the reader, writer, validation,
progress dialog, history and download code in place. The first JSON run
prepares the input package with the editor after the unchanged save and
before the move. That extra export is outside the timings but can affect
the first JSON run's memory before the move.

- Open starts with a selected local file and ends at the first detailed
  GPU frame submission after installation. Package read includes initial
  worker startup, ZIP and CRC checks, image budgets, PNG preview decoding,
  native scene validation and transfer. Installation includes a second
  native parse, staged CanvasKit pixel reads and history. JSON can defer
  decoding until drawing.
- Save ends when the editor hands off the download and updates its state.
  OS download completion is outside the timer. The worker interval covers
  validation, serialization, compression and Blob delivery. Preview covers
  static rendering, cooperative yields and PNG encoding, or a cache hit.
  The edit moves one image or a Bloom node 3 units. Its history commit and
  frame are outside the save timer. Dispatch measures synchronous worker
  preparation and postMessage after the preview is ready.
- Each download is checked separately. Reconstructed content must match
  across both formats and runs, and original asset IDs and bytes must
  match the input. The number of stored originals and the 480 × 300 preview
  are checked on each package. Repeated saves reuse the same worker.
- The [indexed prototype](alpha-8-indexed.md) used a trusted reader and
  wrote to origin-private storage. Its elapsed times have different
  boundaries. Use the paired JSON measurements here for comparisons.

## Results

Numbers are medians of three trials unless indicated. Paired values show
**JSON / package**. Stage medians do not necessarily add up to the median
total. Durations are in milliseconds.

### Saved file sizes

| Scene | JSON bytes | Package bytes | PNG bytes | Size change |
| --- | ---: | ---: | ---: | ---: |
| bloom | 15569 | 21781 | 16761 | 39.9% |
| photo | 13981289 | 10746511 | 260017 | -23.1% |
| references | 13995970 | 10708922 | 221672 | -23.5% |
| duplicate | 27962448 | 10734258 | 247737 | -61.6% |
| distinct | 2797145 | 2146551 | 37687 | -23.3% |
| mixed | 5921998 | 2805194 | 364318 | -52.6% |

### End-to-end time

| Scene | Open | First save | Unchanged | After move |
| --- | ---: | ---: | ---: | ---: |
| bloom | 90.8 / 124.4 | 16.5 / 67.2 | 2.0 / 9.3 | 1.7 / 26.0 |
| photo | 252.0 / 187.5 | 103.6 / 180.5 | 87.2 / 77.1 | 84.0 / 103.8 |
| references | 263.1 / 214.6 | 100.7 / 187.7 | 83.8 / 82.4 | 83.3 / 116.9 |
| duplicate | 381.2 / 190.6 | 191.6 / 174.3 | 180.6 / 75.9 | 193.7 / 106.6 |
| distinct | 476.2 / 655.3 | 36.9 / 176.5 | 22.2 / 68.7 | 23.1 / 106.8 |
| mixed | 3277.0 / 3538.9 | 106.0 / 2182.1 | 91.1 / 278.7 | 93.4 / 1925.0 |

### Package stages

Read includes worker initialization. Frame includes scheduling and
submission. Dispatch and worker columns refer to the first save unless
marked Move. The last column is the worst of the three runs.

| Scene | Read | Install | Frame | Preview | Dispatch | Worker | Move preview | Move dispatch | Max move dispatch |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 42.6 | 7.8 | 72.6 | 37.3 | 1.2 | 8.9 | 17.2 | 0.5 | 1.6 |
| photo | 92.9 | 62.0 | 36.3 | 38.8 | 16.0 | 95.6 | 24.3 | 0.3 | 0.5 |
| references | 98.3 | 77.5 | 38.7 | 42.0 | 17.1 | 100.1 | 25.6 | 0.4 | 0.4 |
| duplicate | 91.7 | 64.0 | 33.7 | 40.7 | 15.8 | 92.2 | 26.0 | 0.4 | 0.4 |
| distinct | 66.5 | 423.2 | 165.5 | 56.6 | 6.9 | 91.5 | 37.0 | 0.5 | 0.5 |
| mixed | 177.7 | 568.0 | 2797.2 | 1838.5 | 26.5 | 297.8 | 1656.6 | 1.0 | 1.2 |

### Longest interval of a 4 ms page timer

Each cell is the median of the longest interval in each trial. The timer
captures delays from synchronous work, scheduling and GC. It cannot
attribute CPU usage to a particular function.

| Scene | Open gap | First gap | Unchanged gap | Move gap |
| --- | ---: | ---: | ---: | ---: |
| bloom | 90.8 / 78.3 | 16.5 / 40.6 | 2.0 / 4.7 | 1.7 / 20.9 |
| photo | 227.9 / 53.7 | 103.6 / 57.4 | 87.2 / 5.2 | 84.0 / 27.0 |
| references | 238.0 / 65.2 | 100.7 / 59.6 | 83.8 / 9.4 | 83.3 / 28.3 |
| duplicate | 345.2 / 52.0 | 191.6 / 59.8 | 180.6 / 5.1 | 193.7 / 28.6 |
| distinct | 471.9 / 183.1 | 36.9 / 34.0 | 22.2 / 4.7 | 23.1 / 39.2 |
| mixed | 3260.8 / 2868.5 | 106.0 / 114.4 | 91.1 / 8.8 | 93.4 / 109.2 |

### Memory in MiB

CDP samples the page's JS heap and backing storage. Worker heap is not
reported separately. RSS is the sum of the benchmark Chrome renderer
processes on macOS, including native allocations and workers in those
processes. It excludes the separate browser and GPU processes and is
not the system-wide cost of retaining downloads. RSS may include shared
pages. Do not add heap and backing storage to RSS.

The harness requests garbage collection before and after each operation.
It polls every 25 ms plus sampling overhead. Short peaks can fall between
samples, especially during long synchronous frames. Open and first-save
increases compare each operation's sampled peak with its own starting
RSS. Peak columns take the maximum observed across the four operations
per trial, then the median across trials. Final increase compares the
post-GC sample after the move save with the pre-open baseline.

| Scene | Open RSS increase | First RSS increase | Peak RSS | Peak heap | Peak backing storage | Final RSS increase |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bloom | 6.8 / 17.1 | 3.2 / 7.5 | 287.2 / 306.3 | 6.2 / 6.3 | 9.4 / 9.5 | 16.0 / 33.6 |
| photo | 86.1 / 75.5 | 66.7 / 47.5 | 394.6 / 401.9 | 32.1 / 5.6 | 42.8 / 42.8 | 56.8 / 69.3 |
| references | 87.3 / 77.3 | 66.8 / 48.2 | 396.6 / 411.4 | 32.5 / 6.6 | 42.8 / 30.4 | 58.0 / 124.1 |
| duplicate | 99.7 / 76.6 | 93.6 / 47.4 | 441.9 / 406.7 | 45.5 / 5.6 | 56.1 / 42.8 | 57.1 / 123.7 |
| distinct | 105.9 / 147.9 | 10.7 / 25.1 | 382.6 / 459.2 | 12.6 / 10.6 | 12.1 / 41.1 | 104.4 / 184.2 |
| mixed | 265.9 / 375.0 | 18.4 / 57.3 | 536.3 / 686.4 | 32.2 / 39.5 | 15.1 / 73.7 | 236.8 / 411.2 |

### Twenty consecutive package saves

The third package trial for each of these two scenes makes 20 more
downloads of the edited document with a cached preview and no forced GC
between saves. All 20 downloads must match the preceding move save byte
for byte. Time is the mean per save in this single burst. Each memory
cell shows **before / sampled peak / after GC / after 31.5 s and GC**
in MiB. The delay allows the 30-second download URL cleanup to run.
This checks short-term retention in one document. It cannot rule out
leaks in longer sessions or across documents.

| Scene | Mean ms | RSS | Heap | Backing storage |
| --- | ---: | ---: | ---: | ---: |
| photo | 152.5 | 289.9 / 310.3 / 296.2 / 295.3 | 5.5 / 6.0 / 5.6 / 5.6 | 19.7 / 19.7 / 19.7 / 19.7 |
| mixed | 268.5 | 681.6 / 716.3 / 705.9 / 611.5 | 23.5 / 24.4 / 23.6 / 23.6 | 12.7 / 12.7 / 12.7 / 12.7 |

## Release findings

- All 36 trials passed. The five scenes with images saved 23–62% of
  file size. Two IDs referencing the same 10 MiB original produced one
  stored image. On Bloom the 16,761-byte preview alone exceeded the
  JSON document size, and the complete package grew by 40%.
- Opening the two-ID example took half the JSON time. Opening 1,200
  distinct images took 38% longer. On Mixed, the detailed frame accounted
  for about 2.8 seconds of the 3.54-second open.
- After one move every package sent one row and zero original bytes.
  The worst synchronous dispatch was 1.6 ms across all 18 moves, within
  the 5 ms target. The first dispatch on Mixed still took 26.5 ms.
- The main cost on Mixed is preview generation. It consumed about 84%
  of the first save and 86% after a move. An unchanged save reused the
  preview and took 279 ms. The page timer still saw a 109 ms gap after
  moving an object. Prioritize a cheaper thumbnail path and measure
  rendering and bounds calculation separately before changing compression.
- Mixed sampled peak RSS was 150 MiB higher for packages during the
  normal open/save sequence. The short download bursts showed stable
  page backing storage and about 0.1 MiB more page heap after cleanup.
  Renderer RSS ended 5.4 MiB above the photo baseline and 70.1 MiB below
  the Mixed baseline. Investigate image staging and renderer caches on
  larger scenes before drawing conclusions about long-term memory use.
