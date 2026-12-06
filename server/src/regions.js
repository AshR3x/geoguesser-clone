// Playable areas for the game. Each region is a bounding box
// [minLon, minLat, maxLon, maxLat] used to ask the imagery providers for a
// random photo inside it.
//
// Selection is two-step: a country is drawn uniformly, then a region inside it.
// That way a country with many mapped cities (France) doesn't dominate.
// If a region has no imagery, the round generator simply retries elsewhere.
export const REGIONS = [
  // France
  { name: 'Paris, France', country: 'France', bbox: [2.22, 48.80, 2.47, 48.92] },
  { name: 'Lyon, France', country: 'France', bbox: [4.77, 45.70, 4.93, 45.82] },
  { name: 'Marseille, France', country: 'France', bbox: [5.30, 43.24, 5.44, 43.34] },
  { name: 'Toulouse, France', country: 'France', bbox: [1.36, 43.55, 1.51, 43.65] },
  { name: 'Bordeaux, France', country: 'France', bbox: [-0.66, 44.79, -0.50, 44.89] },
  { name: 'Nantes, France', country: 'France', bbox: [-1.64, 47.19, -1.48, 47.28] },
  { name: 'Strasbourg, France', country: 'France', bbox: [7.68, 48.53, 7.84, 48.63] },

  // Belgium
  { name: 'Brussels, Belgium', country: 'Belgium', bbox: [4.28, 50.80, 4.44, 50.90] },
  { name: 'Antwerp, Belgium', country: 'Belgium', bbox: [4.36, 51.18, 4.46, 51.25] },

  // Netherlands
  { name: 'Amsterdam, Netherlands', country: 'Netherlands', bbox: [4.83, 52.34, 4.95, 52.40] },

  // Spain
  { name: 'Madrid, Spain', country: 'Spain', bbox: [-3.75, 40.38, -3.64, 40.47] },
  { name: 'Barcelona, Spain', country: 'Spain', bbox: [2.12, 41.35, 2.22, 41.43] },

  // Germany
  { name: 'Berlin, Germany', country: 'Germany', bbox: [13.33, 52.48, 13.47, 52.55] },
  { name: 'Cologne, Germany', country: 'Germany', bbox: [6.90, 50.90, 7.00, 50.98] },

  // Wales
  { name: 'Cardiff, Wales', country: 'Wales', bbox: [-3.21, 51.45, -3.13, 51.51] },

  // United States (Panoramax-US-NW covers WA, OR, ID, MT, WY, AK, HI)
  { name: 'Seattle, United States', country: 'United States', bbox: [-122.37, 47.57, -122.28, 47.65] },

  // Czechia
  { name: 'Prague, Czechia', country: 'Czechia', bbox: [14.37, 50.05, 14.47, 50.11] },
];

const byCountry = new Map();
for (const region of REGIONS) {
  if (!byCountry.has(region.country)) byCountry.set(region.country, []);
  byCountry.get(region.country).push(region);
}

export function pickRegion() {
  const countries = [...byCountry.keys()];
  const country = countries[Math.floor(Math.random() * countries.length)];
  const list = byCountry.get(country);
  return list[Math.floor(Math.random() * list.length)];
}
