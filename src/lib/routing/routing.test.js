import { describe, it, expect } from 'vitest';
import { buildGraph, planTrip, legFare, parseDurationMin } from './index.js';
import { pruneDetours } from './planner.js';
import fs from 'node:fs';

// Synthetic network near Cebu. 0.001° ≈ 110 m.
const X = 123.9, Y = 10.3;
const P = (dx, dy) => [X + dx, Y + dy];
const stop = (id, c) => ({ id, name: id.toUpperCase(), coord: c, derived: false, routeIds: ['x'], source: { type: 'osm' }, lastVerified: null });

function route(id, stopIds, extra = {}) {
  return {
    id, groupId: id, code: id.toUpperCase(), name: id, from: null, to: null, mode: 'jeep_traditional', modeSource: 'tag',
    operator: null, network: null, direction: 'outbound', reverseMapped: true, ptVersion: 2, geometry: [],
    stops: stopIds.map((s) => ({ stopId: s, role: 'stop' })), stopDistM: null, stopsSource: 'osm', fare: null,
    schedule: null, notes: [], lengthKm: 0, bbox: [0, 0, 0, 0], source: { type: 'osm' }, lastVerified: null, ...extra,
  };
}

const stops = [
  stop('a1', P(0, 0)), stop('a2', P(0.01, 0)), stop('a3', P(0.02, 0)),
  stop('b1', P(0.0203, 0)), stop('b2', P(0.0203, 0.01)), stop('b3', P(0.0203, 0.02)),
  stop('far', P(0.05, 0.05)),
];
const A = route('a', ['a1', 'a2', 'a3']);
const B = route('b', ['b1', 'b2', 'b3']);

describe('graph', () => {
  const g = buildGraph([A, B], stops);
  it('creates walking links only between nearby stops', () => {
    const a3 = g.stopIndex.get('a3');
    const walks = g.adj[a3].filter((e) => e.kind === 'walk').map((e) => g.stops[e.to].id);
    expect(walks).toEqual(['b1']);
    const far = g.stopIndex.get('far');
    expect(g.adj[far].filter((e) => e.kind === 'walk')).toEqual([]);
  });
  it('does not add a reverse pattern when the opposite direction is mapped separately', () => {
    expect(g.patterns.filter((p) => p.routeId === 'a').length).toBe(1);
  });
  it('does not infer PTv1 passenger directions or reverse an unmapped return', () => {
    const g2 = buildGraph([route('v1', ['a1', 'a2'], { direction: 'both', ptVersion: 1, stopsSource: 'derived' }), route('ow', ['b1', 'b2'], { reverseMapped: false })], stops);
    const pats = g2.patterns.map((p) => [p.routeId, p.reversed, p.assumed]);
    expect(pats).toEqual([['ow', false, false]]);
  });

  it('excludes unsequenced non-ferry combined routes even when protocol metadata is absent', () => {
    for (const id of ['22I', '21D-odd', '21D-even']) {
      const graph = buildGraph([route(id, ['a1', 'a2'], { direction: 'both', ptVersion: null, stopsSource: 'derived' })], stops);
      expect(graph.patterns).toEqual([]);
    }
  });

  it('splits a land route at disconnected geometry components instead of making a ride jump', () => {
    const gappy = route('gappy', ['a1', 'a2', 'b2', 'b3'], {
      geometry: [[P(0, 0), P(0.01, 0)], [P(0.0203, 0.01), P(0.0203, 0.02)]],
    });
    const graph = buildGraph([gappy], stops);
    expect(graph.patterns.filter((p) => p.routeId === 'gappy').map((p) => p.stopIdx.map((i) => graph.stops[i].id)))
      .toEqual([['a1', 'a2'], ['b2', 'b3']]);
    const options = planTrip(graph, { coord: P(0.01, 0) }, { coord: P(0.0203, 0.01) });
    expect(options.filter((o) => o.legs.some((l) => l.type === 'ride'))).toEqual([]);
  });

  it('does not make geometry-sampled bus points available for boarding', () => {
    const coach = route('coach', ['a1', 'a2', 'a3'], {
      mode: 'provincial_bus',
      stops: [
        { stopId: 'a1', role: 'stop' },
        { stopId: 'a2', role: 'derived' },
        { stopId: 'a3', role: 'stop' },
      ],
    });
    const g = buildGraph([coach], stops);
    const pattern = g.patterns.find((p) => p.routeId === 'coach');
    expect(pattern.stopIdx.map((i) => g.stops[i].id)).toEqual(['a1', 'a3']);
    expect(g.adj[g.stopIndex.get('a2')]).toEqual([]);
  });

  it('keeps sampled boarding points available for local jeepney routes', () => {
    const jeep = route('jeep', ['a1', 'a2', 'a3'], {
      stopsSource: 'mixed',
      geometry: [[P(0, 0), P(0.01, 0), P(0.02, 0)]],
      stops: [
        { stopId: 'a1', role: 'stop' },
        { stopId: 'a2', role: 'derived' },
        { stopId: 'a3', role: 'stop' },
      ],
    });
    const g = buildGraph([jeep], stops);
    expect(g.patterns.find((p) => p.routeId === 'jeep').stopIdx.map((i) => g.stops[i].id)).toEqual(['a1', 'a2', 'a3']);
  });
});

describe('real dataset routing regression', () => {
  const read = (name) => JSON.parse(fs.readFileSync(new URL(`../../../public/data/${name}.json`, import.meta.url), 'utf8'));
  const routes = read('routes'); const transitStops = read('stops'); const places = read('places');
  const origin = transitStops.find((s) => s.name === 'Colon Obelisk');
  const destination = places.find((p) => p.name === 'Cebu IT Park Transport Terminal');
  const candidates = planTrip(buildGraph(routes, transitStops), origin, destination);

  it('does not use the Bacolod–Cebu provincial service as a downtown local boarding route', () => {
    expect(origin.coord[0]).toBeGreaterThan(123.89);
    expect(origin.coord[0]).toBeLessThan(123.92);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.flatMap((o) => o.legs).filter((l) => l.type === 'ride').map((l) => l.routeId))
      .not.toContain('osm-r15029535');
  });

  it('does not board the Bacolod–Cebu route at geometry-sampled points on an ambiguous Colon locality', () => {
    const ambiguousColon = { coord: [123.76149, 10.21989], name: 'Colon' };
    const candidates = planTrip(buildGraph(routes, transitStops), ambiguousColon, destination);
    expect(candidates.flatMap((o) => o.legs).filter((l) => l.type === 'ride').map((l) => l.routeId))
      .not.toContain('osm-r15029535');
  });

  it('does not treat unsequenced PTv1 sampled route locations as confirmed ride patterns', () => {
    const graph = buildGraph(routes, transitStops);
    const unsequenced = routes.filter((route) => route.ptVersion === 1 && route.direction === 'both' && route.stopsSource === 'derived');
    expect(unsequenced.map((route) => route.code)).toEqual(expect.arrayContaining(['12L', '17B', '12G', '17C', '17D']));
    expect(graph.patterns.some((pattern) => unsequenced.some((route) => route.id === pattern.routeId))).toBe(false);
  });

  it('does not use legacy combined 22I or 21D derived samples as directional passenger patterns', () => {
    const graph = buildGraph(routes, transitStops);
    const combined = routes.filter((route) => ['22I', '21D odd', '21D even'].includes(route.code));
    expect(combined).toHaveLength(3);
    expect(combined.every((route) => route.direction === 'both' && route.stopsSource === 'derived')).toBe(true);
    expect(graph.patterns.some((pattern) => combined.some((route) => route.id === pattern.routeId))).toBe(false);
  });
});

describe('planTrip', () => {
  const g = buildGraph([A, B], stops);
  it('finds a transfer trip with walking link', () => {
    const [opt] = planTrip(g, { coord: P(-0.001, 0), name: 'Origin' }, { coord: P(0.0203, 0.021), name: 'Dest' });
    const rides = opt.legs.filter((l) => l.type === 'ride');
    expect(rides.map((r) => r.routeId)).toEqual(['a', 'b']);
    expect(opt.transfers).toBe(1);
    expect(rides[0].from.stopId).toBe('a1');
    expect(rides[0].to.stopId).toBe('a3');
    expect(rides[1].from.stopId).toBe('b1');
    expect(opt.legs[0].type).toBe('walk');
    expect(opt.legs.at(-1).type).toBe('walk');
    expect(opt.fare).toEqual({ amount: null, complete: false, comparable: false });
  });
  it('respects one-way patterns (cannot ride a mapped one-way route backwards)', () => {
    const opts = planTrip(g, { coord: P(0.02, 0.0005) }, { coord: P(0, 0.0005) }).filter((o) => o.signature !== 'walk');
    expect(opts).toEqual([]);
  });
  it('returns only a zero-distance walk when origin and destination are identical', () => {
    const opts = planTrip(g, { coord: P(0, 0), name: 'Same place' }, { coord: P(0, 0), name: 'Same place' });
    expect(opts).toHaveLength(1);
    expect(opts[0].legs).toEqual([{ type: 'walk', from: { coord: P(0, 0), name: 'Same place' }, to: { coord: P(0, 0), name: 'Same place' }, distM: 0, min: 0 }]);
  });
  it('keeps a reported partial fare visible but marks the journey total incomplete and incomparable', () => {
    const partialFare = route('partial-fare', ['a1', 'a2'], {
      fare: { amount: 960, complete: false, comparisonEligible: false },
    });
    const graph = buildGraph([partialFare], stops);
    const option = planTrip(graph, { coord: P(0, 0) }, { coord: P(0.01, 0) }).find((item) => item.legs.some((leg) => leg.type === 'ride'));
    expect(option?.fare).toEqual({ amount: 960, complete: false, comparable: false });
    expect(option?.legs.find((leg) => leg.type === 'ride')).toMatchObject({ fare: 960, fareComplete: false, fareComparable: false });
  });
  it('prefers a direct route over a transfer when a penalty applies', () => {
    const D = route('d', ['a1', 'b3'], { stopDistM: [0, 4200] }); // a bit longer, no transfer
    const g2 = buildGraph([A, B, D], stops);
    const opts = planTrip(g2, { coord: P(0, 0) }, { coord: P(0.0203, 0.02) });
    expect(opts[0].signature).toBe('d');
    expect(opts.map((o) => o.signature)).toContain('a>b'); // still offered as an alternative
    const g3 = buildGraph([A, B, D], stops, { transferPenalty: 0 });
    expect(planTrip(g3, { coord: P(0, 0) }, { coord: P(0.0203, 0.02) }).length).toBeGreaterThanOrEqual(2);
  });
  it('offers a walk-only option for short trips', () => {
    const opts = planTrip(g, { coord: P(0, 0) }, { coord: P(0.005, 0) });
    expect(opts.some((o) => o.signature === 'walk')).toBe(true);
  });
  it('filters by allowed modes', () => {
    const opts = planTrip(g, { coord: P(0, 0) }, { coord: P(0.0203, 0.02) }, { modes: ['ferry'] });
    expect(opts.filter((o) => o.signature !== 'walk')).toEqual([]);
  });
  it('does not offer a one-way return without a mapped opposite direction', () => {
    const g2 = buildGraph([route('ow', ['a1', 'a2', 'a3'], { reverseMapped: false })], stops);
    const [opt] = planTrip(g2, { coord: P(0.02, 0) }, { coord: P(0, 0) }).filter((o) => o.signature !== 'walk');
    expect(opt).toBeUndefined();
  });

  it('allows an exact mapped ferry stop outside broad land coverage without inventing last-mile access', () => {
    const ports = [
      { id: 'p1', name: 'Pier outside coverage', coord: [0, 0], derived: false, routeIds: ['f'], source: { type: 'osm' }, lastVerified: null },
      { id: 'p2', name: 'Remote port', coord: [0.1, 0], derived: false, routeIds: ['f'], source: { type: 'osm' }, lastVerified: null },
    ];
    const ferry = route('f', ['p1', 'p2'], { mode: 'ferry', direction: 'both', from: 'Pier', to: 'Remote port' });
    const graph = buildGraph([ferry], ports);
    const options = planTrip(graph, { coord: ports[0].coord }, { coord: ports[1].coord });
    expect(options.some((o) => o.legs.some((l) => l.type === 'ride' && l.routeId === 'f'))).toBe(true);
    expect(graph.adj[graph.stopIndex.get('p1')].filter((e) => e.kind === 'walk')).toEqual([]);
  });
});

describe('fares & durations', () => {
  it('computes distance-based fares from a tagged formula', () => {
    const fare = { amount: 13, currency: 'PHP', text: '', formula: { base: 13, baseKm: 4, perKm: 1.8 }, source: {} };
    expect(legFare(fare, 3000)).toBe(13);
    expect(legFare(fare, 6000)).toBe(16.5); // 13 + 2 × 1.8 = 16.6 → nearest ₱0.25
    expect(legFare(null, 5000)).toBeNull();
    // LTFRB traditional PUJ, effective 2026-09-28: ₱14 first 4 km + ₱2.00/km
    const puj = { amount: 14, currency: 'PHP', text: '', formula: { base: 14, baseKm: 4, perKm: 2 }, source: {} };
    expect(legFare(puj, 4000)).toBe(14);
    expect(legFare(puj, 7000)).toBe(20);
  });
  it('parses OSM duration tags', () => {
    expect(parseDurationMin('01:30')).toBe(90);
    expect(parseDurationMin('08:30:00')).toBe(510);
    expect(parseDurationMin(null)).toBeNull();
  });
});

describe('time-aware planning', async () => {
  const { trafficAt, labelOptions } = await import('./index.js');
  const mon = (hh, mm = 0) => new Date(Date.UTC(2026, 10, 30, hh - 8, mm)); // Monday, Manila time

  it('applies rush-hour traffic to road legs only', () => {
    expect(trafficAt(mon(8)).factor).toBe(1.5);
    expect(trafficAt(mon(13)).factor).toBe(1);
    expect(trafficAt(mon(23)).factor).toBe(0.8);
    expect(trafficAt(null).factor).toBe(1);
    const g = buildGraph([A, B], stops);
    const q = [{ coord: P(0, 0) }, { coord: P(0.0203, 0.02) }];
    const noon = planTrip(g, ...q, { departAt: mon(13) })[0];
    const rush = planTrip(g, ...q, { departAt: mon(8) })[0];
    expect(rush.totalMin).toBeGreaterThan(noon.totalMin);
    expect(rush.legs.find((l) => l.type === 'ride').traffic).toBe('morning rush hour');
    expect(noon.arriveAt.getTime()).toBeGreaterThan(mon(13).getTime());
  });

  it('waits for the next scheduled departure', () => {
    const ferry = route('f', ['a1', 'a3'], { mode: 'ferry', stopDistM: [0, 2000], schedule: { openingHours: 'Mo 15:00', interval: null, duration: '00:30' } });
    const g = buildGraph([ferry], stops);
    const [opt] = planTrip(g, { coord: P(0, 0) }, { coord: P(0.02, 0) }, { departAt: mon(14) }).filter((o) => o.signature !== 'walk');
    const leg = opt.legs.find((l) => l.type === 'ride');
    expect(leg.waitMin).toBe(60);
    expect(leg.departure).toMatch(/Next departure 15:00/);
    expect(leg.min).toBeCloseTo(30, 0); // OSM duration, no traffic factor
  });

  it('does not recommend a scheduled service whose next mapped departure is more than a day away', () => {
    const ferry = route('f', ['a1', 'a3'], { mode: 'ferry', schedule: { openingHours: 'Mo 06:00', interval: null, duration: '01:00' } });
    const graph = buildGraph([ferry], stops);
    const options = planTrip(graph, { coord: P(0, 0) }, { coord: P(0.02, 0) }, { departAt: mon(7) });
    expect(options.filter((o) => o.signature !== 'walk')).toEqual([]);
  });

  it('keeps traffic estimates in Manila time even when the host is UTC', () => {
    const manilaMorning = new Date('2026-11-30T00:00:00.000Z');
    expect(trafficAt(manilaMorning)).toEqual({ factor: 1.5, label: 'morning rush hour' });
  });

  it('labels options by what they are best at', () => {
    const mk = (sig, totalMin, transfers, walkM) => ({ signature: sig, totalMin, transfers, walkM, labels: [] });
    const list = [mk('a', 30, 2, 400), mk('b', 35, 0, 600), mk('c', 40, 1, 100)];
    labelOptions(list);
    expect(list.map((x) => x.labels)).toEqual([['fastest'], ['fewest-transfers'], ['least-walking']]);
  });

  it('labels the cheapest option only when every fare is complete', () => {
    const complete = [
      { signature: 'a', totalMin: 30, transfers: 0, walkM: 300, fare: { amount: 24, complete: true }, labels: [] },
      { signature: 'b', totalMin: 35, transfers: 0, walkM: 300, fare: { amount: 18, complete: true }, labels: [] },
    ];
    labelOptions(complete);
    expect(complete[1].labels).toContain('cheapest');
    const partial = complete.map((o) => ({ ...o, labels: [], fare: { ...o.fare, complete: false } }));
    labelOptions(partial);
    expect(partial.some((o) => o.labels.includes('cheapest'))).toBe(false);
    const incomparable = complete.map((o) => ({ ...o, labels: [], fare: { ...o.fare, comparable: false } }));
    labelOptions(incomparable);
    expect(incomparable.some((o) => o.labels.includes('cheapest'))).toBe(false);
  });
});

describe('cross-island trips', () => {
  // land route from a1 (11 km inland) to a5, a pier 3.3 km south of a5, and a ferry to a pier ~41 km away
  const st = (id, c, routeIds, name = id.toUpperCase()) => ({ id, name, coord: c, derived: false, routeIds, source: { type: 'osm' }, lastVerified: null });
  const isl = [
    st('a1', P(0, 0.1), ['a']), st('a2', P(0.02, 0.006), ['a']), st('a3', P(0.02, 0.004), ['a']),
    st('a4', P(0.02, 0.002), ['a']), st('a5', P(0.02, 0), ['a']),
    st('pa', P(0.02, -0.03), ['f'], 'Home Pier'), st('pb', P(0.02, -0.4), ['f'], null),
  ];
  const land = route('a', ['a1', 'a2', 'a3', 'a4', 'a5'], { direction: 'both', ptVersion: 2 });
  const ferry = route('f', ['pa', 'pb'], { mode: 'ferry', direction: 'both', ptVersion: 2, from: 'Home', to: 'Faraway' });
  const g = buildGraph([land, ferry], isl);

  it('links a pier to land stops on its own island only', () => {
    const local = (id) => g.adj[g.stopIndex.get(id)].filter((e) => e.kind === 'local').map((e) => g.stops[e.to].id);
    expect(g.island[g.stopIndex.get('pa')]).toBe('cebu');
    expect(g.island[g.stopIndex.get('pb')]).toBe('bohol');
    expect(local('pa')).toContain('a5');
    expect(local('pa')).not.toContain('a1'); // only the pier's nearest land stops
    expect(local('pb')).toEqual([]); // no Bohol land stops here, and never Cebu's
  });

  it('includes the land ride, the ride to the pier, the crossing and the ride from the far pier', () => {
    const [opt] = planTrip(g, { coord: P(0, 0.101) }, { coord: P(0.02, -0.43), name: 'Town' });
    expect(opt.legs.map((l) => l.type)).toEqual(['walk', 'ride', 'local', 'ride', 'local']);
    const [, jeep, toPier, crossing, onward] = opt.legs;
    expect(jeep.routeId).toBe('a');
    expect(toPier.to.stopId).toBe('pa');
    expect(crossing.routeId).toBe('f');
    expect(crossing.to.name).toBe('Faraway'); // unnamed pier named after the sailing's end
    expect(onward.to.name).toBe('Town');
    expect(onward.from.name).toBe('Faraway'); // same pier, same name
    expect(opt.walkM).toBeLessThan(200); // local rides are not walking
    expect(opt.fare.complete).toBe(false);
  });

  it('works in the other direction', () => {
    const [opt] = planTrip(g, { coord: P(0.02, -0.43) }, { coord: P(0, 0.101) });
    expect(opt.legs.map((l) => l.type)).toEqual(['local', 'ride', 'local', 'ride', 'walk']);
  });
});

describe('pruneDetours', () => {
  const o = (totalMin, transfers, walkM) => ({ totalMin, transfers, walkM });
  it('drops options far slower than the fastest', () => {
    const list = [o(158, 1, 700), o(750, 4, 700)];
    pruneDetours(list);
    expect(list).toEqual([o(158, 1, 700)]);
  });
  it('drops options beaten on time, transfers and walking', () => {
    const list = [o(355, 1, 1900), o(457, 4, 2500), o(300, 3, 2600), o(370, 2, 2000)];
    pruneDetours(list);
    expect(list).toEqual([o(355, 1, 1900), o(300, 3, 2600), o(370, 2, 2000)]); // a near alternative stays
  });
});

describe('boardable', () => {
  it('leaves highway sea segments out of plans', () => {
    const hw = route('hw', ['a1', 'a2'], { mode: 'ferry', network: 'ph:nhn' });
    expect(buildGraph([hw], stops).patterns).toEqual([]);
    expect(buildGraph([route('sv', ['a1', 'a2'], { mode: 'ferry' })], stops).patterns.length).toBe(1);
  });
});
