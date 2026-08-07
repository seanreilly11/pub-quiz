/**
 * Turn a display name into a URL slug.
 *
 * Shared so that the reserved-word list, the venue/area checks and any future
 * slug generator all agree on what a name becomes. Two of them disagreeing is
 * how a reserved word slips through: `isReservedSlug` would be testing a
 * different string from the one that ends up in the URL.
 *
 * Apostrophes are dropped rather than hyphenated — "New Year's Day" is
 * `new-years-day`, not `new-year-s-day`.
 */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
