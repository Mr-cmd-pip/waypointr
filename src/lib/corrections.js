/**
 * "Report a correction" links. Set VITE_CORRECTIONS_URL to a template such as
 *   https://github.com/<you>/waypointr/issues/new?template=correction.yml&title={title}&record={record}
 * Otherwise links open a new OpenStreetMap note at the record's location, so
 * fixes flow back to the source data.
 */
const TEMPLATE = import.meta.env?.VITE_CORRECTIONS_URL || '';

/** Whether corrections go to an issue tracker (needed for records not in OSM). */
export const hasCorrectionsTracker = !!TEMPLATE;

/**
 * @param {{title:string, osmUrl?:string|null, coord?:[number, number]|null, id:string}} rec
 */
export function correctionUrl(rec) {
  const body = `Record: ${rec.id}\nSource: ${rec.osmUrl || 'n/a'}\n\nWhat is wrong / what should it be?\n`;
  if (TEMPLATE)
    return TEMPLATE.replace('{title}', encodeURIComponent(`Correction: ${rec.title}`)).replace(/{body}|{record}/, encodeURIComponent(body));
  const [lng, lat] = rec.coord || [123.8932, 10.3108];
  return `https://www.openstreetmap.org/note/new?lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}#map=17/${lat.toFixed(5)}/${lng.toFixed(5)}`;
}
