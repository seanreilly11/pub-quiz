import type { TriviaVenue } from './types';
import { DAY_FULL } from './days';

/**
 * The `<title>` for a listing page.
 *
 * Ordered day-first because that is how the query is typed — "tuesday pub quiz
 * shoreditch" — and the first 60 characters are what the SERP shows.
 */
export function listingTitle(v: TriviaVenue): string {
  const ended = v.status === 'ended' ? ' (ended)' : '';
  return `${DAY_FULL[v.day]} Pub Quiz at ${v.name}, ${v.area}${ended} | Round Two`;
}

/**
 * The meta description, built from facts we actually hold.
 *
 * An unknown entry fee produces no clause at all. §7a: never imply a fact we
 * do not have — and "free" is exactly what a missing price would read as.
 */
export function listingDescription(v: TriviaVenue): string {
  if (v.status === 'ended') {
    return `${v.name} in ${v.area}, ${v.city} no longer runs a ${DAY_FULL[v.day]} pub quiz. Here are the nearest quizzes still running.`;
  }

  const base = `${v.name} runs a pub quiz every ${DAY_FULL[v.day]} at ${v.startTime} in ${v.area}, ${v.city}.`;
  return v.entryFeeRaw ? `${base} ${v.entryFeeRaw}.` : base;
}
