import { describe, expect, it } from 'vitest';
import { mapRouteProperties, uniqueMapRouteHits, uniqueStopFeatures } from './mapRoutes.js';

describe('map route selection', () => {
  it('retains distinct route variants with the same display code', () => {
    const hits = uniqueMapRouteHits([
      { id: '04d-escario-out', code: '04D', mode: 'jeep_traditional', name: 'via Escario', direction: 'outbound' },
      { id: '04d-escario-in', code: '04D', mode: 'jeep_traditional', name: 'via Escario', direction: 'inbound' },
      { id: '04d-ramos', code: '04D', mode: 'jeep_traditional', name: 'via Ramos', direction: 'outbound' },
      { id: '04d-ramos', code: '04D', mode: 'jeep_traditional', name: 'duplicate component hit' },
    ]);
    expect(hits.map((route) => route.id)).toHaveLength(3);
    expect(new Set(hits.map((route) => route.id)).size).toBe(3);
    expect(hits.map((route) => route.direction).filter(Boolean)).toContain('inbound');
  });

  it('retains every stable route identity when more than twelve variants share one corridor', () => {
    const hits = uniqueMapRouteHits(Array.from({ length: 21 }, (_, index) => ({
      id: `route-${index}`, code: index < 3 ? '04D' : '03A', mode: 'jeep_traditional',
      name: `variant-${index}`, from: 'Origin', to: 'Destination', direction: index % 2 ? 'inbound' : 'outbound',
    })));
    expect(hits).toHaveLength(21);
    expect(new Set(hits.map((item) => item.id)).size).toBe(21);
    expect(hits.some((item) => item.name === 'variant-20')).toBe(true);
  });

  it('includes origin, destination, direction and operator in feature properties', () => {
    expect(mapRouteProperties({ id: 'r1', mode: 'ferry', code: 'F1', name: 'Pier to Tagbilaran', from: 'Cebu', to: 'Tagbilaran', direction: 'outbound', operator: 'OceanJet', geometry: [] })).toMatchObject({
      id: 'r1', label: 'F1', from: 'Cebu', to: 'Tagbilaran', direction: 'outbound', operator: 'OceanJet',
    });
  });
  it('does not claim a traversal direction for a combined PTv1 route', () => {
    expect(mapRouteProperties({ id: '12l', name: 'Jeepney 12L', mode: 'jeep_traditional', direction: 'both' })).toMatchObject({ direction: 'both', directional: false });
    expect(mapRouteProperties({ id: '12l-out', name: '12L outbound', mode: 'jeep_traditional', direction: 'outbound' }).directional).toBe(true);
  });

  it('collapses exact duplicate stop coordinates and prefers a verified stop record', () => {
    const features = uniqueStopFeatures([
      { coord: [123.9, 10.3], name: 'derived', derived: true },
      { coord: [123.9, 10.3], name: 'Pier entrance', derived: false },
      { coord: [123.901, 10.3], name: 'pickup', derived: true },
    ]);
    expect(features).toHaveLength(2);
    expect(features[0].properties).toMatchObject({ name: 'Pier entrance', derived: false });
  });
});
