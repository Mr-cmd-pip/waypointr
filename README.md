# WayPointr

**Every route to and from Cebu.**

WayPointr is a map-first explorer for public transport in and around Cebu, now with Bohol. It covers jeepneys, modern jeepneys, city buses (MyBus, CEBRT), provincial buses (Ceres/Vallacar, Chan Transit), bus terminals, piers, and inter-island ferries. It runs entirely in the browser on static JSON built from OpenStreetMap, so it needs no backend or API keys and works offline once loaded.

- **Map**: routes are coloured by mode and also labelled with an icon, a code and text, with a legend. Ferries draw as dashed lines. Terminals and ports are keyboard-focusable markers. Where several lines share a street, hovering lists their codes, and tapping opens a chooser.
- **Route browser**: search by code (`13C`), place or destination, and filter by mode. Each route shows an outbound/inbound toggle, its stops, fare, operator, schedule, data notes and source, plus a *Report a correction* link.
- **Trip planner**: set From/To by search (terminals, landmarks, stops, or street addresses on request), tap-on-map, or your location. Leave now or pick a departure time. Options are labelled *Fastest*, *Fewest transfers* or *Least walking*, and each shows what to ride, where to board and get off, walking distance, clock times, next departures where schedules are mapped, rush-hour slowdowns, and an estimated fare. Trips that cross to another island include every leg: the ride to the port, the sailing, and the ride on from the far port. Where OSM maps no route between a port and the network (most ports outside Metro Cebu, and all land travel off Cebu), the plan shows a *local transport* leg (tricycle, taxi or an unmapped bus) with an estimated time and no fare, never an invented route.
- **Terminal and port pages**: routes that start or end there, routes stopping nearby, and sailings with schedules where OSM has them.
- **Saved**: favourite routes and places, kept in `localStorage`.
- **Live tracking**: not yet available. A plug-in adapter is ready (see *Next steps*). Until a feed is connected, the app shows "Live data not available for this route". It never fakes positions.
- **Installable PWA** named "WayPointr", with light and dark themes. Desktop uses a sidebar; mobile uses a full-screen map with a draggable bottom sheet.

## Setup

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: logic + component tests (Testing Library, jsdom)
npm run typecheck  # tsc over the JSDoc types (no TypeScript conversion)
npm run audit:contrast   # WCAG contrast of mode colours vs both basemaps
npm run build      # static site in dist/
npm run preview    # serve dist/ locally (service worker active)
```

You need Node 20 or later. `npm run icons` regenerates the favicon and PWA icons from `public/logo.svg` (uses `sharp`).

### Deploying

`dist/` is a static site with relative paths (`base: './'`) and hash routing, so it works at any path:

- **Vercel / Netlify**: build command `npm run build`, output directory `dist`.
- **GitHub Pages**: the workflow in `.github/workflows/deploy.yml` builds and publishes on every push to `main`. Enable Pages → "GitHub Actions" in the repo settings.

**Build-time settings**

- `VITE_CORRECTIONS_URL`: points *Report a correction* at your issue tracker. The repo includes `.github/ISSUE_TEMPLATE/correction.yml`, so use `https://github.com/you/waypointr/issues/new?template=correction.yml&title={title}&record={record}`. Without it, the link opens a new OpenStreetMap note at the route or place, so fixes go back to the source data.
- `VITE_GEOCODER_URL`: address search endpoint, default public [Nominatim](https://nominatim.org). Set it to `off` to disable. Searches are only sent when the user picks "Search addresses" (never while typing), at most one request per second, limited to Cebu and Bohol, as Nominatim's usage policy requires. The query text goes to that server.

**Automation** (`.github/workflows/`)

- `deploy.yml`: on push to `main`, runs typecheck, tests and build, then publishes to GitHub Pages.
- `refresh-data.yml`: weekly (and on demand), runs `data:fetch`, tests the new dataset, and opens a PR summarising added, removed and changed routes and places (`scripts/diff-data.mjs`). It does nothing if only the timestamp changed.

## Project structure

```
data/
  raw/                 cached Overpass responses (not in git; `npm run data:fetch` recreates them)
  overrides.json       verified manual corrections (each must cite a source)
scripts/
  fetch-osm.mjs        Overpass → data/raw → public/data
  make-icons.mjs       SVG → PNG icons
  diff-data.mjs        Markdown summary of dataset changes (used by the refresh PR)
  contrast-audit.mjs   WCAG contrast check of mode colours
  lib/transform.js     OSM → WayPointr schema (pure, tested)
  lib/cebu-geofence.js which routes count as "Cebu" routes
public/
  data/                generated dataset: routes, stops, places, landmarks, meta
  sw.js                service worker (offline caching)
  manifest.webmanifest, logo.svg, wordmark.svg, icons/
src/
  data/schema.js       JSDoc typedefs: Route, Stop, Place, Landmark, Fare, Source…
  lib/routing/         trip planner: graph, Dijkstra, schedules, fares, config (+ tests)
  lib/live/adapter.js  live-feed interface + NullLiveAdapter + polling adapter
  lib/                 geo, search, geocode (Nominatim), router, route view helpers, corrections
  hooks/               data loading, favourites, theme, hash routing, live data
  components/          MapView, BottomSheet, RouteBrowser, RouteDetail, TripPlanner…
```

## Data

### Sources

All transit data comes from **[OpenStreetMap](https://www.openstreetmap.org/copyright)** via the Overpass API and is licensed **ODbL 1.0, © OpenStreetMap contributors**. Credit appears in the app footer and the map attribution. The basemap is [OpenFreeMap](https://openfreemap.org) (OpenMapTiles schema, also built from OSM).

The pipeline fetches, for a bounding box around Cebu and Bohol:

| Query | What |
|---|---|
| `routes` | `type=route` relations with `route=bus|minibus|share_taxi|jeepney|ferry|trolleybus`, their geometry and member nodes, and their `route_master` relations |
| `places` | `amenity=bus_station`, `amenity=ferry_terminal`, `public_transport=station`, named piers, ports and harbours |
| `landmarks` | named places, malls, campuses, hospitals and airports (used only for search and to name pick-up points) |
| `roads` | trunk to tertiary roads in Bohol, used only to draw hand-added routes along real roads |

Which records are kept is decided by `src/lib/regions.js`: hand-drawn polygons for Cebu (with Mactan, Bantayan and Camotes) and Bohol (with Panglao). A route is kept if it touches either. Each polygon is also an *island*, so the planner never joins a port to land stops across water.

The fetch rejects an Overpass mirror whose data is more than 3 days older than the newest seen, since a lagging mirror silently drops recently mapped routes.

### Schema

Every record carries `source` (with an OSM URL) and `lastVerified`. `lastVerified` is the OSM `check_date` / `survey:date` when present, otherwise the date of the relation's last OSM edit, and `source.note` says which one was used. Full JSDoc typedefs are in `src/data/schema.js`. Abridged:

```js
Route { id, groupId, code, name, from, to, mode, modeSource, operator, network,
        direction /* outbound | inbound | both */, reverseMapped, ptVersion,
        geometry /* MultiLineString */, stops: [{ stopId, role }], stopDistM, stopsSource,
        fare: { amount, currency, text, formula } | null, schedule | null,
        notes[], lengthKm, bbox, source, lastVerified }
Stop  { id, name, coord, derived, routeIds[], source, lastVerified }
Place { id, kind, name, coord, operator, featured, routeIds[], nearbyRouteIds[],
        notes[], schedule, source, lastVerified }
```

### How the transform handles messy OSM data

- **PTv1 and PTv2.** PTv2 relations use `stop`/`platform` roles in travel order. PTv1 relations are read from tagged `highway=bus_stop` nodes with empty, forward or backward roles. A PTv1 relation usually covers both directions, so it becomes `direction: "both"`, and the planner can ride it either way.
- **Missing stops.** When a route has no stops mapped, *pick-up points* are sampled along the line: every 400 m for jeeps, 500 m for city buses, 2 km for provincial buses. They are flagged `derived: true` and shown as "unofficial". When mapped stops are very sparse, sampled points are added between them. Ferries without linked terminals are matched to the nearest mapped terminal within 3 km.
- **Directions.** One-way relations are labelled *outbound* or *inbound* by whether the trip starts or ends nearer Cebu City Hall. If the opposite direction isn't mapped, the UI says so. The planner may still use the reverse, but marks it *assumed* and gives it a penalty.
- **Mode.** Mode comes from tags where possible. `bus=share_taxi` is the Philippine OSM convention for jeepneys, and operator, brand or name identify MyBus, CEBRT, Ceres and similar. Otherwise mode is inferred from the PUJ route-code pattern or the route length, marked `modeSource: "inferred"`, and shown as *Inferred*.
- **Nothing is invented.** Fares come only from `charge`-style tags, including distance formulas like `13 PHP/4 km + 1.80 PHP/km`, or from `data/overrides.json`. Schedules come only from `opening_hours`, `interval` and `duration`. Anything else displays as *Unverified*.

### Updating the data

```bash
npm run data:fetch                 # query Overpass, cache to data/raw/, build public/data/
node scripts/fetch-osm.mjs --resume  # only fetch queries not yet cached
npm run data:build                 # rebuild from data/raw/ without network (run data:fetch once first)
OVERPASS_URL=https://… npm run data:fetch   # use a specific Overpass endpoint first
```

The script falls back across public Overpass mirrors with exponential backoff. The public servers are often at capacity, and a full fetch can take several minutes. For frequent updates, run your own Overpass instance.

**Fare rules and verified corrections** go in `data/overrides.json`:

- `fareRules`: mode-wide distance formulas, currently the LTFRB fare matrix effective 2026-09-28:
  - traditional jeepney: ₱14 first 4 km + ₱2.00/km
  - modern jeepney: ₱17 first 4 km + ₱2.40/km
  - provincial ordinary bus: ₱12 first 5 km + ₱2.20/km

  Each rule must list `sources`. With `supersedesOsmTags`, a rule replaces an older OSM-tagged fare, and the old tag stays in the route's notes. `excludeInterIsland` skips bus routes that leave Cebu, since their fare includes a ferry. Routes with an inferred vehicle type get a note that the fare depends on that guess.
- `discounts`: the 20% student, senior and PWD discount (RA 11314 for students, including weekends and holidays). It is shown alongside fares.
- `routes`: per-route corrections, keyed by route id. They take precedence over `fareRules`, and every entry must include a `source`. CEBRT is set here: ₱18 for the first 5 km + ₱2.97/km, per Manila Bulletin's report of the March 2026 CBRT matrix, with a note that the DOTr free-ride period may still apply:

```json
{ "routes": { "osm-r21142705": {
    "fare": { "amount": 13, "text": "13 PHP" },
    "source": { "note": "Posted fare matrix at Carbon terminal", "url": "https://…" },
    "lastVerified": "2026-11-01" } } }
```

- `addedRoutes`: lines OpenStreetMap doesn't map yet (currently 8 in Bohol). Each lists its stops as ids of OSM places or landmarks already in the dataset, so coordinates always come from OSM, plus `sources`, a `verified` statement and `lastVerified`. With `path: "roads"` the line follows the shortest OSM road path between stops, and pick-up points are placed along it. Ferries use `path: "none"` and draw as an approximate straight connection. Times and fares reported only by unofficial listings go in `notes`, marked unverified. They are never copied from Google Maps.

When fares change, edit the rules and run `npm run data:build`.

The better long-term fix is to correct OpenStreetMap itself. Then everyone benefits, and the next `data:fetch` picks it up.

### Current dataset (OSM snapshot 2026-12-02)

| | |
|---|---|
| Routes | 154: 101 jeepney, 6 city bus, 18 provincial bus, 29 ferry (8 of them added by hand for Bohol) |
| Stops | 2,727 (2,059 of them derived pick-up points) |
| Terminals, piers, ports | 186 (incl. Cebu North and South Bus Terminals, Cebu Piers 1–8, Tagbilaran Integrated Bus Terminal, Tagbilaran and Tubigon ports) |

### Bohol

Bohol's buses aren't in OpenStreetMap, so the most-used lines were added by hand in `data/overrides.json` (`addedRoutes`): Southern Star from Tagbilaran (Dao) to Tubigon, Talibon, Ubay, Anda and Panglao airport, a Tagbilaran–Carmen bus, the Tagbilaran–Panglao jeepney and the OceanJet Cebu–Tagbilaran fast craft. OSM itself maps the Tubigon, Getafe and other ferries. Bus fares use the LTFRB Region VII matrix; reported fares, times and frequencies from listing sites are kept in each route's notes and marked unverified. Missing: other bus operators' lines (BITC via Calape, Rimon Transport, Ubay via Jagna), town jeepneys and multicabs, Lite Ferries' RoRo, and any official schedule.

### Known data gaps

- **No modern jeepneys are tagged.** No relation in OSM is tagged as PeoplesJeep, BEEP or another modern PUJ, so the *Modern jeepney* filter is currently empty. The classifier picks them up automatically once they're tagged (operator, brand or name).
- **Fares are estimates.**
  - Jeepneys and Cebu-only provincial buses use the LTFRB matrix effective 2026-09-28. Sources are consistent reports from PTV News (state media), UNTV, SunStar and Top Gear. The official LTFRB matrix PDF couldn't be retrieved automatically (the site blocks scripted fetches) and should be checked by hand.
  - Fares are rounded to the nearest ₱0.25, which is an assumption.
  - Provincial buses get the *ordinary* rate, which is the minimum. Air-con (₱2.45/km), deluxe (₱2.60/km) and luxury (₱3.35/km) cost more, and their base fares weren't published.
  - CEBRT uses the March 2026 matrix reported by Manila Bulletin; rides may currently be free under DOTr Libreng Sakay.
  - MyBus and ferries remain unverified. Only blog figures exist (e.g. MyBus ₱25–₱50), with no operator or official fare table, so none were added. The inter-island Ceres Tours routes are also unverified.
- **Few schedules.** Only 14 relations (mostly ferries, plus CEBRT and 11A) carry `opening_hours`, `interval` or `duration`. Bus and ferry timetables are not in OSM.
- **Derived stops.** 33 routes have no stops mapped at all, and 4 more are partly derived. Their pick-up points are approximations.
- **Return directions.** 16 one-way relations have no mapped return trip.
- **Operators.** 41 relations have no operator tagged.
- **Inferred mode.** 23 relations have their vehicle type inferred from the route code.
- **Coverage.** Many provincial bus lines (for example to Moalboal, Oslob and Bantayan via Hagnaya) and many ferry lines (Camotes direct, Bantayan) are missing or only partly mapped.
- **Estimates.** Trip times come from distance, typical speeds and assumed weekday rush-hour multipliers (`TRAFFIC` in `src/lib/routing/config.js`), not measured traffic. Waits use OSM schedules where mapped; elsewhere they are typical waits.

## Trip planner

`src/lib/routing/` is framework-free and covered by unit tests, including smoke tests against the real dataset: Talamban → Colon finds 13C or 13B, Tamiya → IT Park needs a transfer, and Pier 1 → Camotes uses a ferry.

- **Graph.** There is one *foot node* per stop and one *ride node* per pattern × stop, where a pattern is one direction of a route. Edges are walk (between stops ≤ 400 m apart), board, ride, and alight. Waits and penalties are applied per query, not stored on the edges.
- **Search.** Dijkstra runs from the origin's nearby stops (walk radius 800 m, widening to 6 km when nothing is close) to the destination's nearby stops. It tracks real elapsed time alongside the ranking cost, so:
  - boarding waits follow OSM `opening_hours`/`interval` where mapped (`schedule.js`: fixed sailings, periodic departures, service hours);
  - road legs are slowed by `TRAFFIC` at the time they're ridden. Ferries and routes with a tagged `duration` are unaffected.
- **Alternatives.** Three profiles run: fastest, fewest transfers (transfer penalty 25 min) and least walking (walking weighted 4×). Penalised re-runs add variety. The best option on each criterion is labelled, but only when it actually differs. A walk-only option is added when the trip is under 2 km.
- **Tuning.** All assumptions are in `config.js`.

## Next steps

1. **Check fares against the official LTFRB matrix PDF** and replace the news sources in `data/overrides.json`. Confirm the ₱0.25 rounding and the CEBRT free-ride status.
2. **MyBus and ferry fares** from operators or the Cebu Port Authority, as cited `routes` overrides.
3. **Mapping drive in OSM.** Use each route's "Data notes" to find relations needing stops, return directions or operators, and fix the line gaps on routes 23, 25, 21D and 22I. Tag modern jeepneys (operator, brand or name) so the filter fills.
4. **Live tracking.** Implement a `LiveFeedAdapter` (`src/lib/live/adapter.js`) for a real feed and register it in `src/main.jsx` with `setLiveAdapter(...)`. `createPollingAdapter` is a ready template.
5. **Corrections review flow.** Turn issues filed through the template into `overrides.json` entries or OSM edits, recording the reporter and date in `source`.
6. **Fare class for provincial buses** (ordinary or air-con), once air-con base fares are published.
7. **Real-device testing** (iOS Safari, Android Chrome: sheet gestures, safe areas, PWA install) and a **screen-reader pass** (VoiceOver, TalkBack).
8. **Translations** (Cebuano/Bisaya, Tagalog), written or reviewed by native speakers.
9. **Measured traffic speeds** to replace the assumed rush-hour multipliers, and a GTFS export of the dataset.

## License

The code is yours to license. Data © OpenStreetMap contributors (ODbL 1.0): if you redistribute the generated dataset, keep the attribution and share-alike terms.
