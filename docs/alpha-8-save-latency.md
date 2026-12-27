# Alpha.8 · Main-thread responsiveness during package saves

[Viewport baseline](alpha-8-tiles.md) · [Raw samples](performance-alpha8-save-latency.json) · [Package v1](package-v1.md)

## Save path

The thumbnail renderer and the package session share a completed row
index through a weak reference to the current checkpoint. A changed
content string or a different checkpoint cannot reuse the prepared
index. Verified edits still compare all unchanged spans against the
last acknowledged revision. Long scans, bounds calculation and direct
painting yield between batches and recheck cancellation and document
identity. A single expensive object can still exceed the batch budget.

Batches resume through MessageChannel tasks. In an exploratory run,
boosted scheduler continuations delayed the 4 ms timer by nearly 150 ms
even though the whole save finished in about half a second.

The editor submits the GPU composite before yielding for input and
checking the context again. On WebGL 2 it polls a fence with zero timeout
between event-loop turns for up to 100 ms. Pixel readback is still
synchronous and may incur format conversion or shader setup. A tile hit passes straight RGBA to the
persistent package worker without staging a second CPU surface.
Direct rendering retains the patchable pixel buffer. The worker
encodes PNG from the same straight pixels, using per-row None, Sub or
Up filters and native deflate where available. The JS fallback runs in
the same worker. A PNG request does not advance the document mirror.
Unchanged saves reuse the encoded PNG. Archive validation still
runs on every save.

For new binary originals of 256 KiB and above the sender transfers a
dedicated copy. Freshly decoded Base64 buffers can transfer directly.
Neither path detaches an original used by the document or history.

## Reproduction

Run `bin/check-performance --packages`, then
`node script/package_report.mjs tmp/performance-packages.json docs/performance-alpha8-tiles.json`.
Three paired trials per scene open the editor in fresh Chrome contexts.
The page gap is the longest observed interval between callbacks of a
4 ms timer, including the edges of the save. It measures scheduling
delays, including browser work and GC. It cannot establish a frame
rate or an upper bound on input latency. Each table reports medians
of the three package trials, previous / current, in ms or MiB.

Outside the timed region the harness decodes the worker and CanvasKit
encodings of each freshly rendered moved preview and compares every
RGBA channel. Different compression changes PNG and ZIP bytes across
runs. The harness checks canonical scene hashes, original assets,
unchanged archive identity, cold reopen and the existing GPU rounding
limits. The direct path requires byte-identical moved and cold archives.

## Results

All 36 trials passed. In all 18 package trials, the worker and CanvasKit
PNGs decoded to the same pixels. Comparing the edited GPU composite to
a newly opened scene still found a difference of one channel level in
one pixel on Mixed. All direct moved and cold archives matched exactly.
The largest single-edit dispatch was under 5 ms.

Mixed first-save timer gaps fell 73% and the gap after a move fell 78%.
Initial GPU readback still took 20.4 ms, against 2.3 ms after a move.
The first PNG round trip to the worker took 39.6 ms. The total first
save increased by 4.2 ms and the unchanged-save gap rose by 2.7 ms.
Bloom took 9.8 ms longer to save after a move. The responsiveness
gain does not imply faster completion for every operation.

The median peak renderer RSS for Mixed rose from 683.7 to 687.2 MiB.
Twenty unchanged saves reached 725.5 MiB and settled at 508.3 MiB
after the download cleanup delay. These are short-run process samples
and exclude GPU memory.

| Scene | First gap | Repeat gap | Move gap | First dispatch | First preview | First save |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| mixed | 88.3 / 23.7 | 6.3 / 9.0 | 46.8 / 10.2 | 24.9 / 10.4 | 175.7 / 194.3 | 497.6 / 501.8 |
| distinct | 38.8 / 22.2 | 6.3 / 6.4 | 20.7 / 8.2 | 7.7 / 5.2 | 63.1 / 70.2 | 197.5 / 193.5 |
| duplicate | 57.3 / 25.6 | 5.1 / 5.2 | 27.4 / 11.0 | 14.2 / 8.4 | 39.9 / 48.4 | 170.7 / 164.8 |
| references | 60.1 / 22.3 | 5.3 / 5.0 | 21.9 / 12.2 | 15.3 / 7.3 | 42.5 / 50.9 | 170.8 / 164.7 |
| photo | 57.0 / 25.4 | 5.2 / 5.2 | 26.3 / 9.6 | 14.9 / 7.3 | 39.7 / 48.6 | 166.0 / 158.9 |
| bloom | 39.0 / 18.8 | 6.3 / 7.6 | 18.6 / 8.1 | 1.2 / 0.4 | 36.0 / 38.8 | 64.6 / 67.0 |

| Scene | Painted | Preview after move | Save after move | Page gap | Move dispatch |
| --- | ---: | ---: | ---: | ---: | ---: |
| mixed | 0 / 6000 | 43.9 / 47.5 | 308.6 / 309.7 | 46.8 / 10.2 | 0.8 / 0.8 |
| distinct | 4 / 1200 | 18.2 / 18.7 | 103.1 / 90.3 | 20.7 / 8.2 | 0.2 / 0.3 |
| duplicate | 2 / 2 | 24.8 / 25.3 | 105.9 / 107.5 | 27.4 / 11.0 | 0.2 / 0.1 |
| references | 1 / 128 | 19.5 / 19.6 | 99.3 / 100.3 | 21.9 / 12.2 | 0.2 / 0.2 |
| photo | 1 / 1 | 23.7 / 24.9 | 100.0 / 99.4 | 26.3 / 9.6 | 0.1 / 0.1 |
| bloom | 17 / 17 | 15.8 / 25.1 | 24.5 / 34.3 | 18.6 / 8.1 | 0.1 / 0.1 |

| Scene | First preview | First save | Unchanged save | Peak renderer RSS | Peak heap |
| --- | ---: | ---: | ---: | ---: | ---: |
| mixed | 175.7 / 194.3 | 497.6 / 501.8 | 271.0 / 269.7 | 683.7 / 687.2 | 39.4 / 39.3 |
| distinct | 63.1 / 70.2 | 197.5 / 193.5 | 75.3 / 72.1 | 468.2 / 468.9 | 9.5 / 10.5 |
| duplicate | 39.9 / 48.4 | 170.7 / 164.8 | 72.6 / 80.0 | 406.7 / 404.1 | 5.7 / 5.6 |
| references | 42.5 / 50.9 | 170.8 / 164.7 | 73.9 / 74.2 | 409.5 / 407.2 | 6.3 / 6.3 |
| photo | 39.7 / 48.6 | 166.0 / 158.9 | 73.4 / 74.0 | 406.9 / 403.2 | 5.6 / 5.6 |
| bloom | 36.0 / 38.8 | 64.6 / 67.0 | 10.8 / 11.8 | 307.5 / 312.4 | 6.3 / 6.3 |
