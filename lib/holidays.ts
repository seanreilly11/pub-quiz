import { toISODate } from './dates';

export interface PublicHoliday {
  date: string;                       // ISO 'YYYY-MM-DD'
  name: string;
  /** How likely this is to disrupt a pub's normal schedule. Mirrors
   *  `public_holidays.disruption`. */
  disruption: 'high' | 'medium' | 'low';
}

/**
 * Mock of `public_holidays` for England and Wales, 2026–27.
 *
 * Deliberately a plain list: Phase 1 has no backend, and the shape mirrors the
 * table so the swap is mechanical. Note how many are Mondays — that is exactly
 * why holiday handling matters, since Monday quizzes get hit repeatedly.
 */
export const HOLIDAYS: PublicHoliday[] = [
  { date: '2026-05-04', name: 'Early May bank holiday', disruption: 'medium' },
  { date: '2026-05-25', name: 'Spring bank holiday', disruption: 'medium' },
  { date: '2026-08-31', name: 'Summer bank holiday', disruption: 'medium' },
  { date: '2026-12-25', name: 'Christmas Day', disruption: 'high' },
  { date: '2026-12-26', name: 'Boxing Day', disruption: 'high' },
  { date: '2026-12-28', name: 'Boxing Day (substitute)', disruption: 'high' },
  { date: '2027-01-01', name: "New Year's Day", disruption: 'high' },
];

export function publicHolidayOn(date: Date): PublicHoliday | undefined {
  const iso = toISODate(date);
  return HOLIDAYS.find(h => h.date === iso);
}

export function isPublicHoliday(date: Date): boolean {
  return publicHolidayOn(date) !== undefined;
}
