import { describe, it, expect } from 'vitest';
import { parseFilters } from '../filters';
import { DEFAULT_WITHIN, MAX_WITHIN } from '../geo';

describe('parseFilters — radius', () => {
  it('uses the shared default when none is given', () => {
    // This entry point once defaulted to 3 while getVenues defaulted to 5, so
    // the radius depended on whether you arrived through the URL. Nothing
    // covered it, because the function was module-private in app/page.tsx.
    expect(parseFilters({}).within).toBe(DEFAULT_WITHIN);
  });

  it('clamps a radius above the cap rather than trusting the URL', () => {
    expect(parseFilters({ within: '20' }).within).toBe(MAX_WITHIN);
  });

  it('clamps a radius below the floor', () => {
    expect(parseFilters({ within: '0' }).within).toBe(0.5);
    expect(parseFilters({ within: '-4' }).within).toBe(0.5);
  });

  it('falls back to the default for a value that is not a number', () => {
    expect(parseFilters({ within: 'lots' }).within).toBe(DEFAULT_WITHIN);
  });

  it('keeps a legitimate radius untouched', () => {
    expect(parseFilters({ within: '4.5' }).within).toBe(4.5);
  });

  it('reaches the furthest venue at the cap', () => {
    // The cap is only meaningful if the URL can actually express it.
    expect(parseFilters({ within: String(MAX_WITHIN) }).within).toBe(MAX_WITHIN);
  });
});

describe('parseFilters — day and tonight', () => {
  it('accepts a valid day', () => {
    expect(parseFilters({ day: 'tue' }).day).toBe('tue');
  });

  it('ignores a day it does not recognise', () => {
    expect(parseFilters({ day: 'funday' }).day).toBe('any');
  });

  it('lets tonight win over a day, since the two are exclusive', () => {
    const f = parseFilters({ day: 'tue', tonight: '1' });
    expect(f.tonight).toBe(true);
    expect(f.day).toBe('any');
  });

  it('treats any tonight value other than 1 as off', () => {
    expect(parseFilters({ tonight: 'true' }).tonight).toBe(false);
    expect(parseFilters({ tonight: '0' }).tonight).toBe(false);
  });
});

describe('parseFilters — search', () => {
  it('passes a query through', () => {
    expect(parseFilters({ q: 'crown' }).q).toBe('crown');
  });

  it('defaults to an empty query rather than undefined', () => {
    expect(parseFilters({}).q).toBe('');
  });
});
