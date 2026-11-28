/**
 * Trip planner: Dijkstra over the transit graph from an arbitrary origin to an
 * arbitrary destination, returning a few diverse options.
 *
 * @typedef {import('./graph.js').Graph} Graph
 * @typedef {[number, number]} LngLat
 * @typedef {{coord:LngLat, name?:string|null}} Endpoint
 *
 * @typedef {Object} WalkLeg
 * @property {'walk'} type
 * @property {{coord:LngLat, name:string|null, stopId?:string}} from
 * @property {{coord:LngLat, name:string|null, stopId?:string}} to
 * @property {number} distM
 * @property {number} min
 *
 * @typedef {Object} RideLeg
 * @property {'ride'} type
 * @property {string} routeId
 * @property {boolean} reversed      Riding the pattern opposite to the OSM relation order.
 * @property {boolean} assumed       This direction is not mapped in OSM.
 * @property {{coord:LngLat, name:string|null, stopId:string, derived:boolean}} from
 * @property {{coord:LngLat, name:string|null, stopId:string, derived:boolean}} to
 * @property {string[]} stopIds      Stops passed, board → alight.
 * @property {number} distM
 * @property {number} waitMin
 * @property {number} min            In-vehicle minutes.
 * @property {number|null} fare      Tagged fare, or null when unverified.
 *
 * @typedef {Object} TripOption
 * @property {(WalkLeg|RideLeg)[]} legs
 * @property {number} totalMin
 * @property {number} walkM
 * @property {number} transfers
 * @property {{amount:number|null, complete:boolean}} fare
 * @property {string} signature
 */
import { haversine } from '../geo.js';
import { MinHeap } from './heap.js';
import { WAIT_MIN } from './config.js';
import { legFare } from './fares.js';

/**
 * Stops within walking reach of a point, widening the radius until some are found.
 * @param {Graph} g
 * @param {LngLat} coord
 * @returns {{stop:number, dist:number, cost:number}[]}
 */
export function accessStops(g, coord) {
  const { accessRadii, walkDetour, walkSpeed, walkWeight } = g.opts;
  for (const r of accessRadii) {
    const served = g.grid.within(coord, r).filter((h) => g.stops[h.value].routeIds.length > 0);
    if (served.length) {
      return served.slice(0, 60).map((h) => {
        const d = h.distance * walkDetour;
        return { stop: h.value, dist: d, cost: (d / walkSpeed) * walkWeight };
      });
    }
  }
  return [];
}

/**
 * One Dijkstra run.
 * @param {Graph} g
 * @param {{stop:number, dist:number, cost:number}[]} origins
 * @param {Map<number, {dist:number, cost:number}>} targets
 * @param {Map<string, number>} routePenalty  extra board cost per route id
 * @param {Set<string>|null} modes  allowed modes (null = all)
 */
function dijkstra(g, origins, targets, routePenalty, modes) {
  const N = g.adj.length;
  const dist = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  /** @type {(import('./graph.js').Edge|null)[]} */
  const prevEdge = new Array(N).fill(null);
  const heap = new MinHeap();
  for (const o of origins) {
    if (o.cost < dist[o.stop]) {
      dist[o.stop] = o.cost;
      heap.push(o.stop, o.cost);
    }
  }
  let best = Infinity;
  let bestNode = -1;
  const S = g.stops.length;
  while (heap.size) {
    const { val: u, key } = /** @type {{val:number,key:number}} */ (heap.pop());
    if (key > dist[u]) continue;
    if (key >= best) break;
    if (u < S) {
      const t = targets.get(u);
      // only count arrivals that used transit (prevents "walk stop to stop" trips)
      if (t && hasRide(prevEdge, prev, u) && key + t.cost < best) {
        best = key + t.cost;
        bestNode = u;
      }
    }
    for (const e of g.adj[u]) {
      let c = e.cost;
      if (e.kind === 'board') {
        const p = g.patterns[e.pattern];
        const r = g.routes.get(p.routeId);
        if (modes && !modes.has(r.mode)) continue;
        c += routePenalty.get(p.routeId) || 0;
      } else if (e.kind === 'walk' && prevEdge[u]?.kind === 'walk') {
        continue; // no chained walks between stops
      }
      const nd = key + c;
      if (nd < dist[e.to]) {
        dist[e.to] = nd;
        prev[e.to] = u;
        prevEdge[e.to] = e;
        heap.push(e.to, nd);
      }
    }
  }
  if (bestNode < 0) return null;
  /** @type {import('./graph.js').Edge[]} */
  const edges = [];
  for (let v = bestNode; prev[v] >= 0; v = prev[v]) edges.push(/** @type {any} */ (prevEdge[v]));
  edges.reverse();
  let first = bestNode;
  while (prev[first] >= 0) first = prev[first];
  return { edges, firstStop: first, lastStop: bestNode, cost: best };
}

function hasRide(prevEdge, prev, u) {
  for (let v = u; prev[v] >= 0; v = prev[v]) if (prevEdge[v].kind === 'ride') return true;
  return false;
}

/**
 * Turn an edge path into legs.
 * @param {Graph} g
 * @param {Endpoint} from
 * @param {Endpoint} to
 * @param {ReturnType<typeof dijkstra>} res
 * @param {{stop:number, dist:number}[]} origins
 * @param {Map<number, {dist:number}>} targets
 * @returns {TripOption}
 */
function toOption(g, from, to, res, origins, targets) {
  const { walkSpeed } = g.opts;
  const S = g.stops.length;
  const st = (i) => {
    const s = g.stops[i];
    return { coord: s.coord, name: s.name, stopId: s.id, derived: s.derived };
  };
  /** @type {(WalkLeg|RideLeg)[]} */
  const legs = [];
  const access = origins.find((o) => o.stop === res.firstStop);
  if (access && access.dist > 0)
    legs.push({ type: 'walk', from: { coord: from.coord, name: from.name || null }, to: st(res.firstStop), distM: access.dist, min: access.dist / walkSpeed });

  let cur = res.firstStop;
  /** @type {RideLeg|null} */
  let ride = null;
  for (const e of res.edges) {
    if (e.kind === 'walk') {
      const prevLeg = legs[legs.length - 1];
      if (prevLeg && prevLeg.type === 'walk' && prevLeg.to.stopId === g.stops[cur].id) {
        prevLeg.to = st(e.to);
        prevLeg.distM += e.dist;
        prevLeg.min += e.dist / walkSpeed;
      } else legs.push({ type: 'walk', from: st(cur), to: st(e.to), distM: e.dist, min: e.dist / walkSpeed });
      cur = e.to;
    } else if (e.kind === 'board') {
      const p = g.patterns[e.pattern];
      const r = g.routes.get(p.routeId);
      ride = {
        type: 'ride', routeId: r.id, reversed: p.reversed, assumed: p.assumed,
        from: st(cur), to: st(cur), stopIds: [g.stops[cur].id], distM: 0,
        waitMin: WAIT_MIN[r.mode], min: 0, fare: null,
      };
    } else if (e.kind === 'ride' && ride) {
      const rn = g.rideNodes[e.to - S];
      const stopI = g.patterns[rn.pattern].stopIdx[rn.pos];
      ride.distM += e.dist;
      ride.min += e.cost;
      ride.stopIds.push(g.stops[stopI].id);
      ride.to = st(stopI);
    } else if (e.kind === 'alight' && ride) {
      ride.fare = legFare(g.routes.get(ride.routeId).fare, ride.distM);
      legs.push(ride);
      ride = null;
      cur = e.to;
    }
  }
  const egress = targets.get(res.lastStop);
  if (egress && egress.dist > 0)
    legs.push({ type: 'walk', from: st(res.lastStop), to: { coord: to.coord, name: to.name || null }, distM: egress.dist, min: egress.dist / walkSpeed });

  return summarise(legs);
}

/** @param {(WalkLeg|RideLeg)[]} legs @returns {TripOption} */
function summarise(legs) {
  const rides = /** @type {RideLeg[]} */ (legs.filter((l) => l.type === 'ride'));
  const totalMin = legs.reduce((s, l) => s + l.min + (l.type === 'ride' ? l.waitMin : 0), 0);
  const walkM = legs.filter((l) => l.type === 'walk').reduce((s, l) => s + l.distM, 0);
  const fares = rides.map((r) => r.fare);
  const complete = fares.every((f) => f != null);
  const known = fares.filter((f) => f != null);
  return {
    legs,
    totalMin,
    walkM,
    transfers: Math.max(0, rides.length - 1),
    fare: { amount: known.length ? known.reduce((a, b) => a + b, 0) : null, complete: complete && rides.length > 0 },
    signature: rides.map((r) => `${r.routeId}${r.reversed ? '~' : ''}`).join('>') || 'walk',
  };
}

/**
 * Plan a trip.
 * @param {Graph} g
 * @param {Endpoint} from
 * @param {Endpoint} to
 * @param {{maxOptions?:number, modes?:string[]|null}} [o]
 * @returns {TripOption[]} sorted by total time
 */
export function planTrip(g, from, to, o = {}) {
  const maxOptions = o.maxOptions ?? g.opts.maxOptions;
  const modes = o.modes && o.modes.length ? new Set(o.modes) : null;
  /** @type {TripOption[]} */
  const options = [];
  const direct = haversine(from.coord, to.coord) * g.opts.walkDetour;
  if (direct <= g.opts.walkOnlyMax)
    options.push(summarise([{ type: 'walk', from: { coord: from.coord, name: from.name || null }, to: { coord: to.coord, name: to.name || null }, distM: direct, min: direct / g.opts.walkSpeed }]));

  const origins = accessStops(g, from.coord);
  const targets = new Map(accessStops(g, to.coord).map((t) => [t.stop, t]));
  if (!origins.length || !targets.size) return options;

  /** @type {Map<string, number>} */
  const penalty = new Map();
  const seen = new Set(options.map((x) => x.signature));
  for (let i = 0; i < maxOptions + 2 && options.filter((x) => x.signature !== 'walk').length < maxOptions; i++) {
    const res = dijkstra(g, origins, targets, penalty, modes);
    if (!res) break;
    const opt = toOption(g, from, to, res, origins, targets);
    for (const l of opt.legs) if (l.type === 'ride') penalty.set(l.routeId, (penalty.get(l.routeId) || 0) + g.opts.alternativePenalty);
    if (seen.has(opt.signature)) continue;
    seen.add(opt.signature);
    options.push(opt);
  }
  return options.sort((a, b) => a.totalMin - b.totalMin);
}
