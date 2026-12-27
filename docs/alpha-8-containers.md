# Alpha.8 experiment · Native JSON and a ZIP package

[Roadmap](../ROADMAP.md) · [Raw samples](performance-alpha8-containers.json) · [Current document format](document.md)

The experiment keeps the production reader, default save format and
server protocol unchanged. The subsequent [v1 specification](package-v1.md)
reserves the extension and defines the compatibility profile.

## Reproduce

Run `bin/check-performance --containers` with the [browser prerequisites](../CONTRIBUTING.md#editor-performance).
The report goes to `tmp/performance-containers.json`. To inspect a small
sample locally, run the following once with a new output path.

```sh
node script/prototypes/pack.mjs examples/bloom.magenta tmp/bloom.zip
unzip -l tmp/bloom.zip
```

The [prototype](../script/prototypes/container.mjs) uses the shared fflate encoder.
It only reads trusted test packages. The CLI writes a new archive and checks
its round trip in memory. An archive contains three kinds of entries.

- `manifest.json` holds the package version and an ordered list of asset
  IDs and entry paths. Its version is independent of the scene version.
- `document.json` holds the same scene snapshot used by history, with an
  empty assets array. Both JSON entries use DEFLATE level 1.
- `assets/0`, `assets/1` and so on contain unmodified binary originals.
  Entries are stored without compression. Equal Base64 payloads share an
  entry, including when two distinct asset IDs point to the same image.

The package has no thumbnail yet. On import the adapter converts originals
back to the Base64 strings expected by the current runtime. Document parsing
uses the shared asset parameter so there is no intermediate JSON string
containing the entire package. A production reader would also need bounded
decompression, path and duplicate entry checks, image limits, validation
of the resource table against the scene and cancellation.

## Method

The [harness](../test/browser/containers.mjs) instruments a disposable editor
bundle in Playwright. Three runs per format use a fresh browser context for
each file and alternate the order of the formats. Chrome runs on macOS
with the same Intel Iris Plus Graphics 655 and 1280 × 800 viewport as in
[alpha.7](alpha-7-rendering.md#optimized-release-targets). Input files are
local, with a warm OS file cache possible. The editor and fonts are ready
before timing starts.

- Open starts at the file read and ends at the first full-detail WebGL
  submission with the editor ready for changes. JSON read includes UTF-8
  decoding via the native format's Blob.text(). ZIP read loads bytes and
  decode includes unpacking, manifest parsing and Base64 conversion.
  Commit includes scene parsing, image cache registration and history.
  Render includes waiting for the frame. Lazy image work can happen there.
- Save includes scene serialization, Blob construction and a write through
  close in the browser's origin-private file system. Using the same sink
  avoids download prompts. It does not measure a user-selected disk's
  download latency. File sizes below use actual saved bytes. The source
  documents can normalize on open, so input sizes are recorded separately.
- After timing, each output is read back. The harness compares its decoded
  content with the editor export, checks original bytes via the Base64
  strings, and compares canonical export digests across both formats and
  all three trials. The check reads back the saved file without rendering
  a second time.
- Heap and backing storage come from CDP, RSS from macOS renderer processes.
  The harness forces garbage collection before and after each operation,
  samples during it with a 25 ms pause between polls and takes an end
  sample before collection. Short-lived allocations may be missed while
  the main thread is busy. RSS excludes the GPU process. Do not sum these
  metrics. Small timing differences are sensitive to instrumentation and
  browser scheduling.

## Workloads

Bloom uses compact JSON from the repository example. Photo uses the
[storage benchmark](storage.md) 2048 × 1706 synthetic PNG of exactly 10 MiB.
References places that same asset 128 times. Duplicate uses two independent
asset IDs with identical 10 MiB originals. Distinct uses 1,200 generated
128 × 128 PNGs. Mixed adds 1,200 text objects and 3,600 filtered vectors to
the same images, using the alpha.7 scene generator.

## Comparison

Each pair shows **JSON / ZIP**. Times and memory values are medians of
three trials. The raw report includes each individual observation.

| Scene | Saved bytes | Smaller | Open ms | Save ms |
| --- | ---: | ---: | ---: | ---: |
| Bloom | 15,569 / 4,878 | 68.7% | 110.7 / 104.4 | 4.4 / 12.6 |
| Photo | 13,981,289 / 10,486,328 | 25.0% | 332.6 / 195.4 | 219.3 / 170.8 |
| References | 13,995,970 / 10,487,084 | 25.1% | 339.9 / 211.3 | 238.0 / 241.7 |
| Duplicate | 27,962,448 / 10,486,355 | 62.5% | 503.5 / 191.7 | 415.0 / 163.5 |
| Distinct | 2,797,145 / 2,089,388 | 25.3% | 671.7 / 615.8 | 56.8 / 64.2 |
| Mixed | 5,921,998 / 2,420,555 | 59.1% | 4645.8 / 4578.2 | 163.9 / 245.4 |

### Open memory

Median sampled peaks in MiB and median JS heap after collection.

| Scene | JS heap | Backing stores | Renderer RSS | Retained JS |
| --- | ---: | ---: | ---: | ---: |
| Bloom | 6.3 / 6.4 | 9.6 / 9.7 | 281.5 / 281.2 | 5.8 / 5.8 |
| Photo | 19.0 / 19.1 | 43.0 / 39.6 | 359.5 / 356.6 | 18.7 / 18.7 |
| References | 20.0 / 20.1 | 43.0 / 39.6 | 361.9 / 357.4 | 19.0 / 19.0 |
| Duplicate | 19.4 / 19.1 | 56.3 / 39.6 | 373.9 / 356.2 | 18.9 / 18.7 |
| Distinct | 10.8 / 12.6 | 12.3 / 13.9 | 377.5 / 381.9 | 9.6 / 9.6 |
| Mixed | 25.1 / 28.6 | 15.3 / 15.0 | 528.0 / 538.3 | 19.1 / 19.1 |

### Save memory

Median sampled peaks in MiB and median JS heap after collection.

| Scene | JS heap | Backing stores | Renderer RSS | Retained JS |
| --- | ---: | ---: | ---: | ---: |
| Bloom | 5.8 / 6.1 | 9.6 / 10.1 | 281.4 / 282.7 | 6.0 / 5.8 |
| Photo | 32.3 / 19.1 | 9.6 / 30.0 | 387.8 / 361.4 | 18.9 / 19.0 |
| References | 32.6 / 19.4 | 9.6 / 30.1 | 395.5 / 347.0 | 19.2 / 19.2 |
| Duplicate | 45.6 / 19.1 | 9.6 / 30.0 | 417.2 / 359.0 | 18.9 / 19.0 |
| Distinct | 12.3 / 11.0 | 9.6 / 14.2 | 373.3 / 378.9 | 9.6 / 9.7 |
| Mixed | 26.4 / 24.1 | 10.1 / 23.5 | 515.2 / 517.0 | 19.1 / 19.3 |

### Where the time went

Median milliseconds. Read and decode are combined here because the JSON
reader returns text directly. Component medians need not sum to the
median end-to-end time.

| Scene | Read + decode | Commit | Render | Serialize + encode | Write |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bloom | 1.2 / 4.0 | 6.6 / 6.5 | 102.9 / 93.9 | 0.9 / 7.8 | 3.5 / 4.9 |
| Photo | 43.7 / 45.7 | 245.4 / 101.2 | 44.8 / 48.5 | 108.1 / 73.5 | 105.9 / 97.3 |
| References | 44.6 / 53.5 | 250.3 / 102.1 | 54.4 / 47.2 | 108.5 / 141.2 | 119.2 / 99.1 |
| Duplicate | 81.0 / 45.0 | 374.5 / 102.4 | 44.0 / 44.3 | 225.6 / 74.1 | 186.5 / 89.4 |
| Distinct | 12.2 / 27.0 | 398.1 / 354.6 | 262.5 / 233.5 | 30.6 / 45.2 | 26.3 / 19.7 |
| Mixed | 18.8 / 64.0 | 570.4 / 562.8 | 4045.9 / 3994.7 | 112.7 / 223.6 | 51.2 / 22.4 |

## Recommendation

Keep the package opt-in. The 10 MiB PNG opens 41% faster and takes 25%
less space. A single ID referenced 128 times already shares one original
in JSON. Sharing identical payloads across two different IDs saves 62.5%
of the JSON file while keeping both objects independently editable.

For Mixed, roughly four seconds go to the first detailed frame in either
format. The 68 ms difference in total open time is small relative to run
variation. Saving takes 81 ms longer with ZIP. Serialization and encoding
take an extra 111 ms while the smaller write saves only 29 ms.

The sampled renderer peak during Photo save drops from 388 to 361 MiB,
but Mixed open rises from 528 to 538 MiB. Retained JS heap is similar
across formats. The prototype still recreates Base64 on import and stages
the complete archive in memory on save.

The [streaming experiment](alpha-8-compression.md) follows up with
uncompressed scenes and three DEFLATE levels in a worker, measuring
main-thread timer gaps as well as total elapsed time. Repeat these cases
once the runtime can keep originals as binary data.
