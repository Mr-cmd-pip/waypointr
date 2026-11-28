/**
 * Display metadata per transport mode. Colours come from CSS variables in
 * index.css (light/dark aware). Modes are never told apart by colour alone:
 * each has an icon, a text label, and ferries draw dashed lines.
 * @typedef {import('../data/schema.js').Mode} Mode
 */
import { MODES } from '../data/schema.js';

export { MODES };

/** @type {Record<Mode, {label:string, short:string, dash:number[]|null}>} */
export const MODE_META = {
  jeep_traditional: { label: 'Jeepney', short: 'Jeep', dash: null },
  jeep_modern: { label: 'Modern jeepney', short: 'Modern', dash: null },
  city_bus: { label: 'City bus', short: 'Bus', dash: null },
  provincial_bus: { label: 'Provincial bus', short: 'Provincial', dash: null },
  ferry: { label: 'Ferry', short: 'Ferry', dash: [2, 1.5] },
};

/** Inline style that wires a mode's chip colours. @param {Mode} mode */
export const chipStyle = (mode) => ({ '--chip-bg': `var(--m-${mode}-bg)`, '--chip-fg': `var(--m-${mode}-fg)` });

/** Resolve a mode's line colour for MapLibre (which cannot read CSS vars). */
export function modeColors() {
  const cs = getComputedStyle(document.documentElement);
  /** @type {Record<string,string>} */
  const out = {};
  for (const m of MODES) out[m] = resolveColor(cs.getPropertyValue(`--m-${m}`).trim());
  return out;
}

/** light-dark() values must be resolved through an element. */
function resolveColor(value) {
  const el = document.createElement('span');
  el.style.color = value;
  document.body.appendChild(el);
  const c = getComputedStyle(el).color;
  el.remove();
  return c;
}
