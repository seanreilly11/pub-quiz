import { parseISODate, formatShort } from './dates';

/** '2026-06-12' → '12 Jun'. Null in, null out — an absent date is not an error. */
export function formatBadgeDate(iso: string | null): string | null {
  if (!iso) return null;
  // formatShort gives 'Fri 12 Jun'; the badge wants only the day and month.
  return formatShort(parseISODate(iso)).split(' ').slice(1).join(' ');
}
