import { describe, it, expect } from 'vitest';
import { parseHash, href, encodePoint, decodePoint } from './router.js';

describe('router', () => {
  it('parses views and ids', () => {
    expect(parseHash('').view).toBe('routes');
    const r = parseHash('#/route/g-123?r=osm-r1&rev=1');
    expect([r.view, r.id, r.params.get('r'), r.params.get('rev')]).toEqual(['route', 'g-123', 'osm-r1', '1']);
  });
  it('round-trips', () => {
    expect(href('plan', null, { from: 'a', to: null })).toBe('#/plan?from=a');
    expect(href('routes')).toBe('#/');
    expect(decodePoint(encodePoint([123.9, 10.3], 'Colon, Cebu'))).toEqual({ coord: [123.9, 10.3], name: 'Colon, Cebu' });
  });
});
