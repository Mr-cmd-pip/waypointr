import fs from 'node:fs';
import path from 'node:path';
import { buildGraph, planTrip } from '../src/lib/routing/index.js';
const root = path.resolve(import.meta.dirname, '..');
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, `public/data/${name}.json`), 'utf8'));
const routes = read('routes'); const stops = read('stops'); const places = read('places'); const landmarks = read('landmarks');
const legacyDerivedPolicy = process.argv.includes('--legacy-derived-stops');
const planningRoutes = legacyDerivedPolicy
  ? routes.map((route) => ({ ...route, stops: route.stops.map((stop) => ({ ...stop, role: stop.role === 'derived' ? 'stop' : stop.role })) }))
  : routes;
const graph = buildGraph(planningRoutes, stops);
const find = (name) => {
  const candidates = [...places, ...landmarks, ...stops.filter((s) => s.name && !s.derived)];
  return candidates.find((x) => x.name?.toLowerCase() === name.toLowerCase()) || null;
};
const scenarios = [
  ['CIT-U', 'Ayala Center Cebu', 'Cebu Institute of Technology - University', 'Ayala Center Cebu'],
  ['CIT-U', 'SM City Cebu', 'Cebu Institute of Technology - University', 'SM City Cebu'],
  ['CIT-U', 'Cebu IT Park', 'Cebu Institute of Technology - University', 'Cebu IT Park Transport Terminal'],
  // Use the downtown mapped stop as an explicit anchor; the bare landmark
  // string “Colon” resolves to a different place outside central Cebu.
  ['Colon Street', 'Cebu IT Park', 'Colon Obelisk', 'Cebu IT Park Transport Terminal'],
  ['Fuente Osmeña', 'SM Seaside City Cebu', 'Fuente', 'SM Seaside City Cebu'],
  ['Cebu South Bus Terminal', 'Cebu North Bus Terminal', 'Cebu South Bus Terminal', 'Cebu North Bus Terminal'],
  ['Mandaue City', 'Cebu City', 'Mandaue City College', 'Cebu City Hall'],
  ['Cebu City', 'Lapu-Lapu City', 'Cebu City Hall', 'Lapu-lapu City Hall Extension Office'],
  ['USC Downtown', 'Cebu IT Park', 'University of San Carlos Downtown Campus', 'Cebu IT Park Transport Terminal'],
  ['Cebu IT Park', 'USC Downtown', 'Cebu IT Park Transport Terminal', 'University of San Carlos Downtown Campus'],
  ['USC Talamban', 'Ayala Center Cebu', 'University of San Carlos Talamban Campus', 'Ayala Center Cebu'],
  ['University of Cebu Pardo', 'Fuente Osmeña', 'University of Cebu - Pardo & Talisay Campus', 'Fuente'],
  ['University of Cebu Main', 'Cebu IT Park', 'University of Cebu', 'Cebu IT Park Transport Terminal'],
  ['Cebu Normal University', 'Carbon Market', 'Cebu Normal University', 'Carbon Market Unit 3'],
  ['Carbon Market', 'Ayala Center Cebu', 'Carbon Market Unit 3', 'Ayala Center Cebu'],
  ['Ayala Center Cebu', 'Cebu IT Park', 'Ayala Center Cebu', 'Cebu IT Park Transport Terminal'],
  ['Cebu IT Park', 'Ayala Center Cebu', 'Cebu IT Park Transport Terminal', 'Ayala Center Cebu'],
  ['SM City Cebu', 'SM Seaside City Cebu', 'SM City Cebu', 'SM Seaside City Cebu'],
  ['SM Seaside City Cebu', 'Cebu IT Park', 'SM Seaside City Cebu', 'Cebu IT Park Transport Terminal'],
  ['Cebu North Bus Terminal', 'Cebu IT Park', 'Cebu North Bus Terminal', 'Cebu IT Park Transport Terminal'],
  ['Cebu IT Park', 'Cebu North Bus Terminal', 'Cebu IT Park Transport Terminal', 'Cebu North Bus Terminal'],
  ['Cebu South Bus Terminal', 'CIT-U', 'Cebu South Bus Terminal', 'Cebu Institute of Technology - University'],
  ['Talisay City', 'SM Seaside City Cebu', 'Talisay City Hall', 'SM Seaside City Cebu'],
  ['Airport', 'Cebu IT Park', 'Mactan–Cebu International Airport', 'Cebu IT Park Transport Terminal'],
  ['Cebu IT Park', 'Airport', 'Cebu IT Park Transport Terminal', 'Mactan–Cebu International Airport'],
  ['Mandaue City', 'Airport', 'Mandaue City College', 'Mactan–Cebu International Airport'],
  ['Short trip: Colon to Carbon', 'Colon Street', 'Colon Obelisk', 'Carbon Market Unit 3'],
  ['Same place', 'Cebu Normal University', 'Cebu Normal University', 'Cebu Normal University'],
  ['Unsupported destination', 'CIT-U', 'Cebu Institute of Technology - University', 'Unmapped destination test fixture'],
  ['Outside mapped area', 'Tagbilaran City', 'Tagbilaran City Hall', 'Cebu IT Park Transport Terminal'],
  ['Ambiguous “Colon” search', 'Cebu IT Park', 'Colon', 'Cebu IT Park Transport Terminal'],
  ['Cebu Pier 1', 'Tagbilaran ferry terminal', 'Cebu Pier 1', 'Tagbilaran Passenger Ferry Terminal'],
];
const result = scenarios.map(([labelFrom, labelTo, fromName, toName]) => {
  const from = find(fromName); const to = find(toName);
  if (!from || !to) return { from: labelFrom, to: labelTo, resolved: false, missing: [!from && fromName, !to && toName].filter(Boolean) };
  const options = planTrip(graph, { name: from.name, coord: from.coord }, { name: to.name, coord: to.coord }).slice(0, 3);
  return {
    from: labelFrom, to: labelTo, resolved: true, anchors: [from.name, to.name],
    candidates: options.map((o) => ({
      estimatedMinutes: Math.round(o.totalMin), transfers: o.transfers, walkingMeters: Math.round(o.walkM),
      estimatedFarePHP: o.fare?.amount ?? null, fareComplete: o.fare?.complete ?? false,
      rides: o.legs.filter((l) => l.type === 'ride').map((l) => {
        const route = routes.find((x) => x.id === l.routeId);
        return { id: l.routeId, code: route?.code || null, name: route?.name, mode: route?.mode, mappedDirection: route?.direction, reversePattern: l.reversed, assumedDirection: l.assumed, board: l.from.name, alight: l.to.name, boardDerived: l.from.derived, alightDerived: l.to.derived, farePHP: l.fare };
      }),
      legs: o.legs.map((l) => l.type === 'walk'
        ? { type: 'walk', from: l.from.name || 'origin', to: l.to.name || 'destination', meters: Math.round(l.distM) }
        : l.type === 'local'
          ? { type: 'local', from: l.from.name, to: l.to.name, meters: Math.round(l.distM), farePHP: null }
          : { type: 'ride', routeId: l.routeId, from: l.from.name, to: l.to.name }),
      serviceStatus: 'unconfirmed',
    })),
  };
});
const out = { generatedAt: new Date().toISOString(), policy: legacyDerivedPolicy ? 'legacy: all derived route points boardable' : 'current: mode-specific derived-stop eligibility', note: 'Static planner smoke test only. This is not field verification; times/fares are estimates, route data can be stale, and ambiguous labels were not silently substituted.', counts: { total: result.length, resolved: result.filter((x) => x.resolved).length, withOptions: result.filter((x) => x.resolved && x.candidates.length).length }, scenarios: result };
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 2));
else console.log(`${out.counts.withOptions}/${out.counts.total} scenarios returned planner candidates (${out.counts.resolved} anchor pairs resolved).`);
