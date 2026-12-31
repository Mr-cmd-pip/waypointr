#!/usr/bin/env node
/**
 * WCAG contrast audit for the mode colours.
 * - Route lines vs basemap land/water and road colours (non-text: ≥ 3:1, WCAG 1.4.11)
 * - Chip text vs chip background (text: ≥ 4.5:1, WCAG 1.4.3)
 * Route/chip tokens are read from src/index.css. Live basemap sampling is opt-in:
 *   WAYPOINTR_LIVE_CONTRAST=1 node scripts/contrast-audit.mjs
 */
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const MODES = ['jeep_traditional', 'jeep_modern', 'city_bus', 'provincial_bus', 'ferry'];
const tok = (name) => {
  const m = new RegExp(`--${name}:\\s*light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)`, 'i').exec(css);
  if (!m) throw new Error(`token --${name} not found`);
  return { light: m[1], dark: m[2] };
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const L = (h) => { const [r, g, b] = hex(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Pull representative colours (background, water, major roads) from a style. */
async function basemap(name) {
  const style = await (await fetch(`https://tiles.openfreemap.org/styles/${name}`)).json();
  const pick = (pred, prop) => {
    const l = style.layers.find(pred);
    const v = l?.paint?.[prop];
    return typeof v === 'string' ? toHex(v) : null;
  };
  return {
    land: pick((l) => l.type === 'background', 'background-color'),
    water: pick((l) => l.id === 'water' || (l.type === 'fill' && /water/.test(l['source-layer'] || '')), 'fill-color'),
    road: pick((l) => l.type === 'line' && /highway_major|road_major|highway-primary|road_primary|road_trunk/i.test(l.id), 'line-color'),
  };
}
function toHex(c) {
  if (c.startsWith('#')) return c.length === 4 ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : c.slice(0, 7);
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (m) return `#${m[1].split(',').slice(0, 3).map((x) => Math.round(Number(x)).toString(16).padStart(2, '0')).join('')}`;
  const h = /hsla?\(([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%/.exec(c);
  if (h) {
    const [hh, s, l] = [Number(h[1]) / 360, Number(h[2]) / 100, Number(h[3]) / 100];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return `#${[hh + 1 / 3, hh, hh - 1 / 3].map((t) => Math.round(f(t) * 255).toString(16).padStart(2, '0')).join('')}`;
  }
  return null;
}

let maps = null;
if (process.env.WAYPOINTR_LIVE_CONTRAST === '1') {
  try { maps = { light: await basemap('positron'), dark: await basemap('dark') }; }
  catch (e) { console.log(`Live basemap contrast unavailable: ${e?.cause?.code || e?.message || e}`); }
}
let fails = 0;
const row = (label, r, min) => {
  const ok = r >= min;
  if (!ok) fails++;
  return `${ok ? 'pass' : 'FAIL'}  ${r.toFixed(2).padStart(5)}:1  ${label}`;
};
for (const scheme of ['light', 'dark']) {
  console.log(`\n${scheme.toUpperCase()} basemap`, maps ? JSON.stringify(maps[scheme]) : 'not sampled (offline deterministic mode)');
  for (const m of MODES) {
    const line = tok(`m-${m}`)[scheme];
    for (const [k, bg] of Object.entries(maps?.[scheme] || {})) if (bg) console.log(row(`${m} line ${line} vs ${k} ${bg}`, ratio(line, bg), 3));
    console.log(row(`${m} chip text`, ratio(tok(`m-${m}-fg`)[scheme], tok(`m-${m}-bg`)[scheme]), 4.5));
  }
  console.log(row('muted text on page', ratio(tok('fg-muted')[scheme], tok('bg')[scheme]), 4.5));
}
console.log(`\n${fails} failure(s)`);
process.exitCode = fails ? 1 : 0;
