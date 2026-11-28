/**
 * Smoke tests against the generated dataset in public/data (skipped if absent).
 * They catch pipeline regressions (e.g. walking radius or derived points broken)
 * that synthetic tests cannot.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { buildGraph, planTrip } from './index.js';

const dir = path.resolve(__dirname, '../../../public/data');
const has = existsSync(path.join(dir, 'routes.json'));
const load = (f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));

describe.skipIf(!has)('real dataset', () => {
  const routes = has ? load('routes.json') : [];
  const stops = has ? load('stops.json') : [];
  const places = has ? load('places.json') : [];
  const landmarks = has ? load('landmarks.json') : [];
  const g = has ? buildGraph(routes, stops) : null;
  const byId = new Map(routes.map((r) => [r.id, r]));
  const place = (re) => places.find((p) => re.test(p.name));
  const codes = (o) => o.legs.filter((l) => l.type === 'ride').map((l) => byId.get(l.routeId).code || byId.get(l.routeId).name);

  it('every record carries source and lastVerified fields', () => {
    for (const r of [...routes, ...places]) {
      expect(r.source?.type).toBeTruthy();
      expect('lastVerified' in r).toBe(true);
    }
    for (const s of [...stops, ...landmarks]) {
      expect(s.source?.type).toBeTruthy();
      expect('lastVerified' in s).toBe(true);
    }
  });

  it('Talamban → Colon finds a 13-series jeepney', () => {
    const tintay = place(/Tintay PUJ Terminal/);
    const opts = planTrip(g, { coord: tintay.coord }, { coord: [123.9005, 10.2955] }); // Colon St
    expect(opts.length).toBeGreaterThan(0);
    expect(opts.some((o) => codes(o).some((c) => /^13[BC]$/.test(c)))).toBe(true);
  });

  it('prices jeepney legs from the LTFRB matrix', () => {
    const tintay = place(/Tintay PUJ Terminal/);
    const opts = planTrip(g, { coord: tintay.coord }, { coord: [123.9005, 10.2955] });
    const leg = opts.flatMap((o) => o.legs).find((l) => l.type === 'ride' && byId.get(l.routeId).mode === 'jeep_traditional');
    const km = leg.distM / 1000;
    expect(leg.fare).toBeCloseTo(Math.round((14 + Math.max(0, km - 4) * 2) * 4) / 4, 2);
  });

  it('finds a trip that needs a transfer (Tamiya Terminal → IT Park)', () => {
    const from = place(/Tamiya Terminal/);
    const to = place(/Cebu IT Park Transport Terminal/);
    const opts = planTrip(g, { coord: from.coord }, { coord: to.coord });
    expect(opts.some((o) => o.transfers >= 1)).toBe(true);
  });

  it('plans a ferry trip from the Pier area', () => {
    const pier = place(/^Cebu Pier 1$/);
    const opts = planTrip(g, { coord: pier.coord }, { coord: [124.297, 10.637] }, { maxOptions: 3 }); // Consuelo Port, Camotes
    const modes = opts.flatMap((o) => o.legs.filter((l) => l.type === 'ride').map((l) => byId.get(l.routeId).mode));
    expect(modes).toContain('ferry');
  });
});
