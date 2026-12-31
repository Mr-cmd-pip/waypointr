import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const source = fs.readFileSync(path.join(root, 'JOURNEY_SCENARIOS.csv'), 'utf8');
function parseCsv(value) {
  const rows = []; let row = []; let field = ''; let quoted = false;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (quoted && ch === '"' && value[i + 1] === '"') { field += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { row.push(field); field = ''; }
    else if ((ch === '\n' || ch === '\r') && !quoted) { if (ch === '\r' && value[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}
const selected = [
  'cit-ayala', 'cit-it', 'cit-sm', 'cit-colon', 'cit-seaside', 'cit-fuente', 'labangon-ayala',
  'talamban-colon', 'urgello-parkmall', 'tamiya-it', 'cebuCity-airport', 'pier1-tagbilaran',
  'pier1-tubigon', 'north-hagnaya', 'hagnaya-north', 'north-maya', 'maya-north', 'north-consuelo',
  'consuelo-north', 'uscTalamban-ayala', 'ucMain-it', 'guadalupe-carbon', 'parkmall-it',
  'talisay-seaside', 'samboan-south', 'pier1-ormoc', 'panglao-talibon', 'same-place', 'short-walk',
  'outside-coverage', 'water-no-ferry', 'unsupported-destination', 'scheduled-service-after-hours',
];
const byId = new Map(parseCsv(source).map((r) => [r['Scenario ID'].replace(/-\d{12}$/, ''), r]));
const esc = (x) => String(x || '—').replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 160);
const examples = selected.map((id) => byId.get(id)).filter(Boolean);
const table = examples.map((r) => {
  const fare = r['Fare estimate PHP'] ? `₱${r['Fare estimate PHP']} est. (${r['Fare complete'] === 'true' ? 'model-complete' : 'partial'})` : 'unknown';
  const duration = r['Duration estimate min'] ? `${r['Duration estimate min']} est. min` : 'unknown';
  return `| ${esc(r.Origin)} → ${esc(r.Destination)} | ${esc(r['Resolved origin'])} → ${esc(r['Resolved destination'])} | ${esc(r['Recommended itinerary'] || r['Observed outcome'])} | ${esc(r['Boarding points'])} → ${esc(r['Alighting points'])} | ${esc(r.Transfers)} | ${esc(r['Walking distance (estimated m)'] ? `${r['Walking distance (estimated m)']} m est.` : '—')} | ${fare} | ${duration} | ${esc(r['Observed outcome'])} |`;
}).join('\n');
const findings = [
  '- **Colon:** bare search returns distinct locations and requires an explicit user choice; Colon Street resolves to Colon Obelisk. The synthetic missing destination is absent by design and remains insufficient data.',
  '- **Hagnaya:** two same-named landmarks exist. The fixture now uses the named Hagnaya Bus Terminal at 123.94581, 11.09277, an explicit Ceres endpoint. Four time-direction rows now return candidates. Their indirect routes remain unverified; route data was unchanged.',
  '- **Talisay:** nearby MY02 points are derived geometry samples with no boarding edges. Talisay Hall has nearby route entries but zero boardable patterns. This is data insufficiency, not proof of no service.',
  '- **Maya → Cebu North Terminal:** Ceres has mapped route points but the Cebu-side points are derived samples, not confirmed terminal access. No passenger stop connection is established.',
  '- **Samboan ↔ Cebu:** no stop is within current access limits of the town-hall anchor; closest mapped route stop Bato is about 7.7 km away. No inferred local ride is created.',
  '- **Ormoc ↔ Cebu Pier 1:** the Ormoc endpoint is a derived “Ferry landing (unmapped)” point. Outside-coverage access is intentionally withheld without a named passenger landing.',
  '- **Panglao ↔ Talibon:** both ends have Bohol route records, but the local Panglao service and Tagbilaran–Talibon bus do not have a source-backed terminal transfer connection.',
  '- **Unavailable cases:** outside coverage, ferry excluded by a mode filter, and a route-specific Cebu–Hilongos service-window guard are unavailable only in the local model. The next mapped departure is 2,820 minutes away; that schedule itself is not independently confirmed.',
  '- **Same-place / short walk:** identical CNU coordinates yield a 0 m walk, no fare, and no arbitrary transit ride. Colon Obelisk → Carbon is an estimated walk without a verified sidewalk path.',
];
const report = `# Representative journey review\n\nGenerated ${new Date().toISOString()} from the deterministic 169-row audit. This is static itinerary/graph inspection, not rendered-map verification or operator confirmation.\n\n## ${examples.length} representative rows\n\nThe selection includes direct rides, transfers, walking, local/provincial buses, ferries, same-place, and unavailable/incomplete data cases. “Model-complete” fare only means each ride has a stored/computed value; it is not official fare verification.\n\n| Journey | Resolved anchors | Candidate | Board → alight | Transfers | Walk | Fare | Duration | Classification |\n|---|---|---|---|---:|---:|---|---|---|\n${table}\n\n## Failure and uncertainty review\n\n${findings.join('\n')}\n\n## Rendered verification boundary\n\nThe 33 rows were statically checked against generated route IDs, stop sequences, fare completeness and graph eligibility. Actual MapLibre line placement, marker position, screen reader behavior and mobile virtual-keyboard overlap could not be rechecked because local loopback binding returns EPERM and Chromium startup returns macOS MachPortRendezvousServer permission error. No screenshot-based manual journey validation is claimed.\n`;
fs.writeFileSync(path.join(root, 'JOURNEY_FAILURE_REVIEW.md'), report);
console.log(`Representative journey review: ${examples.length} rows.`);
