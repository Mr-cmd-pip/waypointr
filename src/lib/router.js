/**
 * Tiny hash router (works on static hosts incl. GitHub Pages).
 *   #/                 → { view: 'routes' }
 *   #/plan?from=…&to=… → { view: 'plan', params }
 *   #/route/<groupId>?r=<routeId>&rev=1
 *   #/place/<placeId>
 * @typedef {{view:string, id?:string, params:URLSearchParams}} Location
 */

/** @param {string} hash @returns {Location} */
export function parseHash(hash) {
  const raw = hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(query);
  if (!parts.length) return { view: 'routes', params };
  if ((parts[0] === 'route' || parts[0] === 'place') && parts[1]) return { view: parts[0], id: parts[1], params };
  return { view: parts[0], params };
}

/**
 * @param {string} view
 * @param {string|null} [id]
 * @param {Record<string, string|number|null|undefined>} [params]
 */
export function href(view, id = null, params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== '') q.set(k, String(v));
  const qs = q.toString();
  const path = view === 'routes' && !id ? '' : id ? `${view}/${encodeURIComponent(id)}` : view;
  return `#/${path}${qs ? `?${qs}` : ''}`;
}

/** @param {[number, number]} c @param {string|null} [name] */
export const encodePoint = (c, name) => `${c[0].toFixed(5)},${c[1].toFixed(5)}${name ? `,${name}` : ''}`;

/** @param {string|null} s @returns {{coord:[number, number], name:string|null}|null} */
export function decodePoint(s) {
  if (!s) return null;
  const [lng, lat, ...rest] = s.split(',');
  const c = [Number(lng), Number(lat)];
  if (c.some(Number.isNaN)) return null;
  return { coord: /** @type {[number, number]} */ (c), name: rest.join(',') || null };
}
