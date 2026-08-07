/** The fields grouping needs - narrower than a full venue so this can be
 *  unit-tested with a hand-built array instead of the real dataset. */
interface Locatable {
  city: string;
  slug: string;
}

/**
 * One representative row per venue that runs more than one quiz, grouped by
 * city + slug - the same key every other lookup in the codebase uses
 * (`getEventBySlug`, `getVenueQuizzes`, `resolveVenueAlias`, `eventPath`).
 *
 * Keying on slug alone (as `sitemap.ts` used to) is invisible with
 * single-city data, but on a second city two distinct one-quiz venues that
 * happen to share a slug get merged into a false two-quiz venue - the
 * sitemap then emits one chooser URL for whichever city `find` hits first,
 * and the other city's venue is never listed at all.
 */
export function chooserVenues<T extends Locatable>(venues: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const v of venues) {
    const key = `${v.city.toLowerCase()}/${v.slug}`;
    const group = groups.get(key);
    if (group) group.push(v);
    else groups.set(key, [v]);
  }
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => group[0]);
}
