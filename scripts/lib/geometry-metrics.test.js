import { describe, expect, it } from 'vitest';
import { componentGapMeters, disconnectedComponentGaps, pointToPolylineMeters, segmentDistanceMeters } from './geometry-metrics.js';

describe('geographic geometry metrics', () => {
  it('measures nearest point against the interior of a segment in meters', () => {
    const distance = pointToPolylineMeters([123.9, 10.32], [[[123.89, 10.32], [123.91, 10.32]]]);
    expect(distance).toBeLessThan(0.01);
    const offset = pointToPolylineMeters([123.9, 10.321], [[[123.89, 10.32], [123.91, 10.32]]]);
    expect(offset).toBeGreaterThan(100);
    expect(offset).toBeLessThan(112);
  });

  it('measures segment intersections and disconnected component gaps', () => {
    expect(segmentDistanceMeters([0, 0], [2, 2], [0, 2], [2, 0])).toBe(0);
    const gap = componentGapMeters([[123.9, 10.32], [123.901, 10.32]], [[123.902, 10.32], [123.903, 10.32]]);
    expect(gap).toBeGreaterThan(100);
    expect(gap).toBeLessThan(112);
  });

  it('uses nearest full-segment distance and is independent of component array ordering', () => {
    const west = [[123.9, 10.32], [123.901, 10.32]];
    const east = [[123.902, 10.32], [123.903, 10.32]];
    const crossing = [[123.9005, 10.319], [123.9005, 10.321]];
    expect(disconnectedComponentGaps([east, west])).toHaveLength(1);
    const gaps = disconnectedComponentGaps([west, crossing, east]);
    expect(gaps).toHaveLength(1); // west and crossing connect; east remains ~167m away
    expect(gaps[0].meters).toBeGreaterThan(100);
    expect(gaps[0].meters).toBeLessThan(200);
  });
});
