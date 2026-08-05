import { describe, it, expect, vi, afterEach } from 'vitest';
import { holidaySweep } from '../holidaySweep';
import * as dataModule from '../data';
import type { TriviaVenue } from '../types';

// Verified against the real mock dataset (see the task report for the full
// survey): the five Monday venues (Tipsy Vicar, Red Lion Bermondsey, Brass
// Monkey Deptford, The Tangled Kite, The Foggy Lantern) all land their next
// occurrence on the Summer bank holiday (Mon 31 Aug 2026) when "today" is
// anywhere in 25–31 Aug. Only Tipsy Vicar carries a dated row for it
// ('special' -> 'on'); the other four have none, so they read 'unconfirmed'.
// That is a real, non-vacuous gap: 1 on, 0 off, 4 unconfirmed.
const SUMMER_BANK_HOLIDAY_LOOKAHEAD = new Date(2026, 7, 25); // 25 Aug 2026, Tue

// New Year's Day 2027 falls on the Bell & Whistle / Crown (Shepherdess Walk) /
// The Painted Wren / The Iron Griffin / The Drifting Swan Friday quizzes,
// none of which has a dated row for it — the whole affected set reads
// unconfirmed. Pins the affected>0, on===0, off===0 edge.
const NEW_YEAR_LOOKAHEAD = new Date(2026, 11, 29); // 29 Dec 2026, Tue

// Mid-July 2026 sits more than 10 days from every mock holiday (nearest are
// 25 May and 31 Aug), so no sweep should be found at all.
const QUIET_MIDSUMMER = new Date(2026, 6, 15); // 15 Jul 2026, Wed

// Christmas Day 2026 (Fri) is the case the review flagged: Bell & Whistle
// (Hoxton) is cancelled that day, The Crown (Shepherdess Walk) runs as
// normal. Both are Friday quizzes whose next occurrence from 20 Dec is
// Christmas Day itself. This is the exact reproduction from the code review.
// The Painted Wren / The Iron Griffin / The Drifting Swan are also weekly
// Friday quizzes with no dated row for the date, so they land in this same
// sweep as three more 'unconfirmed' entries.
const CHRISTMAS_LOOKAHEAD = new Date(2026, 11, 20); // 20 Dec 2026, Sun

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

  it('names the holiday, carries its date, and counts the quizzes it lands on', () => {
    const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
    expect(sweep).not.toBeNull();
    expect(sweep.holidayName).toBe('Summer bank holiday');
    expect(sweep.date).toBe('2026-08-31');
    expect(sweep.affected).toBe(5);
    expect(sweep.on + sweep.off + sweep.unconfirmed).toBe(sweep.affected);
  });

  it('counts on/off/unconfirmed separately rather than lumping off in with on', () => {
    // §7a: an 'off' quiz (cancelled) must never be counted alongside 'on' —
    // that was the bug. Only a dated occurrence that actually settles the
    // date one way or the other counts as on or off; silence is unconfirmed.
    const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
    expect(sweep.on).toBe(1);
    expect(sweep.off).toBe(0);
    expect(sweep.unconfirmed).toBe(4);
  });

  it('can read as entirely unconfirmed when nothing settles the date', () => {
    // New Year's Day: all five affected Friday quizzes have no dated row for it.
    const sweep = holidaySweep(NEW_YEAR_LOOKAHEAD)!;
    expect(sweep.holidayName).toBe("New Year's Day");
    expect(sweep.affected).toBe(5);
    expect(sweep.on).toBe(0);
    expect(sweep.off).toBe(0);
    expect(sweep.unconfirmed).toBe(5);
  });

  it('never counts a cancelled quiz as on — the exact review repro (Christmas Day 2026)', () => {
    // Bell & Whistle is cancelled Christmas Day; The Crown (Shepherdess Walk)
    // runs as normal. The old `confirmed` field counted both as "confirmed",
    // which read as if both were running. They must now be split. The three
    // newer Friday quizzes have no dated row for the date, so they land as
    // 'unconfirmed' alongside the two settled ones.
    const sweep = holidaySweep(CHRISTMAS_LOOKAHEAD)!;
    expect(sweep.holidayName).toBe('Christmas Day');
    expect(sweep.date).toBe('2026-12-25');
    expect(sweep.affected).toBe(5);
    expect(sweep.on).toBe(1);
    expect(sweep.off).toBe(1);
    expect(sweep.unconfirmed).toBe(3);
  });

  it('folds a moved occurrence into off — it does not run on the holiday date itself', () => {
    // The Tipsy Vicar's Monday quiz moves off the Boxing Day substitute
    // (28 Dec) to the 29th. On the question the banner answers — "will I
    // find a quiz running here on the holiday date?" — a move answers no,
    // the same as a cancellation, even though the quiz itself still happens
    // (just not that day). Folding into `off` rather than `on` keeps that
    // question honest.
    const moved = venue({
      id: 'moved',
      day: 'mon',
      anchorDate: '2026-07-06',
      occurrences: [{ date: '2026-12-28', kind: 'moved' as const, newDate: '2026-12-29' }],
    });
    vi.spyOn(dataModule, 'allVenues').mockReturnValue(
      [moved].map(v => ({ ...v, _distanceMiles: 0 }))
    );

    const sweep = holidaySweep(new Date(2026, 11, 26))!; // 26 Dec 2026, Sat
    expect(sweep.holidayName).toBe('Boxing Day (substitute)');
    expect(sweep.on).toBe(0);
    expect(sweep.off).toBe(1);
    vi.restoreAllMocks();
  });

  describe('ignores ended quizzes', () => {
    afterEach(() => vi.restoreAllMocks());

    it('does not count an ended venue in affected, on, off, or unconfirmed', () => {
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
      expect(sweep.on).toBe(0);
      expect(sweep.off).toBe(0);
      expect(sweep.unconfirmed).toBe(1);
    });
  });
});
