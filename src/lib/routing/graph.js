/**
 * Transit graph for the trip planner.
 *
 * Node types
 *  - foot node  (one per stop):            you are standing at a stop
 *  - ride node  (one per pattern × stop):  you are on vehicle `pattern` at that stop
 *
 * Edge types
 *  - walk:   foot → foot between stops within `transferRadius`
 *  - board:  foot → ride   (wait + transfer penalty added per query; see planner.js)
 *  - ride:   ride → ride   along a pattern (cost = in-vehicle time)
 *  - alight: ride → foot   (cost 0)
 *  - local:  foot → foot   port ↔ land stop by unmapped local transport (see linkPorts)
 *
 * A *pattern* is one travel direction of a route. Explicitly directional
 * relations yield their mapped pattern. One-way relations whose return is not
 * mapped also yield a reverse pattern, flagged `assumed` and penalised. A
 * PTv1 relation marked both with only derived stops is excluded: legacy member
 * order and sampled points do not establish passenger direction or sequence.
 *
 * @typedef {import('../../data/schema.js').Route} Route
 * @typedef {import('../../data/schema.js').Stop} Stop
 * @typedef {{to:number, cost:number, kind:'walk'|'board'|'ride'|'alight'|'local', dist:number, pattern:number}} Edge
 * @typedef {{id:number, routeId:string, reversed:boolean, assumed:boolean, stopIdx:number[], dist:number[]}} Pattern
 * @typedef {Object} Graph
 * @property {Stop[]} stops
 * @property {Map<string, number>} stopIndex
 * @property {Map<string, Route>} routes
 * @property {Pattern[]} patterns
 * @property {Edge[][]} adj
 * @property {{pattern:number, pos:number}[]} rideNodes  index = node - stops.length
 * @property {import('../geo.js').GridIndex} grid
 * @property {Uint8Array} port  per stop: 0 not a ferry-only stop, 1 port on a covered island, 2 port elsewhere
 * @property {(string|null)[]} island  per stop, from regions.js
 * @property {typeof import('./config.js').DEFAULTS} opts
 */
import { haversine, projectOnLine, GridIndex } from '../geo.js';
import { DEFAULTS, SPEED_KMH, LOCAL, DERIVED_BOARDING_MODES, DERIVED_ENDPOINT_MODES } from './config.js';
import { islandOf } from '../regions.js';

/**
 * Parse an OSM `duration` tag ("hh:mm", "h:mm:ss", "mm") into minutes.
 * @param {string|null|undefined} s
 * @returns {number|null}
 */
export function parseDurationMin(s) {
  if (!s) return null;
  const parts = String(s).trim().split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 1) return parts[0];
  return parts[0] * 60 + parts[1] + (parts[2] || 0) / 60;
}

/**
 * Whether a route is a service people can board. A route=ferry relation in the
 * national highway network (e.g. "AH26: Sea Route (Cebu-Ormoc)") is the
 * highway's sea segment, not a sailing: it stays on the map but not in plans.
 * @param {Route} r
 */
export const boardable = (r) => !(r.mode === 'ferry' && r.network === 'ph:nhn');

/**
 * Build the graph.
 * @param {Route[]} routes
 * @param {Stop[]} stops
 * @param {Partial<typeof DEFAULTS>} [options]
 * @returns {Graph}
 */
export function buildGraph(routes, stops, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const stopIndex = new Map(stops.map((s, i) => [s.id, i]));
  const grid = new GridIndex(0.005);
  stops.forEach((s, i) => grid.insert(s.coord, i));

  /** @type {Pattern[]} */
  const patterns = [];
  for (const r of routes) {
    if (!boardable(r)) continue;
    // Derived samples on a combined relation do not establish a passenger
    // direction, irrespective of whether the source protocol version survived
    // the import. Keep mapped ferry endpoint handling below unchanged.
    if (r.direction === 'both' && r.mode !== 'ferry' && (r.stopsSource === 'derived' || r.ptVersion === 1)) continue;
    // Geometry-sampled points are not passenger stops on buses. Ferry geometry
    // may use derived terminal landings, but never intermediate samples. Without
    // this gate a long-distance bus passing a location can appear locally
    // boardable even though OSM lists no passenger stop there.
    const idx = r.stops
      .filter((ref, i, all) => ref.role !== 'derived'
        || DERIVED_BOARDING_MODES.has(r.mode)
        || (DERIVED_ENDPOINT_MODES.has(r.mode) && (i === 0 || i === all.length - 1)))
      .map((s) => stopIndex.get(s.stopId))
      .filter((i) => i !== undefined);
    if (idx.length < 2) continue;
    const runs = geometrySupportedRuns(r, idx, stops, opts.rideDetour);
    for (const run of runs) {
      patterns.push({ id: patterns.length, routeId: r.id, reversed: false, assumed: false, stopIdx: run.stopIdx, dist: run.dist });
      // A mapped bidirectional relation can be used in either direction. A
      // one-way relation with no mapped partner is never reversed into a
      // passenger recommendation.
      if (r.direction === 'both') {
        const total = run.dist.at(-1);
        patterns.push({
          id: patterns.length,
          routeId: r.id,
          reversed: true,
          assumed: false,
          stopIdx: run.stopIdx.slice().reverse(),
          dist: run.dist.map((d) => total - d).reverse(),
        });
      }
    }
  }

  const S = stops.length;
  /** @type {{pattern:number, pos:number}[]} */
  const rideNodes = [];
  /** @type {Edge[][]} */
  const adj = Array.from({ length: S }, () => []);
  const routeById = new Map(routes.map((r) => [r.id, r]));

  for (const p of patterns) {
    const r = routeById.get(p.routeId);
    const speed = (SPEED_KMH[r.mode] * 1000) / 60; // m/min
    const durMin = parseDurationMin(r.schedule?.duration);
    const total = p.dist[p.dist.length - 1] || 1;
    const base = S + rideNodes.length;
    p.stopIdx.forEach((stop, pos) => {
      rideNodes.push({ pattern: p.id, pos });
      adj.push([]);
      const node = base + pos;
      // board cost here is only the fixed penalty; wait and transfer penalty are added at query time
      const fixed = 0;
      if (pos < p.stopIdx.length - 1) adj[stop].push({ to: node, cost: fixed, kind: 'board', dist: 0, pattern: p.id });
      if (pos > 0) adj[node].push({ to: stop, cost: 0, kind: 'alight', dist: 0, pattern: p.id });
      if (pos > 0) {
        const d = Math.max(1, p.dist[pos] - p.dist[pos - 1]);
        const t = durMin ? (durMin * d) / total : d / speed;
        adj[node - 1].push({ to: node, cost: t, kind: 'ride', dist: d, pattern: p.id });
      }
    });
  }

  const island = stops.map((s) => islandOf(s.coord));
  // Walking transfers are conservative straight-line estimates. Only join
  // stops on the same mapped island; no implicit island crossing is a walk.
  for (let i = 0; i < S; i++) {
    if (!island[i]) continue;
    for (const { value: j, distance } of grid.within(stops[i].coord, opts.maxTransferRadius)) {
      if (j === i) continue;
      if (island[j] !== island[i]) continue;
      const d = distance * opts.walkDetour;
      adj[i].push({ to: j, cost: d / opts.walkSpeed, kind: 'walk', dist: d, pattern: -1 }); // minutes, unweighted
    }
  }

  const port = linkPorts(stops, routeById, adj, opts, island);
  return { stops, stopIndex, routes: routeById, patterns, adj, rideNodes, grid, opts, port, island };
}

/**
 * Connect ports that have no land stop within transfer distance to the mapped
 * network, so a plan can include the ride to and from the pier.
 *
 * A port only links to land stops on its own island (regions.js), so no
 * local-transport leg crosses water; ports on islands WayPointr doesn't cover
 * (Leyte, Negros…) get no links. Gaps up to LOCAL.walkMaxM become walks;
 * longer ones become local-transport edges.
 * @param {Stop[]} stops
 * @param {Map<string, Route>} routeById
 * @param {Edge[][]} adj
 * @param {typeof DEFAULTS} opts
 * @param {(string|null)[]} island
 * @returns {Uint8Array}
 */
function linkPorts(stops, routeById, adj, opts, island) {
  const S = stops.length;
  const port = new Uint8Array(S);
  const isFerry = (/** @type {string} */ id) => routeById.get(id)?.mode === 'ferry';
  const land = [];
  for (let i = 0; i < S; i++) if (stops[i].routeIds.some((id) => routeById.has(id) && !isFerry(id))) land.push(i);

  for (let i = 0; i < S; i++) {
    const ferries = stops[i].routeIds.filter(isFerry);
    if (!ferries.length || ferries.length !== stops[i].routeIds.length) continue;
    port[i] = island[i] ? 1 : 2;
    if (!island[i]) continue;
    const near = land
      .filter((j) => island[j] === island[i])
      .map((j) => ({ j, d: haversine(stops[i].coord, stops[j].coord) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, LOCAL.links);
    if (!near.length || near[0].d <= opts.transferRadius) continue;
    for (const { j, d } of near) {
      if (d > LOCAL.portLinkMaxM) break;
      if (d <= LOCAL.walkMaxM) {
        const w = d * opts.walkDetour;
        adj[i].push({ to: j, cost: w / opts.walkSpeed, kind: 'walk', dist: w, pattern: -1 });
        adj[j].push({ to: i, cost: w / opts.walkSpeed, kind: 'walk', dist: w, pattern: -1 });
      } else {
        const r = d * LOCAL.detour;
        const cost = localMin(r);
        adj[i].push({ to: j, cost, kind: 'local', dist: r, pattern: -1 });
        adj[j].push({ to: i, cost, kind: 'local', dist: r, pattern: -1 });
      }
    }
  }
  return port;
}

/** Minutes for a local-transport ride of `roadM` metres, wait included. */
export function localMin(roadM) {
  return LOCAL.waitMin + roadM / ((LOCAL.speedKmh * 1000) / 60);
}

/**
 * Cumulative in-vehicle metres for each stop of a route.
 * Uses the along-line distances from the dataset when available.
 * @param {Route} r
 * @param {number[]} idx
 * @param {Stop[]} stops
 * @param {number} detour
 */
function geometrySupportedRuns(r, idx, stops, detour) {
  const lines = r.geometry || [];
  // A ferry relation with two known port endpoints is a valid service edge
  // even if the sailing path is unmapped. It remains visibly approximate.
  if (!lines.length) {
    if (r.mode !== 'ferry' && r.stopsSource !== 'osm') return [];
    const out = [0];
    for (let i = 1; i < idx.length; i++) out.push(out.at(-1) + haversine(stops[idx[i - 1]].coord, stops[idx[i]].coord) * detour);
    return [{ stopIdx: idx, dist: out }];
  }

  const tolerance = r.mode === 'provincial_bus' ? 300 : r.mode === 'ferry' ? 3000 : 150;
  const projected = idx.map((stopIndex) => lines.map((line) => projectOnLine(stops[stopIndex].coord, line)));
  const matches = projected.map((projections) => projections.map((p, component) => ({ ...p, component })).filter((p) => p.distance <= tolerance));
  const runs = [];
  let runStops = [];
  let runDistances = [];
  let previous = null;
  const flush = () => {
    if (runStops.length >= 2) runs.push({ stopIdx: runStops, dist: runDistances });
    runStops = [];
    runDistances = [];
  };
  for (let i = 0; i < idx.length; i++) {
    const current = matches[i];
    if (!current.length) {
      flush();
      previous = null;
      continue;
    }
    if (!previous) {
      runStops = [idx[i]];
      runDistances = [0];
      previous = current;
      continue;
    }
    const shared = previous.flatMap((a) => current.filter((b) => a.component === b.component).map((b) => ({ a, b })));
    if (!shared.length) {
      flush();
      runStops = [idx[i]];
      runDistances = [0];
      previous = current;
      continue;
    }
    const { a, b } = shared.sort((x, y) => (x.a.distance + x.b.distance) - (y.a.distance + y.b.distance))[0];
    let hop = Math.abs(b.along - a.along);
    if (hop < 1) hop = haversine(stops[idx[i - 1]].coord, stops[idx[i]].coord) * detour;
    runStops.push(idx[i]);
    runDistances.push(runDistances.at(-1) + hop);
    previous = current;
  }
  flush();
  return runs;
}
