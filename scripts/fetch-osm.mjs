#!/usr/bin/env node
/**
 * WayPointr data pipeline.
 *
 *   npm run data:fetch      # query Overpass, cache raw responses, build JSON
 *   npm run data:build      # rebuild JSON from the cached raw responses only
 *   node scripts/fetch-osm.mjs --resume   # fetch only queries not cached yet
 *
 * Raw Overpass responses are cached in data/raw/ so the transform can be
 * re-run (and tested) without hitting the public API again.
 * Output: public/data/{routes,stops,places,landmarks,meta}.json
 *
 * Data © OpenStreetMap contributors, ODbL 1.0.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDataset } from './lib/transform.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = path.join(ROOT, 'data', 'raw');
const OUT_DIR = path.join(ROOT, 'public', 'data');
const OFFLINE = process.argv.includes('--offline');
/** --resume: reuse raw files that are already cached, fetch only the missing ones. */
const RESUME = process.argv.includes('--resume');

/** Public Overpass endpoints, tried in order. Override with OVERPASS_URL. */
const ENDPOINTS = [
  process.env.OVERPASS_URL,
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
].filter(Boolean);

/** Reject Overpass answers whose OSM data is older than this many days. */
const MAX_LAG_DAYS = 3;

const USER_AGENT = 'WayPointr-data-pipeline/0.1 (+https://www.openstreetmap.org/copyright)';

/**
 * Bounding box around the covered regions (south,west,north,east): Cebu
 * province incl. Mactan, Bantayan and Camotes, and Bohol incl. Panglao. Area
 * filters (`area["ISO3166-2"="PH-CEB"]`) were unreliable on public mirrors, so
 * we query a bbox and post-filter with the areas in src/lib/regions.js.
 */
const BBOX = '9.35,123.2,11.4,124.65';

/**
 * Bohol's main roads, used to draw the routes added by hand in
 * data/overrides.json (`addedRoutes`): OSM maps almost no Bohol transit
 * relations, so their lines follow the shortest road path between stops.
 */
const BOHOL_BBOX = '9.5,123.7,10.25,124.65';

/**
 * Overpass queries. Route relations are selected if any member lies in Cebu,
 * which also catches inter-island ferries and buses that start in Cebu.
 * Both PTv1 (`public_transport:version=1` or untagged) and PTv2 are fetched;
 * the transform tells them apart.
 */
const QUERIES = {
  routes: `[out:json][timeout:240];
relation["type"="route"]["route"~"^(bus|minibus|share_taxi|trolleybus|ferry|jeepney)$"](${BBOX})->.routes;
.routes out meta geom;
rel(br.routes)["type"="route_master"];
out body;
node(r.routes);
out body;`,

  places: `[out:json][timeout:180];
(
  nwr["amenity"="bus_station"](${BBOX});
  nwr["amenity"="ferry_terminal"](${BBOX});
  nwr["public_transport"="station"](${BBOX});
  nwr["man_made"="pier"]["name"](${BBOX});
  nwr["landuse"="port"]["name"](${BBOX});
  nwr["harbour"="yes"]["name"](${BBOX});
  nwr["building"="transportation"]["name"](${BBOX});
  nwr["public_transport"="platform"]["ferry"="yes"]["name"](${BBOX});
);
out tags center meta;`,

  landmarks: `[out:json][timeout:180];
(
  node["place"~"^(city|town|suburb|quarter|neighbourhood|village)$"]["name"](${BBOX});
  nwr["shop"="mall"]["name"](${BBOX});
  nwr["amenity"~"^(university|college|hospital|townhall)$"]["name"](${BBOX});
  nwr["aeroway"="aerodrome"]["name"](${BBOX});
);
out tags center;`,

  roads: `[out:json][timeout:180];
way["highway"~"^(trunk|primary|secondary|tertiary)$"](${BOHOL_BBOX});
out geom;`,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * POST a query, trying each endpoint with exponential backoff.
 * @param {string} name
 * @param {string} query
 * @returns {Promise<{json:any, endpoint:string}>}
 */
async function overpass(name, query) {
  let lastErr;
  for (const endpoint of ENDPOINTS) {
    let wait = 4000;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        process.stdout.write(`  ${name}: ${new URL(endpoint).host} (try ${attempt})… `);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(180_000),
        });
        const text = await res.text();
        if (!res.ok || !text.trimStart().startsWith('{')) throw new Error(`HTTP ${res.status}: ${text.slice(0, 80).replace(/\s+/g, ' ')}`);
        const json = JSON.parse(text);
        if (json.remark && /error|timed out/i.test(json.remark)) throw new Error(json.remark);
        // some mirrors lag OSM by months; a stale answer would silently drop recent edits
        const base = Date.parse(json.osm3s?.timestamp_osm_base || '');
        if (!Number.isNaN(base) && Date.now() - base > MAX_LAG_DAYS * 864e5)
          throw new Error(`stale mirror: data as of ${json.osm3s.timestamp_osm_base}`);
        console.log(`ok (${json.elements.length} elements)`);
        return { json, endpoint };
      } catch (err) {
        lastErr = err;
        console.log(`failed — ${err.message}`);
        if (attempt < 3) await sleep(wait);
        wait *= 2;
      }
    }
  }
  throw new Error(`All Overpass endpoints failed for "${name}": ${lastErr?.message}`);
}

async function main() {
  await mkdir(RAW_DIR, { recursive: true });
  await mkdir(OUT_DIR, { recursive: true });

  /** @type {Record<string, any>} */
  const raw = {};
  let endpoint = 'cache';
  for (const [name, query] of Object.entries(QUERIES)) {
    const file = path.join(RAW_DIR, `${name}.json`);
    if (RESUME && existsSync(file)) {
      raw[name] = JSON.parse(await readFile(file, 'utf8'));
      console.log(`  ${name}: using cached ${path.relative(ROOT, file)}`);
      continue;
    }
    if (OFFLINE) {
      if (!existsSync(file)) throw new Error(`--offline: missing ${file}; run "npm run data:fetch" first`);
      raw[name] = JSON.parse(await readFile(file, 'utf8'));
      continue;
    }
    const res = await overpass(name, query);
    raw[name] = res.json;
    endpoint = res.endpoint;
    await writeFile(file, JSON.stringify(res.json));
    await sleep(2000); // be polite to the public API
  }

  const overrides = await readJsonIfExists(path.join(ROOT, 'data', 'overrides.json'));
  const dataset = buildDataset(/** @type {any} */ (raw), { overrides, endpoint });

  for (const [name, value] of Object.entries(dataset)) {
    await writeFile(path.join(OUT_DIR, `${name}.json`), JSON.stringify(value));
  }
  const m = dataset.meta;
  console.log(
    `\nWrote public/data — ${m.counts.routes} routes, ${m.counts.stops} stops, ` +
      `${m.counts.places} places, ${m.counts.landmarks} landmarks (OSM base ${m.osmBaseTimestamp}).`
  );
}

async function readJsonIfExists(file) {
  if (!existsSync(file)) return null;
  return JSON.parse(await readFile(file, 'utf8'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
