# Phase 6.5 performance bottlenecks

## Method and limits

The inspected build was the ordinary Vite production build, exercised on local macOS arm64 / Node 26.13.0 with Chrome 126 and Lighthouse 13.9.1. V8 sampling used a deterministic local MapLibre style fixture; Lighthouse also ran with public tile requests allowed and explicitly blocked. These measurements do not represent a physical low-end phone or production CDN cache. `artifacts/performance/startup-cpu-profile.json` and the Lighthouse result directories are local generated evidence.

## Ranked findings

| Rank | Work | Evidence | Required at startup? | Action / status |
|---:|---|---|---|---|
| 1 | Application entry execution and data-derived UI setup | Lighthouse cold traces report the entry chunk as the largest source of long tasks; V8 samples include location-context `within` and route-index work. Cold desktop had a 586 ms entry task in the initial Phase 6.5 matrix. | Core shell and route search: yes. Optional landmark enrichment: no. | Load core route data independently; process optional landmarks after the shell is ready; avoid rebuilding route/group/graph memo when landmark enrichment completes. |
| 2 | MapView and MapLibre startup | Cold available-tile runs showed MapView (170 ms) and MapLibre (296 ms) long tasks; V8 samples are concentrated in MapView frames. The 1.1 MB vendor chunk and 557 KB worker remain substantial. | Map is the default primary view, but it must not block search/data readiness. | Keep map code-split; mount only nearby DOM place markers; preserve persistent sources/layers and graceful fallback. |
| 3 | Route graph search tail | Before: stress P95 1.15 s / P99 2.53 s / max 3.70 s. The slowest cases explored about 25k–27k nodes and 0.77m–0.88m edges. | Only after a user asks to plan a trip. | Indexed decrease-key heap, diagnostics, and stop repeated penalty searches when no new itinerary was admitted. Final P95/P99/max are in `ROUTING_TAIL_LATENCY.md`. |
| 4 | Map marker DOM and layout | Place directory contains far-away terminals/ports; previously every marker was attached at map initialization. | No. Only visible-area markers are needed. | Keep canonical coordinates, but attach DOM markers only inside a 320 px padded screen viewport. Stable map source and layer counts were observed through stress runs. |
| 5 | Optional landmark dataset | `landmarks.json` is about 929 KB raw. It was on the critical initial fetch path even though ordinary route browsing does not require it. | No. | Fetch concurrently but parse/enrich after core data has resolved; expose a clear unavailable state in planner suggestions. |
| 6 | Unavailable tile/style requests | Failure itself does not dominate startup after the fallback state is compact. Available-tile runs still cost more CPU because MapLibre parses and paints the real style/network. | No for route list/planner; yes only for visual map. | Keep bounded map recovery and compact retry status. Final blocked-tile LCP/TBT are reported separately from available tiles. |

## Attribution caveats

Lighthouse long-task URLs attribute tasks to chunks, not individual minified functions. V8 CPU profiles are sampled (1 ms interval) and omit native layout, GPU work and exact invocation duration. The task list is therefore module-level attribution, not a claim that an individual function owns an exact wall-clock duration. The captured profile and Lighthouse JSON provide the detailed evidence.
