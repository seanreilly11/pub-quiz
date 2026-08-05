import { describe, it, expect, vi, afterEach } from 'vitest';
import { holidaySweep } from '../holidaySweep';
import * as dataModule from '../data';
import type { TriviaVenue } from '../types';

// Verified against the real mock dataset (see the task report for the full
// survey): the three Monday venues (Tipsy Vicar, Red Lion Bermondsey, Brass
// Monkey Deptford) all land their next occurrence on the Summer bank holiday
// (Mon 31 Aug 2026) when "today" is anywhere in 25–31 Aug. Only Tipsy Vicar
// carries a dated row for it ('special' -> 'on'); the other two have none, so
// they read 'unconfirmed'. That is a real, non-vacuous gap: 1 of 3 confirmed.
const SUMMER_BANK_HOLIDAY_LOOKAHEAD = new Date(2026, 7, 25); // 25 Aug 2026, Tue

// New Year's Day 2027 falls on the Bell & Whistle / Crown (Shepherdess Walk)
// Friday quizzes, neither of which has a dated row for it — the whole
// affected set reads unconfirmed. Pins the affected>0, confirmed===0 edge.
const NEW_YEAR_LOOKAHEAD = new Date(2026, 11, 29); // 29 Dec 2026, Tue

// Mid-July 2026 sits more than 10 days from every mock holiday (nearest are
// 25 May and 31 Aug), so no sweep should be found at all.
const QUIET_MIDSUMMER = new Date(2026, 6, 15); // 15 Jul 2026, Wed

function venue(overrides: Partial<TriviaVenue> = {}): TriviaVenue {
  return {
    id: 'x', slug: 'x', eventSlug: 'monday-quiz', name: 'X', area: 'A', street: 'S', city: 'London',
    lat: 51.5, lng: -0.09,
    day: 'mon', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
    entryFeeRaw: null, bookingRequired: null, host: null, generalNotes: null,
    websiteUrl: 'https://x.co', status: 'live',
    verification: { source: 'pub', foundDate: '2026-01-01', emailDate: '2026-01-02', confirmedDate: '2026-06-01' },
    ...overrides,
  };
}

describe('holidaySweep', () => {
  it('returns nothing when no holiday is near', () => {
    expect(holidaySweep(QUIET_MIDSUMMER)).toBeNull();
  });

  it('names the holiday and counts the quizzes it lands on', () => {
    const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
    expect(sweep).not.toBeNull();
    expect(sweep.holidayName).toBe('Summer bank holiday');
    expect(sweep.affected).toBe(3);
    expect(sweep.confirmed).toBeLessThanOrEqual(sweep.affected);
  });

  it('counts as confirmed only what a dated occurrence actually settles', () => {
    // §7a: an unconfirmed holiday night is the whole point of the feature —
    // it must never be counted as confirmed just because nobody said otherwise.
    const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
    expect(sweep.confirmed).toBe(1);
    expect(sweep.confirmed).toBeLessThan(sweep.affected);
  });

  it('can read as entirely unconfirmed when nothing settles the date', () => {
    // New Year's Day: both affected Friday quizzes have no dated row for it.
    const sweep = holidaySweep(NEW_YEAR_LOOKAHEAD)!;
    expect(sweep.holidayName).toBe("New Year's Day");
    expect(sweep.affected).toBe(2);
    expect(sweep.confirmed).toBe(0);
  });

  describe('ignores ended quizzes', () => {
    afterEach(() => vi.restoreAllMocks());

    it('does not count an ended venue in either affected or confirmed', () => {
      // The real dataset's one ended venue (The Old Forge) runs Tuesdays, and
      // no mock holiday falls on a Tuesday, so this branch is unreachable
      // through real data alone — a small synthetic fixture exercises it
      // directly, the same technique app/quiz/[city]/[venue]'s partition test
      // uses for the equivalent live/ended gap.
      const ended = venue({ id: 'ended', status: 'ended' });
      const live = venue({ id: 'live', status: 'live' });
      vi.spyOn(dataModule, 'allVenues').mockReturnValue(
        [ended, live].map(v => ({ ...v, _distanceMiles: 0 }))
      );

      const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
      expect(sweep.affected).toBe(1);
      expect(sweep.confirmed).toBe(0);
    });
  });
});
