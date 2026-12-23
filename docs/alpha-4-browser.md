# Alpha.4 browser regression and editor performance

[Roadmap](../ROADMAP.md) · [Raw measurements](performance-alpha4.json) · [Test instructions](../CONTRIBUTING.md#editor-performance)

## Browser regression

The alpha.4 working tree based on `bd6ac48` passed all 14 functional runs
in headless Chrome. The test runner reported 37 passes including parent
tests and subtests, with no failures, retries or skips. Performance runs
are counted separately. All servers used disposable databases.

| Coverage | Checks | Passes |
| --- | --- | ---: |
| Shared edits, conflicts, presence, HTTPS and restart | collaboration, https | 8 |
| Offline access loss, account switching and team isolation | sessions, access | 6 |
| Recent documents, projects, trash, versions and large PNG | recent, library | 4 |
| Crash recovery and offline queue | recovery | 6 |
| Administration, accounts, approval and invitations | admin, accounts, accounts --approval | 8 |
| Personal and Team setup, email and password reset | setup --personal, setup, smtp | 3 |
| Restored document and offline alpha.2 round trip | workspace benchmark --browser | 2 |

The library test reopened a 23,018,838-byte document after server save
and verified its objects and embedded image. The compatibility run also
checked the timeline and nested timeline examples.

## Large scenes

Two complete runs bracketed the functional checks. A separate checkout
of tag `v0.1.0-alpha.3` ran the same eight scenes afterward. All used
Chrome 159.0.8154.113, Metal on Intel Iris Plus 655, a Core i5-8259U with
8 GiB RAM and a 1280 × 800 viewport at device scale 1. Each scene used a
fresh browser context. See the [sampling method](alpha-audit.md#editor-performance).

The table gives the range across the two candidate runs. Opening measures
local import through the first canvas flush. Rates measure frame submission
during navigation. P95 is the 95th percentile of intervals between submitted
frames during wheel pan. These short measurements vary with machine load.

| Scene | Open (ms) | Pan (fps) | Zoom (fps) | Hand pan (fps) | Pan p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Empty | 19.8–21.6 | 60 | 60 | — | 17.4 |
| 100 rectangles | 64.9–65.4 | 60 | 60 | — | 17.5 |
| 1,000 rectangles | 114–129.6 | 60 | 60 | 59.9–60 | 17.5–17.7 |
| 5,000 rectangles | 311.6–312.3 | 46.3–47.2 | 52.6–53.1 | 54.5–59.7 | 22.6–24.3 |
| 240 images | 1,769.8–4,831 | 55.5–60 | 60 | — | 18.4–23.4 |
| 500 animated rectangles | 150.1–170.1 | 60 | 59.9–60 | — | 17.6–17.7 |
| 10,000 curve nodes | 313.5–333.9 | 60 | 60 | 59.9–60 | 18.2–18.7 |
| 40,000 curve nodes | 1,056.5–1,068.5 | 26.2–30.7 | 29.8–34.6 | 59.9–60.1 | 36.4–50.1 |

At 5,000 rectangles alpha.3 opened in 315.3 ms and submitted 47.2 fps
during pan and 53.3 fps during zoom. The densest curves still showed the
largest navigation cost in both builds. With the Hand tool, controls were
hidden and panning approached 60 fps. Playback of 500 rectangles and
3,000 keys reached 30.0–30.1 fps at a target of 30, with p95 intervals
of 37.7–38.5 ms. The single alpha.3 run showed stalls on dense curves
and playback, so it cannot establish a speedup.

## Memory and image loading

The 240 placements use 24 distinct 1024 × 1024 PNGs. Alternating the
image scene and a blank document four times in one tab left V8 backing
storage at 40.5 MiB after each cycle in both runs. The JavaScript heap
after garbage collection rose from 5.5 to 5.8 MiB between the first and
fourth blank documents. The editor keeps undo history across opens.

Renderer resident memory with the image scene active measured 437.7 and
329.6 MiB. The corresponding final blank samples were 439.3 and 352.8 MiB.
These samples include multiple renderer processes, exclude the GPU process
and do not measure peak usage. Longer sessions need separate testing.

The 4.83 s import prompted five extra opens per build with
`bin/check-performance --image-opens`. Each sample used a fresh context.
The alpha.3 checkout used the same measurement harness as the candidate.

| Build | Minimum | Median | Maximum |
| --- | ---: | ---: | ---: |
| Alpha.3 | 1,696.6 ms | 1,753.8 ms | 1,947.4 ms |
| Alpha.4 candidate | 1,701.7 ms | 1,716.5 ms | 1,878.6 ms |

The slowest full-run import did not recur. These samples do not establish
a persistent image-loading regression. The cause of the outlier remains open.
