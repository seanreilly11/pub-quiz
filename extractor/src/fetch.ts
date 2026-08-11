import { chromium, type Browser } from "playwright";
import { parseRobots, isAllowed, type RobotsRules } from "./robots";
import { stripPage } from "./strip";

export const USER_AGENT = "Round Two Bot/0.1 (+https://roundtwo.example/bot)";
// Booking widgets render inside a cross-origin iframe that page.content() omits.
const BOOKING_FRAME = /designmynight|collins|sevenrooms|resdiary|quandoo|opentable|liveres|yumpingo/i;
const NAV_TIMEOUT_MS = 20_000;
const NETWORK_IDLE_CAP_MS = 5_000;
const MIN_DOMAIN_INTERVAL_MS = 3_000;

export interface FetchOutcome {
  /** Final URL actually used (homepage, or a followed quiz/events page). */
  finalUrl: string;
  /** Raw HTML of the page used. Empty string on robots-disallow / hard error. */
  html: string;
  /** True if we followed a "quiz"/"events" link off the homepage. */
  followedLink: boolean;
  /** True iff we followed a link but the target text still didn't mention a
   *  quiz - a mixed signal that feeds needsHuman (docs §8). */
  followedLinkNoMention: boolean;
  robotsDisallowed: boolean;
  /** True when the page redirected to a DIFFERENT domain than requested (e.g. a
   *  pub URL that redirects to a sibling's site) - identity is suspect. */
  redirectedAway: boolean;
  /** Non-null on a fetch/timeout failure. */
  error: string | null;
}

// --- Session-scoped state ------------------------------------------------

let browserPromise: Promise<Browser> | null = null;
const robotsCache = new Map<string, RobotsRules>();
const lastFetchAt = new Map<string, number>();

async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = chromium.launch({ headless: true });
  }
  return browserPromise;
}

/** Close the shared browser. CLIs call this before exit. */
export async function closeBrowser(): Promise<void> {
  if (browserPromise) {
    const b = await browserPromise;
    await b.close();
    browserPromise = null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** One request per domain every 3s minimum - pubs are on cheap shared hosting. */
async function throttle(hostname: string): Promise<void> {
  const last = lastFetchAt.get(hostname);
  if (last !== undefined) {
    const wait = MIN_DOMAIN_INTERVAL_MS - (Date.now() - last);
    if (wait > 0) await sleep(wait);
  }
  lastFetchAt.set(hostname, Date.now());
}

async function robotsFor(origin: string): Promise<RobotsRules> {
  const cached = robotsCache.get(origin);
  if (cached) return cached;
  let rules: RobotsRules;
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { "user-agent": USER_AGENT },
    });
    rules = res.ok
      ? parseRobots(await res.text(), USER_AGENT)
      : { rules: [] }; // no robots.txt -> allow all
  } catch {
    rules = { rules: [] }; // unreachable robots.txt -> allow all
  }
  robotsCache.set(origin, rules);
  return rules;
}

async function allowedByRobots(url: string): Promise<boolean> {
  const u = new URL(url);
  const rules = await robotsFor(u.origin);
  return isAllowed(rules, u.pathname);
}

async function loadPage(
  browser: Browser,
  url: string,
): Promise<{
  html: string;
  text: string;
  page: import("playwright").Page;
  finalUrl: string;
}> {
  // ignoreHTTPSErrors: cheap pub hosting often has mismatched/expired certs;
  // we're only reading a public page, so a cert-name mismatch shouldn't kill it.
  const page = await browser.newPage({
    userAgent: USER_AGENT,
    ignoreHTTPSErrors: true,
  });
  // Load on domcontentloaded (reliable), then give the page a capped window to
  // settle for JS-rendered content. Many sites never reach networkidle, so we
  // proceed with what loaded rather than failing the whole fetch (spec §6:
  // "wait for network idle, but with a cap").
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
  await page
    .waitForLoadState("networkidle", { timeout: NETWORK_IDLE_CAP_MS })
    .catch(() => {});
  let html = await page.content();
  // Pull in booking-widget iframes (DesignMyNight et al.) so a quiz that only
  // appears as a bookable option inside the cross-origin widget is visible to
  // the strip and the booking signal.
  for (const frame of page.frames()) {
    if (frame === page.mainFrame() || !BOOKING_FRAME.test(frame.url())) continue;
    try {
      html += `\n<!-- widget-frame -->\n${await frame.content()}`;
    } catch {
      /* frame detached or inaccessible - skip */
    }
  }
  const { text } = stripPage(html);
  return { html, text, page, finalUrl: page.url() };
}

function crossDomain(a: string, b: string): boolean {
  try {
    return new URL(a).hostname.replace(/^www\./, "") !==
      new URL(b).hostname.replace(/^www\./, "");
  } catch {
    return false;
  }
}

/**
 * Fetch a pub page. Honours robots.txt, rate-limits per domain, waits for
 * network idle (20s cap), and - if the homepage text doesn't mention a quiz -
 * follows up to one "quiz"/"events" link. Never calls Claude.
 */
export async function fetchPage(
  url: string,
  opts: { skipRobots?: boolean; verbose?: boolean } = {},
): Promise<FetchOutcome> {
  const base: FetchOutcome = {
    finalUrl: url,
    html: "",
    followedLink: false,
    followedLinkNoMention: false,
    robotsDisallowed: false,
    redirectedAway: false,
    error: null,
  };

  let hostname: string;
  try {
    hostname = new URL(url).hostname;
  } catch {
    return { ...base, error: `invalid_url: ${url}` };
  }

  if (!opts.skipRobots && !(await allowedByRobots(url))) {
    return { ...base, robotsDisallowed: true };
  }

  try {
    const browser = await getBrowser();
    await throttle(hostname);
    const home = await loadPage(browser, url);

    // Record where we actually landed. A cross-domain redirect (a pub URL that
    // redirects to a sibling's site) makes the page identity suspect - carried
    // into every return below via base.
    base.finalUrl = home.finalUrl;
    base.redirectedAway = crossDomain(url, home.finalUrl);

    // Use the homepage if it names a quiz (incl. a homepage booking widget whose
    // Quiz option rendered into the text). Otherwise fall through and follow to a
    // what's-on/events page - many pubs describe the quiz on a subpage even when
    // a booking widget sits on the homepage, so we must NOT stay put just because
    // a widget is present (that regressed real quizzes in calibration).
    if (/quiz/i.test(home.text)) {
      const html = home.html;
      await home.page.close();
      return { ...base, html };
    }

    // Homepage doesn't mention a quiz - try to follow one link.
    const links = await home.page.$$eval("a[href]", (as) =>
      as.map((a) => ({
        href: a.getAttribute("href") ?? "",
        text: (a.textContent ?? "").trim(),
      })),
    );
    // Pick a link to follow: quiz / what's-on / events pages. Skip
    // non-navigable hrefs (javascript:, mailto:, tel:, #) and private-hire /
    // functions destinations (never the quiz - and the old code kept wandering
    // onto them). Rank quiz > what's-on > events so a hire page never wins.
    const NON_QUIZ = /function|hire|wedding|christmas|private|meeting|party|nye|new-?year/i;
    const isCandidate = (l: { href: string; text: string }) => {
      if (/^\s*(javascript:|mailto:|tel:|#)/i.test(l.href)) return false;
      const hay = `${l.href} ${l.text}`;
      if (NON_QUIZ.test(hay)) return false;
      return /quiz|what'?s|events?/i.test(hay);
    };
    const rank = (l: { href: string; text: string }) => {
      const h = `${l.href} ${l.text}`.toLowerCase();
      if (/quiz/.test(h)) return 0;
      if (/what'?s/.test(h)) return 1;
      return 2;
    };
    const candidate = links.filter(isCandidate).sort((a, b) => rank(a) - rank(b))[0];

    if (!candidate) {
      const html = home.html;
      await home.page.close();
      return { ...base, html };
    }

    await home.page.close();

    let target: URL;
    try {
      target = new URL(candidate.href, url);
    } catch {
      return { ...base, html: home.html };
    }

    // Only follow http(s); anything else (js:, mailto:, data:) isn't a page.
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      return { ...base, html: home.html };
    }

    if (!opts.skipRobots && !(await allowedByRobots(target.href))) {
      // Can't follow; fall back to the homepage we already have.
      return { ...base, html: home.html };
    }

    if (opts.verbose) {
      console.error(`[fetch] following link -> ${target.href}`);
    }
    await throttle(target.hostname);
    const followed = await loadPage(browser, target.href);
    const html = followed.html;
    const followedLinkNoMention = !/quiz/i.test(followed.text);
    await followed.page.close();

    return {
      ...base,
      finalUrl: target.href,
      html,
      followedLink: true,
      followedLinkNoMention,
    };
  } catch (err) {
    return { ...base, error: `fetch_failed: ${(err as Error).message}` };
  }
}
