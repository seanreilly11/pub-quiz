const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MS_PER_DAY = 86_400_000;

/** Normalise a real timestamp to UTC midnight on the same *local* calendar day.
 *  All other helpers assume their inputs are in this form. */
export function startOfLocalDay(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISODate(d: Date): string {
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${m}-${day}`;
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * MS_PER_DAY);
}

/** Whole days from `a` to `b`. Positive when `b` is later. */
export function dayDiff(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

/** 0 = Sunday … 6 = Saturday, matching Date#getUTCDay. */
export function weekdayIndex(d: Date): number {
  return d.getUTCDay();
}

/** 'Tue 21 Jul' */
export function formatShort(d: Date): string {
  return `${WEEKDAY_SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
}

/** The `nth` occurrence of `weekday` (0–6) in the given month (0-indexed).
 *  Returns null when the month has no such occurrence (e.g. a 5th Thursday). */
export function nthWeekdayOfMonth(
  year: number,
  month: number,
  weekday: number,
  nth: number
): Date | null {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  const candidate = new Date(Date.UTC(year, month, 1 + offset + (nth - 1) * 7));
  return candidate.getUTCMonth() === month ? candidate : null;
}
