/**
 * Live vehicle tracking — plug-in point.
 *
 * WayPointr ships with NO live data and never fakes vehicle positions. To add
 * a feed (e.g. GTFS-Realtime, an operator API, crowd-sourced pings), implement
 * `LiveFeedAdapter` and register it once at start-up:
 *
 *   import { setLiveAdapter, createPollingAdapter } from './lib/live/adapter.js';
 *   setLiveAdapter(createPollingAdapter({ url: 'https://…/vehicles.json', parse, routes: ['osm-r123'] }));
 *
 * Until then every route shows "Live data not available for this route".
 */

/**
 * @typedef {Object} VehiclePosition
 * @property {string} vehicleId
 * @property {string} routeId
 * @property {[number, number]} coord    [lng, lat]
 * @property {number|null} bearing      degrees
 * @property {string} updatedAt          ISO timestamp from the feed
 */

/**
 * @typedef {Object} LiveFeedAdapter
 * @property {string} name
 * @property {(routeId: string) => boolean} supports   Whether this route has live data.
 * @property {(routeId: string, onUpdate: (v: VehiclePosition[]) => void, onError: (e: Error) => void) => () => void} subscribe
 *   Start receiving positions; returns an unsubscribe function.
 */

/** @type {LiveFeedAdapter} */
export const NullLiveAdapter = {
  name: 'none',
  supports: () => false,
  subscribe: () => () => {},
};

let active = NullLiveAdapter;
const listeners = new Set();

/** @param {LiveFeedAdapter} adapter */
export function setLiveAdapter(adapter) {
  active = adapter || NullLiveAdapter;
  listeners.forEach((fn) => fn(active));
}
export const getLiveAdapter = () => active;
/** @param {(a: LiveFeedAdapter) => void} fn */
export function onAdapterChange(fn) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/**
 * Generic polling adapter for a JSON endpoint. Not enabled by default.
 * @param {{url: string, parse: (json: any) => VehiclePosition[], routes: string[], intervalMs?: number, fetchImpl?: typeof fetch}} opts
 * @returns {LiveFeedAdapter}
 */
export function createPollingAdapter({ url, parse, routes, intervalMs = 15000, fetchImpl = fetch }) {
  const supported = new Set(routes);
  return {
    name: `polling:${url}`,
    supports: (id) => supported.has(id),
    subscribe(routeId, onUpdate, onError) {
      let stopped = false;
      const tick = async () => {
        try {
          const res = await fetchImpl(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const all = parse(await res.json());
          if (!stopped) onUpdate(all.filter((v) => v.routeId === routeId));
        } catch (e) {
          if (!stopped) onError(/** @type {Error} */ (e));
        }
      };
      tick();
      const t = setInterval(tick, intervalMs);
      return () => {
        stopped = true;
        clearInterval(t);
      };
    },
  };
}
