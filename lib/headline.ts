import type { TriviaVenue, EventOccurrence } from "./types";
import { nextOccurrence, type Occurrence } from "./occurrence";
import { startOfLocalDay, dayDiff, toISODate } from "./dates";

/** How far ahead a one-night note still beats the standing note. §7 says
 *  "tonight, or the next occurrence if within ~7 days" - a week is the horizon
 *  someone is actually planning within. */
const NEAR_TERM_DAYS = 7;

/**
 * The overlay describing the night we are actually returning, or undefined.
 *
 * `Occurrence.overlay` is ambiguous by design: it is either the overlay that
 * applies to the returned date, or a `skippedBy` - one that sits on an *earlier*
 * date and caused it to be skipped. Only the former describes the night a card
 * is about. For a `moved` overlay the row's own `date` is the date it moved
 * *from*, so `newDate` is what must match.
 */
function overlayOn(occ: Occurrence): EventOccurrence | undefined {
  const overlay = occ.overlay;
  if (!overlay) return undefined;
  const on = toISODate(occ.date);
  if (overlay.kind === "moved")
    return overlay.newDate === on ? overlay : undefined;
  return overlay.date === on ? overlay : undefined;
}

/**
 * The single line a card shows, or null.
 *
 * §7's three tiers, in precedence order: an occurrence `note` is true for one
 * night only, `headlineNote` is always true, and `generalNotes` is standing
 * detail that belongs on the listing and never on a card. 'True once' wins over
 * 'always true' while it is near enough to act on - if tonight is charity night
 * at £5, that matters more than the standing advice about arriving early.
 */
export function headlineFor(venue: TriviaVenue, now: Date): string | null {
  const occ = nextOccurrence(venue, now);

  if (occ) {
    const note = overlayOn(occ)?.note;
    const daysAway = dayDiff(startOfLocalDay(now), occ.date);
    if (note && daysAway >= 0 && daysAway <= NEAR_TERM_DAYS) return note;
  }

  return venue.headlineNote ?? null;
}
