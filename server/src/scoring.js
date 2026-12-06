const EARTH_RADIUS_KM = 6371;

const toRad = (deg) => (deg * Math.PI) / 180;

// Great-circle distance between two { lat, lon } points, in kilometres.
export function haversineKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

// GeoGuessr-style decay: 5000 points at 0 km, ~1839 at 1000 km, ~82 at 5000 km.
export function scoreForDistance(km) {
  const score = Math.round(5000 * Math.exp(-km / 2000));
  return Math.max(0, Math.min(5000, score));
}
