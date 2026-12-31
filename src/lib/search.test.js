import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { filterGroups, searchLocations, norm } from './search.js';

const g = (id, code, mode, text) => ({ id, routes: [], primary: { code, mode }, searchText: norm(text) });

describe('search', () => {
  const groups = [g('1', '13C', 'jeep_traditional', '13C Talamban Colon'), g('2', '13B', 'jeep_traditional', '13B Talamban Carbon'), g('3', null, 'ferry', 'Cebu Ormoc')];
  it('ranks exact code first', () => expect(filterGroups(groups, '13c', new Set()).map((x) => x.id)[0]).toBe('1'));
  it('matches destinations', () => expect(filterGroups(groups, 'ormoc', new Set()).map((x) => x.id)).toEqual(['3']));
  it('filters by mode', () => expect(filterGroups(groups, '', new Set(['ferry'])).map((x) => x.id)).toEqual(['3']));
  it('searches locations and dedupes names', () => {
    const idx = [
      { id: 'a', name: 'Cebu South Bus Terminal', kind: 'bus_terminal', coord: [0, 0] },
      { id: 'b', name: 'Cebu South Bus Terminal', kind: 'stop', coord: [0, 0] },
      { id: 'c', name: 'South Road', kind: 'landmark', coord: [0, 0] },
    ];
    expect(searchLocations(idx, 'south bus').map((h) => h.id)).toEqual(['a']);
  });
  it('supports common Cebu aliases and typographical errors', () => {
    const idx = [
      { id: 'cit', name: 'Cebu Institute of Technology - University', kind: 'landmark', coord: [123.88, 10.29] },
      { id: 'itp', name: 'Cebu IT Park Transport Terminal', kind: 'bus_terminal', coord: [123.90, 10.33] },
      { id: 'airport', name: 'Mactan–Cebu International Airport', kind: 'landmark', coord: [123.98, 10.31] },
      { id: 'colon-street', name: 'Colon Obelisk', kind: 'stop', coord: [123.903, 10.298] },
    ];
    expect(searchLocations(idx, 'CIT-U')[0].id).toBe('cit');
    expect(searchLocations(idx, 'IT Park')[0].id).toBe('itp');
    expect(searchLocations(idx, 'Mactan Airport')[0].id).toBe('airport');
    expect(searchLocations(idx, 'Colon Street')[0].id).toBe('colon-street');
    expect(searchLocations(idx, 'Mactn Airport')[0].id).toBe('airport');
  });
  it('retains distinct same-name locations so the user can disambiguate them', () => {
    const idx = [
      { id: 'a', name: 'Carbon', kind: 'landmark', coord: [123.899, 10.292], detail: 'suburb' },
      { id: 'b', name: 'Carbon', kind: 'landmark', coord: [123.812, 10.240], detail: 'village' },
      { id: 'duplicate', name: 'Carbon', kind: 'landmark', coord: [123.899, 10.292], detail: 'suburb' },
    ];
    const hits = searchLocations(idx, 'Carbon');
    expect(hits.map((h) => h.id)).toEqual(['a', 'b']);
    expect(hits.every((h) => h.detail.includes(','))).toBe(true);
  });
  it('uses an explicitly supplied nearby location only as a small relevance tie-breaker', () => {
    const idx = [
      { id: 'a', name: 'Cebu Central Market', kind: 'landmark', coord: [123.90, 10.29] },
      { id: 'b', name: 'Cebu Central Market', kind: 'landmark', coord: [123.95, 10.34] },
    ];
    expect(searchLocations(idx, 'Central Market', 8, { near: [123.949, 10.34] })[0].id).toBe('b');
  });
  it('resolves common Cebu commuter terms against the checked-in location data', () => {
    const read = (name) => JSON.parse(readFileSync(new URL(`../../public/data/${name}.json`, import.meta.url), 'utf8'));
    const index = [
      ...read('places').map((x) => ({ ...x, kind: x.kind || 'stop' })),
      ...read('landmarks').map((x) => ({ ...x, kind: 'landmark' })),
      ...read('stops').filter((x) => x.name && !x.derived).map((x) => ({ ...x, kind: 'stop' })),
    ];
    const cases = [
      ['Colon Street', 'Colon Obelisk'], ['Colon Obelisk', 'Colon Obelisk'],
      ['IT Park', 'Cebu IT Park Transport Terminal'], ['Ayala', 'Ayala Center Cebu'],
      ['SM Cebu', 'SM City Cebu'], ['SM Seaside', 'SM Seaside City Cebu'],
      ['CIT-U', 'Cebu Institute of Technology - University'], ['CIT University', 'Cebu Institute of Technology - University'],
      ['Fuente', 'Fuente'], ['Carbon', 'Carbon'], ['South Bus Terminal', 'Cebu South Bus Terminal'],
      ['North Bus Terminal', 'Cebu North Bus Terminal'], ['Mactan Airport', 'Mactan–Cebu International Airport'],
      ['Hagnaya Bus Terminal', 'Hagnaya Bus Terminal'],
      ['Mactn Airport', 'Mactan–Cebu International Airport'],
    ];
    for (const [query, expected] of cases) {
      expect(searchLocations(index, query).some((hit) => norm(hit.name) === norm(expected)), query).toBe(true);
    }
    const colon = searchLocations(index, 'Colon');
    expect(colon.some((hit) => hit.name === 'Colon')).toBe(true);
    expect(colon.some((hit) => hit.name === 'Colon Obelisk')).toBe(true);
    const hagnaya = searchLocations(index, 'Hagnaya').filter((hit) => hit.name === 'Hagnaya');
    expect(hagnaya.length).toBeGreaterThanOrEqual(2);
    expect(hagnaya.every((hit) => hit.detail?.includes(','))).toBe(true);
  }, 30_000);

  it('keeps USC and USJ-R campus aliases distinguishable', () => {
    const read = (name) => JSON.parse(readFileSync(new URL(`../../public/data/${name}.json`, import.meta.url), 'utf8'));
    const index = [
      ...read('places').map((x) => ({ ...x, kind: x.kind || 'stop' })),
      ...read('landmarks').map((x) => ({ ...x, kind: 'landmark' })),
      ...read('stops').filter((x) => x.name && !x.derived).map((x) => ({ ...x, kind: 'stop' })),
    ];
    const usc = searchLocations(index, 'USC').map((x) => x.name);
    expect(usc).toContain('University of San Carlos Downtown Campus');
    expect(usc).toContain('University of San Carlos Talamban Campus');
    expect(searchLocations(index, 'USJ-R').some((x) => /University of San Jose-Recoletos/.test(x.name))).toBe(true);
  }, 30_000);
});
