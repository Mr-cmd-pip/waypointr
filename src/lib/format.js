/**
 * Locale-aware formatting (Intl) for money and dates shown in the UI.
 * en-PH: commuters in Cebu read ₱ amounts and dates the Philippine way.
 */
const LOCALE = 'en-PH';

const pesoFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'PHP', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const pesoRate = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'PHP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat(LOCALE, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** ₱14, ₱28.75 @param {number} n */
export const peso = (n) => pesoFmt.format(n);

/** Per-km rates always show centavos: ₱2.00 @param {number} n */
export const pesoRateFmt = (n) => pesoRate.format(n);

/**
 * "2026-05-01" → "May 1, 2026". Date-only strings are treated as UTC so the
 * day never shifts with the viewer's timezone.
 * @param {string|null|undefined} iso
 */
export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d);
}
