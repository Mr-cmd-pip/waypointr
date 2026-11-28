# WayPointr

**Every route to and from Cebu.**

WayPointr is a map-first explorer for public transport in and around Cebu. It covers jeepneys, modern jeepneys, city buses (MyBus, CEBRT), provincial buses (Ceres/Vallacar, Chan Transit), bus terminals, piers, and inter-island ferries. It runs entirely in the browser on static JSON built from OpenStreetMap, so it needs no backend or API keys and works offline once loaded.

- **Map**: routes are coloured by mode and also labelled with an icon, a code and text. Ferries draw as dashed lines. Terminals and ports are keyboard-focusable markers.
- **Route browser**: search by code (`13C`), place or destination, and filter by mode. Each route shows an outbound/inbound toggle, its stops, fare, operator, schedule, data notes and source, plus a *Report a correction* link.
- **Trip planner**: set From/To by search, tap-on-map, or your location. Options can include transfers. Each one shows what to ride, where to board and get off, walking distance, and estimated time and fare.
- **Terminal and port pages**: routes that start or end there, routes stopping nearby, and sailings with schedules where OSM has them.
- **Saved**: favourite routes and places, kept in `localStorage`.
- **Live tracking**: not yet available. A plug-in adapter is ready (see *Next steps*). Until a feed is connected, the app shows "Live data not available for this route". It never fakes positions.
- **Installable PWA** named "WayPointr", with light and dark themes. Desktop uses a sidebar; mobile uses a full-screen map with a draggable bottom sheet.

## Setup

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest unit tests (routing, transform, geo, search, router, live adapter)
npm run build      # static site in dist/
npm run preview    # serve dist/ locally (service worker active)
```

You need Node 20 or later. `npm run icons` regenerates the favicon and PWA icons from `public/logo.svg` (uses `sharp`).

### Deploying

`dist/` is a static site with relative paths (`base: './'`) and hash routing, so it works at any path:

- **Vercel / Netlify**: build command `npm run build`, output directory `dist`.
- **GitHub Pages**: the workflow in `.github/workflows/deploy.yml` builds and publishes on every push to `main`. Enable Pages → "GitHub Actions" in the repo settings.

To point *Report a correction* at your own issue tracker, set `VITE_CORRECTIONS_URL` at build time, for example `https://github.com/you/waypointr/issues/new?title={title}&body={body}`. Without it, the link opens a new OpenStreetMap note at the route or place, so fixes go back to the source data.

## Project structure

```
data/
  raw/                 cached Overpass responses (input for offline rebuilds)
  overrides.json       verified manual corrections (each must cite a source)
scripts/
  fetch-osm.mjs        Overpass → data/raw → public/data
  make-icons.mjs       SVG → PNG icons
  lib/transform.js     OSM → WayPointr schema (pure, tested)
  lib/cebu-geofence.js which routes count as "Cebu" routes
public/
  data/                generated dataset: routes, stops, places, landmarks, meta
  sw.js                service worker (offline caching)
  manifest.webmanifest, logo.svg, wordmark.svg, icons/
src/
  data/schema.js       JSDoc typedefs: Route, Stop, Place, Landmark, Fare, Source…
  lib/routing/         trip planner: graph, Dijkstra, fares, config (+ tests)
  lib/live/adapter.js  live-feed interface + NullLiveAdapter + polling adapter
  lib/                 geo, search, router, route view helpers, corrections
  hooks/               data loading, favourites, theme, hash routing, live data
  components/          MapView, BottomSheet, RouteBrowser, RouteDetail, TripPlanner…
```

## Data

### Sources

All transit data comes from **[OpenStreetMap](https://www.openstreetmap.org/copyright)** via the Overpass API and is licensed **ODbL 1.0, © OpenStreetMap contributors**. Credit appears in the app footer and the map attribution. The basemap is [OpenFreeMap](https://openfreemap.org) (OpenMapTiles schema, also built from OSM).

The pipeline fetches, for a bounding box around Cebu province:

| Query | What |
|---|---|
| `routes` | `type=route` relations with `route=bus|minibus|share_taxi|jeepney|ferry|trolleybus`, their geometry and member nodes, and their `route_master` relations |
| `places` | `amenity=bus_station`, `amenity=ferry_terminal`, `public_transport=station`, named piers, ports and harbours |
| `landmarks` | named places, malls, campuses, hospitals and airports (used only for search and to name pick-up points) |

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
npm run data:build                 # rebuild from data/raw/ without network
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
- `routes`: per-route corrections, keyed by route id. They take precedence over `fareRules`, and every entry must include a `source`:

```json
{ "routes": { "osm-r21142705": {
    "fare": { "amount": 13, "text": "13 PHP" },
    "source": { "note": "Posted fare matrix at Carbon terminal", "url": "https://…" },
    "lastVerified": "2026-11-01" } } }
```

When fares change, edit the rules and run `npm run data:build`.

The better long-term fix is to correct OpenStreetMap itself. Then everyone benefits, and the next `data:fetch` picks it up.

### Current dataset (OSM snapshot 2026-11-28)

| | |
|---|---|
| Route relations | 139 (88 lines): 100 jeepney, 6 city bus, 10 provincial bus, 23 ferry |
| Stops | 2,227 (1,594 of them derived pick-up points) |
| Terminals, piers, ports | 123 (incl. Cebu North Bus Terminal, Cebu South Bus Terminal, Cebu Piers 1–8) |

### Known data gaps

- **No modern jeepneys are tagged.** No relation in OSM is tagged as PeoplesJeep, BEEP or another modern PUJ, so the *Modern jeepney* filter is currently empty. The classifier picks them up automatically once they're tagged (operator, brand or name).
- **Fares are estimates.**
  - Jeepneys and Cebu-only provincial buses use the LTFRB matrix effective 2026-09-28. The source is news reports of the LTFRB/DOTr announcement; it has not yet been checked against the official matrix PDF.
  - Provincial buses get the *ordinary* rate, which is the minimum. Air-con (₱2.45/km), deluxe (₱2.60/km) and luxury (₱3.35/km) cost more, and their base fares weren't published.
  - City buses, ferries and the inter-island Ceres Tours routes remain unverified.
- **Few schedules.** Only 14 relations (mostly ferries, plus CEBRT and 11A) carry `opening_hours`, `interval` or `duration`. Bus and ferry timetables are not in OSM.
- **Derived stops.** 33 routes have no stops mapped at all, and 4 more are partly derived. Their pick-up points are approximations.
- **Return directions.** 16 one-way relations have no mapped return trip.
- **Operators.** 41 relations have no operator tagged.
- **Inferred mode.** 23 relations have their vehicle type inferred from the route code.
- **Coverage.** Many provincial bus lines (for example to Moalboal, Oslob and Bantayan via Hagnaya) and many ferry lines (Camotes direct, Bohol fast craft, Bantayan) are missing or only partly mapped.
- **Estimates.** Trip times come from distance and typical speeds (`src/lib/routing/config.js`), plus an assumed wait. They are not timetable-based.

## Trip planner

`src/lib/routing/` is framework-free and covered by unit tests, including smoke tests against the real dataset: Talamban → Colon finds 13C or 13B, Tamiya → IT Park needs a transfer, and Pier 1 → Camotes uses a ferry.

- **Graph.** There is one *foot node* per stop and one *ride node* per pattern × stop, where a pattern is one direction of a route. Edges are walk (between stops ≤ 400 m apart), board (cost: expected wait + transfer penalty), ride, and alight.
- **Search.** Dijkstra runs from the origin's nearby stops (walk radius 800 m, widening to 6 km when nothing is close) to the destination's nearby stops. Walking is weighted 1.5× when ranking.
- **Alternatives.** Each found route is penalised and the search reruns, producing up to three distinct options. A walk-only option is added when the trip is under 2 km.
- **Tuning.** All assumptions are in `config.js`.

## Next steps

1. **Live tracking.** Implement a `LiveFeedAdapter` (`src/lib/live/adapter.js`) for a real feed, such as operator GPS, a GTFS-Realtime endpoint, or crowd-sourced pings, and register it in `src/main.jsx` with `setLiveAdapter(...)`. `createPollingAdapter` is a ready template for JSON endpoints. Vehicles then appear on the map and in the route status automatically.
2. **Ferry schedules.** Collect sailings from shipping lines and the Cebu Port Authority into `data/overrides.json`, or better, tag them in OSM (`opening_hours`, `duration`). A dedicated sailings view per port could follow.
3. **Crowd-sourced corrections.** Point `VITE_CORRECTIONS_URL` at an issue tracker with a structured template. Then add a lightweight review flow that turns verified reports into `overrides.json` entries or OSM edits, with the reporter and date recorded in `source`.
4. **Fares.** Encode the current LTFRB fare matrices as cited overrides, which the planner's formula fares already support.
5. **Mapping drive.** Use the "Data notes" on each route to find relations needing stops, return directions or operators, and fix them in OSM.
6. **Timetable-aware routing** once schedules exist, and GTFS export of the dataset.

## License

The code is yours to license. Data © OpenStreetMap contributors (ODbL 1.0): if you redistribute the generated dataset, keep the attribution and share-alike terms.
