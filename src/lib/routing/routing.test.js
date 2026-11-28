import { describe, it, expect } from 'vitest';
import { buildGraph, planTrip, legFare, parseDurationMin } from './index.js';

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
  it('adds reverse patterns for bidirectional (PTv1) and unmapped-return routes', () => {
    const g2 = buildGraph([route('v1', ['a1', 'a2'], { direction: 'both', ptVersion: 1 }), route('ow', ['b1', 'b2'], { reverseMapped: false })], stops);
    const pats = g2.patterns.map((p) => [p.routeId, p.reversed, p.assumed]);
    expect(pats).toEqual([['v1', false, false], ['v1', true, false], ['ow', false, false], ['ow', true, true]]);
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
    expect(opt.fare).toEqual({ amount: null, complete: false });
  });
  it('respects one-way patterns (cannot ride a mapped one-way route backwards)', () => {
    const opts = planTrip(g, { coord: P(0.02, 0.0005) }, { coord: P(0, 0.0005) }).filter((o) => o.signature !== 'walk');
    expect(opts).toEqual([]);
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
  it('flags assumed reverse trips', () => {
    const g2 = buildGraph([route('ow', ['a1', 'a2', 'a3'], { reverseMapped: false })], stops);
    const [opt] = planTrip(g2, { coord: P(0.02, 0) }, { coord: P(0, 0) }).filter((o) => o.signature !== 'walk');
    expect(opt.legs.find((l) => l.type === 'ride').assumed).toBe(true);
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
  const mon = (hh, mm = 0) => new Date(2026, 10, 30, hh, mm); // Monday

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

  it('labels options by what they are best at', () => {
    const mk = (sig, totalMin, transfers, walkM) => ({ signature: sig, totalMin, transfers, walkM, labels: [] });
    const list = [mk('a', 30, 2, 400), mk('b', 35, 0, 600), mk('c', 40, 1, 100)];
    labelOptions(list);
    expect(list.map((x) => x.labels)).toEqual([['fastest'], ['fewest-transfers'], ['least-walking']]);
  });
});
