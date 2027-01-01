import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { createLocationContext } from '../src/lib/locationContext.js';
import { haversine } from '../src/lib/geo.js';

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
const places = read('places');
const landmarks = read('landmarks');
const stops = read('stops');
const halls = landmarks.filter((landmark) => landmark.category === 'townhall');
const locations = [
  ...places,
  ...landmarks,
  ...stops.filter((stop) => stop.name && !stop.derived),
];
const legacy = (coord, name) => {
  const nearest = (predicate, maxMeters) => halls
    .filter((landmark) => predicate(landmark) && landmark.name !== name)
    .map((landmark) => ({ name: landmark.name, distance: haversine(coord, landmark.coord) }))
    .filter((landmark) => landmark.distance <= maxMeters)
    .sort((a, b) => a.distance - b.distance)[0]?.name;
  return [
    nearest((landmark) => !/barangay hall/i.test(landmark.name) && /(city hall|municipal hall|town hall|panlungsod)/i.test(landmark.name), 3000),
    nearest((landmark) => /barangay hall/i.test(landmark.name), 800),
  ].filter(Boolean).map((value) => `near ${value}`);
};
const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
const oldTimes = [], newTimes = [];
let oldResult, newResult;

for (let run = 0; run < 3; run++) {
  const oldStart = performance.now();
  oldResult = locations.map((location) => legacy(location.coord, location.name));
  oldTimes.push(performance.now() - oldStart);
  const newStart = performance.now();
  const context = createLocationContext(landmarks);
  newResult = locations.map((location) => context(location.coord, location.name));
  newTimes.push(performance.now() - newStart);
}

const oldHash = createHash('sha256').update(JSON.stringify(oldResult)).digest('hex');
const newHash = createHash('sha256').update(JSON.stringify(newResult)).digest('hex');
if (oldHash !== newHash) throw new Error(`Location context changed: legacy ${oldHash} != indexed ${newHash}`);
console.log(`Location context benchmark: ${locations.length} search hits; ${halls.length} town halls; output hash ${newHash.slice(0, 16)}`);
console.log(`Legacy median ${median(oldTimes).toFixed(1)} ms (${oldTimes.map((time) => time.toFixed(1)).join(', ')})`);
console.log(`Indexed median ${median(newTimes).toFixed(1)} ms (${newTimes.map((time) => time.toFixed(1)).join(', ')})`);
