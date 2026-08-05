export const USER_LAT = 51.5140;
export const USER_LNG = -0.0900;

/** The default search radius, in miles. §9: at ~50 venues across London,
 *  showing everything by default buries the near ones. */
export const DEFAULT_WITHIN = 2;

/** The widest the slider goes. Must clear the furthest venue in the dataset —
 *  Wandsworth sits at 5.9 miles from the origin, so the previous 5-mile cap
 *  would have made it permanently unreachable. */
export const MAX_WITHIN = 8;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function kmToMiles(km: number): number {
  return km * 0.621371;
}

export function distanceMilesFromUser(lat: number, lng: number): number {
  return kmToMiles(haversineKm(USER_LAT, USER_LNG, lat, lng));
}

export function midpoint(coords: Array<{ lat: number; lng: number }>): { lat: number; lng: number } {
  if (coords.length === 0) return { lat: 0, lng: 0 };
  return {
    lat: coords.reduce((s, c) => s + c.lat, 0) / coords.length,
    lng: coords.reduce((s, c) => s + c.lng, 0) / coords.length,
  };
}
