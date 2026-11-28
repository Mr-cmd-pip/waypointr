import { describe, it, expect } from 'vitest';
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
});
