/**
 * Trip planner: Dijkstra over the transit graph from an arbitrary origin to an
 * arbitrary destination.
 *
 * Costs are computed per query from a *profile* (transfer penalty, walking
 * weight) and an optional departure time:
 *  - boarding waits use OSM schedules where mapped (ferries, CEBRT, 11A…),
 *    otherwise a typical wait per mode;
 *  - road in-vehicle times are scaled by time-of-day traffic (config.TRAFFIC).
 * Several profiles run (fastest / fewest transfers / least walking) plus
 * penalised re-runs for variety; options are labelled by what they're best at.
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
 * @property {string|null} departure Schedule-based note, e.g. "Next departure 21:00".
 * @property {number} min            In-vehicle minutes (traffic-adjusted).
 * @property {string|null} traffic   e.g. "evening rush hour" when it applied.
 * @property {number|null} fare      Estimated fare, or null when unverified.
 *
 * @typedef {Object} TripOption
 * @property {(WalkLeg|RideLeg)[]} legs
 * @property {number} totalMin
 * @property {number} walkM
 * @property {number} transfers
 * @property {{amount:number|null, complete:boolean}} fare
 * @property {string} signature
 * @property {('fastest'|'fewest-transfers'|'least-walking')[]} labels
 * @property {Date|null} departAt
 * @property {Date|null} arriveAt
 *
 * @typedef {{transferPenalty:number, walkWeight:number, departAt:Date|null}} Profile
 */
import { haversine } from '../geo.js';
import { MinHeap } from './heap.js';
import { WAIT_MIN, TRAFFIC, PROFILES } from './config.js';
import { legFare } from './fares.js';
import { nextDeparture, parseClock } from './schedule.js';

/**
 * Stops within walking reach of a point, widening the radius until some are found.
 * @param {Graph} g
 * @param {LngLat} coord
 * @returns {{stop:number, dist:number}[]}
 */
export function accessStops(g, coord) {
  const { accessRadii, walkDetour } = g.opts;
  for (const r of accessRadii) {
    const served = g.grid.within(coord, r).filter((h) => g.stops[h.value].routeIds.length > 0);
    if (served.length) return served.slice(0, 60).map((h) => ({ stop: h.value, dist: h.distance * walkDetour }));
  }
  return [];
}

/**
 * Time multiplier for road travel at a moment.
 * @param {Date|null} at
 * @returns {{factor:number, label:string|null}}
 */
export function trafficAt(at) {
  if (!at) return { factor: 1, label: null };
  const wd = (at.getDay() + 6) % 7;
  const m = at.getHours() * 60 + at.getMinutes();
  for (const t of TRAFFIC) {
    if (!t.days.includes(wd)) continue;
    const a = /** @type {number} */ (parseClock(t.from));
    const b = /** @type {number} */ (parseClock(t.to));
    const inside = a <= b ? m >= a && m < b : m >= a || m < b;
    if (inside) return { factor: t.factor, label: t.label };
  }
  return { factor: 1, label: null };
}

const at = (base, min) => (base ? new Date(base.getTime() + min * 60000) : null);

/**
 * One Dijkstra run.
 * @param {Graph} g
 * @param {{stop:number, dist:number}[]} origins
 * @param {Map<number, {dist:number}>} targets
 * @param {Map<string, number>} routePenalty  extra board cost per route id
 * @param {Set<string>|null} modes  allowed modes (null = all)
 * @param {Profile} prof
 */
function dijkstra(g, origins, targets, routePenalty, modes, prof) {
  const { walkSpeed } = g.opts;
  const N = g.adj.length;
  const S = g.stops.length;
  const score = new Float64Array(N).fill(Infinity);
  const elapsed = new Float64Array(N); // real minutes since departure
  const prev = new Int32Array(N).fill(-1);
  /** @type {(import('./graph.js').Edge|null)[]} */
  const prevEdge = new Array(N).fill(null);
  /** @type {Map<number, {wait:number, departure:string|null}>} */
  const boardInfo = new Map();
  const heap = new MinHeap();
  for (const o of origins) {
    const t = o.dist / walkSpeed;
    const c = t * prof.walkWeight;
    if (c < score[o.stop]) {
      score[o.stop] = c;
      elapsed[o.stop] = t;
      heap.push(o.stop, c);
    }
  }
  let best = Infinity;
  let bestNode = -1;
  while (heap.size) {
    const { val: u, key } = /** @type {{val:number,key:number}} */ (heap.pop());
    if (key > score[u]) continue;
    if (key >= best) break;
    if (u < S) {
      const t = targets.get(u);
      if (t && hasRide(prevEdge, prev, u)) {
        const total = key + (t.dist / walkSpeed) * prof.walkWeight;
        if (total < best) { best = total; bestNode = u; }
      }
    }
    for (const e of g.adj[u]) {
      let c;
      let dt;
      let info = null;
      if (e.kind === 'walk') {
        if (prevEdge[u]?.kind === 'walk') continue; // no chained walks between stops
        dt = e.cost;
        c = dt * prof.walkWeight;
      } else if (e.kind === 'board') {
        const p = g.patterns[e.pattern];
        const r = g.routes.get(p.routeId);
        if (modes && !modes.has(r.mode)) continue;
        const dep = prof.departAt ? nextDeparture(r.schedule, at(prof.departAt, elapsed[u]), WAIT_MIN[r.mode]) : null;
        const wait = dep ? dep.waitMin : WAIT_MIN[r.mode];
        info = { wait, departure: dep && dep.basis !== 'hours' ? dep.text : dep?.text || null };
        dt = wait;
        c = wait + prof.transferPenalty + e.cost + (routePenalty.get(p.routeId) || 0);
      } else if (e.kind === 'ride') {
        const r = g.routes.get(g.patterns[e.pattern].routeId);
        const f = r.mode === 'ferry' || r.schedule?.duration ? 1 : trafficAt(at(prof.departAt, elapsed[u])).factor;
        dt = e.cost * f;
        c = dt;
      } else {
        dt = 0;
        c = 0;
      }
      const nd = key + c;
      if (nd < score[e.to]) {
        score[e.to] = nd;
        elapsed[e.to] = elapsed[u] + dt;
        prev[e.to] = u;
        prevEdge[e.to] = e;
        if (info) boardInfo.set(e.to, info);
        heap.push(e.to, nd);
      }
    }
  }
  if (bestNode < 0) return null;
  /** @type {{edge: import('./graph.js').Edge, node:number, from:number}[]} */
  const steps = [];
  for (let v = bestNode; prev[v] >= 0; v = prev[v]) steps.push({ edge: /** @type {any} */ (prevEdge[v]), node: v, from: prev[v] });
  steps.reverse();
  let first = bestNode;
  while (prev[first] >= 0) first = prev[first];
  return { steps, firstStop: first, lastStop: bestNode, elapsed, boardInfo };
}

function hasRide(prevEdge, prev, u) {
  for (let v = u; prev[v] >= 0; v = prev[v]) if (prevEdge[v].kind === 'ride') return true;
  return false;
}

/**
 * Turn a search result into legs.
 * @param {Graph} g
 * @param {Endpoint} from
 * @param {Endpoint} to
 * @param {NonNullable<ReturnType<typeof dijkstra>>} res
 * @param {{stop:number, dist:number}[]} origins
 * @param {Map<number, {dist:number}>} targets
 * @param {Profile} prof
 * @returns {TripOption}
 */
function toOption(g, from, to, res, origins, targets, prof) {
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
  for (const { edge: e, node, from: u } of res.steps) {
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
      const info = res.boardInfo.get(node) || { wait: WAIT_MIN[r.mode], departure: null };
      ride = {
        type: 'ride', routeId: r.id, reversed: p.reversed, assumed: p.assumed,
        from: st(cur), to: st(cur), stopIds: [g.stops[cur].id], distM: 0,
        waitMin: info.wait, departure: info.departure, min: 0, traffic: null, fare: null,
      };
    } else if (e.kind === 'ride' && ride) {
      const rn = g.rideNodes[node - S];
      const stopI = g.patterns[rn.pattern].stopIdx[rn.pos];
      const dt = res.elapsed[node] - res.elapsed[u];
      ride.distM += e.dist;
      ride.min += dt;
      if (!ride.traffic && dt > e.cost * 1.05) ride.traffic = trafficAt(at(prof.departAt, res.elapsed[u])).label;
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

  return summarise(legs, prof.departAt);
}

/** @param {(WalkLeg|RideLeg)[]} legs @param {Date|null} departAt @returns {TripOption} */
function summarise(legs, departAt) {
  const rides = /** @type {RideLeg[]} */ (legs.filter((l) => l.type === 'ride'));
  const totalMin = legs.reduce((s, l) => s + l.min + (l.type === 'ride' ? l.waitMin : 0), 0);
  const walkM = legs.filter((l) => l.type === 'walk').reduce((s, l) => s + l.distM, 0);
  const fares = rides.map((r) => r.fare);
  const known = fares.filter((f) => f != null);
  return {
    legs,
    totalMin,
    walkM,
    transfers: Math.max(0, rides.length - 1),
    fare: { amount: known.length ? known.reduce((a, b) => a + b, 0) : null, complete: rides.length > 0 && fares.every((f) => f != null) },
    signature: rides.map((r) => `${r.routeId}${r.reversed ? '~' : ''}`).join('>') || 'walk',
    labels: [],
    departAt,
    arriveAt: at(departAt, totalMin),
  };
}

/**
 * Plan a trip.
 * @param {Graph} g
 * @param {Endpoint} from
 * @param {Endpoint} to
 * @param {{maxOptions?:number, modes?:string[]|null, departAt?:Date|null}} [o]
 * @returns {TripOption[]} sorted by total time; labelled options are always kept
 */
export function planTrip(g, from, to, o = {}) {
  const maxOptions = o.maxOptions ?? g.opts.maxOptions;
  const modes = o.modes && o.modes.length ? new Set(o.modes) : null;
  const departAt = o.departAt ?? null;
  const base = { transferPenalty: g.opts.transferPenalty, walkWeight: g.opts.walkWeight, departAt };

  /** @type {TripOption[]} */
  const transit = [];
  /** @type {TripOption|null} */
  let walkOnly = null;
  const direct = haversine(from.coord, to.coord) * g.opts.walkDetour;
  if (direct <= g.opts.walkOnlyMax)
    walkOnly = summarise([{ type: 'walk', from: { coord: from.coord, name: from.name || null }, to: { coord: to.coord, name: to.name || null }, distM: direct, min: direct / g.opts.walkSpeed }], departAt);

  const origins = accessStops(g, from.coord);
  const targets = new Map(accessStops(g, to.coord).map((t) => [t.stop, t]));
  if (origins.length && targets.size) {
    const seen = new Set();
    const add = (res, prof) => {
      if (!res) return null;
      const opt = toOption(g, from, to, res, origins, targets, prof);
      if (seen.has(opt.signature)) return opt;
      seen.add(opt.signature);
      transit.push(opt);
      return opt;
    };
    // 1) one search per profile
    for (const p of Object.values(PROFILES)) {
      const prof = { ...base, ...p };
      add(dijkstra(g, origins, targets, new Map(), modes, prof), prof);
    }
    // 2) variety: penalise routes already used and search again
    const penalty = new Map();
    for (let i = 0; i < maxOptions + 2 && transit.length < maxOptions + 2; i++) {
      for (const t of transit) for (const l of t.legs) if (l.type === 'ride') penalty.set(l.routeId, (penalty.get(l.routeId) || 0) + g.opts.alternativePenalty);
      if (!add(dijkstra(g, origins, targets, penalty, modes, base), base)) break;
    }
  }

  labelOptions(transit);
  // keep labelled options, then fill by time
  const ranked = transit.sort((a, b) => a.totalMin - b.totalMin);
  const keep = [...ranked.filter((x) => x.labels.length), ...ranked.filter((x) => !x.labels.length)].slice(0, Math.max(maxOptions, ranked.filter((x) => x.labels.length).length));
  const out = keep.sort((a, b) => a.totalMin - b.totalMin);
  if (walkOnly) out.unshift(walkOnly), out.sort((a, b) => a.totalMin - b.totalMin);
  return out;
}

/**
 * Mark the options that are best on each criterion (only when it's a real difference).
 * @param {TripOption[]} list
 */
export function labelOptions(list) {
  if (!list.length) return;
  const fastest = list.reduce((a, b) => (b.totalMin < a.totalMin ? b : a));
  fastest.labels.push('fastest');
  const fewest = list.reduce((a, b) => (b.transfers < a.transfers || (b.transfers === a.transfers && b.totalMin < a.totalMin) ? b : a));
  if (fewest !== fastest && fewest.transfers < fastest.transfers) fewest.labels.push('fewest-transfers');
  const leastWalk = list.reduce((a, b) => (b.walkM < a.walkM ? b : a));
  if (leastWalk !== fastest && fastest.walkM - leastWalk.walkM > 150) leastWalk.labels.push('least-walking');
}
