import { useEffect, useMemo, useRef, useState } from 'react';
import { norm } from '../lib/search.js';
import { areaLabel, regionOf, REGION_NAMES } from '../lib/regions.js';
import { createLocationContext } from '../lib/locationContext.js';

/**
 * @typedef {import('../data/schema.js').Route} Route
 * @typedef {import('../data/schema.js').Stop} Stop
 * @typedef {import('../data/schema.js').Place} Place
 * @typedef {import('../data/schema.js').Landmark} Landmark
 * @typedef {import('../data/schema.js').DatasetMeta} DatasetMeta
 * @typedef {import('../lib/search.js').RouteGroup} RouteGroup
 * @typedef {import('../lib/search.js').LocationHit} LocationHit
 *
 * @typedef {Object} TransitData
 * @property {Route[]} routes
 * @property {Map<string, Route>} routeById
 * @property {Map<string, Stop>} stopById
 * @property {Place[]} places
 * @property {Map<string, Place>} placeById
 * @property {RouteGroup[]} groups
 * @property {Map<string, RouteGroup>} groupById
 * @property {LocationHit[]} locationIndex
 * @property {'loading'|'ready'|'unavailable'} landmarksStatus
 * @property {DatasetMeta} meta
 * @property {() => Promise<import('../lib/routing/graph.js').Graph>} getGraph Built lazily on first use.
 */

const BASE = `${import.meta.env.BASE_URL}data/`;
const CORE_FILES = ['routes', 'stops', 'places', 'meta'];

const DIR_ORDER = { outbound: 0, both: 1, inbound: 2 };

/**
 * Loads the static dataset once.
 * @returns {{data: TransitData|null, error: Error|null}}
 */
/** Search detail with the province for places outside Cebu ("Bus terminal, Bohol"). */
const inArea = (/** @type {string} */ detail, /** @type {[number, number]} */ c) => {
  const r = regionOf(c);
  return r && r !== 'cebu' ? `${detail}, ${REGION_NAMES[r]}` : detail;
};

export function useTransitData() {
  const [raw, setRaw] = useState(/** @type {any} */ (null));
  const [error, setError] = useState(/** @type {Error|null} */ (null));
  const graphRef = useRef(null);
  const graphPromiseRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let landmarkRecords = [];
    let landmarksStatus = 'loading';
    const fetchJSON = (f) => fetch(`${BASE}${f}.json`).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${f}.json (HTTP ${r.status})`);
      return r.json();
    });
    // The large optional landmark catalog does not gate route browsing. Fetch
    // it alongside core data, then parse/enrich only after the initial shell can
    // paint and accept route-search input.
    const landmarksPromise = fetch(`${BASE}landmarks.json`).then(async (response) => {
      if (!response.ok) throw new Error(`Could not load landmarks.json (HTTP ${response.status})`);
      const text = await response.text();
      await new Promise((resolve) => {
        if (typeof requestIdleCallback === 'function') requestIdleCallback(resolve, { timeout: 1200 });
        else setTimeout(resolve, 0);
      });
      return JSON.parse(text);
    });
    Promise.all(CORE_FILES.map(fetchJSON))
      .then(([routes, stops, places, meta]) => !cancelled && setRaw({ routes, stops, places, landmarks: landmarkRecords, landmarksStatus, meta }))
      .catch((e) => !cancelled && setError(e));
    landmarksPromise.then((landmarks) => {
      landmarkRecords = landmarks;
      landmarksStatus = 'ready';
      if (!cancelled) setRaw((current) => current ? { ...current, landmarks, landmarksStatus } : current);
    }).catch(() => {
      landmarksStatus = 'unavailable';
      if (!cancelled) setRaw((current) => current ? { ...current, landmarksStatus } : current);
    });
    return () => { cancelled = true; };
  }, []);

  const core = useMemo(() => {
    if (!raw) return null;
    /** @type {Route[]} */
    const routes = raw.routes;
    const routeById = new Map(routes.map((r) => [r.id, r]));
    const stopById = new Map(raw.stops.map((s) => [s.id, s]));
    const placeById = new Map(raw.places.map((p) => [p.id, p]));
    /** @type {Map<string, RouteGroup>} */
    const groupById = new Map();
    for (const r of routes) {
      let g = groupById.get(r.groupId);
      if (!g) groupById.set(r.groupId, (g = { id: r.groupId, routes: [], primary: r, searchText: '', area: null }));
      g.routes.push(r);
    }
    for (const g of groupById.values()) {
      g.routes.sort((a, b) => DIR_ORDER[a.direction] - DIR_ORDER[b.direction]);
      g.primary = g.routes[0];
      const stopNames = new Set();
      for (const r of g.routes) for (const s of r.stops) {
        const st = stopById.get(s.stopId);
        if (st?.name && !st.derived) stopNames.add(st.name);
      }
      const ends = g.primary.stops.length ? [g.primary.stops[0], g.primary.stops.at(-1)].map((s) => stopById.get(s.stopId)?.coord).filter(Boolean) : [];
      g.area = areaLabel(/** @type {[number, number][]} */ (ends));
      g.searchText = norm([g.primary.code, ...g.routes.flatMap((r) => [r.name, r.from, r.to]), g.primary.operator, g.area, ...stopNames].filter(Boolean).join(' '));
    }
    const groups = [...groupById.values()].sort((a, b) => sortKey(a.primary).localeCompare(sortKey(b.primary), 'en', { numeric: true }));

    return {
      routes, routeById, stopById, places: raw.places, placeById, groups, groupById, meta: raw.meta,
      getGraph: () => {
        if (graphRef.current) return Promise.resolve(graphRef.current);
        if (!graphPromiseRef.current) {
          graphPromiseRef.current = import('../lib/routing/graph.js')
            .then(({ buildGraph }) => (graphRef.current ||= buildGraph(routes, raw.stops)))
            .catch((failure) => {
              graphPromiseRef.current = null;
              throw failure;
            });
        }
        return graphPromiseRef.current;
      },
    };
  }, [raw?.routes, raw?.stops, raw?.places, raw?.meta]);

  const data = useMemo(() => {
    if (!core || !raw) return null;
    const nearbyContext = createLocationContext(raw.landmarks || []);
    const searchDetail = (detail, coord, name) => [inArea(detail, coord), ...nearbyContext(coord, name)].join(' · ');
    /** @type {LocationHit[]} */
    const locationIndex = [
      ...core.places.map((p) => ({ id: p.id, name: p.name, kind: p.kind, coord: p.coord, detail: searchDetail(kindLabel(p.kind), p.coord, p.name) })),
      ...(raw.landmarks || []).map((l) => ({ id: l.id, name: l.name, kind: 'landmark', coord: l.coord, detail: searchDetail(l.category.replace(/_/g, ' '), l.coord, l.name) })),
      ...raw.stops.filter((s) => s.name && !s.derived).map((s) => ({ id: s.id, name: s.name, kind: 'stop', coord: s.coord, detail: searchDetail('Stop', s.coord, s.name) })),
    ];
    return { ...core, locationIndex, landmarksStatus: raw.landmarksStatus || 'ready' };
  }, [core, raw?.landmarks, raw?.landmarksStatus]);

  return { data, error };
}

const MODE_ORDER = { jeep_traditional: 0, jeep_modern: 1, city_bus: 2, provincial_bus: 3, ferry: 4 };
/** @param {Route} r */
const sortKey = (r) => `${MODE_ORDER[r.mode]}|${r.code ? `a${r.code}` : `b${r.name}`}`;

/** @param {string} kind */
export function kindLabel(kind) {
  return { bus_terminal: 'Bus terminal', ferry_terminal: 'Ferry terminal', port: 'Port / pier', station: 'Station' }[kind] || kind;
}
