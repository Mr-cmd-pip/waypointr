import { describe, it, expect } from 'vitest';
import { parseOpeningHours, nextDeparture, parseClock, hasUsableSchedule } from './schedule.js';
import { formatManilaInput, parseManilaInput, formatManilaClock } from '../timezone.js';

// 2026-11-30 is a Monday
const at = (day, hh, mm = 0) => new Date(Date.UTC(2026, 10, 30 + day, hh - 8, mm));

describe('parseOpeningHours', () => {
  it('parses fixed departures on selected days', () => {
    const [r] = parseOpeningHours('Mo, We, Fr, Sa 21:00');
    expect([...r.days].sort()).toEqual([0, 2, 4, 5]);
    expect(r.points).toEqual([21 * 60]);
  });
  it('parses multiple rules, ranges, day ranges and 24/7', () => {
    const rules = parseOpeningHours('Tu, Th, Su 22:00; Sa 11:00');
    expect(rules.length).toBe(2);
    expect(parseOpeningHours('Mo-Su 06:00-23:00')[0].ranges).toEqual([[360, 1380]]);
    expect([...parseOpeningHours('Fr-Mo 08:00')[0].days].sort()).toEqual([0, 4, 5, 6]);
    expect(parseOpeningHours('24/7')[0].ranges).toEqual([[0, 1440]]);
  });
  it('returns null for unsupported syntax', () => {
    expect(parseOpeningHours('sunrise-sunset')).toBeNull();
    expect(parseOpeningHours(null)).toBeNull();
  });
  it('parses clocks', () => expect(parseClock('24:00:00')).toBe(1440));
});

describe('nextDeparture', () => {
  it('finds the next fixed sailing, possibly days later', () => {
    const s = { openingHours: 'Mo, We, Fr, Sa 21:00', interval: null, duration: null };
    expect(nextDeparture(s, at(0, 20, 0), 5).waitMin).toBe(60); // Monday 20:00 → 21:00
    const tue = nextDeparture(s, at(1, 9, 0), 5); // Tuesday 09:00 → Wednesday 21:00
    expect(tue.waitMin).toBe(36 * 60);
    expect(tue.text).toMatch(/Next departure 21:00 Wed/);
  });
  it('uses interval within a service window', () => {
    const s = { openingHours: '04:00-22:30', interval: '01:00', duration: null };
    expect(nextDeparture(s, at(0, 7, 20), 5).waitMin).toBe(40);
    expect(nextDeparture(s, at(0, 23, 0), 5).waitMin).toBe(5 * 60); // next day 04:00
  });
  it('service hours without frequency: default wait inside, wait for opening outside', () => {
    const s = { openingHours: 'Mo-Su 06:00-23:00', interval: null, duration: null };
    const d = nextDeparture(s, at(0, 12, 0), 10);
    expect(d.waitMin).toBe(10);
    expect(d.text).toMatch(/frequency not mapped/);
    expect(nextDeparture(s, at(0, 5, 0), 10).waitMin).toBe(60);
  });
  it('interval-only gives an expected wait and says times are unmapped', () => {
    const d = nextDeparture({ openingHours: null, interval: '24:00:00', duration: null }, at(0, 9), 30);
    expect(d.waitMin).toBe(720);
    expect(d.text).toMatch(/aren’t mapped/);
  });
  it('null when nothing usable', () => expect(nextDeparture(null, at(0, 9), 5)).toBeNull());
  it('distinguishes usable schedule evidence from missing schedule data', () => {
    expect(hasUsableSchedule({ openingHours: 'Mo-Fr 06:00-22:00', interval: null })).toBe(true);
    expect(hasUsableSchedule({ openingHours: 'not parsed', interval: null })).toBe(false);
    expect(hasUsableSchedule({ openingHours: null, interval: '00:30' })).toBe(true);
  });
  it('parses and formats planner date-times as Manila wall time, regardless of host timezone', () => {
    const d = parseManilaInput('2026-11-30T08:00');
    expect(d?.toISOString()).toBe('2026-11-30T00:00:00.000Z');
    expect(formatManilaInput(d)).toBe('2026-11-30T08:00');
    expect(formatManilaClock(d)).toBe('08:00');
    expect(parseManilaInput('2026-02-30T08:00')).toBeNull();
  });
});
