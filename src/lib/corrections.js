/**
 * Report links use the public correction issue form by default. Projects may
 * override the link at build time with VITE_CORRECTIONS_URL.
 */
const TEMPLATE = import.meta.env?.VITE_CORRECTIONS_URL
  || 'https://github.com/Mr-cmd-pip/waypointr/issues/new?template=correction.yml&title={title}&record={record}';

/** Whether corrections go to an issue tracker (needed for records not in OSM). */
export const hasCorrectionsTracker = !!TEMPLATE;

/**
 * @param {{title:string, osmUrl?:string|null, coord?:[number, number]|null, id:string}} rec
 */
export function correctionUrl(rec) {
  const title = `Correction: ${rec.title} (${rec.id})`;
  const record = `Record: ${rec.id}\nSource: ${rec.osmUrl || 'n/a'}`;
  if (TEMPLATE)
    return TEMPLATE.replace('{title}', encodeURIComponent(title)).replace(/{body}|{record}/, encodeURIComponent(record));
  const [lng, lat] = rec.coord || [123.8932, 10.3108];
  return `https://www.openstreetmap.org/note/new?lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}#map=17/${lat.toFixed(5)}/${lng.toFixed(5)}`;
}
