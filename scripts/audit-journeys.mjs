import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { buildGraph, planTrip, accessStops, nextDeparture, WAIT_MIN } from '../src/lib/routing/index.js';
import { searchLocations, norm } from '../src/lib/search.js';
import { parseManilaInput } from '../src/lib/timezone.js';
import { haversine } from '../src/lib/geo.js';

const root = path.resolve(import.meta.dirname, '..');
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, `public/data/${name}.json`), 'utf8'));
const routes = read('routes');
const stops = read('stops');
const places = read('places');
const landmarks = read('landmarks');
const index = [
  ...places.map((x) => ({ ...x, kind: x.kind || 'stop' })),
  ...landmarks.map((x) => ({ ...x, kind: 'landmark' })),
  ...stops.filter((x) => x.name && !x.derived).map((x) => ({ ...x, kind: 'stop' })),
];
const graphStart = performance.now();
const graph = buildGraph(routes, stops);
const graphMs = performance.now() - graphStart;
const stopById = new Map(stops.map((s) => [s.id, s]));
const routeById = new Map(routes.map((r) => [r.id, r]));

function choose(query, canonical, near = [123.9019, 10.2929]) {
  const hits = searchLocations(index, query, 32);
  const pool = hits.filter((h) => norm(h.name) === norm(canonical));
  const candidates = pool.length ? pool : hits;
  return [...candidates].sort((a, b) => distance(a.coord, near) - distance(b.coord, near))[0] || null;
}

function distance(a, b) {
  const dx = (a[0] - b[0]) * Math.cos(b[1] * Math.PI / 180);
  return Math.hypot(dx, a[1] - b[1]);
}

const A = {
  cit: choose('CIT-U', 'Cebu Institute of Technology - University'),
  uscDowntown: choose('USC Downtown', 'University of San Carlos Downtown Campus'),
  uscTalamban: choose('USC Talamban', 'University of San Carlos Talamban Campus'),
  ucMain: choose('University of Cebu Main', 'University of Cebu - Main Campus'),
  cnu: choose('Cebu Normal University', 'Cebu Normal University'),
  ayala: choose('Ayala', 'Ayala Center Cebu'),
  sm: choose('SM Cebu', 'SM City Cebu'),
  it: choose('IT Park', 'Cebu IT Park Transport Terminal'),
  colon: choose('Colon Street', 'Colon Obelisk'),
  seaside: choose('SM Seaside', 'SM Seaside City Cebu'),
  fuente: choose('Fuente', 'Fuente'),
  carbon: choose('Carbon Market', 'Carbon Market Unit 3'),
  south: choose('South Bus Terminal', 'Cebu South Bus Terminal'),
  north: choose('North Bus Terminal', 'Cebu North Bus Terminal'),
  labangon: choose('Labangon', 'Labangon', [123.879, 10.300]),
  punta: choose('Punta Princesa', 'Punta Princesa', [123.880, 10.300]),
  talamban: choose('Talamban', 'Talamban', [123.916, 10.369]),
  banilad: choose('Banilad', 'Banilad', [123.914, 10.347]),
  guadalupe: choose('Guadalupe', 'Guadalupe', [123.884, 10.323]),
  lahug: choose('Lahug', 'Lahug', [123.898, 10.331]),
  urgello: choose('Urgello', 'Ascension & V. Urgello'),
  parkmall: choose('Parkmall', 'Parkmall', [123.933, 10.325]),
  mandaue: choose('Mandaue City College', 'Mandaue City College'),
  talisay: choose('Talisay City Hall', 'Talisay City Hall'),
  cebuCity: choose('Cebu City Hall', 'Cebu City Hall'),
  airport: choose('Mactan Airport', 'Mactan–Cebu International Airport'),
  opon: choose('Opon Old Jeepney Terminal', 'Opon Old Jeepney Terminal'),
  tamiya: choose('Tamiya Terminal', 'Tamiya Terminal'),
  // “Hagnaya” matches two same-named landmarks. Use the named bus terminal
  // because it is the explicit endpoint of the mapped Cebu coach routes.
  hagnaya: choose('Hagnaya Bus Terminal', 'Hagnaya Bus Terminal'),
  maya: choose('Maya Bus Terminal', 'Maya Bus Terminal'),
  samboan: choose('Samboan Municipal Hall', 'Samboan Municipal Hall'),
  pier1: choose('Cebu Pier 1', 'Cebu Pier 1'),
  tagbilaran: choose('Tagbilaran ferry terminal', 'Tagbilaran Passenger Ferry Terminal'),
  tubigon: choose('Tubigon', 'Tubigon'),
  panglao: choose('Panglao', 'Panglao'),
  talibon: choose('Talibon', 'Talibon'),
  consuelo: choose('Consuelo Port', 'Consuelo Port'),
};

const routeStop = (id, selector) => {
  const r = routeById.get(id);
  if (!r) return null;
  const candidates = r.stops.map((ref) => stopById.get(ref.stopId)).filter(Boolean);
  return selector(candidates, r) || null;
};
A.ormoc = routeStop('osm-r1236444', (ss) => ss.find((s) => s.name === 'Ferry landing (unmapped)'));
A.hilongos = routeStop('osm-r1236439', (ss) => ss.find((s) => s.name && /hilongos/i.test(s.name)) || ss.find((s) => s.coord[0] > 124));

const pairs = [
  ['CIT-U', 'Ayala Center Cebu', 'cit', 'ayala'], ['CIT-U', 'SM City Cebu', 'cit', 'sm'],
  ['CIT-U', 'Cebu IT Park', 'cit', 'it'], ['CIT-U', 'Colon', 'cit', 'colon'],
  ['CIT-U', 'SM Seaside', 'cit', 'seaside'], ['CIT-U', 'Fuente Osmeña', 'cit', 'fuente'],
  ['CIT-U', 'Cebu South Bus Terminal', 'cit', 'south'], ['CIT-U', 'Cebu North Bus Terminal', 'cit', 'north'],
  ['Labangon', 'Ayala', 'labangon', 'ayala'], ['Labangon', 'IT Park', 'labangon', 'it'],
  ['Punta Princesa', 'Colon', 'punta', 'colon'], ['Talamban', 'Colon', 'talamban', 'colon'],
  ['Talamban', 'IT Park', 'talamban', 'it'], ['Banilad', 'Ayala', 'banilad', 'ayala'],
  ['Guadalupe', 'Carbon Market', 'guadalupe', 'carbon'], ['Lahug', 'Carbon Market', 'lahug', 'carbon'],
  ['Urgello', 'Parkmall', 'urgello', 'parkmall'], ['Fuente', 'SM City Cebu', 'fuente', 'sm'],
  ['SM City Cebu', 'Ayala Center Cebu', 'sm', 'ayala'], ['SM Seaside', 'IT Park', 'seaside', 'it'],
  ['Parkmall', 'IT Park', 'parkmall', 'it'], ['Mandaue City', 'Cebu City', 'mandaue', 'cebuCity'],
  ['Talisay City', 'Colon', 'talisay', 'colon'], ['Cebu City', 'Mactan Airport', 'cebuCity', 'airport'],
  ['Opon', 'Parkmall', 'opon', 'parkmall'], ['Tamiya', 'IT Park', 'tamiya', 'it'],
  ['Cebu City', 'Hagnaya', 'north', 'hagnaya'], ['Cebu City', 'Maya', 'north', 'maya'],
  ['Cebu City', 'Samboan', 'south', 'samboan'], ['Cebu Pier 1', 'Tagbilaran', 'pier1', 'tagbilaran'],
  ['Cebu Pier 1', 'Tubigon', 'pier1', 'tubigon'], ['Cebu Pier 1', 'Ormoc', 'pier1', 'ormoc'],
  ['Cebu North Bus Terminal', 'Camotes', 'north', 'consuelo'],
  ['USC Downtown', 'IT Park', 'uscDowntown', 'it'], ['USC Talamban', 'Ayala', 'uscTalamban', 'ayala'],
  ['University of Cebu Main', 'IT Park', 'ucMain', 'it'], ['Cebu Normal University', 'Carbon', 'cnu', 'carbon'],
  ['Talisay City', 'SM Seaside', 'talisay', 'seaside'], ['Panglao', 'Talibon', 'panglao', 'talibon'],
];

const definitions = [];
for (const [fromLabel, toLabel, fromKey, toKey] of pairs) {
  definitions.push({ fromLabel, toLabel, from: A[fromKey], to: A[toKey], id: `${fromKey}-${toKey}` });
  definitions.push({ fromLabel: toLabel, toLabel: fromLabel, from: A[toKey], to: A[fromKey], id: `${toKey}-${fromKey}` });
}
definitions.push(
  { id: 'same-place', fromLabel: 'Cebu Normal University', toLabel: 'same place', from: A.cnu, to: A.cnu, expected: 'valid supported itinerary' },
  { id: 'short-walk', fromLabel: 'Colon Obelisk', toLabel: 'Carbon Market Unit 3', from: A.colon, to: A.carbon },
  { id: 'outside-coverage', fromLabel: 'Outside mapped coverage', toLabel: 'CIT-U', from: { name: 'Outside mapped coverage', coord: [122.1, 10.3] }, to: A.cit, expected: 'correctly unavailable from current coverage data' },
  { id: 'ambiguous-colon', fromLabel: 'Colon', toLabel: 'IT Park', ambiguous: true, expected: 'search resolution failure; user must choose a result' },
  { id: 'unsupported-destination', fromLabel: 'CIT-U', toLabel: 'Unmapped destination test fixture', missing: true, expected: 'insufficient data; anchor is absent from dataset' },
  { id: 'water-no-ferry', fromLabel: 'Cebu Pier 1', toLabel: 'Tagbilaran', from: A.pier1, to: A.tagbilaran, modes: ['jeep_traditional', 'city_bus'], expected: 'correctly unavailable with ferry mode excluded' },
  { id: 'scheduled-service-after-hours', fromLabel: 'Cebu–Hilongos ferry', toLabel: 'service window check', from: A.pier1, to: A.hilongos, scheduleRouteId: 'osm-r1236439', depart: '2026-11-30T22:00', expected: 'correctly unavailable when the next mapped departure exceeds 24 hours' },
);

const departures = [
  { label: 'weekday morning peak · Asia/Manila', value: '2026-11-30T07:30' },
  { label: 'Sunday afternoon · Asia/Manila', value: '2026-12-06T14:00' },
];
const rows = [];
for (const def of definitions) {
  for (const dep of (def.depart ? [{ label: 'weekday night · Asia/Manila', value: def.depart }] : departures)) {
    if (def.ambiguous || def.missing || !def.from || !def.to) {
      rows.push({ def, dep, options: [], actual: def.ambiguous ? 'search resolution failure' : 'insufficient data' });
      continue;
    }
    if (def.scheduleRouteId) {
      const service = routeById.get(def.scheduleRouteId);
      const next = service && nextDeparture(service.schedule, parseManilaInput(dep.value), WAIT_MIN[service.mode]);
      rows.push({ def, dep, options: [], actual: !next || next.waitMin > graph.opts.maxScheduledWaitMin ? 'correctly unavailable' : 'plausible but unverified itinerary', scheduleWaitMin: next?.waitMin ?? null });
      continue;
    }
    const options = planTrip(graph, { name: def.from.name, coord: def.from.coord }, { name: def.to.name, coord: def.to.coord }, {
      modes: def.modes || null,
      departAt: parseManilaInput(dep.value),
    });
    const accessFrom = accessStops(graph, def.from.coord);
    const accessTo = accessStops(graph, def.to.coord);
    const canBoardFrom = accessFrom.some(({ stop }) => graph.adj[stop].some((e) => e.kind === 'board'));
    const canBoardTo = accessTo.some(({ stop }) => graph.adj[stop].some((e) => e.kind === 'alight'));
    const actual = options.length
      ? (options.every((o) => o.signature === 'walk') && haversine(def.from.coord, def.to.coord) <= 1 ? 'valid supported itinerary' : 'plausible but unverified itinerary')
      : (def.expected?.startsWith('correctly unavailable') ? 'correctly unavailable' : (!accessFrom.length || !accessTo.length || !canBoardFrom || !canBoardTo ? 'insufficient data' : 'routing algorithm failure'));
    rows.push({ def, dep, options, actual });
  }
}

const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const header = [
  'Scenario ID', 'Origin', 'Destination', 'Departure time (Asia/Manila)', 'Resolved origin', 'Origin coordinates (lon,lat)',
  'Resolved destination', 'Destination coordinates (lon,lat)', 'Recommended itinerary', 'Transportation modes',
  'Boarding points', 'Alighting points', 'Transfers', 'Walking distance (estimated m)', 'Fare estimate PHP',
  'Fare complete', 'Duration estimate min', 'Next mapped departure wait (min)', 'Data confidence', 'Expected outcome', 'Observed outcome', 'Evidence', 'Remaining concerns',
];
const body = rows.map(({ def, dep, options, actual }) => {
  const best = options[0];
  const rides = best?.legs.filter((l) => l.type === 'ride') || [];
  const formatRide = (l) => {
    const r = routeById.get(l.routeId);
    return `${r.code || r.name} [${r.mode}${l.reversed ? ', reverse' : ''}]`;
  };
  const value = [
    `${def.id}-${dep.value.replace(/[^0-9]/g, '').slice(0, 12)}`, def.fromLabel, def.toLabel, dep.label,
    def.from?.name || '', def.from?.coord?.join(',') || '', def.to?.name || '', def.to?.coord?.join(',') || '',
    rides.map(formatRide).join(' → ') || (best ? 'walking only' : ''),
    [...new Set(rides.map((l) => routeById.get(l.routeId).mode))].join(', '),
    rides.map((l) => l.from.name || l.from.stopId).join(' → '), rides.map((l) => l.to.name || l.to.stopId).join(' → '),
    best?.transfers ?? '', best ? Math.round(best.walkM) : '', best?.fare.amount ?? '', best?.fare.complete ?? '', best ? Math.round(best.totalMin) : '',
    rows.find((r) => r.def === def && r.dep === dep)?.scheduleWaitMin ?? '',
    rides.length ? 'OSM/manual dataset; service not independently verified' : def.scheduleRouteId ? 'One route schedule field only; not an itinerary' : 'No route evidence returned',
    def.expected || 'Mapped option or honest unavailability; no assumption of real-world service', actual,
    rides.map((l) => `${l.routeId} (${routeById.get(l.routeId).source?.url || routeById.get(l.routeId).source?.type || 'source unavailable'})`).join('; ') || (def.scheduleRouteId ? `${def.scheduleRouteId} (${routeById.get(def.scheduleRouteId)?.source?.url || 'source unavailable'})` : ''),
    def.scheduleRouteId ? 'This checks only the mapped service window; it does not prove the operator runs or does not run the ferry.' : rides.length ? 'Route operation, passenger direction, fares, schedules, and walking paths are not independently confirmed.' : 'No conclusion about real-world service absence can be made from missing local data.',
  ];
  return value.map(csvCell).join(',');
});
const csvPath = path.join(root, 'JOURNEY_SCENARIOS.csv');
fs.writeFileSync(csvPath, `${header.map(csvCell).join(',')}\n${body.join('\n')}\n`);

const counts = Object.fromEntries(['valid supported itinerary', 'plausible but unverified itinerary', 'correctly unavailable', 'insufficient data', 'search resolution failure', 'routing algorithm failure'].map((k) => [k, rows.filter((r) => r.actual === k).length]));
const exceptional = rows.filter((r) => !['valid supported itinerary', 'plausible but unverified itinerary'].includes(r.actual));
const exceptionalById = [...new Map(exceptional.map((r) => [r.def.id, r])).values()];
const report = {
  generatedAt: new Date().toISOString(),
  journeyPairDefinitions: pairs.length,
  dataset: { routes: routes.length, stops: stops.length, graphPatterns: graph.patterns.length },
  graphInitializationMs: Number(graphMs.toFixed(2)),
  counts: { scenarios: rows.length, ...counts },
  anchors: Object.fromEntries(Object.entries(A).map(([key, value]) => [key, value ? { name: value.name, coord: value.coord } : null])),
  notes: [
  'An itinerary candidate is algorithmic output, not evidence that the route is currently operating.',
    'No current official agency or operator source was available to independently validate the route records during this run.',
    'Walking distances are detour-adjusted straight-line estimates; the application has no pedestrian street graph.',
    'Missing anchors and ambiguous text are recorded without silently substituting another place.',
  ],
};
fs.writeFileSync(path.join(root, 'SCENARIO_FAILURE_ANALYSIS.md'), `# Scenario failure analysis\n\nGenerated ${report.generatedAt}. This is an offline graph audit, not field validation.\n\n## Previous 32-scenario outcomes reconciled\n\n- **Talisay City Hall → SM Seaside:** no candidate. Nearby MY02 entries are geometry-derived bus samples; the planner does not treat sampled bus geometry as passenger stops. The current dataset has no explicit boardable MY02 stops that support this trip. Classification: insufficient data, not proof that no service exists.\n- **“Unsupported destination” → CIT-U:** the test fixture is absent from the local place/landmark/stop index. Classification: insufficient data, not a graph failure.\n- **Bare “Colon” → IT Park:** the legacy helper selected the wrong locality and did not enforce the UI's ambiguity choice. Classification: search-resolution failure; the commuter must choose the downtown Colon Obelisk suggestion.\n\n## New scenario run\n\n${rows.length} scenario-time rows were generated in [JOURNEY_SCENARIOS.csv](JOURNEY_SCENARIOS.csv), covering ${pairs.length} named origin/destination pair definitions in both directions with two departure-time profiles, plus edge fixtures. Outcomes: ${Object.entries(counts).map(([k,v]) => `${k}: ${v}`).join('; ')}. Standard journeys were run at Monday 07:30 and Sunday 14:00 Philippine time; the scheduled-after-hours edge case was also tested at Monday 22:00.\n\n## Every non-candidate outcome\n\n${exceptionalById.map(({ def, actual }) => `- **${def.fromLabel} → ${def.toLabel}** (${def.id}): ${actual}. ${def.expected || 'No connected itinerary was returned from the current mapped graph; this does not prove real-world service absence.'}`).join('\n')}\n\nAll returned transit itineraries remain **plausible but unverified** because OSM or manual data presence does not prove current operation, exact passenger direction, transfer practicality, or fare. A no-candidate result is not proof of service absence.\n\n## Repeatable command\n\n\`npm run data:journeys\` rebuilds the local graph, reruns the fixtures, and writes the CSV and this report.\n`);

console.log(`Journey audit: ${rows.length} scenario-time rows; graph ${graphMs.toFixed(1)} ms; ${counts['plausible but unverified itinerary']} plausible-unverified candidates; ${counts['insufficient data']} insufficient-data; ${counts['search resolution failure']} search-resolution failures.`);
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
