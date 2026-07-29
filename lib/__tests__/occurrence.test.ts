import { describe, it, expect } from 'vitest';
import { nextOccurrence } from '../occurrence';
import { toISODate } from '../dates';
import type { TriviaVenue } from '../types';

/** Minimal venue builder — only the fields nextOccurrence reads. */
function venue(overrides: Partial<TriviaVenue> = {}): TriviaVenue {
  return {
    id: 'x', slug: 'x', name: 'X', area: 'A', city: 'London',
    lat: 51.5, lng: -0.09,
    day: 'tue', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly',
    anchorDate: '2026-07-07',        // a Tuesday
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    generalNotes: '', websiteUrl: 'https://x.co',
    verification: { source: 'pub', foundDate: '2 Apr', emailDate: '5 Apr', confirmedDate: '12 Jun' },
    ...overrides,
  };
}

/** 'YYYY-MM-DD' at 09:00 local — a mid-morning "now". */
const at = (iso: string, hour = 9) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, hour);
};

describe('nextOccurrence — weekly', () => {
  it('returns today when today is the quiz day', () => {
    const occ = nextOccurrence(venue(), at('2026-07-21'))!;
    expect(toISODate(occ.date)).toBe('2026-07-21');
  });

  it('returns the coming Tuesday from a Wednesday', () => {
    const occ = nextOccurrence(venue(), at('2026-07-22'))!;
    expect(toISODate(occ.date)).toBe('2026-07-28');
  });

  it('still returns today late on the quiz night', () => {
    const occ = nextOccurrence(venue(), at('2026-07-21', 23))!;
    expect(toISODate(occ.date)).toBe('2026-07-21');
    expect(occ.isTonight).toBe(true);
  });

  it('handles a "now" earlier than the anchor date', () => {
    const occ = nextOccurrence(venue({ anchorDate: '2026-07-07' }), at('2026-06-30'))!;
    expect(toISODate(occ.date)).toBe('2026-07-07');
  });

  it('derives the weekday from anchorDate, not from `day`', () => {
    // anchor is a Tuesday but `day` claims Friday — anchorDate wins
    const occ = nextOccurrence(venue({ day: 'fri' }), at('2026-07-22'))!;
    expect(toISODate(occ.date)).toBe('2026-07-28'); // a Tuesday
  });
});

describe('nextOccurrence — fortnightly', () => {
  const fortnightly = venue({ frequencyKey: 'fortnightly', anchorDate: '2026-07-07' });

  it('returns the anchor date itself when now is the anchor', () => {
    const occ = nextOccurrence(fortnightly, at('2026-07-07'))!;
    expect(toISODate(occ.date)).toBe('2026-07-07');
  });

  it('skips the off-week Tuesday', () => {
    // 14 Jul is a Tuesday but an off week
    const occ = nextOccurrence(fortnightly, at('2026-07-14'))!;
    expect(toISODate(occ.date)).toBe('2026-07-21');
  });

  it('lands on the on-week Tuesday', () => {
    const occ = nextOccurrence(fortnightly, at('2026-07-21'))!;
    expect(toISODate(occ.date)).toBe('2026-07-21');
  });

  it('advances a full cycle across a month boundary', () => {
    const occ = nextOccurrence(fortnightly, at('2026-07-22'))!;
    expect(toISODate(occ.date)).toBe('2026-08-04');
  });
});

describe('nextOccurrence — labels', () => {
  it('labels the quiz day "On tonight"', () => {
    const occ = nextOccurrence(venue(), at('2026-07-21'))!;
    expect(occ.label).toBe('On tonight');
    expect(occ.isTonight).toBe(true);
  });

  it('labels the day before "Tomorrow"', () => {
    const occ = nextOccurrence(venue(), at('2026-07-20'))!;
    expect(occ.label).toBe('Tomorrow');
    expect(occ.isTonight).toBe(false);
  });

  it('labels anything further out with the date', () => {
    const occ = nextOccurrence(venue(), at('2026-07-22'))!;
    expect(occ.label).toBe('Next: Tue 28 Jul');
    expect(occ.isTonight).toBe(false);
  });

  it('carries the venue start time through', () => {
    const occ = nextOccurrence(venue(), at('2026-07-21'))!;
    expect(occ.time).toBe('8:00pm');
  });
});
