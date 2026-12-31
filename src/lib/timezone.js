/** WayPointr's schedule and planner inputs use Philippine local time. */
export const WAYPOINTR_TIME_ZONE = 'Asia/Manila';

const parts = (date) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
  timeZone: WAYPOINTR_TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
}).formatToParts(date).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));

/** Format a Date instant for a `datetime-local` field interpreted in Manila. */
export function formatManilaInput(date) {
  const p = parts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Parse a `datetime-local` wall time as an Asia/Manila instant (UTC+08:00). */
export function parseManilaInput(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value || '');
  if (!m) return null;
  const [, y, mo, d, h, min] = m.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || min > 59) return null;
  const date = new Date(Date.UTC(y, mo - 1, d, h - 8, min));
  return formatManilaInput(date) === value ? date : null;
}

/** Display a Date instant as a Philippine clock time. */
export function formatManilaClock(date) {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: WAYPOINTR_TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
}

/** Manila weekday (Monday=0) and minute of day for a Date instant. */
export function manilaClockParts(date) {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: WAYPOINTR_TIME_ZONE,
    weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(p.filter((x) => x.type !== 'literal').map((x) => [x.type, x.value]));
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return { weekday: days.indexOf(values.weekday), minute: Number(values.hour) * 60 + Number(values.minute) };
}
