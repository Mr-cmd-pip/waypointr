/**
 * Routes added by hand in data/overrides.json (`addedRoutes`), for areas where
 * OSM maps stops and roads but not the transit lines (Bohol). They produce the
 * same Route and Stop shapes as OSM relations; nothing about them is invented:
 *  - stops are OSM places or landmarks, referenced by id (coordinates come from
 *    OSM, never typed in);
 *  - the line is the shortest path over OSM roads between consecutive stops
 *    (marked derived, with a note); ferries without a mapped line get none and
 *    the app draws them as approximate;
 *  - every entry cites its sources, and fares and times found only in
 *    unofficial listings stay in notes, marked unverified.
 * Pure functions only.
 *
 * @typedef {import('../../src/data/schema.js').Route} Route
 * @typedef {import('../../src/data/schema.js').Stop} Stop
 * @typedef {[number, number]} LngLat
 */
import { haversine, simplify, sampleAlong, lineLength, projectOnLine, bboxOf, GridIndex } from '../../src/lib/geo.js';
import { MinHeap } from '../../src/lib/routing/heap.js';

const round5 = (n) => Math.round(n * 1e5) / 1e5;
/** @returns {LngLat} */
const rc = (p) => [round5(p[0]), round5(p[1])];
/** A stop further than this from any road can't be routed (m). */
const MAX_SNAP = 1500;

/**
 * Road graph from an Overpass `way … out geom` response.
 * @param {any} roads
 */
export function buildRoadGraph(roads) {
  /** @type {LngLat[]} */
  const coords = [];
  /** @type {{to:number, d:number}[][]} */
  const adj = [];
  const ids = new Map();
  const grid = new GridIndex(0.01);
  const node = (/** @type {{lat:number, lon:number}} */ p) => {
    const k = `${p.lon.toFixed(7)},${p.lat.toFixed(7)}`;
    let i = ids.get(k);
    if (i === undefined) {
      i = coords.length;
      ids.set(k, i);
      coords.push([p.lon, p.lat]);
      adj.push([]);
      grid.insert([p.lon, p.lat], i);
    }
    return i;
  };
  for (const w of roads?.elements || []) {
    if (w.type !== 'way' || !w.geometry) continue;
    const pts = w.geometry.filter(Boolean);
    for (let k = 1; k < pts.length; k++) {
      const a = node(pts[k - 1]);
      const b = node(pts[k]);
      const d = haversine(coords[a], coords[b]);
      adj[a].push({ to: b, d });
      adj[b].push({ to: a, d });
    }
  }
  return { coords, adj, grid };
}

/** @param {ReturnType<typeof buildRoadGraph>} g @param {LngLat} c */
function snap(g, c) {
  for (const r of [200, 600, MAX_SNAP]) {
    const hit = g.grid.within(c, r)[0];
    if (hit) return /** @type {number} */ (hit.value);
  }
  return -1;
}

/**
 * Shortest road path between two road nodes, as coordinates; null if none.
 * @param {ReturnType<typeof buildRoadGraph>} g
 * @param {number} a
 * @param {number} b
 * @returns {LngLat[]|null}
 */
export function roadPath(g, a, b) {
  if (a === b) return [g.coords[a]];
  const dist = new Float64Array(g.coords.length).fill(Infinity);
  const prev = new Int32Array(g.coords.length).fill(-1);
  const heap = new MinHeap();
  dist[a] = 0;
  heap.push(a, 0);
  while (heap.size) {
    const { val: u, key } = /** @type {{val:number, key:number}} */ (heap.pop());
    if (key > dist[u]) continue;
    if (u === b) break;
    for (const e of g.adj[u]) {
      const nd = key + e.d;
      if (nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = u; heap.push(e.to, nd); }
    }
  }
  if (dist[b] === Infinity) return null;
  const out = [];
  for (let v = b; v >= 0; v = prev[v]) out.push(g.coords[v]);
  return out.reverse();
}

/**
 * @param {any[]} added  overrides.addedRoutes
 * @param {{
 *   places: import('../../src/data/schema.js').Place[],
 *   landmarks: import('../../src/data/schema.js').Landmark[],
 *   roads: any,
 *   addStop: (id:string, name:string|null, coord:LngLat, derived:boolean, source:any, lastVerified:string|null) => Stop,
 *   nearName: (c:LngLat) => string|null,
 *   derivedStep: Record<string, number>,
 * }} ctx
 * @returns {{route: Route, stopCoords: LngLat[]}[]}
 */
export function buildAddedRoutes(added, ctx) {
  if (!added?.length) return [];
  /** @type {Map<string, {id:string, name:string, coord:LngLat, source:any, lastVerified?:string|null}>} */
  const byId = new Map();
  for (const el of [...ctx.places, ...ctx.landmarks]) byId.set(el.id, el);
  /** @type {ReturnType<typeof buildRoadGraph>|null} */
  let roads = null;
  const out = [];
  for (const a of added) {
    if (!a.sources?.length) throw new Error(`Added route ${a.id} is missing "sources"`);
    const refs = a.stops.map((ref) => {
      const el = byId.get(ref);
      if (!el) throw new Error(`Added route ${a.id}: stop "${ref}" is not an OSM place or landmark in the dataset`);
      return el;
    });
    const id = a.id;
    const source = { type: /** @type {const} */ ('manual'), url: a.sources[0], urls: a.sources, note: a.verified || null };
    const notes = [...(a.notes || [])];

    /** @type {LngLat[][]} */
    let geometry = [];
    if (a.path === 'roads') {
      roads ||= buildRoadGraph(ctx.roads);
      const nodes = refs.map((el) => snap(/** @type {any} */ (roads), el.coord));
      const bad = refs.filter((_, i) => nodes[i] < 0).map((el) => el.name);
      if (bad.length) throw new Error(`Added route ${id}: no OSM road within ${MAX_SNAP} m of ${bad.join(', ')}`);
      // the line runs through each listed stop: a short connector from the road
      // into the terminal or town centre, then the road path to the next one
      /** @type {LngLat[]} */
      const line = [refs[0].coord];
      for (let i = 1; i < nodes.length; i++) {
        const p = roadPath(/** @type {any} */ (roads), nodes[i - 1], nodes[i]);
        if (!p) throw new Error(`Added route ${id}: no road path from ${refs[i - 1].name} to ${refs[i].name}`);
        line.push(...p, refs[i].coord);
      }
      geometry = [simplify(line, 2).map(rc)];
      notes.push('OSM does not map this route. Its line follows the shortest OSM road path between the listed towns, so the bus may take other roads.');
    } else {
      notes.push('OSM does not map this route line; the map shows it as an approximate straight connection.');
    }

    // listed stops (OSM terminals, ports and town centres), then pick-up points along the line
    const line = geometry[0];
    /** @type {{stopId:string, role:'stop'|'derived', along:number, coord:LngLat}[]} */
    const listed = refs.map((el) => {
      const st = ctx.addStop(`st-${el.id}`, el.name, el.coord, false, el.source, el.lastVerified ?? null);
      if (!st.routeIds.includes(id)) st.routeIds.push(id);
      return { stopId: st.id, role: 'stop', along: line ? projectOnLine(el.coord, line).along : 0, coord: st.coord };
    });
    let seq = listed;
    const step = ctx.derivedStep[a.mode];
    if (line && Number.isFinite(step)) {
      let k = 0;
      const derived = sampleAlong(line, step).slice(1, -1).map((p) => {
        const nn = ctx.nearName(p);
        const st = ctx.addStop(`d-${id}-${k++}`, nn ? `near ${nn}` : null, rc(p), true, { type: 'derived', note: `every ${step} m along the road path of ${id}` }, null);
        st.routeIds.push(id);
        return { stopId: st.id, role: /** @type {const} */ ('derived'), along: projectOnLine(st.coord, line).along, coord: st.coord };
      });
      // keep pick-up points between the first and last listed stop, away from listed ones
      const lo = listed[0].along, hi = listed.at(-1).along;
      const keep = derived.filter((d) => d.along > lo && d.along < hi && listed.every((s) => Math.abs(s.along - d.along) > step / 2));
      seq = [...listed, ...keep].sort((x, y) => x.along - y.along);
      notes.push('Boarding is shown at the listed terminals and towns, and at pick-up points sampled along the line, which are not official stops.');
    }
    const ordered = line && seq.every((s, i) => i === 0 || s.along >= seq[i - 1].along);
    const stopCoords = seq.map((s) => s.coord);
    const lengthM = line ? lineLength(line) : stopCoords.slice(1).reduce((d, c, i) => d + haversine(stopCoords[i], c), 0);

    /** @type {Route} */
    const route = {
      id,
      groupId: '',
      code: a.code || null,
      name: a.name,
      from: a.from || refs[0].name,
      to: a.to || refs.at(-1).name,
      mode: a.mode,
      modeSource: a.modeSource || 'tag',
      operator: a.operator || null,
      network: null,
      direction: 'both',
      reverseMapped: true,
      ptVersion: null,
      geometry,
      stops: seq.map(({ stopId, role }) => ({ stopId, role })),
      stopDistM: ordered && line ? seq.map((s) => Math.round(s.along)) : null,
      stopsSource: seq.length > listed.length ? 'mixed' : 'osm',
      fare: null,
      schedule: a.schedule ? { openingHours: null, interval: null, duration: null, ...a.schedule } : null,
      notes,
      lengthKm: Math.round(lengthM / 100) / 10,
      bbox: /** @type {any} */ (bboxOf([...(geometry.length ? geometry : []), stopCoords]).map(round5)),
      source,
      lastVerified: a.lastVerified || null,
    };
    out.push({ route, stopCoords });
  }
  return out;
}
