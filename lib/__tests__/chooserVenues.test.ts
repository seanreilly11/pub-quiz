import { describe, it, expect } from 'vitest';
import { chooserVenues } from '../chooserVenues';

// §7a-adjacent bug: sitemap.ts used to key its "does this venue have more
// than one quiz" count on `v.slug` alone, matching every other lookup in the
// codebase (getEventBySlug, getVenueQuizzes, resolveVenueAlias, eventPath)
// which key on city + slug. Invisible with single-city mock data, but on a
// second city two distinct one-quiz venues sharing a slug get merged into
// one "two-quiz" venue.
function row(city: string, slug: string, eventSlug: string) {
  return { city, slug, eventSlug };
}

describe('chooserVenues', () => {
  it('treats same-slug venues in different cities as separate, not a false multi-quiz venue', () => {
    // Real bug reproduction: one quiz each, same slug, different cities.
    // Naive slug-only counting sees two rows for 'the-anchor' and wrongly
    // calls it a two-quiz venue in whichever city `find` hits first.
    const london = row('London', 'the-anchor', 'monday-quiz');
    const manchester = row('Manchester', 'the-anchor', 'friday-quiz');

    expect(chooserVenues([london, manchester])).toEqual([]);
  });

  it('still finds a genuine multi-quiz venue within one city', () => {
    const a = row('London', 'the-brass-monkey', 'monday-quiz');
    const b = row('London', 'the-brass-monkey', 'thursday-quiz');

    const result = chooserVenues([a, b]);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(a);
  });

  it('finds a multi-quiz venue in EACH city when both have one, keyed separately', () => {
    const londonA = row('London', 'the-anchor', 'monday-quiz');
    const londonB = row('London', 'the-anchor', 'thursday-quiz');
    const manchesterA = row('Manchester', 'the-anchor', 'tuesday-quiz');
    const manchesterB = row('Manchester', 'the-anchor', 'friday-quiz');

    const result = chooserVenues([londonA, londonB, manchesterA, manchesterB]);
    expect(result).toHaveLength(2);
    expect(result).toContainEqual(londonA);
    expect(result).toContainEqual(manchesterA);
  });

  it('is case-insensitive on city, matching how every other lookup treats it', () => {
    const a = row('London', 'the-anchor', 'monday-quiz');
    const b = row('london', 'the-anchor', 'thursday-quiz');
    expect(chooserVenues([a, b])).toHaveLength(1);
  });

  it('returns an empty list when every venue is single-quiz', () => {
    expect(chooserVenues([row('London', 'a', 'x'), row('London', 'b', 'y')])).toEqual([]);
  });
});
