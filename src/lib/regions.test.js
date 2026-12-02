import { describe, it, expect } from 'vitest';
import { regionOf, islandOf, areaLabel } from './regions.js';

describe('regions', () => {
  it('places Cebu, Bohol and their islands', () => {
    expect(regionOf([123.9089, 10.2925])).toBe('cebu'); // Cebu Pier 1
    expect(islandOf([123.98, 10.31])).toBe('cebu'); // Mactan is bridged to Cebu
    expect(islandOf([123.72, 11.17])).toBe('bantayan');
    expect(islandOf([124.30, 10.64])).toBe('camotes');
    expect(regionOf([123.61, 9.88])).toBe('cebu'); // Argao
    expect(regionOf([123.9567, 9.9574])).toBe('bohol'); // Tubigon port
    expect(regionOf([123.8459, 9.6484])).toBe('bohol'); // Tagbilaran port
    expect(islandOf([123.7453, 9.5792])).toBe('bohol'); // Panglao, bridged
    expect(regionOf([124.5754, 9.7441])).toBe('bohol'); // Anda
    expect(regionOf([124.4741, 10.0540])).toBe('bohol'); // Ubay
  });
  it('leaves places outside coverage out', () => {
    expect(regionOf([123.305, 9.307])).toBeNull(); // Dumaguete
    expect(regionOf([124.6075, 11.0064])).toBeNull(); // Ormoc
    expect(regionOf([124.741, 10.368])).toBeNull(); // Hilongos
  });
  it('labels areas, staying silent for Cebu-only', () => {
    expect(areaLabel([[123.9, 10.3], [123.95, 10.32]])).toBeNull();
    expect(areaLabel([[123.85, 9.65], [124.57, 9.74]])).toBe('Bohol');
    expect(areaLabel([[123.85, 9.65], [123.9, 10.3]])).toBe('Cebu and Bohol');
    expect(areaLabel([[123.9, 10.3], [124.6, 11.0]])).toBeNull(); // Cebu – Ormoc
  });
});
