import { useEffect, useMemo, useRef, useState } from 'react';
import { norm } from '../lib/search.js';
import { buildGraph } from '../lib/routing/index.js';
import { areaLabel, regionOf, REGION_NAMES } from '../lib/regions.js';
import { haversine } from '../lib/geo.js';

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
 * @property {DatasetMeta} meta
 * @property {() => import('../lib/routing/graph.js').Graph} getGraph  Built lazily on first use.
 */

const BASE = `${import.meta.env.BASE_URL}data/`;
const FILES = ['routes', 'stops', 'places', 'landmarks', 'meta'];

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

  useEffect(() => {
    let cancelled = false;
    Promise.all(FILES.map((f) => fetch(`${BASE}${f}.json`).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${f}.json (HTTP ${r.status})`);
      return r.json();
    })))
      .then(([routes, stops, places, landmarks, meta]) => !cancelled && setRaw({ routes, stops, places, landmarks, meta }))
      .catch((e) => !cancelled && setError(e));
    return () => { cancelled = true; };
  }, []);

  const data = useMemo(() => {
    if (!raw) return null;
    /** @type {Route[]} */
    const routes = raw.routes;
    const routeById = new Map(routes.map((r) => [r.id, r]));
    const stopById = new Map(raw.stops.map((s) => [s.id, s]));
    const placeById = new Map(raw.places.map((p) => [p.id, p]));
    const civicHalls = raw.landmarks.filter((l) => l.category === 'townhall');
    const nearbyContext = (coord, locationName) => {
      const nearest = (predicate, maxMeters) => civicHalls
        .filter((l) => predicate(l) && l.name !== locationName)
        .map((l) => ({ name: l.name, distance: haversine(coord, l.coord) }))
        .filter((l) => l.distance <= maxMeters)
        .sort((a, b) => a.distance - b.distance)[0]?.name;
      const civic = nearest((l) => !/barangay hall/i.test(l.name) && /(city hall|municipal hall|town hall|panlungsod)/i.test(l.name), 3000);
      const barangay = nearest((l) => /barangay hall/i.test(l.name), 800);
      return [civic, barangay].filter(Boolean).map((name) => `near ${name}`);
    };
    const searchDetail = (detail, coord, name) => [inArea(detail, coord), ...nearbyContext(coord, name)].join(' · ');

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

    /** @type {LocationHit[]} */
    const locationIndex = [
      ...raw.places.map((p) => ({ id: p.id, name: p.name, kind: p.kind, coord: p.coord, detail: searchDetail(kindLabel(p.kind), p.coord, p.name) })),
      ...raw.landmarks.map((l) => ({ id: l.id, name: l.name, kind: 'landmark', coord: l.coord, detail: searchDetail(l.category.replace(/_/g, ' '), l.coord, l.name) })),
      ...raw.stops.filter((s) => s.name && !s.derived).map((s) => ({ id: s.id, name: s.name, kind: 'stop', coord: s.coord, detail: searchDetail('Stop', s.coord, s.name) })),
    ];

    return {
      routes, routeById, stopById, places: raw.places, placeById, groups, groupById, locationIndex, meta: raw.meta,
      getGraph: () => (graphRef.current ||= buildGraph(routes, raw.stops)),
    };
  }, [raw]);

  return { data, error };
}

const MODE_ORDER = { jeep_traditional: 0, jeep_modern: 1, city_bus: 2, provincial_bus: 3, ferry: 4 };
/** @param {Route} r */
const sortKey = (r) => `${MODE_ORDER[r.mode]}|${r.code ? `a${r.code}` : `b${r.name}`}`;

/** @param {string} kind */
export function kindLabel(kind) {
  return { bus_terminal: 'Bus terminal', ferry_terminal: 'Ferry terminal', port: 'Port / pier', station: 'Station' }[kind] || kind;
}
