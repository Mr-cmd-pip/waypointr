/**
 * Optional address search via OpenStreetMap Nominatim.
 *
 * Only called when the user explicitly asks ("Search addresses"), never as
 * they type: Nominatim's usage policy forbids autocomplete and allows at most
 * one request per second. Results are limited to Cebu and cached in memory.
 * Set VITE_GEOCODER_URL to another Nominatim-compatible endpoint, or to "off"
 * to disable the feature.
 *
 * @typedef {{id:string, name:string, kind:'address', coord:[number, number], detail:string}} GeocodeHit
 */

const ENV = import.meta.env?.VITE_GEOCODER_URL;
export const GEOCODER_URL = ENV === 'off' ? '' : ENV || 'https://nominatim.openstreetmap.org/search';
export const geocoderEnabled = () => !!GEOCODER_URL;

/** Cebu and Bohol viewbox: left, top, right, bottom. */
const VIEWBOX = '123.2,11.4,124.65,9.35';
const MIN_INTERVAL = 1100; // ms between requests
let last = 0;
const cache = new Map();

/**
 * @param {string} query
 * @param {{fetchImpl?: typeof fetch, now?: () => number, sleep?: (ms:number) => Promise<void>}} [deps]
 * @returns {Promise<GeocodeHit[]>}
 */
export async function geocode(query, deps = {}) {
  const q = query.trim();
  if (!GEOCODER_URL || q.length < 3) return [];
  const key = q.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const { fetchImpl = fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = deps;
  const wait = last + MIN_INTERVAL - now();
  if (wait > 0) await sleep(wait);
  last = now();
  const url = `${GEOCODER_URL}?${new URLSearchParams({ q, format: 'jsonv2', limit: '6', countrycodes: 'ph', viewbox: VIEWBOX, bounded: '1', 'accept-language': 'en' })}`;
  const res = await fetchImpl(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Address search failed (HTTP ${res.status})`);
  /** @type {any[]} */
  const json = await res.json();
  const hits = json.map((r) => ({
    id: `nom-${r.osm_type}-${r.osm_id}`,
    name: shorten(r.display_name),
    kind: /** @type {const} */ ('address'),
    coord: /** @type {[number, number]} */ ([Number(r.lon), Number(r.lat)]),
    detail: 'Address',
  }));
  cache.set(key, hits);
  return hits;
}

/** "Osmeña Boulevard, Capitol Site, Cebu City, Central Visayas, 6000, Philippines" → first 3 parts */
function shorten(display) {
  return display.split(',').map((s) => s.trim()).filter((s) => !/^(Philippines|Central Visayas|\d{4})$/.test(s)).slice(0, 3).join(', ');
}

/** For tests. */
export function _resetGeocoder() {
  last = 0;
  cache.clear();
}
