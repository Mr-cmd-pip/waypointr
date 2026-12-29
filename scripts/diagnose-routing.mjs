import fs from 'node:fs';
import path from 'node:path';
import { accessStops, buildGraph, planTrip } from '../src/lib/routing/index.js';
import { searchLocations } from '../src/lib/search.js';
import { haversine } from '../src/lib/geo.js';
import { DEFAULTS } from '../src/lib/routing/config.js';
const root = path.resolve(import.meta.dirname, '..');
const load = (n) => JSON.parse(fs.readFileSync(path.join(root, `public/data/${n}.json`), 'utf8'));
const routes = load('routes'); const stops = load('stops'); const places = load('places'); const landmarks = load('landmarks');
const index = [...places, ...landmarks, ...stops.filter((s) => s.name && !s.derived)];
const oldFrom = /** @type {import('../src/lib/routing/planner.js').Endpoint} */ ({ name: 'Colon', coord: /** @type {[number, number]} */ ([123.76149, 10.21989]) });
const trueFrom = stops.find((s) => s.name === 'Colon Obelisk');
const to = places.find((p) => p.name === 'Cebu IT Park Transport Terminal');
const routeById = new Map(routes.map((r) => [r.id, r]));
const legacyRoutes = routes.map((r) => ({ ...r, stops: r.stops.map((s) => ({ ...s, role: s.role === 'derived' ? 'stop' : s.role })) }));
const legacyGraph = buildGraph(legacyRoutes, stops);
const currentGraph = buildGraph(routes, stops);
const legacy = planTrip(legacyGraph, oldFrom, to);
const corrected = planTrip(currentGraph, trueFrom, to);
const summarize = (option) => {
  if (!option) return null;
  const walk = option.legs.filter((l) => l.type === 'walk').reduce((s, l) => s + l.distM, 0);
  const walkMin = walk / currentGraph.opts.walkSpeed;
  const ride = option.legs.filter((l) => l.type === 'ride').reduce((s, l) => s + l.min, 0);
  const wait = option.legs.filter((l) => l.type === 'ride').reduce((s, l) => s + l.waitMin, 0);
  const boardings = option.legs.filter((l) => l.type === 'ride').length;
  const assumedPenalty = option.legs.filter((l) => l.type === 'ride' && l.assumed).length * currentGraph.opts.assumedReversePenalty;
  const boardPenalty = option.transfers * currentGraph.opts.transferPenalty;
  return {
    minutes: option.totalMin, transfers: option.transfers, walkMeters: walk,
    fare: option.fare,
    score: { walkMinutes: walkMin, walkWeight: currentGraph.opts.walkWeight, weightedWalk: walkMin * currentGraph.opts.walkWeight, rideMinutes: ride, waits: wait, boardings, boardPenalties: boardPenalty, assumedDirectionPenalties: assumedPenalty, totalDijkstraCost: walkMin * currentGraph.opts.walkWeight + ride + wait + boardPenalty + assumedPenalty },
    legs: option.legs.map((l) => l.type === 'ride' ? { type: l.type, routeId: l.routeId, route: routeById.get(l.routeId)?.name, mode: routeById.get(l.routeId)?.mode, mappedDirection: routeById.get(l.routeId)?.direction, reversed: l.reversed, assumed: l.assumed, board: { name: l.from.name, coord: l.from.coord, derived: l.from.derived }, alight: { name: l.to.name, coord: l.to.coord, derived: l.to.derived }, rideMeters: l.distM, rideMinutes: l.min, waitMinutes: l.waitMin, farePHP: l.fare } : { type: l.type, from: l.from.name, to: l.to.name, meters: l.distM, minutes: l.min }),
  };
};
const ceres = routeById.get('osm-r15029535');
const originDerived = ceres.stops.map((ref) => stops.find((s) => s.id === ref.stopId)).filter((s) => s?.derived).map((s) => ({ id: s.id, name: s.name, coord: s.coord, metersFromWrongColon: Math.round(haversine(oldFrom.coord, s.coord)) })).filter((s) => s.metersFromWrongColon <= 1000);
const explicit = ceres.stops.map((ref) => stops.find((s) => s.id === ref.stopId)).filter((s) => s && !s.derived).map((s) => ({ name: s.name, coord: s.coord, metersFromWrongColon: Math.round(haversine(oldFrom.coord, s.coord)) }));
const origins = accessStops(currentGraph, oldFrom.coord).map((x) => ({ stop: stops[x.stop].name, id: stops[x.stop].id, meters: Math.round(x.dist), derived: stops[x.stop].derived, routes: stops[x.stop].routeIds.filter((id) => routeById.has(id)).map((id) => routeById.get(id).name) }));
const consideredMap = new Map();
for (const access of accessStops(currentGraph, oldFrom.coord)) {
  const stop = stops[access.stop];
  for (const id of stop.routeIds.filter((routeId) => routeById.has(routeId))) {
    const route = routeById.get(id);
    const patterns = currentGraph.patterns.filter((p) => p.routeId === id);
    const canBoardHere = patterns.some((p) => p.stopIdx.includes(access.stop) && p.stopIdx.indexOf(access.stop) < p.stopIdx.length - 1);
    if (!consideredMap.has(id) || consideredMap.get(id).meters > access.dist) consideredMap.set(id, { id, name: route.name, code: route.code, mode: route.mode, direction: route.direction, meters: Math.round(access.dist), accessStop: stop.name, accessStopId: stop.id, derived: stop.derived, canBoardHere, eligibleStops: patterns.flatMap((p) => p.stopIdx.map((i) => stops[i].name || stops[i].id)) });
  }
}
const report = {
  generatedAt: new Date().toISOString(),
  input: { ambiguousQuery: 'Colon', legacyFixtureAnchor: oldFrom, searchTopHits: searchLocations(index, 'Colon', 8).map((x) => ({ name: x.name, coord: x.coord, kind: x.kind, detail: x.detail })), correctedDowntownAnchor: { name: trueFrom.name, coord: trueFrom.coord }, destination: { name: to.name, coord: to.coord } },
  rootCause: [
    'The old scenario helper used the first exact landmark named “Colon”, at [123.76149, 10.21989], not Colon Street in central Cebu. “Colon Street” has no exact local dataset entry; Colon Obelisk is a nearby mapped downtown stop.',
    'Graph construction treated every route ref, including geometry-sampled role=derived points, as a boarding/alighting stop for provincial buses. Ceres relation osm-r15029535 therefore had a synthetic “near Tuyan” point 756 m from the wrong Colon anchor. Its true explicit stops are Bacolod City South Departures and Cebu South Bus Terminal; it has no explicit intermediate passenger stops.',
    'The synthetic boarding point connected the Bacolod–Cebu route to the Cebu South terminal and then CEBRT. The route itself was directionally traversed as mapped; the false boarding eligibility and wrong place anchor created the anomaly.'
  ],
  candidateTrace: { nearWrongAnchor: origins.slice(0, 20), routesConsideredAtAccessStops: [...consideredMap.values()].sort((a, b) => a.meters - b.meters), rejectedCandidates: [...consideredMap.values()].filter((r) => !r.canBoardHere), ceresDerivedWithinOneKm: originDerived, ceresExplicitStops: explicit, ceresRoute: { id: ceres.id, from: ceres.from, to: ceres.to, mode: ceres.mode, direction: ceres.direction, lengthKm: ceres.lengthKm, sourceUrl: ceres.source.url, stopsSource: ceres.stopsSource } },
  legacyTopThree: legacy.slice(0, 3).map(summarize),
  correctedDowntownTopThree: corrected.slice(0, 3).map(summarize),
  eligibilityPolicy: { derivedLocalBoardingModes: ['jeep_traditional', 'jeep_modern'], derivedEndpointOnlyModes: ['ferry'], excludedDerivedModes: ['city_bus', 'provincial_bus'], rationale: 'Sampled geometry is not proof of passenger stops. Local jeepney pickup points remain usable as estimates; ferry endpoints remain landing points; derived bus points are excluded.' },
  rankingConfig: { walkSpeedMPerMin: DEFAULTS.walkSpeed, walkWeight: DEFAULTS.walkWeight, boardPenaltyMinutes: DEFAULTS.transferPenalty, assumedReversePenaltyMinutes: DEFAULTS.assumedReversePenalty, transferRadiusM: DEFAULTS.transferRadius },
  uncertainty: 'All routes and travel times remain unverified against current operators. Correcting the graph prevents this false local boarding; it does not verify the remaining 13B/CEBRT options.'
};
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
else {
  console.log('Legacy top option:', Math.round(legacy[0]?.totalMin || 0), 'min,', legacy[0]?.transfers, 'transfer(s),', legacy[0]?.legs.filter((l) => l.type === 'ride').map((l) => l.routeId).join(' → '));
  console.log('Correct downtown top option:', Math.round(corrected[0]?.totalMin || 0), 'min,', corrected[0]?.transfers, 'transfer(s),', corrected[0]?.legs.filter((l) => l.type === 'ride').map((l) => l.routeId).join(' → '));
}
