import { describe, it, expect } from 'vitest';
import { buildRoadGraph, roadPath, buildAddedRoutes } from './added-routes.js';

// A T-shaped road network in Bohol: west–east along lat 9.70, a spur north at lng 123.95.
const way = (pts) => ({ type: 'way', geometry: pts.map(([lon, lat]) => ({ lon, lat })) });
const roads = { elements: [
  way([[123.90, 9.70], [123.92, 9.70], [123.95, 9.70]]),
  way([[123.95, 9.70], [123.98, 9.70]]),
  way([[123.95, 9.70], [123.95, 9.74]]),
] };
const src = { type: 'osm', url: 'https://www.openstreetmap.org/node/1' };
const places = [{ id: 'pl-n1', name: 'West Terminal', coord: [123.9001, 9.7002], source: src, lastVerified: null }];
const landmarks = [
  { id: 'lm-n2', name: 'Junction Town', coord: [123.9502, 9.7001], source: src, lastVerified: null },
  { id: 'lm-n3', name: 'North Town', coord: [123.9501, 9.7398], source: src, lastVerified: null },
];

function ctx() {
  const stops = new Map();
  const addStop = (id, name, coord, derived, source, lastVerified) => {
    if (!stops.has(id)) stops.set(id, { id, name, coord, derived, routeIds: [], source, lastVerified });
    return stops.get(id);
  };
  return { stops, places, landmarks, roads, addStop, nearName: () => null, derivedStep: { provincial_bus: 2000, ferry: Infinity } };
}
const bus = { id: 'man-x', name: 'West – North', mode: 'provincial_bus', operator: 'Test Bus', stops: ['pl-n1', 'lm-n2', 'lm-n3'], path: 'roads', sources: ['https://example.org/route'] };

describe('road paths', () => {
  it('follows the roads between nodes', () => {
    const g = buildRoadGraph(roads);
    const a = g.coords.findIndex((c) => c[0] === 123.90);
    const b = g.coords.findIndex((c) => c[1] === 9.74);
    const p = roadPath(g, a, b);
    expect(p[0]).toEqual([123.90, 9.70]);
    expect(p.at(-1)).toEqual([123.95, 9.74]);
    expect(p).toContainEqual([123.95, 9.70]); // turns at the junction, never via the east end
    expect(p).not.toContainEqual([123.98, 9.70]);
  });
});

describe('buildAddedRoutes', () => {
  it('builds a route on OSM stops with a road line and pick-up points between them', () => {
    const c = ctx();
    const [{ route, stopCoords }] = buildAddedRoutes([bus], c);
    expect(route.source.type).toBe('manual');
    expect(route.direction).toBe('both');
    const listed = route.stops.filter((s) => s.role === 'stop').map((s) => s.stopId);
    expect(listed).toEqual(['st-pl-n1', 'st-lm-n2', 'st-lm-n3']);
    expect(route.stops.some((s) => s.role === 'derived')).toBe(true);
    expect(route.stops[0].stopId).toBe('st-pl-n1');
    expect(route.stops.at(-1).stopId).toBe('st-lm-n3');
    expect(route.stopDistM).not.toBeNull();
    expect(route.stopDistM).toEqual([...route.stopDistM].sort((a, b) => a - b));
    expect(route.lengthKm).toBeGreaterThan(9); // 5.5 km west–east + 4.4 km north
    expect(c.stops.get('st-pl-n1').coord).toEqual([123.9001, 9.7002]); // coordinates come from OSM
    expect(stopCoords.length).toBe(route.stops.length);
    expect(route.notes.join(' ')).toMatch(/shortest OSM road path/);
  });
  it('gives a ferry without a mapped line no geometry', () => {
    const [{ route }] = buildAddedRoutes([{ ...bus, id: 'man-f', mode: 'ferry', path: 'none', stops: ['pl-n1', 'lm-n3'] }], ctx());
    expect(route.geometry).toEqual([]);
    expect(route.stops.map((s) => s.role)).toEqual(['stop', 'stop']);
  });
  it('refuses entries without sources or with unknown stops', () => {
    expect(() => buildAddedRoutes([{ ...bus, sources: [] }], ctx())).toThrow(/sources/);
    expect(() => buildAddedRoutes([{ ...bus, stops: ['pl-n1', 'lm-n9'] }], ctx())).toThrow(/lm-n9/);
  });
});
