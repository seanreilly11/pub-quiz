const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MS_PER_DAY = 86_400_000;

/** Normalise a real timestamp to UTC midnight on the same *local* calendar day.
 *  All other helpers assume their inputs are in this form. */
export function startOfLocalDay(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

/** Parse 'YYYY-MM-DD' to a UTC-midnight Date. */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Format a UTC-midnight Date as 'YYYY-MM-DD'. */
export function toISODate(d: Date): string {
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${m}-${day}`;
}

/** Add whole days. Expects a UTC-midnight Date; DST cannot perturb the result. */
export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * MS_PER_DAY);
}

/** Whole days from `a` to `b`. Positive when `b` is later. Both must be UTC-midnight Dates. */
export function dayDiff(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

/** 0 = Sunday … 6 = Saturday, matching Date#getUTCDay. Expects a UTC-midnight Date. */
export function weekdayIndex(d: Date): number {
  return d.getUTCDay();
}

/** 'Tue 21 Jul'. Expects a UTC-midnight Date. */
export function formatShort(d: Date): string {
  return `${WEEKDAY_SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
}

/**
 * A date carrying its year, e.g. '2 Aug 2026'.
 *
 * Deliberately not `formatBadgeDate`, which drops the year: a trust badge is
 * always about the recent past, so '12 Jun' is unambiguous there. A legal
 * page's "last updated" can be years old, and the year is the whole point.
 */
export function formatDateWithYear(d: Date): string {
  return `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** The `nth` occurrence of `weekday` (0–6, Sunday = 0, as `weekdayIndex` returns) in the given month (0-indexed).
 *  Returns null when the month has no such occurrence (e.g. a 5th Thursday). */
export function nthWeekdayOfMonth(
  year: number,
  month: number,
  weekday: number,
  nth: number,
): Date | null {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  const candidate = new Date(Date.UTC(year, month, 1 + offset + (nth - 1) * 7));
  return candidate.getUTCMonth() === month ? candidate : null;
}

/**
 * A display time like '8:00pm' as 24-hour 'HH:mm'.
 *
 * Returns null when the string is not a clock time. JSON-LD `startDate` is
 * machine-read, so an unparseable time must drop the field rather than guess -
 * a wrong startDate is worse for rich results than a missing one.
 */
export function to24Hour(display: string): string | null {
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(display.trim());
  if (!m) return null;

  const minutes = m[2];
  const meridiem = m[3].toLowerCase();
  let hours = Number(m[1]);
  if (hours < 1 || hours > 12) return null;
  if (Number(minutes) > 59) return null;

  if (meridiem === "pm" && hours !== 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;

  return `${String(hours).padStart(2, "0")}:${minutes}`;
}
