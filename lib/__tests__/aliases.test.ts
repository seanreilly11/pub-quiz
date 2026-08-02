import { describe, it, expect } from 'vitest';
import { resolveVenueAlias, VENUE_SLUG_ALIASES } from '../aliases';
import { allVenues } from '../data';

describe('resolveVenueAlias', () => {
  it('maps a retired slug to the current one', () => {
    expect(resolveVenueAlias('london', 'the-foxed-badger')).toBe('the-foxed-badger-shoreditch');
  });

  it('is case-insensitive on the city', () => {
    expect(resolveVenueAlias('London', 'the-foxed-badger')).toBe('the-foxed-badger-shoreditch');
  });

  it('returns undefined for a slug that was never retired', () => {
    expect(resolveVenueAlias('london', 'the-foxed-badger-shoreditch')).toBeUndefined();
  });
});

describe('the alias table', () => {
  it('never points at a slug that does not exist', () => {
    const live = new Set(allVenues().map(v => v.slug));
    for (const [from, to] of Object.entries(VENUE_SLUG_ALIASES)) {
      expect(live.has(to), `${from} → ${to}`).toBe(true);
    }
  });

  it('never shadows a slug that is currently in use', () => {
    // §7a: a retired slug is never reused. If an alias key were also a live
    // slug, the alias would hijack a real page.
    const live = new Set(allVenues().map(v => `london/${v.slug}`));
    for (const key of Object.keys(VENUE_SLUG_ALIASES)) {
      expect(live.has(key), `${key} is both an alias and a live slug`).toBe(false);
    }
  });
});
