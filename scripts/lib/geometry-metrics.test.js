import { describe, expect, it } from 'vitest';
import { componentGapMeters, pointToPolylineMeters, segmentDistanceMeters } from './geometry-metrics.js';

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
});
