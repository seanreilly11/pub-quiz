import type { TriviaVenue } from "./types";
import type { Occurrence } from "./occurrence";
import { publicHolidayOn } from "./holidays";
import {
  startOfLocalDay,
  parseISODate,
  dayDiff,
  toISODate,
  weekdayIndex,
} from "./dates";

const WEEKDAY_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export type HolidayStateKind = "on" | "off" | "moved" | "unconfirmed";

export interface HolidayState {
  kind: HolidayStateKind;
  label: string;
  holidayName: string;
}

/**
 * Whether a public holiday affects this venue's next occurrence, and what we
 * actually know about it.
 *
 * Derived, never stored. The `unconfirmed` case is the point of the feature:
 * a disruptive date is coming and no reply has landed, so the listing says so
 * rather than implying business as usual.
 */
export function holidayState(
  venue: TriviaVenue,
  occ: Occurrence,
): HolidayState | null {
  // A cancellation or move carries the date it applied to, which is the date
  // worth describing - the returned occurrence has already moved past it.
  const affected = occ.overlay ? parseISODate(occ.overlay.date) : occ.date;
  const holiday = publicHolidayOn(affected);
  if (!holiday) return null;

  const overlay = occ.overlay;
  if (!overlay || overlay.date !== toISODate(affected)) {
    return {
      kind: "unconfirmed",
      label: "Not confirmed for this date",
      holidayName: holiday.name,
    };
  }

  switch (overlay.kind) {
    case "cancelled":
      return { kind: "off", label: "Off this week", holidayName: holiday.name };
    case "moved": {
      const day = WEEKDAY_FULL[weekdayIndex(parseISODate(overlay.newDate))];
      return {
        kind: "moved",
        label: `Moved to ${day}`,
        holidayName: holiday.name,
      };
    }
    default:
      return { kind: "on", label: "On as normal", holidayName: holiday.name };
  }
}

/** The theme on this occurrence, or null. Never "unknown" - §7 is explicit
 *  that an absent theme is not missing data, it is simply no theme. */
export function themeFor(occ: Occurrence): string | null {
  const o = occ.overlay;
  if (!o) return null;
  if (o.kind === "themed") return o.theme;
  if (o.kind === "special" && o.theme) return o.theme;
  return null;
}

export interface UpcomingTheme {
  date: Date;
  theme: string;
}

/**
 * Forward-dated themes, soonest first.
 *
 * Pubs often plan themes weeks ahead, and a schedule is a planning tool -
 * people pick the night they are good at. Past dates drop silently.
 */
export function upcomingThemes(
  venue: TriviaVenue,
  from: Date,
): UpcomingTheme[] {
  const start = startOfLocalDay(from);
  return (venue.occurrences ?? [])
    .flatMap((o) => {
      const theme =
        o.kind === "themed"
          ? o.theme
          : o.kind === "special"
            ? o.theme
            : undefined;
      if (!theme) return [];
      const date = parseISODate(o.date);
      return dayDiff(start, date) < 0 ? [] : [{ date, theme }];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}
