import type { Verification } from "./types";
import { parseISODate, formatShort, startOfLocalDay, dayDiff } from "./dates";

/** '2026-06-12' → '12 Jun'. Null in, null out - an absent date is not an error. */
export function formatBadgeDate(iso: string | null): string | null {
  if (!iso) return null;
  // formatShort gives 'Fri 12 Jun'; the badge wants only the day and month.
  return formatShort(parseISODate(iso)).split(" ").slice(1).join(" ");
}

/**
 * The date a listing's accuracy actually rests on.
 *
 * The `source === 'pub'` check is load-bearing, not defensive. A reply is only
 * a reply if a pub sent one; a website-sourced row carrying a stray
 * `confirmedDate` must not be dated from it. Without this check the sitemap
 * once told crawlers a listing was verified on a date the page itself reported
 * as "Awaiting pub reply" - the exact kind of unbacked claim §7a exists to
 * prevent.
 *
 * Shared by `lastCheckedDate` and `confirmationState` so the two cannot drift:
 * a listing's badge and its `lastmod` are then the same fact by construction.
 */
function verifiedOn(v: Verification): string {
  return v.source === "pub" && v.confirmedDate !== null
    ? v.confirmedDate
    : v.foundDate;
}

/**
 * The date we last checked this listing was still accurate.
 *
 * Centralised because the sitemap and EndedNotice both need "the date we last
 * checked" and must agree on what that means.
 */
export function lastCheckedDate(v: Verification): string {
  return verifiedOn(v);
}

export type ConfirmationAge = "fresh" | "ageing" | "stale";

export interface ConfirmationState {
  age: ConfirmationAge;
  /** The ISO date the age was derived from. */
  date: string;
  /** True only when a real pub reply backs this listing. */
  confirmedByPub: boolean;
}

// Roughly 3 and 6 months. Days rather than calendar months: the exact
// boundary does not matter, and day arithmetic has no edge cases.
const AGEING_AFTER_DAYS = 91;
const STALE_AFTER_DAYS = 182;

/**
 * How much weight a listing's confirmation still carries.
 *
 * Derived from the date every time, never stored: a stored "fresh" flag is
 * true the day it is written and quietly wrong forever after.
 */
export function confirmationState(
  v: Verification,
  now: Date,
): ConfirmationState {
  // A pub reply is the strong signal; without one, the scrape date is all we have.
  const confirmedByPub = v.source === "pub" && v.confirmedDate !== null;
  const date = verifiedOn(v);

  const days = dayDiff(parseISODate(date), startOfLocalDay(now));
  const age: ConfirmationAge =
    days >= STALE_AFTER_DAYS
      ? "stale"
      : days >= AGEING_AFTER_DAYS
        ? "ageing"
        : "fresh";

  return { age, date, confirmedByPub };
}
