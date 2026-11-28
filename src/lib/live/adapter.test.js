import { describe, it, expect, vi } from 'vitest';
import { NullLiveAdapter, createPollingAdapter, getLiveAdapter, setLiveAdapter } from './adapter.js';

describe('live adapter', () => {
  it('defaults to no live data', () => {
    expect(getLiveAdapter()).toBe(NullLiveAdapter);
    expect(NullLiveAdapter.supports('osm-r1')).toBe(false);
  });
  it('polling adapter filters by route and can be unsubscribed', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => [{ vehicleId: 'v', routeId: 'r1', coord: [0, 0] }, { vehicleId: 'w', routeId: 'r2', coord: [0, 0] }] }));
    const a = createPollingAdapter({ url: 'x', parse: (j) => j, routes: ['r1'], fetchImpl });
    expect(a.supports('r1')).toBe(true);
    const got = await new Promise((resolve) => {
      const stop = a.subscribe('r1', (v) => { stop(); resolve(v); }, () => {});
    });
    expect(got.map((v) => v.vehicleId)).toEqual(['v']);
    setLiveAdapter(null);
    expect(getLiveAdapter()).toBe(NullLiveAdapter);
  });
});
