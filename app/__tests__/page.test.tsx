import { describe, it, expect } from 'vitest';
import { metadata } from '../page';

// §6a: the map's URL state (`?lat=&lng=&zoom=`, `?day=`, …) must never be
// indexable, or Google treats every pan/zoom/filter combination as a
// distinct page and burns its crawl budget on an effectively infinite set of
// coordinate URLs. `/london/tuesday`-style pages are meant to be the
// indexable version of a filtered view later — not this one.
//
// `metadata` here is a static export rather than `generateMetadata(props)`,
// so there is no `searchParams` for it to read in the first place — this
// test locks in that shape as much as the value, so a future edit that
// starts deriving the canonical from the query string fails loudly.
describe('/ — canonical', () => {
  it('always canonicalises to bare `/`, independent of any query params', () => {
    expect(metadata.alternates).toEqual({ canonical: '/' });
  });
});
