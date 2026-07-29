import type { TriviaVenue, EventException } from './types';
import {
  startOfLocalDay,
  parseISODate,
  addDays,
  dayDiff,
  formatShort,
} from './dates';

export interface Occurrence {
  /** UTC-midnight Date standing for the local calendar day the quiz next runs. */
  date: Date;
  /** Display time — a 'moved' exception can override the venue's startTime. */
  time: string;
  /** 'On tonight' | 'Tomorrow' | 'Next: Tue 28 Jul' */
  label: string;
  isTonight: boolean;
  /** Set when an exception changed or removed a candidate date. */
  exception?: EventException;
}

/** How many pattern candidates to examine before giving up. Bounds the loop when
 *  a run of exceptions cancels many consecutive occurrences. */
const MAX_CANDIDATES = 12;

function labelFor(daysAway: number, date: Date): string {
  if (daysAway === 0) return 'On tonight';
  if (daysAway === 1) return 'Tomorrow';
  return `Next: ${formatShort(date)}`;
}

/** The nth candidate date from a weekly/fortnightly pattern, at or after `start`. */
function strideCandidate(anchor: Date, start: Date, stride: number, n: number): Date {
  const elapsed = dayDiff(anchor, start);
  const cycles = Math.max(0, Math.ceil(elapsed / stride));
  return addDays(anchor, (cycles + n) * stride);
}

/**
 * The next date this venue's quiz actually runs, at or after `from`.
 *
 * Date-only: a quiz that started earlier this evening still counts as today,
 * and the label rolls over at local midnight.
 *
 * Returns null only if every candidate within MAX_CANDIDATES is cancelled.
 */
export function nextOccurrence(venue: TriviaVenue, from: Date): Occurrence | null {
  const start = startOfLocalDay(from);
  const anchor = parseISODate(venue.anchorDate);
  const stride = venue.frequencyKey === 'fortnightly' ? 14 : 7;

  for (let n = 0; n < MAX_CANDIDATES; n++) {
    const date = strideCandidate(anchor, start, stride, n);
    const daysAway = dayDiff(start, date);
    return {
      date,
      time: venue.startTime,
      label: labelFor(daysAway, date),
      isTonight: daysAway === 0,
    };
  }

  return null;
}
