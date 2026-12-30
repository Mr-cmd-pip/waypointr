import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import {
  classifyMode, extractCode, parseFare, parseEndpoints, stitchWays, stitchWaysTopologically, extractStops, placeKind, buildDataset,
} from './transform.js';
import { inCebu } from './cebu-geofence.js';

describe('classifyMode', () => {
  it('treats bus=share_taxi as a jeepney (PH OSM convention)', () => {
    expect(classifyMode({ route: 'bus', bus: 'share_taxi', ref: '06B' })).toEqual({ mode: 'jeep_traditional', modeSource: 'tag' });
  });
  it('recognises modern jeepney operators', () => {
    expect(classifyMode({ route: 'bus', operator: 'BEEP', ref: '06B' }).mode).toBe('jeep_modern');
  });
  it('recognises MyBus / provincial brands', () => {
    expect(classifyMode({ route: 'bus', brand: 'MyBus', ref: 'MY01' }).mode).toBe('city_bus');
    expect(classifyMode({ route: 'bus', operator: 'Vallacar Transit', name: 'Ceres Liner: Maya → Cebu City' }).mode).toBe('provincial_bus');
  });
  it('marks code-only guesses as inferred', () => {
    expect(classifyMode({ route: 'bus', ref: '10M' })).toEqual({ mode: 'jeep_traditional', modeSource: 'inferred' });
    expect(classifyMode({ route: 'bus' }, 120)).toEqual({ mode: 'provincial_bus', modeSource: 'inferred' });
  });
  it('ferries', () => expect(classifyMode({ route: 'ferry' }).mode).toBe('ferry'));
});

describe('extractCode', () => {
  it.each([
    [{ ref: '13C' }, '13C'],
    [{ ref: '01Kx' }, '01Kx'],
    [{ ref: 'MI-04A' }, 'MI-04A'],
    [{ ref: '21D odd' }, '21D odd'],
    [{ ref: 'CEBRT' }, 'CEBRT'],
    [{ ref: 'Ceres Liner' }, null],
    [{ ref: 'Jeepney 13B: Carbon - Ayala' }, '13B'],
  ])('%j → %s', (tags, code) => expect(extractCode(tags)).toBe(code));
});

describe('parseFare', () => {
  it('returns null when untagged (never invents a fare)', () => expect(parseFare({ fee: 'yes' }, {})).toBeNull());
  it('parses flat and formula fares', () => {
    expect(parseFare({ charge: '15 PHP' }, {}).amount).toBe(15);
    const f = parseFare({ charge: '13 PHP/4 km + 1.80 PHP/km' }, {});
    expect(f.formula).toEqual({ base: 13, baseKm: 4, perKm: 1.8 });
  });
});

describe('parseEndpoints', () => {
  it('prefers from/to tags', () => expect(parseEndpoints({ from: 'Colon', to: 'Talamban' })).toEqual({ from: 'Colon', to: 'Talamban' }));
  it('parses names with codes, arrows and via', () => {
    expect(parseEndpoints({ name: 'Jeepney 12L: Ayala - Escario - Labangon' })).toEqual({ from: 'Ayala', to: 'Labangon' });
    expect(parseEndpoints({ name: 'Chan Transit: Samboan → Cebu via Barili' })).toEqual({ from: 'Samboan', to: 'Cebu' });
  });
  it('ignores bogus from == to', () => expect(parseEndpoints({ from: 'Cebu', to: 'Cebu', name: 'Hilongos – Cebu' })).toEqual({ from: 'Hilongos', to: 'Cebu' }));
  it('returns nulls when nothing parseable', () => expect(parseEndpoints({ name: 'Jeepney 23', ref: '23' })).toEqual({ from: null, to: null }));
});

describe('stitchWays', () => {
  it('joins ordered ways, reversing where needed', () => {
    const segs = stitchWays([[[0, 0], [1, 0]], [[2, 0], [1, 0]], [[2, 0], [3, 0]]]);
    expect(segs).toEqual([[[0, 0], [1, 0], [2, 0], [3, 0]]]);
  });
  it('flips the first way when the second connects to its start', () => {
    expect(stitchWays([[[1, 0], [0, 0]], [[1, 0], [2, 0]]])).toEqual([[[0, 0], [1, 0], [2, 0]]]);
  });
  it('keeps gaps as separate segments (PTv1 unordered)', () => {
    expect(stitchWays([[[0, 0], [1, 0]], [[5, 5], [6, 5]]]).length).toBe(2);
  });
});

describe('stitchWaysTopologically', () => {
  it('reorders and reverses unordered ways using exact shared endpoints', () => {
    const ways = [[[2, 0], [3, 0]], [[1, 0], [0, 0]], [[2, 0], [1, 0]]];
    const [line] = stitchWaysTopologically(ways);
    expect(line).toHaveLength(4);
    expect(new Set(line.map(([x]) => x))).toEqual(new Set([0, 1, 2, 3]));
    expect(line.slice(1).every((point, index) => Math.abs(point[0] - line[index][0]) === 1)).toBe(true);
  });
  it('retains disconnected components without drawing connectors', () => {
    const result = stitchWaysTopologically([[[0, 0], [1, 0]], [[5, 5], [6, 5]]]);
    expect(result).toHaveLength(2);
    expect(result).toContainEqual([[0, 0], [1, 0]]);
    expect(result).toContainEqual([[5, 5], [6, 5]]);
  });
  it('splits branches into continuous trails sharing only the actual junction', () => {
    const result = stitchWaysTopologically([
      [[0, 0], [1, 0]], [[1, 0], [2, 0]], [[1, 0], [1, 1]],
    ]);
    expect(result).toHaveLength(2);
    expect(result.every((line) => line.length >= 2)).toBe(true);
    const pairs = result.flatMap((line) => line.slice(1).map((point, i) => [line[i], point].map(([x, y]) => `${x},${y}`).sort().join('|')));
    expect(pairs).toEqual(expect.arrayContaining(['0,0|1,0', '1,0|2,0', '1,0|1,1']));
  });
  it('preserves all input edge lengths and coordinate vertices', () => {
    const ways = [[[0, 0], [0.01, 0], [0.02, 0]], [[0.03, 0], [0.02, 0]]];
    const result = stitchWaysTopologically(ways);
    expect(result).toEqual([[[0, 0], [0.01, 0], [0.02, 0], [0.03, 0]]]);
  });
});

describe('12L generated dataset regression', () => {
  const routes = JSON.parse(fs.readFileSync(new URL('../../public/data/routes.json', import.meta.url), 'utf8'));
  const stops = JSON.parse(fs.readFileSync(new URL('../../public/data/stops.json', import.meta.url), 'utf8'));
  const route = routes.find((item) => item.id === 'osm-r3169782');
  it('keeps the corrected combined relation geometry and unique approximate pickup locations', () => {
    expect(route).toMatchObject({ ptVersion: 1, direction: 'both', stopsSource: 'derived', lengthKm: 14.2 });
    expect(route.geometry).toHaveLength(7);
    const coords = route.stops.map((item) => stops.find((stop) => stop.id === item.stopId).coord.join(','));
    expect(route.stops).toHaveLength(43);
    expect(new Set(coords).size).toBe(39);
  });
});

describe('extractStops', () => {
  const nodes = new Map([
    [1, { id: 1, lat: 10.3, lon: 123.9, tags: { highway: 'bus_stop', name: 'A' } }],
    [2, { id: 2, lat: 10.31, lon: 123.9, tags: { highway: 'bus_stop', name: 'B' } }],
    [3, { id: 3, lat: 10.32, lon: 123.9, tags: { highway: 'traffic_signals' } }],
    [4, { id: 4, lat: 10.31001, lon: 123.90001, tags: { public_transport: 'stop_position' } }],
  ]);
  it('PTv2: uses stop/platform roles and collapses stop+platform pairs', () => {
    const rel = { members: [
      { type: 'node', ref: 1, role: 'platform', lat: 10.3, lon: 123.9 },
      { type: 'node', ref: 4, role: 'stop', lat: 10.31001, lon: 123.90001 },
      { type: 'node', ref: 2, role: 'platform', lat: 10.31, lon: 123.9 },
      { type: 'way', ref: 9, role: '', geometry: [] },
    ] };
    const s = extractStops(rel, nodes);
    expect(s.map((x) => x.osmId)).toEqual([1, 4]);
    expect(s[1].name).toBe('B'); // name borrowed from the collapsed platform
  });
  it('PTv1: picks bus_stop nodes with empty/forward roles, ignores other nodes', () => {
    const rel = { members: [
      { type: 'node', ref: 1, role: '' }, { type: 'node', ref: 3, role: '' }, { type: 'node', ref: 2, role: 'forward' },
    ] };
    expect(extractStops(rel, nodes).map((x) => x.osmId)).toEqual([1, 2]);
  });
});

describe('placeKind / geofence', () => {
  it('classifies terminals and skips non-transit', () => {
    expect(placeKind({ amenity: 'bus_station', name: 'Cebu South Bus Terminal' })).toBe('bus_terminal');
    expect(placeKind({ man_made: 'pier', name: 'Cebu Pier 3' })).toBe('port');
    expect(placeKind({ amenity: 'restaurant', name: 'Pier One Grill' })).toBeNull();
    expect(placeKind({ landuse: 'port', name: 'Petron Mandaue Terminal' })).toBeNull();
  });
  it('geofence covers Cebu City, Mactan, Bantayan, Camotes but not Bohol', () => {
    expect(inCebu([123.8932, 10.3108])).toBe(true); // Fuente Osmeña
    expect(inCebu([123.98, 10.31])).toBe(true); // Mactan
    expect(inCebu([123.72, 11.17])).toBe(true); // Bantayan
    expect(inCebu([124.30, 10.64])).toBe(true); // Consuelo, Camotes
    expect(inCebu([123.96, 10.05])).toBe(false); // Tubigon, Bohol
  });
});

describe('buildDataset', () => {
  const way = (ref, pts) => ({ type: 'way', ref, role: '', geometry: pts.map(([lon, lat]) => ({ lon, lat })) });
  const raw = {
    routes: { osm3s: { timestamp_osm_base: '2026-01-01T00:00:00Z' }, elements: [
      { type: 'relation', id: 10, timestamp: '2025-05-01T00:00:00Z', tags: { type: 'route', route: 'bus', bus: 'share_taxi', ref: '99X', name: 'Alpha-Beta', 'public_transport:version': '2' },
        members: [way(1, [[123.89, 10.29], [123.90, 10.30], [123.91, 10.31]])] },
      { type: 'relation', id: 11, tags: { type: 'route', route: 'ferry', name: 'Negros only' },
        members: [way(2, [[123.0, 9.3], [123.1, 9.25]])] },
    ] },
    places: { elements: [] },
    landmarks: { elements: [{ type: 'node', id: 5, lat: 10.292, lon: 123.892, tags: { place: 'suburb', name: 'Alpha' } }] },
  };
  const d = buildDataset(raw);
  it('drops routes outside the covered regions', () => expect(d.routes.map((r) => r.id)).toEqual(['osm-r10']));
  it('derives labelled boarding points when no stops are mapped', () => {
    const r = d.routes[0];
    expect(r.stopsSource).toBe('derived');
    expect(r.stops.length).toBeGreaterThanOrEqual(2);
    const s = d.stops.find((x) => x.id === r.stops[0].stopId);
    expect(s.derived).toBe(true);
    expect(s.name).toBe('near Alpha');
    expect(r.notes.join(' ')).toMatch(/not official stops/);
  });
  it('labels a lone one-way relation and records provenance', () => {
    const r = d.routes[0];
    expect(r.direction).toBe('outbound');
    expect(r.reverseMapped).toBe(false);
    expect(r.fare).toBeNull();
    expect(r.source.url).toBe('https://www.openstreetmap.org/relation/10');
    expect(r.lastVerified).toBe('2025-05-01');
  });
});

describe('applyFareRules', async () => {
  const { applyFareRules } = await import('./transform.js');
  const rule = { id: 'r', mode: 'jeep_traditional', base: 14, baseKm: 4, perKm: 2, effective: '2026-09-28', label: 'LTFRB PUJ', supersedesOsmTags: true, sources: ['https://example.org'] };
  const stops = new Map([['a', { coord: [123.9, 10.3] }], ['b', { coord: [123.91, 10.31] }], ['x', { coord: [122.95, 10.67] }]]); // x = Bacolod
  const mk = (extra) => ({ mode: 'jeep_traditional', modeSource: 'tag', fare: null, notes: [], stops: [{ stopId: 'a' }, { stopId: 'b' }], ...extra });

  it('applies a mode rule with its source and date', () => {
    const r = mk();
    applyFareRules([r], [rule], stops);
    expect(r.fare.formula).toEqual({ base: 14, baseKm: 4, perKm: 2 });
    expect(r.fare.basis).toBe('mode-rule');
    expect(r.fare.effective).toBe('2026-09-28');
    expect(r.fare.source.url).toBe('https://example.org');
  });
  it('supersedes an older OSM tag but records it', () => {
    const r = mk({ fare: { text: '13 PHP/4 km + 1.80 PHP/km' } });
    applyFareRules([r], [rule], stops);
    expect(r.fare.amount).toBe(14);
    expect(r.notes.join(' ')).toMatch(/older fare.*13 PHP/);
  });
  it('keeps OSM tags when the rule does not supersede them', () => {
    const r = mk({ fare: { text: '13 PHP', amount: 13 } });
    applyFareRules([r], [{ ...rule, supersedesOsmTags: false }], stops);
    expect(r.fare.amount).toBe(13);
  });
  it('skips other modes, inter-island routes, and flags inferred modes', () => {
    const bus = mk({ mode: 'city_bus' });
    const inter = mk({ mode: 'provincial_bus', stops: [{ stopId: 'a' }, { stopId: 'x' }] });
    const inferred = mk({ modeSource: 'inferred' });
    applyFareRules([bus, inter, inferred], [rule, { ...rule, mode: 'provincial_bus', excludeInterIsland: true }], stops);
    expect(bus.fare).toBeNull();
    expect(inter.fare).toBeNull();
    expect(inter.notes.join(' ')).toMatch(/leaves Cebu/);
    expect(inferred.notes.join(' ')).toMatch(/inferred vehicle type/);
  });
  it('rejects rules without sources', () => {
    expect(() => applyFareRules([mk()], [{ ...rule, sources: [] }], stops)).toThrow(/sources/);
  });
});
