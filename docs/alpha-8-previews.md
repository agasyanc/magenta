# Alpha.8 · Incremental package previews

[Full-render baseline](alpha-8-packages.md) · [Raw samples](performance-alpha8-previews.json) · [Package v1](package-v1.md)

See [viewport tile reuse](alpha-8-tiles.md) for subsequent cold-preview measurements.

## Rendering

The [editor](../app/javascript/editor.ts) keeps one preview for the open
document. Switching documents drops it. Saving the same revision returns
the encoded PNG. A [raster cache](../app/javascript/thumbnail.ts) additionally
keeps one 480 × 300 RGBA buffer (576,000 bytes), the ordered checkpoint
index, bounds and weak asset identities. It does not keep a CanvasKit
surface or a second set of decoded originals alive.

For a new revision the editor verifies the unchanged spans around hinted
rows using the same index algorithm as worker synchronization. Missing
or inaccurate hints cause a fresh index scan. A full scan refreshes row
slices so equal entries cannot retain unrelated old checkpoints. The
editor compares committed rows by ID and checks for asset replacements
even when an image or texture keeps its ID.

The dirty areas cover the old and new artwork bounds, including strokes,
shadows, antialiasing and filter rounding. Container bounds include
overflowing descendants. When a child changes, the preview painter
retains its ancestors for clipping and visits overlapping artwork in
paint order. It draws on a transparent scratch surface without cutting
off filter inputs, then copies only the affected spans into a new buffer.
The raster uses the same unpremultiplied RGBA representation as the CPU
surface to preserve translucent colors. Failed or cancelled renders
cannot partially overwrite the prior cache.

Changing the fit, preview page, stacking order of surviving objects or
64 or more rows triggers a full repaint. Expanded components, masks,
boolean groups and generated vector effects also use full renders after
changes. A cached revision still skips all rendering. If every item
overlaps the dirty areas, the freshly painted surface is used directly.
PNG encoding always covers the complete image after a visible change.

## Measurement

Use the [same six scenes and measurement boundaries](alpha-8-packages.md#reproduction).
The second run starts with Mixed and visits the scenes in reverse order.
Each format still has three fresh contexts per scene. After each package
trial, outside the measurements, the harness reinstalls the moved document
and requires a full render in a fresh document session to produce the
identical download. The comparison command also checks the SHA-256 of
each first, unchanged and edited package against the baseline. This last
comparison assumes identical inputs, browser, fonts and platform.

```sh
bin/check-performance --packages
node script/package_report.mjs tmp/performance-packages.json docs/performance-alpha8-packages.json
```

Pairs show **full-render baseline / cached renderer**. Times are medians
in milliseconds. The first column counts items sent to the painter
after moving one image or a Bloom node, out of all visible items. Page
gap is the longest interval of a 4 ms timer during that save. Memory
values are sampled peaks in MiB across open, first save, unchanged save
and move save. Renderer RSS excludes Chrome's browser and GPU processes.

| Scene | Painted | Preview after move | Save after move | Page gap | Move dispatch |
| --- | ---: | ---: | ---: | ---: | ---: |
| mixed | 22 / 6000 | 1656.6 / 46.1 | 1925.0 / 323.8 | 109.2 / 49.0 | 1.0 / 0.8 |
| distinct | 4 / 1200 | 37.0 / 18.2 | 106.8 / 92.2 | 39.2 / 20.8 | 0.5 / 0.2 |
| duplicate | 2 / 2 | 26.0 / 26.4 | 106.6 / 115.0 | 28.6 / 28.5 | 0.4 / 0.1 |
| references | 1 / 128 | 25.6 / 19.6 | 116.9 / 103.4 | 28.3 / 22.6 | 0.4 / 0.1 |
| photo | 1 / 1 | 24.3 / 24.6 | 103.8 / 106.7 | 27.0 / 27.1 | 0.3 / 0.2 |
| bloom | 17 / 17 | 17.2 / 15.8 | 26.0 / 24.8 | 20.9 / 18.9 | 0.5 / 0.1 |

| Scene | First preview | First save | Unchanged save | Peak renderer RSS | Peak heap |
| --- | ---: | ---: | ---: | ---: | ---: |
| mixed | 1838.5 / 1857.5 | 2182.1 / 2195.2 | 278.7 / 283.7 | 686.4 / 689.0 | 39.5 / 39.4 |
| distinct | 56.6 / 59.2 | 176.5 / 173.7 | 68.7 / 69.5 | 459.2 / 466.2 | 10.6 / 9.2 |
| duplicate | 40.7 / 40.7 | 174.3 / 174.8 | 75.9 / 81.2 | 406.7 / 409.1 | 5.6 / 5.6 |
| references | 42.0 / 44.6 | 187.7 / 182.0 | 82.4 / 77.1 | 411.4 / 407.4 | 6.6 / 6.3 |
| photo | 38.8 / 40.4 | 180.5 / 167.6 | 77.1 / 82.4 | 401.9 / 408.2 | 5.6 / 5.6 |
| bloom | 37.3 / 37.1 | 67.2 / 67.1 | 9.3 / 12.2 | 306.3 / 305.6 | 6.3 / 6.3 |

## Findings

- Across all 36 trials the reconstructed scene and original bytes
  matched. All 18 package saves after a move were byte-identical to
  the corresponding cold renders. All 54 measured package downloads
  also matched the original full-render benchmark. The harness verifies
  generated previews in addition to scene and resource identity.
- Mixed preview generation after a move was 35.9 times faster and the
  whole save was 5.9 times faster. Only 22 items intersected the dirty
  areas. The 49 ms timer gap still exceeds one 60 Hz frame. The first
  save still pays for full rendering. The unchanged save already used
  the encoded PNG before this change.
- Matching appearance takes precedence over reusing pixels. Moving the
  only photo changes the fit. Duplicate and Bloom also repainted all
  items in this experiment. Small changes in these timings should be
  treated as variation across three runs. Duplicate's median move save
  increased by 8.4 ms.
- The Mixed opening and saving sequence reached a median peak of
  689.0 MiB RSS, against 686.4 MiB previously. The extra 20 unchanged
  saves reached 726.6 MiB, settling at 586.7 MiB after the download
  cleanup delay. Main-page backing storage stayed at 13.26 MiB throughout
  that burst. This short run does not establish a long-term memory bound.
- The benchmark exercises verified single-row updates. The fallback for
  unverified edits also refreshes row references after a full reindex
  to avoid retaining old snapshots. The [editor tests](../test/javascript/editor.test.mjs)
  cover missed hints, insertions, deletions, stacking order, cancellation,
  shared changes, asset replacement, frame clipping, Undo and Redo.
