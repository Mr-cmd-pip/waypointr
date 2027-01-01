# WayPointr

**Every route to and from Cebu.** · **Public beta — v0.9.0-beta.1**

[Open WayPointr](https://mr-cmd-pip.github.io/waypointr/) — a map-first public transportation explorer and trip planner for Metro Cebu and mapped destinations on nearby islands.

WayPointr helps people browse mapped jeepney, bus and ferry routes, find terminals, and compare locally computed public-transport itineraries. It is a static web app: no account, backend, paid API or API key is required.

## Screenshots

| Route browsing | Journey instructions |
|---|---|
| ![12L route search on mobile](artifacts/screenshots/phase5.5/after/route-search-12L-mobile-light.jpg) | ![Trip planner instructions](artifacts/screenshots/phase5.5/after/journey-direct-steps-desktop-dark.jpg) |

| Combined 12L overview | Ferry journey |
|---|---|
| ![12L combined route on mobile](artifacts/screenshots/phase5.5/after/12L-combined-mobile-light.jpg) | ![Ferry itinerary](artifacts/screenshots/phase5.5/after/journey-ferry-desktop-dark.jpg) |

## What it does

- Browse and search route codes, destinations, landmarks and terminals; filter by transportation mode and save routes or places locally.
- View selected route geometry on an interactive MapLibre map. The initial map has no application route overlays; selecting a route adds its path.
- Plan a journey between supported places, compare available itineraries, review estimated walking/ride/transfer steps, and focus supported steps on the map.
- Search for terminals and ports, inspect mapped connections, and share hash-based route and place links.
- Use light or dark appearance. The installable PWA caches the app and transport data after a successful visit; map tiles are cached only as browsed and are not bulk-downloaded.
- Continue using search, route details, saved places and trip planning when WebGL2 or a map style is unavailable.

The data snapshot currently contains 154 route records: 101 traditional jeepney, 6 city bus, 18 provincial bus and 29 ferry records. The dataset presently has no separately classified modern-jeepney records; that filter is empty until source data supports the classification. Supported records include mapped city buses such as CEBRT/MyBus where present, provincial operators and ferries. A record in the app is not proof that a service is operating today.

## Beta and data limitations

WayPointr is a public beta. Its route geometry and many route records come from OpenStreetMap; a smaller set of records comes from documented local overrides. Mapped geometry is not an official passenger timetable or a guarantee that a vehicle boards at every point it passes.

- Some route directions, connections and service operation are unverified or incomplete. Combined-direction route overviews are not split into passenger directions without evidence.
- Some pickup points are derived approximations rather than surveyed or officially published stops.
- Fare values may be estimates or third-party reports. Some fares, terminal charges, fare classes and discounts are incomplete.
- Travel and waiting times are model estimates; they do not use live traffic, vehicle positions or confirmed arrivals.
- Schedules are sparse. Confirm uncertain fares, directions, pickup locations and current service with the operator before travelling.
- Offline route information is available after the app and data have been cached. The basemap may be unavailable offline.

The latest audit keeps unresolved findings visible in [`ROUTE_DATA_REVIEW.csv`](ROUTE_DATA_REVIEW.csv), [`ROUTE_REVIEW_REGISTRY.csv`](ROUTE_REVIEW_REGISTRY.csv) and the audit reports. No real-world accuracy claim is made from a successful software test.

## Data sources and attribution

Most route geometry, stops, landmarks and terminal locations are derived from [OpenStreetMap](https://www.openstreetmap.org/), © OpenStreetMap contributors, licensed under the [ODbL](https://www.openstreetmap.org/copyright). The dataset records source URLs and notes where available. Curated route/fare overrides live in [`data/overrides.json`](data/overrides.json) and retain their cited sources and uncertainty notes.

Map tiles and styles are provided by [OpenFreeMap](https://openfreemap.org/) using OpenMapTiles data; attribution remains visible in the map. Tile access and offline caching follow the provider’s terms. The application does not prefetch an offline tile archive.

## Local development

Use Node.js 22 (the deployment workflow uses Node 22) and npm.

```bash
npm ci
npm run dev
```

The Vite development server prints its local URL. Useful checks:

```bash
npm test
npm run typecheck
npm run lint
npm run data:validate
npm run data:geometry
npm run data:map-audit
npm run data:scenarios
npm run data:journeys
npm run routing:stress
npm run build
npm run preview
```

Browser tests use the production-shaped E2E build and Playwright browsers:

```bash
npm run build:e2e
npm run test:e2e:run
npm run test:e2e:live
```

The full suite uses deterministic MapLibre fixtures for stable regression checks. The opt-in live suite contacts public map tiles and may be affected by provider/network availability. For a bounded single-route live check instead of the full route sweep:

```bash
WAYPOINTR_LIVE_MAP=1 WAYPOINTR_ROUTE_CODES=17B npx playwright test tests/e2e/network-geometry.spec.js --grep "related combined PTv1" --project=chromium --workers=1
WAYPOINTR_LIVE_MAP=1 WAYPOINTR_ROUTE_CODES=CEBRT npx playwright test tests/e2e/network-geometry.spec.js --grep "representative transportation modes" --project=chromium --workers=1
```

The live route sweeps have a two-minute per-test bound and emit style/tile/console diagnostics on failure. A skip because WebGL2 or public tiles are unavailable is not a rendering pass.

Performance and reliability tools include `npm run audit:lighthouse`, `npm run audit:startup-profile`, `npm run audit:browser-stress` and `npm run audit:memory`. Read the corresponding reports before comparing measurements; fixture, live-tile, cold-cache and warm-cache runs are separate conditions.

## Architecture

- React 19 and Vite 8 build a static site to `dist/`.
- MapLibre GL JS renders OpenFreeMap vector tiles and route GeoJSON. A map error boundary and non-map fallback keep commuter tools available without WebGL2.
- Local JSON datasets in `public/data/` are built from OpenStreetMap and documented overrides. `src/hooks/useTransitData.js` loads the core route data; optional landmark enrichment follows without blocking the route shell.
- `src/lib/routing/` contains the framework-independent graph and deterministic journey planner. It only returns candidates supported by the local graph and keeps uncertainty in result details.
- Hash routing supports deep/shared route links under GitHub Pages’ `/waypointr/` base path. Favorites and saved places stay in browser local storage.
- A service worker caches the app and data for return/offline use and shows a user-controlled update prompt. The map provider is an external dependency.

## Deployment

The repository’s `.github/workflows/deploy.yml` builds and publishes `dist/` to GitHub Pages on pushes to `main` and on manual workflow dispatch. Release publication is performed through the repository workflow; do not publish a local `dist/` directory by hand. Verify the `/waypointr/` base path, workflow commit SHA and deployed app after a release.

## Feedback and contribution

Use the repository’s public issue forms:

- [Report a route, stop, fare, schedule or terminal correction](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=correction.yml)
- [Request a missing route](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=missing_route.yml)
- [Report an app bug](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=bug_report.yml)
- [Suggest a feature](https://github.com/Mr-cmd-pip/waypointr/issues/new?template=feature_suggestion.yml)

Issues are public. Do not include credentials, phone numbers, private home addresses or sensitive personal data. Route and fare reports are most useful with public landmarks, route IDs, dated observations and reliable public sources. Contributions must preserve source attribution and distinguish verified information from estimates.

## Project documents

- [Public beta release record](PUBLIC_BETA_RELEASE.md)
- [Release limitations](KNOWN_LIMITATIONS.md)
- [Release backlog](POST_RELEASE_BACKLOG.md)
- [Performance and Lighthouse audit](FINAL_LIGHTHOUSE_REPORT.md)
- [Routing tail latency and changed-result review](ROUTING_TAIL_LATENCY.md) · [journey changes](ROUTING_RESULT_CHANGE_REVIEW.md)
- [Production readiness](RELEASE_READINESS_FINAL.md)
