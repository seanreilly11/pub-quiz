/**
 * The public origin, with no trailing slash.
 *
 * PLACEHOLDER DOMAIN - no domain has been registered yet. Set
 * NEXT_PUBLIC_SITE_URL before deploying, or every canonical tag and sitemap
 * entry will name a host we do not own.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://roundtwo.london"
).replace(/\/+$/, "");
