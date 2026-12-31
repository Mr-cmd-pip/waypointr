import { describe, it, expect } from 'vitest';
import { directionVariants, resolveVariant, orderedStops, sliceLine, legLine, legPieces } from './routeView.js';
import { haversine } from './geo.js';
import fs from 'node:fs';

const stopById = new Map([
  ['c', { id: 'c', coord: [123.9019, 10.2929] }], // city centre
  ['t', { id: 't', coord: [123.91, 10.37] }],    // Talamban-ish
]);
const base = { stops: [{ stopId: 'c' }, { stopId: 't' }], from: 'Colon', to: 'Talamban', geometry: [] };

describe('directionVariants', () => {
  it('an explicitly bidirectional relation can be shown in both directions', () => {
    const v = directionVariants([{ ...base, id: 'r', direction: 'both', reverseMapped: true, ptVersion: 2, mode: 'jeep_traditional' }], stopById);
    expect(v.map((x) => [x.label, x.from, x.to, x.status])).toEqual([
      ['outbound', 'Colon', 'Talamban', 'same-relation'],
      ['inbound', 'Talamban', 'Colon', 'same-relation'],
    ]);
  });
  it('treats unsequenced PTv1 geometry as a combined overview, never a synthetic reverse', () => {
    const route = { ...base, id: '12l', direction: 'both', reverseMapped: true, ptVersion: 1, stopsSource: 'derived' };
    const variants = directionVariants([route], stopById);
    expect(variants).toHaveLength(1);
    expect(variants[0]).toMatchObject({ key: '12l', label: 'combined', status: 'combined', reversed: false });
    expect(resolveVariant(variants, '12l~rev')).toMatchObject({ key: '12l', reversed: false, status: 'combined' });
    expect(orderedStops(route, false, stopById).map((item) => item.stopId)).toEqual(['c', 't']);
  });
  it('treats PTv1 relations with named stop members as combined when direction is not established', () => {
    const route = { ...base, id: 'ptv1', direction: 'both', reverseMapped: true, ptVersion: 1, stopsSource: 'osm', mode: 'jeep_traditional' };
    expect(directionVariants([route], stopById).map((item) => item.status)).toEqual(['combined']);
  });
  it('does not synthesize directions for unsequenced legacy combined jeepney relations', () => {
    for (const id of ['22I', '21D-odd', '21D-even']) {
      const [variant] = directionVariants([{ ...base, id, direction: 'both', ptVersion: null, mode: 'jeep_traditional', stopsSource: 'derived' }], stopById);
      expect(variant).toMatchObject({ key: id, label: 'combined', status: 'combined', reversed: false });
    }
  });
  it('keeps 12L, 17B, 12G, 17C and 17D as combined overviews from their current data', () => {
    const routes = JSON.parse(fs.readFileSync(new URL('../../public/data/routes.json', import.meta.url), 'utf8'));
    const stops = JSON.parse(fs.readFileSync(new URL('../../public/data/stops.json', import.meta.url), 'utf8'));
    const byId = new Map(stops.map((stop) => [stop.id, stop]));
    for (const code of ['12L', '17B', '12G', '17C', '17D']) {
      const route = routes.find((item) => item.code === code);
      expect(route, `${code} route fixture exists`).toBeTruthy();
      expect(directionVariants([route], byId).map((item) => item.status)).toEqual(['combined']);
    }
  });
  it('unmapped returns are flagged', () => {
    const v = directionVariants([{ ...base, id: 'r', direction: 'outbound', reverseMapped: false }], stopById);
    expect(v.map((x) => x.status)).toEqual(['mapped', 'unmapped']);
  });
  it('two mapped relations give two variants and no synthetic reverse', () => {
    const v = directionVariants([
      { ...base, id: 'in', direction: 'inbound', reverseMapped: true, stops: [{ stopId: 't' }, { stopId: 'c' }] },
      { ...base, id: 'out', direction: 'outbound', reverseMapped: true },
    ], stopById);
    expect(v.map((x) => x.key)).toEqual(['out', 'in']);
  });
  it('defaults to a mapped variant even when an inferred reverse sorts first', () => {
    const variants = directionVariants([{ ...base, id: 'in', direction: 'inbound', reverseMapped: false }], stopById);
    expect(variants[0].status).toBe('unmapped');
    expect(resolveVariant(variants).key).toBe('in');
    expect(resolveVariant(variants, 'in~rev').status).toBe('unmapped');
  });
  it('keeps explicitly requested unmapped directions distinct', () => {
    const variants = directionVariants([{ ...base, id: 'only-inbound', direction: 'inbound', reverseMapped: false }], stopById);
    const chosen = resolveVariant(variants, 'only-inbound~rev');
    expect(chosen).toMatchObject({ key: 'only-inbound~rev', reversed: true, status: 'unmapped' });
  });
});

describe('leg geometry', () => {
  const line = [[0, 0], [0.01, 0], [0.02, 0]];
  it('slices a line by distance', () => {
    const s = sliceLine(line, 500, 1600);
    expect(haversine(s[0], [0, 0])).toBeCloseTo(500, -1);
    expect(haversine(s.at(-1), [0, 0])).toBeCloseTo(1600, -1);
  });
  it('follows the road geometry across segments and in either direction', () => {
    const bend = [[0, 0], [0.005, 0.002], [0.01, 0]]; // a curved street
    const other = [[1, 1], [1.01, 1]];
    const stops = new Map([['p', { coord: [0, 0] }], ['q', { coord: [0.01, 0] }]]);
    const r = { geometry: [other, bend], direction: 'both' };
    const fwd = legLine(r, { stopIds: ['p', 'q'] }, stops);
    expect(fwd.some(([x, y]) => x === 0.005 && y === 0.002)).toBe(true); // keeps the bend, not a chord
    const back = legLine(r, { stopIds: ['q', 'p'] }, stops);
    expect(back[0]).toEqual([0.01, 0]);
    expect(back.at(-1)).toEqual([0, 0]);
  });
  it('falls back to a straight hop only when no segment passes both stops', () => {
    const r = { geometry: [line], direction: 'outbound' };
    const far = new Map([['p', { coord: [5, 5] }], ['q', { coord: [5.01, 5] }]]);
    expect(legLine(r, { stopIds: ['p', 'q'] }, far)).toEqual([[5, 5], [5.01, 5]]);
  });
  it('marks long hops with no route line as gaps', () => {
    const near = [[0, 0], [0.01, 0]];
    const stops = new Map([['p', { coord: [0, 0] }], ['q', { coord: [0.01, 0] }], ['z', { coord: [0.05, 0] }]]);
    const pieces = legPieces({ geometry: [near], direction: 'outbound' }, { stopIds: ['p', 'q', 'z'] }, stops);
    expect(pieces.map((p) => p.kind)).toEqual(['ride', 'gap']);
    expect(pieces[1].coords).toEqual([[0.01, 0], [0.05, 0]]);
  });
});
