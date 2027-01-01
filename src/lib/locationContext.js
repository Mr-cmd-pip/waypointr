import { GridIndex } from './geo.js';

const CITY_HALL = /(city hall|municipal hall|town hall|panlungsod)/i;
const BARANGAY_HALL = /barangay hall/i;

/**
 * Build spatial indexes for the two locality-context classes used by place
 * suggestions. Classification is done once; nearby searches only visit halls
 * within the relevant geographic radius.
 * @param {{name:string,category:string,coord:[number,number]}[]} landmarks
 * @returns {(coord:[number,number],locationName:string)=>string[]}
 */
export function createLocationContext(landmarks) {
  const cityHalls = new GridIndex(0.02);
  const barangayHalls = new GridIndex(0.01);
  for (const landmark of landmarks) {
    if (landmark.category !== 'townhall') continue;
    if (BARANGAY_HALL.test(landmark.name)) barangayHalls.insert(landmark.coord, landmark);
    else if (CITY_HALL.test(landmark.name)) cityHalls.insert(landmark.coord, landmark);
  }

  const nearest = (index, coord, locationName, maxMeters) => {
    // The small margin makes the grid's degree bounds conservative; exact
    // inclusion still uses the same haversine radius as the previous search.
    for (const candidate of index.within(coord, maxMeters + 5)) {
      if (candidate.distance <= maxMeters && candidate.value.name !== locationName) return candidate.value.name;
    }
    return null;
  };

  return (coord, locationName) => [
    nearest(cityHalls, coord, locationName, 3000),
    nearest(barangayHalls, coord, locationName, 800),
  ].filter(Boolean).map((name) => `near ${name}`);
}
