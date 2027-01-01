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
 * @typedef {Object} LocalLeg  Tricycle, taxi, habal-habal or an unmapped bus: not in OSM, so estimated.
 * @property {'local'} type
 * @property {{coord:LngLat, name:string|null, stopId?:string}} from
 * @property {{coord:LngLat, name:string|null, stopId?:string}} to
 * @property {number} distM          Estimated road distance.
 * @property {number} waitMin
 * @property {number} min            Estimated riding minutes.
 *
 * @typedef {WalkLeg|LocalLeg|RideLeg} Leg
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
 * @property {boolean} fareComplete Whether the amount is a complete payable total.
 * @property {boolean} fareComparable Whether this fare can be compared with other complete estimates.
 * @property {'mapped'|'gapped'|'missing'} geometryStatus
 *
 * @typedef {Object} TripOption
 * @property {Leg[]} legs
 * @property {number} totalMin
 * @property {number} walkM
 * @property {number} transfers
 * @property {{amount:number|null, complete:boolean, comparable:boolean}} fare
 * @property {string} signature
 * @property {('fastest'|'fewest-transfers'|'least-walking'|'cheapest')[]} labels
 * @property {Date|null} departAt
 * @property {Date|null} arriveAt
 *
 * @typedef {{transferPenalty:number, walkWeight:number, walkPreference:string, departAt:Date|null}} Profile
 */
import { haversine } from '../geo.js';
import { MinHeap } from './heap.js';
import { WAIT_MIN, TRAFFIC, PROFILES, LOCAL, WALKING_PREFERENCES } from './config.js';
import { localMin } from './graph.js';
import { islandOf } from '../regions.js';
import { legFare } from './fares.js';
import { hasUsableSchedule, nextDeparture, parseClock } from './schedule.js';
import { manilaClockParts } from '../timezone.js';

/**
 * Stops within reach of a point, widening the radius until some are found.
 * Within walking radii the leg is a walk, except to a port further than
 * LOCAL.walkMaxM, which is a local-transport ride (nobody walks 5 km from a
 * pier). Beyond the walking radii, the nearest stops up to LOCAL.maxM are
 * reached by local transport, on the point's own island only (regions.js;
 * points off covered islands match only stops off them too).
 * @param {Graph} g
 * @param {LngLat} coord
 * @returns {{stop:number, dist:number, local:boolean}[]}
 */
export function accessStops(g, coord, preference = 'balanced') {
  const { walkDetour } = g.opts;
  const walk = WALKING_PREFERENCES[preference] || WALKING_PREFERENCES.balanced;
  const served = (/** @type {{value:number}} */ h) => g.stops[h.value].routeIds.length > 0;
  const isl = islandOf(coord);
  if (!isl) {
    // A named, explicitly mapped stop outside the broad map coverage can still
    // be used as an exact route endpoint. Do not create a walk or local ride
    // from an unverified surrounding area there.
    return g.grid.within(coord, 30)
      .filter((h) => served(h) && !g.stops[h.value].derived)
      .map((h) => ({ stop: h.value, dist: h.distance * walkDetour, local: false }));
  }
  // A nearby generic stop is not evidence that an unlisted local vehicle will
  // carry a passenger there. Port connectors are handled separately.
  const hits = g.grid.within(coord, Math.max(walk.accessRadius, LOCAL.portAccessMaxM))
    .filter((h) => served(h) && g.island[h.value] === isl
      && (h.distance <= walk.accessRadius || (g.port[h.value] > 0 && h.distance <= LOCAL.portAccessMaxM)));
  return hits.slice(0, 60).map((h) => {
    const local = g.port[h.value] > 0 && h.distance > LOCAL.walkMaxM;
    return { stop: h.value, dist: h.distance * (local ? LOCAL.detour : walkDetour), local };
  });
}

/** Cost and minutes to cover an access or egress distance. */
const reach = (/** @type {{dist:number, local:boolean}} */ a, /** @type {number} */ walkSpeed, /** @type {number} */ walkWeight) => {
  if (a.local) { const t = localMin(a.dist); return { t, c: t }; }
  const t = a.dist / walkSpeed;
  return { t, c: t * walkWeight };
};

/**
 * Time multiplier for road travel at a moment.
 * @param {Date|null} at
 * @returns {{factor:number, label:string|null}}
 */
export function trafficAt(at) {
  if (!at) return { factor: 1, label: null };
  const { weekday: wd, minute: m } = manilaClockParts(at);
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
 * @param {{stop:number, dist:number, local:boolean}[]} origins
 * @param {Map<number, {dist:number, local:boolean}>} targets
 * @param {Map<string, number>} routePenalty  extra board cost per route id
 * @param {Set<string>|null} modes  allowed modes (null = all)
 * @param {Profile} prof
 */
function dijkstra(g, origins, targets, routePenalty, modes, prof, diagnostics = null) {
  const { walkSpeed } = g.opts;
  const isFerry = isFerryEdge(g);
  const N = g.adj.length;
  const S = g.stops.length;
  const score = new Float64Array(N).fill(Infinity);
  const elapsed = new Float64Array(N); // real minutes since departure
  const prev = new Int32Array(N).fill(-1);
  /** @type {(import('./graph.js').Edge|null)[]} */
  const prevEdge = new Array(N).fill(null);
  /** @type {Map<number, {wait:number, departure:string|null}>} */
  const boardInfo = new Map();
  const heap = new MinHeap(N);
  let popped = 0;
  let stale = 0;
  let examinedEdges = 0;
  let successfulRelaxations = 0;
  let queuePushes = 0;
  let peakHeap = 0;
  /** origins reached by local transport: no walk or local link may follow */
  const localStart = new Uint8Array(S);
  for (const o of origins) {
    const { t, c } = reach(o, walkSpeed, prof.walkWeight);
    if (c < score[o.stop]) {
      score[o.stop] = c;
      elapsed[o.stop] = t;
      localStart[o.stop] = o.local ? 1 : 0;
      if (heap.set(o.stop, c)) queuePushes++;
      peakHeap = Math.max(peakHeap, heap.size);
    }
  }
  let best = Infinity;
  let bestNode = -1;
  while (heap.size) {
    const { val: u, key } = /** @type {{val:number,key:number}} */ (heap.pop());
    popped++;
    if (key > score[u]) { stale++; continue; }
    if (key >= best) break;
    if (u < S) {
      const t = targets.get(u);
      const toPort = prevEdge[u]?.kind === 'local' && g.port[u] > 0;
      if (t && !toPort && hasRide(prevEdge, prev, u) && !(t.local && prevEdge[u]?.kind === 'local')) {
        const total = key + reach(t, walkSpeed, prof.walkWeight).c;
        if (total < best) { best = total; bestNode = u; }
      }
    }
    for (const e of g.adj[u]) {
      examinedEdges++;
      let c;
      let dt;
      let info = null;
      if (e.kind === 'walk' || e.kind === 'local') {
        // no chained walks or local rides between stops
        const pk = prevEdge[u]?.kind;
        if (pk === 'walk' || pk === 'local' || (u < S && prev[u] < 0 && localStart[u])) continue;
        // a port's local link is only for leaving a ferry, not a general taxi
        if (e.kind === 'local' && g.port[u] > 0 && !(pk === 'alight' && isFerry(prevEdge[u]))) continue;
        if (e.kind === 'walk' && e.dist > WALKING_PREFERENCES[prof.walkPreference].transferRadius * g.opts.walkDetour) continue;
        dt = e.cost;
        c = e.kind === 'walk' ? dt * prof.walkWeight : dt;
      } else if (e.kind === 'board') {
        const p = g.patterns[e.pattern];
        const r = g.routes.get(p.routeId);
        if (modes && !modes.has(r.mode)) continue;
        // …and arriving at a port by a local link is only for catching a ferry
        if (prevEdge[u]?.kind === 'local' && g.port[u] > 0 && r.mode !== 'ferry') continue;
        const scheduled = hasUsableSchedule(r.schedule);
        const dep = prof.departAt && scheduled ? nextDeparture(r.schedule, at(prof.departAt, elapsed[u]), WAIT_MIN[r.mode]) : null;
        if (prof.departAt && scheduled && (!dep || dep.waitMin > g.opts.maxScheduledWaitMin)) continue;
        const wait = dep ? dep.waitMin : WAIT_MIN[r.mode];
        info = { wait, departure: dep && dep.basis !== 'hours' ? dep.text : dep?.text || null };
        dt = wait;
        const transferCost = hasRide(prevEdge, prev, u) ? prof.transferPenalty : 0;
        c = wait + transferCost + e.cost + (routePenalty.get(p.routeId) || 0);
      } else if (e.kind === 'ride') {
        const r = g.routes.get(g.patterns[e.pattern].routeId);
        const f = r.mode === 'ferry' || r.schedule?.duration ? 1 : trafficAt(at(prof.departAt, elapsed[u])).factor;
        dt = e.cost * f;
        c = dt;
      } else if (e.kind === 'alight') {
        dt = 0;
        c = 0;
      } else continue;
      const nd = key + c;
      if (nd < score[e.to]) {
        score[e.to] = nd;
        elapsed[e.to] = elapsed[u] + dt;
        prev[e.to] = u;
        prevEdge[e.to] = e;
        if (info) boardInfo.set(e.to, info);
        if (heap.set(e.to, nd)) queuePushes++;
        successfulRelaxations++;
        peakHeap = Math.max(peakHeap, heap.size);
      }
    }
  }
  if (diagnostics) diagnostics.push({ popped, stale, examinedEdges, successfulRelaxations, queuePushes, peakHeap, reached: bestNode >= 0 });
  if (bestNode < 0) return null;
  /** @type {{edge: import('./graph.js').Edge, node:number, from:number}[]} */
  const steps = [];
  for (let v = bestNode; prev[v] >= 0; v = prev[v]) steps.push({ edge: /** @type {any} */ (prevEdge[v]), node: v, from: prev[v] });
  steps.reverse();
  let first = bestNode;
  while (prev[first] >= 0) first = prev[first];
  return { steps, firstStop: first, lastStop: bestNode, elapsed, boardInfo };
}

/** Whether an edge belongs to a ferry pattern. */
const isFerryEdge = (g) => (/** @type {import('./graph.js').Edge|null} */ e) => !!e && e.pattern >= 0 && g.routes.get(g.patterns[e.pattern].routeId)?.mode === 'ferry';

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
 * @param {{stop:number, dist:number, local:boolean}[]} origins
 * @param {Map<number, {dist:number, local:boolean}>} targets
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
  /** @type {Leg[]} */
  const legs = [];
  const access = origins.find((o) => o.stop === res.firstStop);
  const start = { coord: from.coord, name: from.name || null };
  if (access?.local) legs.push(localLeg(start, st(res.firstStop), access.dist));
  else if (access && access.dist > 0)
    legs.push({ type: 'walk', from: start, to: st(res.firstStop), distM: access.dist, min: access.dist / walkSpeed });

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
    } else if (e.kind === 'local') {
      legs.push(localLeg(st(cur), st(e.to), e.dist));
      cur = e.to;
    } else if (e.kind === 'board') {
      const p = g.patterns[e.pattern];
      const r = g.routes.get(p.routeId);
      const info = res.boardInfo.get(node) || { wait: WAIT_MIN[r.mode], departure: null };
      ride = {
        type: 'ride', routeId: r.id, reversed: p.reversed, assumed: p.assumed,
        from: st(cur), to: st(cur), stopIds: [g.stops[cur].id], distM: 0,
        waitMin: info.wait, departure: info.departure, min: 0, traffic: null, fare: null,
        fareComplete: r.fare?.complete !== false,
        fareComparable: r.fare?.comparisonEligible !== false,
        geometryStatus: r.geometry?.length ? (r.geometry.length > 1 ? 'gapped' : 'mapped') : 'missing',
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
      const r = g.routes.get(ride.routeId);
      ride.fare = legFare(r.fare, ride.distM);
      if (r.mode === 'ferry') nameLandings(ride, r);
      legs.push(ride);
      ride = null;
      cur = e.to;
    }
  }
  const egress = targets.get(res.lastStop);
  const end = { coord: to.coord, name: to.name || null };
  if (egress?.local) legs.push(localLeg(st(res.lastStop), end, egress.dist));
  else if (egress && egress.dist > 0)
    legs.push({ type: 'walk', from: st(res.lastStop), to: end, distM: egress.dist, min: egress.dist / walkSpeed });

  // a landing named after its sailing keeps that name in the legs to and from it
  const landings = new Map();
  for (const l of legs) if (l.type === 'ride') for (const e of [l.from, l.to]) if (e.name !== g.stops[g.stopIndex.get(e.stopId)].name) landings.set(e.stopId, e.name);
  for (const l of legs) for (const e of [l.from, l.to]) if (e.stopId && landings.has(e.stopId)) e.name = landings.get(e.stopId);

  return summarise(legs, prof.departAt);
}

/** @returns {LocalLeg} */
function localLeg(from, to, roadM) {
  return { type: 'local', from, to, distM: roadM, waitMin: LOCAL.waitMin, min: localMin(roadM) - LOCAL.waitMin };
}

/**
 * Ferry landings that OSM doesn't map are derived points named "Ferry landing
 * (unmapped)", and some piers have no name. Name such an end after the
 * sailing's endpoint ("Ormoc"), so the leg reads as a crossing. OSM stop order
 * doesn't always follow from → to, so the name is chosen as the endpoint the
 * other end's name doesn't already contain ("Cebu Pier 4" → this end is
 * "Ormoc"); when that can't tell, nothing is renamed.
 * @param {RideLeg} ride
 * @param {import('../../data/schema.js').Route} r
 */
function nameLandings(ride, r) {
  if (!r.from || !r.to) return;
  const has = (/** @type {string|null} */ name, /** @type {string} */ part) => !!name && name.toLowerCase().includes(part.toLowerCase());
  const pairs = /** @type {const} */ ([[ride.from, ride.to], [ride.to, ride.from]]);
  for (const [end, other] of pairs) {
    if (!(end.derived || !end.name) || other.derived) continue;
    const a = has(other.name, r.from);
    const b = has(other.name, r.to);
    if (a !== b) end.name = a ? r.to : r.from;
  }
}

/** @param {Leg[]} legs @param {Date|null} departAt @returns {TripOption} */
function summarise(legs, departAt) {
  const rides = /** @type {RideLeg[]} */ (legs.filter((l) => l.type === 'ride'));
  const hasLocal = legs.some((l) => l.type === 'local');
  const totalMin = legs.reduce((s, l) => s + l.min + (l.type === 'walk' ? 0 : l.waitMin), 0);
  const walkM = legs.filter((l) => l.type === 'walk').reduce((s, l) => s + l.distM, 0);
  const fares = rides.map((r) => r.fare);
  const known = fares.filter((f) => f != null);
  return {
    legs,
    totalMin,
    walkM,
    transfers: Math.max(0, rides.length - 1),
    fare: {
      amount: known.length ? known.reduce((a, b) => a + b, 0) : null,
      complete: rides.length > 0 && !hasLocal && fares.every((f) => f != null) && rides.every((r) => r.fareComplete),
      comparable: rides.length > 0 && !hasLocal && fares.every((f) => f != null) && rides.every((r) => r.fareComplete && r.fareComparable),
    },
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
 * @param {{maxOptions?:number, modes?:string[]|null, departAt?:Date|null, walkingPreference?:'minimum'|'balanced'|'extended', diagnostics?:Array<Record<string, number|boolean>>}} [o]
 * @returns {TripOption[]} sorted by total time; labelled options are always kept
 */
export function planTrip(g, from, to, o = {}) {
  const maxOptions = o.maxOptions ?? g.opts.maxOptions;
  const modes = o.modes && o.modes.length ? new Set(o.modes) : null;
  const departAt = o.departAt ?? null;
  const walkingPreference = WALKING_PREFERENCES[o.walkingPreference] ? o.walkingPreference : 'balanced';
  const walking = WALKING_PREFERENCES[walkingPreference];
  const base = { transferPenalty: g.opts.transferPenalty, walkWeight: walking.walkWeight, walkPreference: walkingPreference, departAt };
  const diagnostics = Array.isArray(o.diagnostics) ? o.diagnostics : null;

  // Identical endpoints should not produce arbitrary transit detours from
  // nearby stops. Preserve a zero-distance walk result for this case only.
  if (haversine(from.coord, to.coord) <= 1) {
    return [summarise([{ type: 'walk', from: { coord: from.coord, name: from.name || null }, to: { coord: to.coord, name: to.name || null }, distM: 0, min: 0 }], departAt)];
  }

  /** @type {TripOption[]} */
  const transit = [];
  /** @type {TripOption|null} */
  let walkOnly = null;
  const direct = haversine(from.coord, to.coord) * g.opts.walkDetour;
  if (direct <= g.opts.walkOnlyMax && islandOf(from.coord) && islandOf(from.coord) === islandOf(to.coord))
    walkOnly = summarise([{ type: 'walk', from: { coord: from.coord, name: from.name || null }, to: { coord: to.coord, name: to.name || null }, distM: direct, min: direct / g.opts.walkSpeed }], departAt);

  const origins = accessStops(g, from.coord, walkingPreference);
  const targets = new Map(accessStops(g, to.coord, walkingPreference).map((t) => [t.stop, t]));
  const run = (penalty, profile) => {
    if (!diagnostics) return dijkstra(g, origins, targets, penalty, modes, profile);
    const startedAt = performance.now();
    const counters = [];
    const result = dijkstra(g, origins, targets, penalty, modes, profile, counters);
    diagnostics.push({ elapsedMs: performance.now() - startedAt, ...counters[0] });
    return result;
  };
  if (origins.length && targets.size) {
    const seen = new Set();
    const add = (res, prof) => {
      if (!res) return null;
      const opt = toOption(g, from, to, res, origins, targets, prof);
      // pruneDetours unconditionally rejects a journey that leaves and later
      // revisits an island. Do that before adding it to the alternatives pool;
      // otherwise rejected candidates can trigger identical penalty-free
      // searches and inflate the planner's worst-case work.
      if (revisitsIsland(opt)) return null;
      if (seen.has(opt.signature)) return opt;
      seen.add(opt.signature);
      transit.push(opt);
      return opt;
    };
    // 1) one search per profile
    for (const p of Object.values(PROFILES)) {
      const prof = { ...base, ...p };
      add(run(new Map(), prof), prof);
    }
    // 2) variety: penalise routes already used and search again
    const penalty = new Map();
    for (let i = 0; i < maxOptions && transit.length < maxOptions; i++) {
      for (const t of transit) for (const l of t.legs) if (l.type === 'ride') penalty.set(l.routeId, (penalty.get(l.routeId) || 0) + g.opts.alternativePenalty);
      const acceptedBefore = transit.length;
      const result = add(run(penalty, base), base);
      // An empty penalty yields exactly the same search next time. This occurs
      // when all profile candidates were rejected (e.g. an island revisit).
      if (!result && !penalty.size) break;
      // The route penalties are derived from accepted candidates. If this run
      // adds none, the next iteration would repeat the exact same search.
      if (transit.length === acceptedBefore) break;
    }
  }

  pruneDetours(transit);
  // Do not recommend a transit detour when an available direct walk is both
  // faster and shorter on foot. This commonly occurs when the nearest
  // boardable stop is the destination itself and a route carries the rider
  // away from it before they walk back.
  if (walkOnly) {
    for (let i = transit.length - 1; i >= 0; i--) {
      const option = transit[i];
      if (walkOnly.totalMin <= option.totalMin && walkOnly.walkM <= option.walkM) transit.splice(i, 1);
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
 * Drop options far slower than the fastest (e.g. sailing to Ormoc and back to
 * reach Getafe), or worse than another on every count (an extra ferry hop via
 * Mactan), before labelling, since labelled options are always kept.
 * @param {TripOption[]} list
 */
export function pruneDetours(list) {
  if (!list.length) return;
  // never leave an island and come back to it (Tubigon → Cebu → Tagbilaran)
  for (let i = list.length - 1; i >= 0; i--) if (revisitsIsland(list[i])) list.splice(i, 1);
  if (!list.length) return;
  const best = Math.min(...list.map((o) => o.totalMin));
  const limit = Math.max(best * 2, best + 90);
  // also drop options another option beats on time, transfers and walking at
  // once, by a wide margin (a near alternative is still worth offering)
  const beats = (a, b) => a.totalMin <= b.totalMin - 30 && a.transfers < b.transfers && a.walkM <= b.walkM;
  const keep = list.filter((o) => o.totalMin <= limit && !list.some((p) => p !== o && beats(p, o)));
  list.splice(0, list.length, ...keep);
}

/**
 * Whether a trip returns to an island it already left.
 * @param {TripOption} o
 */
export function revisitsIsland(o) {
  const seq = [];
  for (const l of o.legs || []) for (const e of [l.from, l.to]) {
    const isl = islandOf(e.coord);
    if (isl && seq.at(-1) !== isl) seq.push(isl);
  }
  return new Set(seq).size < seq.length;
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
  // A fare badge is meaningful only when every itinerary has a complete,
  // comparable estimate. Incomplete or explicitly unverified listings cannot
  // win a nominal lowest-fare comparison.
  if (list.length > 1 && list.every((o) => o.fare?.complete && o.fare?.comparable !== false && Number.isFinite(o.fare.amount))) {
    const cheapest = list.reduce((a, b) => (b.fare.amount < a.fare.amount ? b : a));
    cheapest.labels.push('cheapest');
  }
}
