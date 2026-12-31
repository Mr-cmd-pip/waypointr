/**
 * Minimal OSM schedule support for the planner.
 *
 * Understands the subset of `opening_hours` used on Cebu routes:
 *   "Mo, We, Fr, Sa 21:00"            fixed departures on some days
 *   "Tu, Th, Su 22:00; Sa 11:00"      several rules
 *   "04:00-22:30" + interval "01:00"  periodic departures in a window
 *   "Mo-Su 06:00-23:00"               service hours (frequency unknown)
 *   "24/7"
 * Anything else returns null, and the planner falls back to its default wait.
 *
 * @typedef {import('../../data/schema.js').Schedule} Schedule
 * @typedef {{days:Set<number>, points:number[], ranges:[number, number][]}} Rule  minutes after midnight; days 0=Mo … 6=Su
 * @typedef {{waitMin:number, at:Date|null, basis:'timetable'|'interval'|'hours'|'interval-only', text:string}} Departure
 */

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
import { formatManilaClock, manilaClockParts } from '../timezone.js';

/** "HH:MM" or "HH:MM:SS" → minutes. @param {string} s */
export function parseClock(s) {
  const m = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(s.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) + Number(m[3] || 0) / 60 : null;
}

/** @param {string} sel e.g. "Mo-Fr", "Mo, We, Fr", "Sa-Mo" @returns {Set<number>|null} */
function parseDays(sel) {
  const out = new Set();
  for (const part of sel.split(',').map((x) => x.trim()).filter(Boolean)) {
    if (part === 'PH' || part === 'SH') continue; // holidays: ignored
    const [a, b] = part.split('-').map((x) => DAYS.indexOf(x.trim()));
    if (a < 0 || (b !== undefined && b < 0)) return null;
    if (b === undefined) out.add(a);
    else for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; }
  }
  return out;
}

/**
 * @param {string|null|undefined} oh
 * @returns {Rule[]|null}
 */
export function parseOpeningHours(oh) {
  if (!oh) return null;
  const text = oh.trim();
  if (text === '24/7') return [{ days: new Set([0, 1, 2, 3, 4, 5, 6]), points: [], ranges: [[0, 1440]] }];
  /** @type {Rule[]} */
  const rules = [];
  for (const raw of text.split(';').map((x) => x.trim()).filter(Boolean)) {
    const m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)+)?\s*(.+)$/.exec(raw);
    if (!m) return null;
    const days = m[1] ? parseDays(m[1].replace(/\s*-\s*/g, '-')) : new Set([0, 1, 2, 3, 4, 5, 6]);
    if (!days) return null;
    const rule = { days, points: [], ranges: [] };
    for (const t of m[2].split(',').map((x) => x.trim()).filter(Boolean)) {
      const [a, b] = t.split('-');
      const sa = parseClock(a);
      if (sa == null) return null;
      if (b === undefined) rule.points.push(sa);
      else {
        let sb = parseClock(b);
        if (sb == null) return null;
        if (sb <= sa) sb += 1440; // past midnight
        rule.ranges.push([sa, sb]);
      }
    }
    rules.push(rule);
  }
  return rules;
}

/** Monday-based weekday and minute of day in Asia/Manila. @param {Date} d */
const clockParts = (d) => {
  const p = manilaClockParts(d);
  return { weekday: p.weekday, minute: p.minute };
};

/** @param {Schedule|null|undefined} schedule */
export function hasUsableSchedule(schedule) {
  if (!schedule) return false;
  return !!parseOpeningHours(schedule.openingHours) || !!(schedule.interval && parseClock(schedule.interval));
}

/**
 * When can you board? Returns null if the schedule says nothing usable.
 * @param {Schedule|null|undefined} schedule
 * @param {Date} at  arrival time at the boarding point
 * @param {number} defaultWait  minutes, used inside service hours with unknown frequency
 * @returns {Departure|null}
 */
export function nextDeparture(schedule, at, defaultWait) {
  if (!schedule) return null;
  const interval = schedule.interval ? parseClock(schedule.interval) : null;
  const rules = parseOpeningHours(schedule.openingHours);
  if (!rules) {
    if (interval) return { waitMin: interval / 2, at: null, basis: 'interval-only', text: `Runs about every ${fmtDur(interval)}; departure times aren’t mapped` };
    return null;
  }
  const { minute: now, weekday: today } = clockParts(at);
  let best = null;
  for (let dayOffset = -1; dayOffset <= 7; dayOffset++) {
    const wd = (today + dayOffset + 7) % 7;
    for (const r of rules) {
      if (!r.days.has(wd)) continue;
      const base = dayOffset * 1440;
      const cands = [];
      for (const p of r.points) cands.push({ t: base + p, basis: 'timetable' });
      for (const [a, b] of r.ranges) {
        if (interval) {
          for (let t = a; t <= b; t += interval) cands.push({ t: base + t, basis: 'interval' });
        } else if (now >= base + a && now <= base + b) {
          cands.push({ t: now + defaultWait, basis: 'hours' }); // running now, frequency unknown
        } else cands.push({ t: base + a, basis: 'hours' });
      }
      for (const c of cands) if (c.t >= now && (!best || c.t < best.t)) best = c;
    }
  }
  if (!best) return null;
  const waitMin = best.t - now;
  const when = new Date(at.getTime() + waitMin * 60000);
  const hhmm = formatManilaClock(when);
  const day = best.t >= 1440 ? ` ${new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', weekday: 'short' }).format(when)}` : '';
  const text = best.basis === 'hours'
    ? (waitMin <= defaultWait ? 'Service hours include now (frequency not mapped)' : `Service window starts ${hhmm}${day} (frequency not mapped)`)
    : `Next departure ${hhmm}${day}`;
  return { waitMin, at: when, basis: best.basis, text };
}

/** @param {number} m */
function fmtDur(m) {
  return m >= 60 ? `${Math.round((m / 60) * 10) / 10} h` : `${Math.round(m)} min`;
}
