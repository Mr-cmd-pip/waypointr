/** Map feature metadata shared by line hit testing and accessible route pickers. */
export function mapRouteProperties(route) {
  return {
    id: route.id,
    mode: route.mode,
    code: route.code || '',
    label: route.code || shortName(route.name),
    name: route.name || '',
    from: route.from || '',
    to: route.to || '',
    direction: route.direction || '',
    directional: route.direction !== 'both',
    operator: route.operator || '',
  };
}

/**
 * Deduplicate line components by stable route record ID. Separate direction
 * records and variants remain individually selectable even if labels match.
 * @param {Record<string, unknown>[]} properties
 */
export function uniqueMapRouteHits(properties) {
  const byId = new Map();
  for (const item of properties) {
    const id = String(item.id || '');
    if (!id || byId.has(id)) continue;
    byId.set(id, {
      id,
      label: String(item.label || item.code || shortName(String(item.name || 'Transit route'))),
      mode: String(item.mode || 'jeep_traditional'),
      name: String(item.name || ''),
      from: String(item.from || ''),
      to: String(item.to || ''),
      direction: String(item.direction || ''),
      operator: String(item.operator || ''),
    });
  }
  return [...byId.values()].sort((a, b) => `${a.label} ${a.name} ${a.id}`.localeCompare(`${b.label} ${b.name} ${b.id}`));
}

/** Preserve exact coordinates while collapsing repeated stored stop points. */
export function uniqueStopFeatures(stops) {
  const byCoord = new Map();
  for (const stop of stops || []) {
    if (!Array.isArray(stop.coord) || stop.coord.length < 2) continue;
    const key = `${stop.coord[0]},${stop.coord[1]}`;
    const feature = {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: stop.coord },
      properties: { name: stop.name || '', derived: !!stop.derived },
    };
    const previous = byCoord.get(key);
    // Prefer a named, mapped stop over an inferred point at the same location.
    if (!previous || (previous.properties.derived && !feature.properties.derived)) byCoord.set(key, feature);
  }
  return [...byCoord.values()];
}

function shortName(name) {
  return name.split(/[:(]/)[0].trim().slice(0, 24) || 'Transit route';
}
