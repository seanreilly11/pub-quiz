import { allVenues } from './data';
import { nextOccurrence } from './occurrence';
import { holidayState } from './status';
import { publicHolidayOn } from './holidays';
import { startOfLocalDay, addDays } from './dates';

/** How far ahead to look. Long enough to be useful for planning, short enough
 *  that the banner is about *this* holiday rather than a distant one. */
const LOOKAHEAD_DAYS = 10;

export interface HolidaySweep {
  holidayName: string;
  /** Quizzes whose next occurrence lands on the holiday. */
  affected: number;
  /** Of those, the ones a dated occurrence actually settles either way. */
  confirmed: number;
}

/**
 * The site-wide holiday picture, or null when no holiday is near.
 *
 * §7a calls this the most visible proof of the accuracy claim: on a bank
 * holiday Monday, saying "6 of 9 Monday quizzes confirmed on" is a claim no
 * competitor can make. The unconfirmed remainder is deliberately visible —
 * counting silence as confirmation is exactly the failure this exists to
 * disprove.
 */
export function holidaySweep(now: Date): HolidaySweep | null {
  const start = startOfLocalDay(now);

  for (let i = 0; i <= LOOKAHEAD_DAYS; i++) {
    const holiday = publicHolidayOn(addDays(start, i));
    if (!holiday) continue;

    let affected = 0;
    let confirmed = 0;
    for (const venue of allVenues()) {
      // An ended quiz keeps its page (§7a) but is never somewhere to go, so
      // it must not inflate either count.
      if (venue.status !== 'live') continue;
      const occ = nextOccurrence(venue, now);
      if (!occ) continue;
      const state = holidayState(venue, occ);
      if (!state || state.holidayName !== holiday.name) continue;
      affected++;
      if (state.kind !== 'unconfirmed') confirmed++;
    }

    if (affected === 0) continue;
    return { holidayName: holiday.name, affected, confirmed };
  }

  return null;
}
