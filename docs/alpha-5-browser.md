# Alpha.5 browser regression and editor performance

[Roadmap](../ROADMAP.md) · [Measurements](performance-alpha5.json) · [Test instructions](../CONTRIBUTING.md#editor-performance) · [Upgrade checks](alpha-5-upgrade.md#rehearsal-results)

## Browser regression

The release candidate based on `a69258b` passed 32 functional runs plus
three portable document checks in headless Chrome with disposable databases.
The test runner counted 57 passing tests including subtests, with no failures,
cancellations or skips in the final run. Benchmarks are counted separately.

| Coverage | Checks | Passes |
| --- | --- | ---: |
| Page navigation, layers, grouping and properties | pages, layers, groups, inspector | 4 |
| Components and linked instances | components, overrides, instance-swap, variants | 4 |
| Responsive design and document styling | constraints, layout, styles, grids | 4 |
| Vector editing | primitives, corners, knife, masks, booleans, vector-effects, blend | 7 |
| Collaboration and restart through a proxy | collaboration, https | 8 |
| Offline access loss, switching accounts and team isolation | sessions, access | 6 |
| Recent files, projects, trash, versions and large PNG | recent, library | 4 |
| Crash recovery and offline queue | recovery | 6 |
| Administration and accounts | admin, accounts, accounts --approval | 8 |
| First run, verification and password reset | setup --personal, setup, smtp | 3 |
| Revision restore and offline round trips | current, alpha.4, alpha.2 | 3 |

## Large scenes

The benchmark ran after the functional checks on Chrome 159.0.8154.113,
Intel Iris Plus 655 with Metal, Core i5-8259U and 8 GiB RAM. Each scene used
a fresh browser context with a 1280 × 800 viewport at device scale 1.
Opening measures import through the first canvas flush. Rates measure
frame submissions. P95 measures the 95th percentile of intervals during
wheel pan. The [alpha.4 measurements](alpha-4-browser.md) used the same
hardware and browser. These short runs vary with machine load.

| Scene | Open (ms) | Pan (fps) | Zoom (fps) | Hand pan (fps) | Pan p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Empty | 13.1–25.9 | 60 | 59.9–60 | — | 17.6 |
| 100 rectangles | 56.8–58.6 | 60 | 60 | — | 17.5 |
| 1,000 rectangles | 98.8–102.6 | 60 | 52.8–59.9 | 59.9–60.1 | 17.5–18.2 |
| 5,000 rectangles | 248.8–336.2 | 33.5–60.1 | 56.5–60 | 47.7–59.5 | 17.3–100.2 |
| 240 images | 1,725.3–1,842 | 60 | 59.9–60.1 | — | 18.5–19 |
| 500 animated rectangles | 124.2–144.6 | 60 | 59.9–60 | — | 17.6 |
| 10,000 curve nodes | 239.3–242.7 | 60 | 60 | 60 | 17.7–18.1 |
| 40,000 curve nodes | 780.1–1,007.2 | 27.8–37.7 | 29–34.7 | 49.1–60 | 30.7–44.3 |

The animation test submitted 30 frames/s during playback at a target
of 30. The densest scene contains 80 paths of 500 nodes each. Its wheel pan
and zoom remain the slowest navigation cases.

## Memory and image loading

The image scene uses 24 distinct 1024 × 1024 PNGs across 240 placements.
Each additional import series used five fresh contexts. After the first series,
the same harness ran against a separate checkout of tag `v0.1.0-alpha.4`, then
against the candidate again.

| Series | Minimum (ms) | Median (ms) | Maximum (ms) |
| --- | ---: | ---: | ---: |
| Alpha.5 first | 1,640.7 | 2,079.4 | 2,739.7 |
| Alpha.4 control | 1,293 | 1,352.3 | 1,519.9 |
| Alpha.5 repeat | 1,288.4 | 1,460.6 | 2,072.5 |

The second candidate median was 108.3 ms above the control. Both candidate
series showed greater variation than the control. The 5,000-rectangle scene
also had occasional long frames in the second navigation run. Keep both cases
in subsequent regression checks. These samples do not isolate the cause.

| Scene | JS heap (MiB) | Backing storage (MiB) | Renderer RSS (MiB) |
| --- | ---: | ---: | ---: |
| Empty | 5.7 | 9.3 | 284.5–285.2 |
| 100 rectangles | 6.4–6.7 | 9.3 | 286.2–289.7 |
| 1,000 rectangles | 8.3–8.9 | 9.3 | 292.9–294.3 |
| 5,000 rectangles | 13.1 | 9.3 | 303.9–304.5 |
| 240 images | 6.6 | 40.9 | 443–443.6 |
| 500 animated rectangles | 16.6 | 9.3 | 339.8–341.4 |
| 10,000 curve nodes | 14.6 | 9.3 | 310.9–313.3 |
| 40,000 curve nodes | 27.1–27.2 | 9.3 | 340.2–341.7 |

After each of four image-to-blank cycles in one tab, the JS heap measured
6, 6.1, 6.2, 6.3 MiB in the first run and
6, 6.1, 6.2, 6.3 MiB in the second.
The editor retains undo history across opens. These samples follow garbage
collection. Renderer RSS includes multiple processes and excludes the GPU
process. It does not measure peak usage or predict long-session growth.
