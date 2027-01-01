import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { buildGraph, planTrip } from '../src/lib/routing/index.js';
import { haversine } from '../src/lib/geo.js';
import { islandOf } from '../src/lib/regions.js';

const root = path.resolve(import.meta.dirname, '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, `public/data/${file}.json`), 'utf8'));
const routes = read('routes');
const stops = read('stops');
const places = read('places');
const landmarks = read('landmarks');
const graph = buildGraph(routes, stops);
const routeById = graph.routes;
const seed = 0x57a921;
let state = seed >>> 0;
const random = (n) => {
  state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
  return (state >>> 0) % n;
};
const points = [...places, ...landmarks, ...stops]
  .filter((x) => Array.isArray(x.coord) && x.coord.length === 2 && x.coord.every(Number.isFinite))
  .map((x) => ({ id: x.id, name: x.name || x.id, coord: x.coord, derived: Boolean(x.derived), routeIds: x.routeIds || [] }));
const explicit = points.filter((x) => !x.derived);
const byIsland = new Map();
for (const point of explicit) {
  const island = islandOf(point.coord);
  if (!island) continue;
  if (!byIsland.has(island)) byIsland.set(island, []);
  byIsland.get(island).push(point);
}
const islandGroups = [...byIsland.values()].filter((group) => group.length);
const allModes = [...new Set(routes.map((r) => r.mode))];
const modes = [null, ['jeep_traditional'], ['city_bus', 'provincial_bus'], ['ferry'], allModes];
/** @type {('minimum'|'balanced'|'extended')[]} */
const preferences = ['minimum', 'balanced', 'extended'];
const departureValues = ['2026-11-30T07:30', '2026-12-06T14:00', '2026-11-30T22:00'];
const depart = (s) => {
  const [date, time] = s.split('T');
  return new Date(`${date}T${time}:00+08:00`);
};
const errors = [];
const timings = [];
const cases = [];
const categories = Object.create(null);
const memoryStart = process.memoryUsage().heapUsed;

function validPoint(point) {
  return Array.isArray(point) && point.length === 2 && Number.isFinite(point[0]) && Number.isFinite(point[1])
    && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
}

for (let i = 0; i < 500; i++) {
  let origin = explicit[random(explicit.length)];
  let destination;
  let category;
  if (i % 10 === 0) {
    destination = origin;
    category = 'identical';
  } else if (i % 10 === 1) {
    destination = { name: `${origin.name} nearby`, coord: [origin.coord[0] + 0.001 * (random(3) + 1), origin.coord[1] - 0.001 * (random(3) + 1)] };
    category = 'nearby';
  } else if (i % 10 === 2) {
    destination = points[random(points.length)];
    category = islandOf(origin.coord) && islandOf(destination.coord) && islandOf(origin.coord) !== islandOf(destination.coord) ? 'cross-island' : 'random-dataset-pair';
  } else if (i % 10 === 3) {
    const route = i === 3 ? routes.find((r) => !r.geometry?.length) : routes[random(routes.length)];
    const refs = route.stops.map((x) => graph.stopIndex.get(x.stopId)).filter((x) => x !== undefined);
    const a = refs.length ? graph.stops[refs[0]] : null;
    const b = refs.length ? graph.stops[refs.at(-1)] : null;
    destination = a && b ? { name: b.name || route.to || b.id, coord: b.coord } : points[random(points.length)];
    category = route.geometry?.length ? 'route-endpoint-pair' : 'missing-or-empty-geometry';
    if (a) origin = { id: a.id, name: a.name || route.from || a.id, coord: a.coord, derived: a.derived, routeIds: a.routeIds };
  } else if (i % 10 === 7 && islandGroups.length > 1) {
    const fromIsland = islandGroups[random(islandGroups.length)];
    const toGroups = islandGroups.filter((group) => islandOf(group[0].coord) !== islandOf(fromIsland[0].coord));
    const toIsland = toGroups[random(toGroups.length)];
    origin = fromIsland[random(fromIsland.length)];
    destination = toIsland[random(toIsland.length)];
    category = 'cross-island';
  } else {
    destination = points[random(points.length)];
    category = 'random-dataset-pair';
  }
  categories[category] = (categories[category] || 0) + 1;
  const tripModes = modes[i % modes.length];
  const walkingPreference = preferences[i % preferences.length];
  const departure = depart(departureValues[i % departureValues.length]);
  const diagnostics = [];
  const start = performance.now();
  try {
    const options = planTrip(graph, { name: origin.name, coord: origin.coord }, { name: destination.name, coord: destination.coord }, {
      modes: tripModes,
      walkingPreference,
      departAt: departure,
      maxOptions: 5,
    });
    const elapsedMs = performance.now() - start;
    timings.push(elapsedMs);
    cases.push({
      index: i,
      origin: `${origin.name} [${origin.id || 'synthetic'}]`,
      destination: `${destination.name} [${destination.id || 'synthetic'}]`,
      originCoord: origin.coord,
      destinationCoord: destination.coord,
      departure: departure.toISOString(),
      walkingPreference,
      modes: tripModes || ['all'],
      elapsedMs,
      nodesPopped: diagnostics.reduce((n, run) => n + Number(run.popped || 0), 0),
      edgesExamined: diagnostics.reduce((n, run) => n + Number(run.examinedEdges || 0), 0),
      successfulRelaxations: diagnostics.reduce((n, run) => n + Number(run.successfulRelaxations || 0), 0),
      queuePushes: diagnostics.reduce((n, run) => n + Number(run.queuePushes || 0), 0),
      stalePops: diagnostics.reduce((n, run) => n + Number(run.stale || 0), 0),
      heapPeak: Math.max(0, ...diagnostics.map((run) => Number(run.peakHeap || 0))),
      searches: diagnostics.length,
      candidates: options.length,
      transfers: options.length ? Math.min(...options.map((option) => option.transfers)) : null,
      result: options.length ? 'candidate' : 'no candidate',
      _origin: origin,
      _destination: destination,
      _tripModes: tripModes,
      _departure: departure,
    });
    for (const [optionIndex, option] of options.entries()) {
      const where = `case ${i}, option ${optionIndex}, ${origin.id || origin.name} → ${destination.id || destination.name}`;
      const fail = (message) => errors.push(`${where}: ${message}`);
      if (!Number.isFinite(option.totalMin) || option.totalMin < 0) fail(`invalid duration ${option.totalMin}`);
      if (!Number.isFinite(option.walkM) || option.walkM < 0) fail(`invalid walk distance ${option.walkM}`);
      if (!Number.isInteger(option.transfers) || option.transfers < 0) fail(`invalid transfer count ${option.transfers}`);
      if (option.fare.amount != null && (!Number.isFinite(option.fare.amount) || option.fare.amount < 0)) fail(`invalid fare ${option.fare.amount}`);
      const rides = option.legs.filter((leg) => leg.type === 'ride');
      const hasLocal = option.legs.some((leg) => leg.type === 'local');
      const fareIsComplete = rides.length > 0 && !hasLocal && rides.every((leg) => leg.fare != null && leg.fareComplete);
      if (option.fare.complete !== fareIsComplete) fail(`fare completeness mismatch: ${option.fare.complete} vs ${fareIsComplete}`);
      const fareIsComparable = fareIsComplete && rides.every((leg) => leg.fareComparable);
      if (option.fare.comparable !== fareIsComparable) fail(`fare comparability mismatch: ${option.fare.comparable} vs ${fareIsComparable}`);
      if (tripModes?.length && rides.some((leg) => !tripModes.includes(routeById.get(leg.routeId)?.mode))) fail('ride mode violates filter');
      for (const [legIndex, leg] of option.legs.entries()) {
        if (!validPoint(leg.from.coord) || !validPoint(leg.to.coord)) fail(`invalid leg coordinates at ${legIndex}`);
        for (const key of ['min', 'distM']) if (leg[key] != null && (!Number.isFinite(leg[key]) || leg[key] < 0)) fail(`invalid ${key} at leg ${legIndex}`);
        if (leg.type === 'ride') {
          const route = routeById.get(leg.routeId);
          if (!route) fail(`unknown route ${leg.routeId}`);
          if (leg.assumed) fail(`unsupported assumed reverse ${leg.routeId}`);
          if (leg.reversed && route?.direction !== 'both') fail(`reverse direction not mapped bidirectionally ${leg.routeId}`);
          if (leg.fare != null && (!Number.isFinite(leg.fare) || leg.fare < 0)) fail(`invalid ride fare ${leg.fare}`);
        }
        if (leg.type === 'walk' && islandOf(leg.from.coord) !== islandOf(leg.to.coord)) fail('walking leg crosses recognized island boundary');
        const next = option.legs[legIndex + 1];
        if (next && leg.type === next.type && leg.type === 'walk' && haversine(leg.to.coord, next.from.coord) < 1 && haversine(leg.from.coord, next.to.coord) < 1) fail('duplicate consecutive walking instructions');
      }
    }
  } catch (error) {
    errors.push(`case ${i}, ${origin.name} → ${destination.name}: ${error?.stack || error}`);
  }
}

const sorted = [...timings].sort((a, b) => a - b);
const q = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
const median = q(0.5);
const p95 = q(0.95);
const p99 = q(0.99);
const max = sorted.at(-1);
const slowest = [...cases].sort((a, b) => b.elapsedMs - a.elapsedMs).slice(0, 50);
for (const c of slowest) {
  const diagnostics = [];
  const options = planTrip(graph, { name: c._origin.name, coord: c._origin.coord }, { name: c._destination.name, coord: c._destination.coord }, {
    modes: c._tripModes, walkingPreference: c.walkingPreference, departAt: c._departure, maxOptions: 5, diagnostics,
  });
  c.nodesPopped = diagnostics.reduce((n, run) => n + Number(run.popped || 0), 0);
  c.edgesExamined = diagnostics.reduce((n, run) => n + Number(run.examinedEdges || 0), 0);
  c.successfulRelaxations = diagnostics.reduce((n, run) => n + Number(run.successfulRelaxations || 0), 0);
  c.queuePushes = diagnostics.reduce((n, run) => n + Number(run.queuePushes || 0), 0);
  c.stalePops = diagnostics.reduce((n, run) => n + Number(run.stale || 0), 0);
  c.heapPeak = Math.max(0, ...diagnostics.map((run) => Number(run.peakHeap || 0)));
  c.searches = diagnostics.length;
  c.candidates = options.length;
  c.transfers = options.length ? Math.min(...options.map((option) => option.transfers)) : null;
  c._candidateTransfers = options.map((option) => option.transfers);
}
const memoryDelta = (process.memoryUsage().heapUsed - memoryStart) / 1024 ** 2;
const report = `# Routing stress test\n\nGenerated ${new Date().toISOString()}. Deterministic offline invariant test; seed \`0x${seed.toString(16)}\`, ${timings.length} origin/destination combinations, ${routes.length} routes, ${stops.length} stops. No result is a real-world service verification.\n\n## Sampling\n\n| Combination family | Count |\n|---|---:|\n${Object.entries(categories).map(([name, count]) => `| ${name} | ${count} |`).join('\n')}\n\nRuns rotate through 5 mode filters (all, jeepney, bus, ferry, all modes), 3 walking preferences, and Monday morning, Sunday afternoon, and Monday late-night departure times. Inputs include identical points, short synthetic near-point offsets, route endpoint pairs, randomized records from the existing place/landmark/stop dataset, cross-island cases where sampled, and routes without geometry. The PRNG is xorshift32.\n\n## Timing and memory\n\n- Median plan calculation: ${median.toFixed(3)} ms\n- p95: ${p95.toFixed(3)} ms\n- p99: ${p99.toFixed(3)} ms\n- Worst observed: ${max.toFixed(3)} ms\n- Approximate process heap delta: ${memoryDelta.toFixed(2)} MiB (GC is not forced; not a leak measurement)\n\n## Invariants\n\n- Exceptions: ${errors.filter((x) => x.includes(': Error:') || x.includes(': TypeError:')).length}\n- Invalid/negative duration, distance, fare, coordinates, fare-completeness mismatch, filtered mode, unsupported reverse, cross-island walk, or duplicate adjacent walk violations: ${errors.length}\n${errors.length ? `\n\n\`\`\`text\n${errors.slice(0, 100).join('\n')}\n\`\`\`\n` : '\nAll measured algorithmic invariants passed. This does not verify route operation, exact boarding permissions, transfer accessibility, or geographic truth.\n'}`;
fs.writeFileSync(path.join(root, 'ROUTING_STRESS_TEST.md'), report);
const slowRows = ['| # | Origin → destination | ms | dijkstra runs | nodes popped | edges examined | stale pops | candidates | result |', '|---:|---|---:|---:|---:|---:|---:|---:|---|', ...slowest.map((c) => `| ${c.index} | ${c.origin.replaceAll('|', '\\|')} → ${c.destination.replaceAll('|', '\\|')} | ${c.elapsedMs.toFixed(2)} | ${c.searches} | ${c.nodesPopped} | ${c.edgesExamined} | ${c.stalePops} | ${c.candidates} | ${c.result} |`)];
fs.appendFileSync(path.join(root, 'ROUTING_STRESS_TEST.md'), `\n## 50 slowest cases\n\nExpanded coordinates, filters, preferences and operation counts are in \`ROUTING_TAIL_LATENCY.csv\`. These are complete planner wall times including access-stop lookup, Dijkstra profiles and itinerary construction.\n\n${slowRows.join('\n')}\n`);
const csvEscape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const csv = ['index,origin,destination,origin_lnglat,destination_lnglat,departure_iso,walking_preference,modes,elapsed_ms,dijkstra_runs,nodes_popped,edges_examined,priority_queue_pushes,successful_relaxations,stale_pops,peak_heap,candidates,candidate_transfers,result', ...slowest.map((c) => [c.index, c.origin, c.destination, JSON.stringify(c.originCoord), JSON.stringify(c.destinationCoord), c.departure, c.walkingPreference, c.modes.join('|'), c.elapsedMs.toFixed(3), c.searches, c.nodesPopped, c.edgesExamined, c.queuePushes, c.successfulRelaxations, c.stalePops, c.heapPeak, c.candidates, c._candidateTransfers?.join('|') || '', c.result].map(csvEscape).join(','))].join('\n');
fs.writeFileSync(path.join(root, 'ROUTING_TAIL_LATENCY.csv'), `${csv}\n`);
console.log(`Routing stress: ${timings.length} cases; median ${median.toFixed(2)} ms; p95 ${p95.toFixed(2)} ms; p99 ${p99.toFixed(2)} ms; max ${max.toFixed(2)} ms; ${errors.length} invariant violations.`);
if (errors.length) process.exitCode = 1;
