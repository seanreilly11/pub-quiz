import { HOLIDAYS } from "./holidays";
import { slugify } from "./slugify";

/** Route words and section names that own a slot in `/[city]/[segment]`. */
const ROUTE_WORDS = [
  "quiz",
  "meet",
  "admin",
  "themes",
  "hosts",
  "privacy",
  "cookies",
  "terms",
  "api",
  "bank-holidays",
];

const DAY_NAMES = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

/**
 * Slugs a venue, area or city may never take.
 *
 * §6a defers the SEO landing pages but reserves their namespace now: they will
 * live at `/[city]/[segment]` - `/london/tuesday`, `/london/shoreditch`. An
 * area slugged `tuesday` would collide with a day page, and §7a forbids ever
 * changing a slug once issued. So the cost of getting this wrong is not a bug
 * that can be patched; it is a URL that can never be fixed.
 *
 * Holiday slugs are **derived** from `lib/holidays.ts` rather than copied, so a
 * holiday added there can never silently become a legal venue slug.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  ...DAY_NAMES,
  ...ROUTE_WORDS,
  ...HOLIDAYS.map((h) => slugify(h.name)),
]);

/**
 * Would this slug collide with the reserved namespace?
 *
 * Matches the whole slug, never a substring: `the-quiz-house-camden` contains
 * "quiz" but could not collide with `/london/quiz`, and reserving it would rule
 * out perfectly good pub names.
 */
export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.toLowerCase());
}
