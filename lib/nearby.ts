import type { TriviaVenue } from './types';
import { getVenues } from './data';
import { haversineKm, kmToMiles } from './geo';

export type NearbyVenue = TriviaVenue & { _distanceMiles: number };

/**
 * The closest still-running quizzes to a given venue.
 *
 * Distance is measured from that venue, not from the user's origin: someone
 * landing on an ended listing wants what is near *that pub*.
 */
export function nearestLive(from: TriviaVenue, limit: number): NearbyVenue[] {
  return getVenues({ within: Infinity })
    .filter(v => v.id !== from.id && v.status === 'live')
    .map(v => ({
      ...v,
      _distanceMiles: kmToMiles(haversineKm(from.lat, from.lng, v.lat, v.lng)),
    }))
    .sort((a, b) => a._distanceMiles - b._distanceMiles)
    .slice(0, limit);
}
