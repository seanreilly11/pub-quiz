import { allVenues } from "./data";
import { nextOccurrence } from "./occurrence";
import { holidayState } from "./status";
import { publicHolidayOn } from "./holidays";
import { startOfLocalDay, addDays } from "./dates";

/** How far ahead to look. Long enough to be useful for planning, short enough
 *  that the banner is about *this* holiday rather than a distant one. */
const LOOKAHEAD_DAYS = 10;

export interface HolidaySweep {
  holidayName: string;
  /** ISO 'YYYY-MM-DD' of the holiday itself. The lookahead can return a
   *  holiday that isn't today (e.g. on 26 Dec it can return the 28 Dec
   *  substitute), so the banner needs this to say *when* rather than reading
   *  as if the count were about today. */
  date: string;
  /** Quizzes whose next occurrence lands on the holiday. */
  affected: number;
  /** Of those, confirmed running on the holiday date. */
  on: number;
  /**
   * Of those, confirmed NOT running on the holiday date. Folds in 'moved':
   * a moved quiz still happens, just not on the holiday itself, and the
   * question this number answers is "will you find a quiz running here on
   * that date" - a move answers no, same as a cancellation, even though the
   * pub isn't closed and the quiz isn't dead. `holidayState` still exposes
   * the distinct 'moved' kind (with its "Moved to {day}" label) to anyone
   * reading a single listing; only this site-wide tally collapses it.
   */
  off: number;
  /** No dated occurrence settles the date either way. This is the point of
   *  the feature (§7a): silence is never counted as confirmation. */
  unconfirmed: number;
}

/**
 * The site-wide holiday picture, or null when no holiday is near.
 *
 * §7a calls this the most visible proof of the accuracy claim: on a bank
 * holiday Monday, saying "6 on, 2 off, 1 unconfirmed" out of 9 Monday
 * quizzes is a claim no competitor can make. Off and unconfirmed are kept
 * apart from on deliberately - collapsing them (as the old `confirmed`
 * field did, counting on+off+moved together) is exactly the kind of
 * confidently-wrong number this product exists to prevent: a cancelled
 * quiz is not "confirmed" in any sense a reader would want to travel on.
 */
export function holidaySweep(now: Date): HolidaySweep | null {
  const start = startOfLocalDay(now);

  for (let i = 0; i <= LOOKAHEAD_DAYS; i++) {
    const holiday = publicHolidayOn(addDays(start, i));
    if (!holiday) continue;

    let affected = 0;
    let on = 0;
    let off = 0;
    let unconfirmed = 0;
    for (const venue of allVenues()) {
      // An ended quiz keeps its page (§7a) but is never somewhere to go, so
      // it must not inflate any count.
      if (venue.status !== "live") continue;
      const occ = nextOccurrence(venue, now);
      if (!occ) continue;
      const state = holidayState(venue, occ);
      if (!state || state.holidayName !== holiday.name) continue;
      affected++;
      switch (state.kind) {
        case "on":
          on++;
          break;
        case "off":
        case "moved":
          off++;
          break;
        default:
          unconfirmed++;
      }
    }

    if (affected === 0) continue;
    return {
      holidayName: holiday.name,
      date: holiday.date,
      affected,
      on,
      off,
      unconfirmed,
    };
  }

  return null;
}
