import type { TriviaVenue } from "./types";
import { SITE_URL } from "./site";

/** The fields a URL is built from - narrower than TriviaVenue so the sitemap,
 *  JSON-LD and tests can all call these without constructing a whole venue. */
type Addressable = Pick<TriviaVenue, "city" | "slug" | "eventSlug">;

/**
 * The canonical path for one quiz.
 *
 * Centralised because the canonical tag, the sitemap, the JSON-LD `url` and
 * every internal link must agree exactly - a mismatch between any two of them
 * is an SEO bug that renders as nothing visible.
 */
export function eventPath(v: Addressable): string {
  return `/quiz/${v.city.toLowerCase()}/${v.slug}/${v.eventSlug}`;
}

/** The venue-level path - redirects to the single quiz, or lists them. */
export function venuePath(v: Pick<TriviaVenue, "city" | "slug">): string {
  return `/quiz/${v.city.toLowerCase()}/${v.slug}`;
}

/** A path promoted to a fully-qualified URL, for sitemaps and JSON-LD. */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}
