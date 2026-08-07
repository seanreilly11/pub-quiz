/**
 * Retired venue slugs, keyed `'<city>/<old-slug>'` → current slug.
 *
 * Mirrors the `venue_slug_aliases` table. §7a: a slug is never reused and an
 * old link must never silently resolve to a different pub, so retirement is
 * recorded rather than dropped.
 *
 * The one entry here is a mock - `the-foxed-badger` predates the rule that
 * every slug carries its area - and exists so the redirect is built rather
 * than assumed.
 */
export const VENUE_SLUG_ALIASES: Record<string, string> = {
  "london/the-foxed-badger": "the-foxed-badger-shoreditch",
};

/** The current slug for a retired one, or undefined if it was never retired. */
export function resolveVenueAlias(
  city: string,
  venueSlug: string,
): string | undefined {
  return VENUE_SLUG_ALIASES[`${city.toLowerCase()}/${venueSlug}`];
}
