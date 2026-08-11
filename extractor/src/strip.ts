import * as cheerio from "cheerio";

export interface Stripped {
  /** Visible text, whitespace-collapsed. */
  text: string;
  /** Inner HTML of the main content region (for the extraction prompt). */
  mainHtml: string;
}

// Chrome we never want to send to Claude: scripts/styles, site nav and footer,
// cookie/consent banners. Kept deliberately broad but attribute-scoped so it
// doesn't eat real content.
const REMOVE_SELECTORS = [
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "iframe",
  "nav",
  "footer",
  "header",
  '[role="navigation"]',
  '[role="banner"]',
  '[role="contentinfo"]',
  '[class*="cookie" i]',
  '[id*="cookie" i]',
  '[class*="consent" i]',
  '[id*="consent" i]',
  '[class*="cookie-banner" i]',
  '[aria-label*="cookie" i]',
].join(", ");

/**
 * Strip a rendered HTML page down to its visible text plus the main content
 * HTML. Pure and DOM-library-based (cheerio) so it is unit-testable without a
 * browser or the network.
 */
export function stripPage(html: string): Stripped {
  const $ = cheerio.load(html);
  $(REMOVE_SELECTORS).remove();

  // Prefer an explicit <main>; fall back to an ARIA main; else <body>
  // (cheerio.load always wraps in html/body, so <body> is present).
  const root = $("main").first().length
    ? $("main").first()
    : $('[role="main"]').first().length
      ? $('[role="main"]').first()
      : $("body").first();

  const mainHtml = root.html() ?? "";
  const text = root.text().replace(/\s+/g, " ").trim();
  return { text, mainHtml };
}

/** Rough token estimate (~4 chars/token) for the ~15k cap in docs section 6. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
