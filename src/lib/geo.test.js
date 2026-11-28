import { describe, it, expect } from 'vitest';
import { haversine, projectOnLine, sampleAlong, simplify, GridIndex, formatDistance, formatDuration, lineLength } from './geo.js';

describe('geo', () => {
  it('haversine ≈ 111 km per degree of latitude', () => {
    expect(haversine([123.9, 10], [123.9, 11]) / 1000).toBeCloseTo(111.2, 0);
  });
  it('projects onto a line and measures along it', () => {
    const line = [[0, 0], [0.01, 0]];
    const p = projectOnLine([0.005, 0.001], line);
    expect(p.along).toBeCloseTo(haversine([0, 0], [0.005, 0]), -1);
    expect(p.distance).toBeCloseTo(111, -1);
  });
  it('samples along a line including both ends', () => {
    const line = [[0, 0], [0.01, 0]]; // ≈ 1.1 km
    const pts = sampleAlong(line, 400);
    expect(pts[0]).toEqual([0, 0]);
    expect(pts.at(-1)).toEqual([0.01, 0]);
    expect(pts.length).toBe(4);
  });
  it('simplify keeps closed loops intact', () => {
    const loop = [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]];
    const s = simplify(loop, 5);
    expect(lineLength(s)).toBeGreaterThan(4000);
  });
  it('grid index finds nearby points sorted by distance', () => {
    const g = new GridIndex();
    g.insert([123.9, 10.3], 'a');
    g.insert([123.901, 10.3], 'b');
    g.insert([124.5, 10.3], 'far');
    expect(g.within([123.9005, 10.3], 500).map((x) => x.value).sort()).toEqual(['a', 'b']);
  });
  it('formats', () => {
    expect(formatDistance(340)).toBe('340 m');
    expect(formatDistance(2400)).toBe('2.4 km');
    expect(formatDuration(80)).toBe('1 h 20 min');
  });
});
