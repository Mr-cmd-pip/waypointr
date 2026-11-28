import { describe, it, expect, vi, beforeEach } from 'vitest';
import { geocode, _resetGeocoder } from './geocode.js';

const reply = [{ osm_type: 'way', osm_id: 1, lat: '10.31', lon: '123.89', display_name: 'Osmeña Boulevard, Capitol Site, Cebu City, Central Visayas, 6000, Philippines' }];

describe('geocode (Nominatim)', () => {
  beforeEach(_resetGeocoder);

  it('queries within Cebu and shortens names', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => reply }));
    const [hit] = await geocode('osmena blvd', { fetchImpl });
    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.searchParams.get('bounded')).toBe('1');
    expect(url.searchParams.get('countrycodes')).toBe('ph');
    expect(hit).toEqual({ id: 'nom-way-1', name: 'Osmeña Boulevard, Capitol Site, Cebu City', kind: 'address', coord: [123.89, 10.31], detail: 'Address' });
  });

  it('caches and rate-limits to one request per second', async () => {
    let t = 50_000;
    const sleep = vi.fn(async (ms) => { t += ms; });
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => reply }));
    await geocode('a street', { fetchImpl, now: () => t, sleep });
    await geocode('a street', { fetchImpl, now: () => t, sleep }); // cached
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await geocode('another street', { fetchImpl, now: () => t, sleep });
    expect(sleep).toHaveBeenCalledWith(expect.any(Number));
    expect(sleep).toHaveBeenCalledTimes(1); // only the second network request had to wait
    expect(sleep.mock.calls[0][0]).toBeGreaterThanOrEqual(1000);
  });

  it('ignores very short queries and surfaces HTTP errors', async () => {
    expect(await geocode('ab')).toEqual([]);
    await expect(geocode('somewhere', { fetchImpl: async () => ({ ok: false, status: 429 }) })).rejects.toThrow(/429/);
  });
});
