/**
 * Smoke tests against the generated dataset in public/data (skipped if absent).
 * They catch pipeline regressions (e.g. walking radius or derived points broken)
 * that synthetic tests cannot.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { buildGraph, planTrip } from './index.js';
import { regionOf, islandOf } from '../regions.js';
import { haversine } from '../geo.js';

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

  it('keeps the unverified OceanJet listing visible but out of fare comparisons', () => {
    const oceanJet = byId.get('man-bohol-oceanjet-ceb-tag');
    expect(oceanJet?.fare?.amount).toBe(960);
    expect(oceanJet?.fare?.complete).toBe(false);
    expect(oceanJet?.fare?.comparisonEligible).toBe(false);
  });

  it('keeps the dated CBRT fare matrix incomplete until the 2026 fare change is verified', () => {
    for (const id of ['osm-r20586938', 'osm-r20586939']) {
      expect(byId.get(id)?.fare?.complete).toBe(false);
      expect(byId.get(id)?.fare?.comparisonEligible).toBe(false);
    }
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

  it('cross-island trip includes the land legs and the crossing (Talamban → Tubigon)', () => {
    const tintay = place(/Tintay PUJ Terminal/);
    const opts = planTrip(g, { coord: tintay.coord }, { coord: [123.97, 9.953] }); // Tubigon, Bohol
    const modes = (o) => o.legs.filter((l) => l.type === 'ride').map((l) => byId.get(l.routeId).mode);
    expect(opts.some((o) => modes(o).includes('ferry') && modes(o).some((m) => m.startsWith('jeep')))).toBe(true);
  });

  it('does not force an unsupported Colon → Bantayan trip using sampled long-distance bus points', () => {
    const opts = planTrip(g, { coord: [123.9005, 10.2955] }, { coord: [123.799, 11.156] }); // Santa Fe
    const rides = opts.flatMap((o) => o.legs).filter((l) => l.type === 'ride');
    expect(rides.some((l) => byId.get(l.routeId).mode === 'provincial_bus' && l.from.derived)).toBe(false);
  });

  describe('Bohol', () => {
    const stopById = new Map(stops.map((s) => [s.id, s]));
    const added = routes.filter((r) => r.source.type === 'manual');
    const kinds = (o) => o.legs.map((l) => (l.type === 'ride' ? byId.get(l.routeId).mode : l.type));

    it('has hand-added routes, each citing sources', () => {
      expect(added.length).toBeGreaterThanOrEqual(8);
      for (const r of added) expect(r.source.urls?.length).toBeGreaterThan(0);
    });

    it('puts every stop of a Bohol land route on Bohol', () => {
      for (const r of added.filter((x) => x.mode !== 'ferry'))
        for (const s of r.stops) expect([r.id, islandOf(stopById.get(s.stopId).coord)]).toEqual([r.id, 'bohol']);
    });

    it('has no duplicate listed stops (different ids within 50 m)', () => {
      const listed = [...new Set(added.flatMap((r) => r.stops.filter((s) => s.role === 'stop').map((s) => s.stopId)))].map((id) => stopById.get(id));
      for (let i = 0; i < listed.length; i++)
        for (let j = i + 1; j < listed.length; j++)
          expect([listed[i].name, listed[j].name, haversine(listed[i].coord, listed[j].coord) >= 50]).toEqual([listed[i].name, listed[j].name, true]);
    });

    it('plans within Bohol (Panglao → Tagbilaran)', () => {
      const opts = planTrip(g, { coord: [123.7453, 9.5792] }, { coord: [123.8563, 9.6399] });
      expect(opts[0].legs.some((l) => l.type === 'ride' && byId.get(l.routeId).source.type === 'manual')).toBe(true);
    });

    it('plans Bohol → Cebu with the land legs and the crossing (Tagbilaran → Colon)', () => {
      const [o] = planTrip(g, { coord: [123.8563, 9.6399] }, { coord: [123.9005, 10.2955] });
      const k = kinds(o);
      expect(k).toContain('ferry');
      expect(k.indexOf('ferry')).toBeGreaterThan(0); // something gets you to the port…
      expect(k.slice(k.indexOf('ferry') + 1).some((m) => m.startsWith('jeep'))).toBe(true); // …and a jeepney on from Cebu's pier
      expect(regionOf(o.legs.at(-1).to.coord)).toBe('cebu');
    });

    it('plans a trip with a transfer (Panglao → Talibon)', () => {
      const opts = planTrip(g, { coord: [123.7453, 9.5792] }, { coord: [124.3268, 10.1508] }, { walkingPreference: 'extended' });
      expect(opts.length).toBeGreaterThan(0);
      expect(opts[0].transfers).toBeGreaterThanOrEqual(1);
    });

    it('never sails away and back (Tubigon port → Tagbilaran)', () => {
      const opts = planTrip(g, { coord: [123.9567, 9.9574] }, { coord: [123.8563, 9.6399] });
      expect(opts.length).toBeGreaterThan(0);
      for (const o of opts) expect(kinds(o)).not.toContain('ferry');
    });
  });

  it('drops roundabout crossings (Mandaue → Getafe)', () => {
    const opts = planTrip(g, { coord: [123.942, 10.333] }, { coord: [124.153, 10.148] });
    const best = Math.min(...opts.map((o) => o.totalMin));
    expect(opts.every((o) => o.totalMin <= Math.max(best * 2, best + 90))).toBe(true);
  });
});
