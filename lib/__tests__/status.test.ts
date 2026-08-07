import { describe, it, expect } from 'vitest';
import { holidayState, themeFor, upcomingThemes } from '../status';
import { nextOccurrence } from '../occurrence';
import type { TriviaVenue } from '../types';

function venue(overrides: Partial<TriviaVenue> = {}): TriviaVenue {
  return {
    id: 'x', slug: 'x', eventSlug: 'friday-quiz', name: 'X', area: 'A', street: 'S', city: 'London',
    lat: 51.5, lng: -0.09,
    day: 'fri', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-12-25',
    entryFeeRaw: null, bookingRequired: null, maxTeamSize: null, minAge: null, prize: null, host: null, generalNotes: null,
    websiteUrl: 'https://x.co', status: 'live',
    verification: { source: 'pub', foundDate: '2026-01-01', emailDate: '2026-01-02', confirmedDate: '2026-06-01' },
    ...overrides,
  };
}
const at = (iso: string) => { const [y,m,d] = iso.split('-').map(Number); return new Date(y, m-1, d, 9); };

describe('holidayState', () => {
  it('is null when the next occurrence is not a holiday', () => {
    const v = venue({ anchorDate: '2026-07-03' }); // an ordinary Friday
    expect(holidayState(v, nextOccurrence(v, at('2026-07-01'))!)).toBeNull();
  });

  it('reports "not confirmed" when a holiday has no occurrence row', () => {
    // The honest gap: we know a disruptive date is coming and have not heard.
    const v = venue();
    expect(holidayState(v, nextOccurrence(v, at('2026-12-25'))!)?.kind).toBe('unconfirmed');
  });

  it('reports "on as normal" for a special row', () => {
    const v = venue({ occurrences: [{ date: '2026-12-25', kind: 'special', note: 'Running as usual' }] });
    expect(holidayState(v, nextOccurrence(v, at('2026-12-25'))!)?.kind).toBe('on');
  });

  it('reports "off" when the holiday night is cancelled', () => {
    const v = venue({ occurrences: [{ date: '2026-12-25', kind: 'cancelled', note: 'Closed' }] });
    // Cancelled pushes the occurrence to 1 Jan, itself a holiday with no row,
    // so the state describes the date we skipped.
    const occ = nextOccurrence(v, at('2026-12-25'))!;
    expect(holidayState(v, occ)?.kind).toBe('off');
  });

  it('reports "moved" with the new day', () => {
    const v = venue({ occurrences: [{ date: '2026-12-25', kind: 'moved', newDate: '2026-12-24' }] });
    const state = holidayState(v, nextOccurrence(v, at('2026-12-24'))!);
    expect(state?.kind).toBe('moved');
    expect(state?.label).toMatch(/thursday/i);
  });
});

describe('themeFor', () => {
  it('returns the theme on the next occurrence', () => {
    const v = venue({ anchorDate: '2026-07-03', occurrences: [{ date: '2026-07-03', kind: 'themed', theme: '90s music' }] });
    expect(themeFor(nextOccurrence(v, at('2026-07-03'))!)).toBe('90s music');
  });

  it('returns null when the night has no theme', () => {
    const v = venue({ anchorDate: '2026-07-03' });
    expect(themeFor(nextOccurrence(v, at('2026-07-03'))!)).toBeNull();
  });

  it('returns null for a cancellation, which is not a theme', () => {
    const v = venue({ anchorDate: '2026-07-03', occurrences: [{ date: '2026-07-03', kind: 'cancelled' }] });
    expect(themeFor(nextOccurrence(v, at('2026-07-03'))!)).toBeNull();
  });
});

describe('upcomingThemes', () => {
  const themed = venue({
    anchorDate: '2026-07-03',
    occurrences: [
      { date: '2026-06-26', kind: 'themed', theme: 'Old news' },
      { date: '2026-07-03', kind: 'themed', theme: 'Film' },
      { date: '2026-07-10', kind: 'themed', theme: 'Music' },
      { date: '2026-07-17', kind: 'themed', theme: 'General' },
      { date: '2026-07-24', kind: 'special',  note: 'Charity night' },
    ],
  });

  it('lists future themes in date order', () => {
    const list = upcomingThemes(themed, at('2026-07-01'));
    expect(list.map(t => t.theme)).toEqual(['Film', 'Music', 'General']);
  });

  it('drops past-dated themes silently', () => {
    // §7: never show yesterday's theme.
    expect(upcomingThemes(themed, at('2026-07-01')).some(t => t.theme === 'Old news')).toBe(false);
  });

  it('ignores non-themed rows', () => {
    expect(upcomingThemes(themed, at('2026-07-01')).some(t => t.theme === undefined)).toBe(false);
  });

  it('returns an empty list when nothing is themed', () => {
    expect(upcomingThemes(venue({ anchorDate: '2026-07-03' }), at('2026-07-01'))).toEqual([]);
  });
});
