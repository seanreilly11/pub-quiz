import type { TriviaVenue, EventException } from './types';
import {
  startOfLocalDay,
  parseISODate,
  addDays,
  dayDiff,
  weekdayIndex,
  formatShort,
  nthWeekdayOfMonth,
  toISODate,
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

/** The nth candidate date from a monthly pattern, at or after `start`.
 *  Months with no matching occurrence (a 5th Thursday that doesn't exist) are
 *  skipped rather than counted. */
function monthlyCandidate(
  anchor: Date,
  start: Date,
  weekOfMonth: number,
  n: number
): Date | null {
  const weekday = weekdayIndex(anchor);
  let found = -1;

  // 60 months is a five-year horizon — far beyond any real pattern gap.
  for (let i = 0; i < 60; i++) {
    const probe = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const candidate = nthWeekdayOfMonth(
      probe.getUTCFullYear(),
      probe.getUTCMonth(),
      weekday,
      weekOfMonth
    );
    if (!candidate || dayDiff(start, candidate) < 0) continue;
    found++;
    if (found === n) return candidate;
  }

  return null;
}

function exceptionFor(venue: TriviaVenue, date: Date): EventException | undefined {
  const iso = toISODate(date);
  return venue.exceptions?.find(e => e.date === iso);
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

  // The FIRST exception that caused a candidate to be skipped, carried forward
  // so the returned occurrence can say *why* it isn't the date you'd expect.
  // First rather than most recent: someone checking on 20 Dec is expecting the
  // 22nd, so a run of closures should explain that date — the note on it
  // ("Closed for Christmas — back 5 Jan") describes the whole run anyway.
  let skippedBy: EventException | undefined;

  for (let n = 0; n < MAX_CANDIDATES; n++) {
    const candidate =
      venue.frequencyKey === 'monthly'
        ? monthlyCandidate(anchor, start, venue.weekOfMonth ?? 1, n)
        : strideCandidate(anchor, start, stride, n);

    if (!candidate) return null;

    const exception = exceptionFor(venue, candidate);

    // Cancelled — advance to the next candidate.
    if (exception?.kind === 'cancelled') {
      skippedBy ??= exception;
      continue;
    }

    let date = candidate;
    let time = venue.startTime;

    // `newDate` is guaranteed present — EventException is a discriminated union,
    // so a 'moved' exception cannot exist without somewhere to move to.
    if (exception?.kind === 'moved') {
      const moved = parseISODate(exception.newDate);
      // A move into the past is no use to someone looking for the next quiz.
      if (dayDiff(start, moved) < 0) {
        skippedBy ??= exception;
        continue;
      }
      date = moved;
      if (exception.newTime) time = exception.newTime;
    }

    const daysAway = dayDiff(start, date);
    return {
      date,
      time,
      label: labelFor(daysAway, date),
      isTonight: daysAway === 0,
      exception: exception ?? skippedBy,
    };
  }

  return null;
}
