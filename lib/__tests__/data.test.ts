import { describe, it, expect } from 'vitest';
import { getVenues, getVenueBySlug } from '../data';
import { parseISODate, weekdayIndex } from '../dates';
import { nextOccurrence } from '../occurrence';

const DAY_INDEX: Record<string, number> = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};

describe('getVenues', () => {
  it('returns all 11 venues when no filters', () => {
    expect(getVenues()).toHaveLength(11);
  });

  it('filters by day', () => {
    const results = getVenues({ day: 'tue' });
    expect(results.every(v => v.day === 'tue')).toBe(true);
    expect(results.length).toBeGreaterThan(0);
  });

  it('filters by distance', () => {
    const tight = getVenues({ within: 0.5 });
    const wide = getVenues({ within: 5 });
    expect(tight.length).toBeLessThanOrEqual(wide.length);
  });

  it('filters by search query (pub name)', () => {
    const results = getVenues({ q: 'Foxed' });
    expect(results.some(v => v.name.includes('Foxed'))).toBe(true);
  });

  it('filters by search query (area)', () => {
    const results = getVenues({ q: 'shoreditch' });
    expect(results.some(v => v.area.toLowerCase().includes('shoreditch'))).toBe(true);
  });

  it('returns empty array when nothing matches', () => {
    expect(getVenues({ q: 'zzznomatch' })).toHaveLength(0);
  });

  it('returns venues sorted by distance ascending', () => {
    const venues = getVenues();
    const distances = venues.map(v => v._distanceMiles);
    for (let i = 1; i < distances.length; i++) {
      expect(distances[i]).toBeGreaterThanOrEqual(distances[i - 1]!);
    }
  });
});

describe('getVenueBySlug', () => {
  it('finds a venue by city and slug', () => {
    const v = getVenueBySlug('london', 'foxed-badger');
    expect(v).toBeDefined();
    expect(v!.name).toBe('The Foxed Badger');
  });

  it('returns undefined for unknown slug', () => {
    expect(getVenueBySlug('london', 'nope')).toBeUndefined();
  });
});

describe('mock data — recurrence fields', () => {
  it('gives every venue a frequencyKey and an anchorDate', () => {
    for (const v of getVenues({ within: 100 })) {
      expect(v.frequencyKey).toBeDefined();
      expect(v.anchorDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('keeps anchorDate\'s weekday consistent with the `day` field', () => {
    for (const v of getVenues({ within: 100 })) {
      expect(weekdayIndex(parseISODate(v.anchorDate))).toBe(DAY_INDEX[v.day]);
    }
  });

  it('gives every monthly venue a weekOfMonth', () => {
    for (const v of getVenues({ within: 100 })) {
      if (v.frequencyKey === 'monthly') expect(v.weekOfMonth).toBeGreaterThan(0);
    }
  });

  it('covers all three frequency patterns', () => {
    const keys = new Set(getVenues({ within: 100 }).map(v => v.frequencyKey));
    expect(keys).toContain('weekly');
    expect(keys).toContain('fortnightly');
    expect(keys).toContain('monthly');
  });

  it('includes at least one venue with an occurrence', () => {
    const withOccurrence = getVenues({ within: 100 }).filter(v => v.occurrences?.length);
    expect(withOccurrence.length).toBeGreaterThan(0);
  });

  it('resolves a next occurrence for every venue', () => {
    for (const v of getVenues({ within: 100 })) {
      expect(nextOccurrence(v, new Date(2026, 6, 21))).not.toBeNull();
    }
  });
});

describe('mock data — variant coverage', () => {
  const all = () => getVenues({ within: 100 });

  it('covers every day of the week, so no day chip is a dead end', () => {
    const days = new Set(all().map(v => v.day));
    for (const d of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) {
      expect(days).toContain(d);
    }
  });

  it('covers a weekOfMonth other than the first', () => {
    const monthly = all().filter(v => v.frequencyKey === 'monthly');
    expect(monthly.some(v => v.weekOfMonth === 1)).toBe(true);
    expect(monthly.some(v => (v.weekOfMonth ?? 1) > 1)).toBe(true);
  });

  it('covers both occurrence kinds', () => {
    const kinds = new Set(all().flatMap(v => v.occurrences ?? []).map(e => e.kind));
    expect(kinds).toContain('cancelled');
    expect(kinds).toContain('moved');
  });

  it('covers occurrences both with and without a note', () => {
    const occurrences = all().flatMap(v => v.occurrences ?? []);
    expect(occurrences.some(e => e.note)).toBe(true);
    expect(occurrences.some(e => !e.note)).toBe(true);
  });

  it('covers a moved occurrence with and without a newTime', () => {
    // Narrow inline with `&&` — EventOccurrence is a discriminated union, so a
    // bare .filter() would not narrow the element type for the .newTime access.
    const occurrences = all().flatMap(v => v.occurrences ?? []);
    expect(occurrences.some(e => e.kind === 'moved' && !!e.newTime)).toBe(true);
    expect(occurrences.some(e => e.kind === 'moved' && !e.newTime)).toBe(true);
  });

  it('covers both verification sources', () => {
    const sources = new Set(all().map(v => v.verification.source));
    expect(sources).toContain('pub');
    expect(sources).toContain('website');
  });

  it('covers booking required and not required', () => {
    expect(all().some(v => v.bookingRequired)).toBe(true);
    expect(all().some(v => !v.bookingRequired)).toBe(true);
  });

  it('covers venues with and without food & drink deals', () => {
    expect(all().some(v => v.foodDrinkDeals)).toBe(true);
    expect(all().some(v => !v.foodDrinkDeals)).toBe(true);
  });

  it('covers free and paid entry', () => {
    expect(all().some(v => v.entryFeeRaw !== null && /free/i.test(v.entryFeeRaw))).toBe(true);
    expect(all().some(v => v.entryFeeRaw !== null && v.entryFeeRaw.includes('£'))).toBe(true);
  });

  it('places every occurrence on a real date of its venue pattern', () => {
    // An occurrence on a date the pattern never produces is dead data.
    for (const v of all()) {
      for (const e of v.occurrences ?? []) {
        expect(weekdayIndex(parseISODate(e.date))).toBe(DAY_INDEX[v.day]);
      }
    }
  });
});

describe('getVenues — tonight filter', () => {
  // 21 Jul 2026 is a Tuesday; venues 1 and 8 are weekly Tuesday quizzes.
  const tuesday = new Date(2026, 6, 21, 9);

  it('returns only venues running today', () => {
    const results = getVenues({ tonight: true, within: 100 }, tuesday);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every(v => v.day === 'tue')).toBe(true);
  });

  it('returns everything when tonight is off', () => {
    const all = getVenues({ within: 100 }, tuesday);
    const tonight = getVenues({ tonight: true, within: 100 }, tuesday);
    expect(tonight.length).toBeLessThan(all.length);
  });

  it('excludes a venue whose occurrence today is cancelled', () => {
    // Venue 8 is cancelled on 22 Dec 2026, a Tuesday
    const results = getVenues({ tonight: true, within: 100 }, new Date(2026, 11, 22, 9));
    expect(results.some(v => v.slug === 'wickham-tavern')).toBe(false);
  });
});
