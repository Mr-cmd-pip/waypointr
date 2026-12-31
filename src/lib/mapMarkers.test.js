import { describe, expect, it } from 'vitest';
import { groupScreenMarkers } from './mapMarkers.js';

const item = (id, x, y, priority = 0) => ({ id, point: { x, y }, priority });

describe('groupScreenMarkers', () => {
  it('groups overlapping icons using screen positions and keeps separate locations independent', () => {
    const groups = groupScreenMarkers([
      item('terminal', 100, 100, 3),
      item('port', 121, 111, 2),
      item('nearby', 200, 100, 1),
    ], 30);
    expect(groups.map((group) => group.map(({ id }) => id))).toEqual([['terminal', 'port'], ['nearby']]);
  });

  it('merges transitive collisions and prioritizes the highest-ranked marker', () => {
    const groups = groupScreenMarkers([
      item('low', 10, 10, 1),
      item('middle', 35, 10, 2),
      item('featured', 60, 10, 4),
    ], 30);
    expect(groups).toHaveLength(1);
    expect(groups[0].map(({ id }) => id)).toEqual(['featured', 'middle', 'low']);
  });

  it('does not change coordinates and leaves non-overlapping markers as singletons', () => {
    const markers = [item('a', 10, 10), item('b', 41, 10), item('c', 10, 41)];
    expect(groupScreenMarkers(markers, 30)).toHaveLength(3);
    expect(markers.map(({ point }) => point)).toEqual([{ x: 10, y: 10 }, { x: 41, y: 10 }, { x: 10, y: 41 }]);
  });
});
