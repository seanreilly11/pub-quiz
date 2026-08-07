import { describe, it, expect } from "vitest";
import { nextOccurrence } from "../occurrence";
import { toISODate, addDays, parseISODate } from "../dates";
import type { TriviaVenue } from "../types";

/** Minimal venue builder - only the fields nextOccurrence reads. */
function venue(overrides: Partial<TriviaVenue> = {}): TriviaVenue {
  return {
    id: "x",
    slug: "x",
    eventSlug: "tuesday-quiz",
    name: "X",
    area: "A",
    street: "A St",
    city: "London",
    lat: 51.5,
    lng: -0.09,
    day: "tue",
    startTime: "8:00pm",
    frequency: "Weekly",
    frequencyKey: "weekly",
    anchorDate: "2026-07-07", // a Tuesday
    entryFeeRaw: "Free entry",
    bookingRequired: false,
    maxTeamSize: null,
    minAge: null,
    prize: null,
    host: "In-house",
    generalNotes: "",
    websiteUrl: "https://x.co",
    verification: {
      source: "pub",
      foundDate: "2 Apr",
      emailDate: "5 Apr",
      confirmedDate: "12 Jun",
    },
    status: "live",
    ...overrides,
  };
}

/** 'YYYY-MM-DD' at 09:00 local - a mid-morning "now". */
const at = (iso: string, hour = 9) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, hour);
};

describe("nextOccurrence - weekly", () => {
  it("returns today when today is the quiz day", () => {
    const occ = nextOccurrence(venue(), at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
  });

  it("returns the coming Tuesday from a Wednesday", () => {
    const occ = nextOccurrence(venue(), at("2026-07-22"))!;
    expect(toISODate(occ.date)).toBe("2026-07-28");
  });

  it("still returns today late on the quiz night", () => {
    const occ = nextOccurrence(venue(), at("2026-07-21", 23))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
    expect(occ.isTonight).toBe(true);
  });

  it('handles a "now" earlier than the anchor date', () => {
    const occ = nextOccurrence(
      venue({ anchorDate: "2026-07-07" }),
      at("2026-06-30"),
    )!;
    expect(toISODate(occ.date)).toBe("2026-07-07");
  });

  it("derives the weekday from anchorDate, not from `day`", () => {
    // anchor is a Tuesday but `day` claims Friday - anchorDate wins
    const occ = nextOccurrence(venue({ day: "fri" }), at("2026-07-22"))!;
    expect(toISODate(occ.date)).toBe("2026-07-28"); // a Tuesday
  });
});

describe("nextOccurrence - fortnightly", () => {
  const fortnightly = venue({
    frequencyKey: "fortnightly",
    anchorDate: "2026-07-07",
  });

  it("returns the anchor date itself when now is the anchor", () => {
    const occ = nextOccurrence(fortnightly, at("2026-07-07"))!;
    expect(toISODate(occ.date)).toBe("2026-07-07");
  });

  it("skips the off-week Tuesday", () => {
    // 14 Jul is a Tuesday but an off week
    const occ = nextOccurrence(fortnightly, at("2026-07-14"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
  });

  it("lands on the on-week Tuesday", () => {
    const occ = nextOccurrence(fortnightly, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
  });

  it("advances a full cycle across a month boundary", () => {
    const occ = nextOccurrence(fortnightly, at("2026-07-22"))!;
    expect(toISODate(occ.date)).toBe("2026-08-04");
  });
});

describe("nextOccurrence - labels", () => {
  it('labels the quiz day "On tonight"', () => {
    const occ = nextOccurrence(venue(), at("2026-07-21"))!;
    expect(occ.label).toBe("On tonight");
    expect(occ.isTonight).toBe(true);
  });

  it('labels the day before "Tomorrow"', () => {
    const occ = nextOccurrence(venue(), at("2026-07-20"))!;
    expect(occ.label).toBe("Tomorrow");
    expect(occ.isTonight).toBe(false);
  });

  it("labels anything further out with the date", () => {
    const occ = nextOccurrence(venue(), at("2026-07-22"))!;
    expect(occ.label).toBe("Next: Tue 28 Jul");
    expect(occ.isTonight).toBe(false);
  });

  it("carries the venue start time through", () => {
    const occ = nextOccurrence(venue(), at("2026-07-21"))!;
    expect(occ.time).toBe("8:00pm");
  });
});

describe("nextOccurrence - monthly", () => {
  // First Thursday of the month. 2 Jul 2026 is a Thursday.
  const monthly = venue({
    day: "thu",
    frequency: "Monthly · first Thu",
    frequencyKey: "monthly",
    weekOfMonth: 1,
    anchorDate: "2026-07-02",
  });

  it("returns this month's occurrence when it is still ahead", () => {
    const occ = nextOccurrence(monthly, at("2026-07-01"))!;
    expect(toISODate(occ.date)).toBe("2026-07-02");
  });

  it("returns today when today is the occurrence", () => {
    const occ = nextOccurrence(monthly, at("2026-07-02"))!;
    expect(toISODate(occ.date)).toBe("2026-07-02");
    expect(occ.isTonight).toBe(true);
  });

  it("rolls to next month once this month's has passed", () => {
    // First Thursday of Aug 2026 is the 6th
    const occ = nextOccurrence(monthly, at("2026-07-03"))!;
    expect(toISODate(occ.date)).toBe("2026-08-06");
  });

  it("rolls across a year boundary", () => {
    // First Thursday of Jan 2027 is the 7th
    const occ = nextOccurrence(monthly, at("2026-12-04"))!;
    expect(toISODate(occ.date)).toBe("2027-01-07");
  });

  it("skips a month that has no such occurrence", () => {
    // Fifth Thursday: Jul 2026 has one (30th), Aug 2026 does not,
    // Sep 2026 does not, Oct 2026 does (29th)
    const fifth = venue({
      day: "thu",
      frequencyKey: "monthly",
      weekOfMonth: 5,
      anchorDate: "2026-07-30",
    });
    const occ = nextOccurrence(fifth, at("2026-07-31"))!;
    expect(toISODate(occ.date)).toBe("2026-10-29");
  });
});

describe("nextOccurrence - occurrences", () => {
  it("skips a cancelled occurrence and returns the following one", () => {
    const v = venue({
      occurrences: [
        {
          date: "2026-07-21",
          kind: "cancelled",
          note: "Closed for a private party",
        },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-28");
    expect(occ.isTonight).toBe(false);
  });

  it("attaches the overlay that caused the skip", () => {
    const v = venue({
      occurrences: [
        { date: "2026-07-21", kind: "cancelled", note: "Closed for Christmas" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(occ.overlay?.kind).toBe("cancelled");
    expect(occ.overlay?.note).toBe("Closed for Christmas");
  });

  it("skips several consecutive cancellations", () => {
    const v = venue({
      occurrences: [
        { date: "2026-07-21", kind: "cancelled" },
        { date: "2026-07-28", kind: "cancelled" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-08-04");
  });

  it("honours a moved occurrence", () => {
    const v = venue({
      occurrences: [
        {
          date: "2026-07-21",
          kind: "moved",
          newDate: "2026-07-23",
          newTime: "9:00pm",
          note: "Moved for the football",
        },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-23");
    expect(occ.time).toBe("9:00pm");
    expect(occ.overlay?.kind).toBe("moved");
  });

  it("keeps the venue start time when a move omits newTime", () => {
    const v = venue({
      occurrences: [
        { date: "2026-07-21", kind: "moved", newDate: "2026-07-23" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(occ.time).toBe("8:00pm");
  });

  it("relabels a move that lands on tomorrow", () => {
    const v = venue({
      occurrences: [
        { date: "2026-07-21", kind: "moved", newDate: "2026-07-22" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(occ.label).toBe("Tomorrow");
  });

  it("skips a move that lands in the past", () => {
    const v = venue({
      occurrences: [
        { date: "2026-07-21", kind: "moved", newDate: "2026-07-19" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-28");
  });

  it("ignores occurrences for dates that are not real candidates", () => {
    const v = venue({
      occurrences: [{ date: "2026-07-22", kind: "cancelled" }], // a Wednesday
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
    expect(occ.overlay).toBeUndefined();
  });

  it("returns null when every candidate in range is cancelled", () => {
    const occurrences = Array.from({ length: 12 }, (_, i) => ({
      date: toISODate(addDays(parseISODate("2026-07-21"), i * 7)),
      kind: "cancelled" as const,
    }));
    expect(nextOccurrence(venue({ occurrences }), at("2026-07-21"))).toBeNull();
  });
});

describe("nextOccurrence - a run of cancellations explains itself", () => {
  it("keeps the FIRST skip's note, not the last", () => {
    // Someone checking on 20 Dec expects the 22nd. The note on the 22nd
    // describes the whole closure, so it is the one worth surfacing.
    const v = venue({
      occurrences: [
        {
          date: "2026-12-22",
          kind: "cancelled",
          note: "Closed for Christmas - back 5 Jan",
        },
        { date: "2026-12-29", kind: "cancelled" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-12-20"))!;
    expect(toISODate(occ.date)).toBe("2027-01-05");
    expect(occ.overlay?.note).toBe("Closed for Christmas - back 5 Jan");
  });
});

describe("nextOccurrence - themed and special do not affect scheduling", () => {
  it("returns the themed night itself, not the one after", () => {
    const v = venue({
      occurrences: [{ date: "2026-07-21", kind: "themed", theme: "90s music" }],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
    expect(occ.isTonight).toBe(true);
  });

  it("attaches the theme as an overlay", () => {
    const v = venue({
      occurrences: [{ date: "2026-07-21", kind: "themed", theme: "90s music" }],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(occ.overlay?.kind).toBe("themed");
    expect(occ.overlay?.kind === "themed" && occ.overlay.theme).toBe(
      "90s music",
    );
  });

  it("does not move a special night", () => {
    const v = venue({
      occurrences: [
        { date: "2026-07-21", kind: "special", note: "Charity night" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
    expect(occ.overlay?.note).toBe("Charity night");
  });

  it("keeps the venue start time for a themed night", () => {
    const v = venue({
      occurrences: [{ date: "2026-07-21", kind: "themed", theme: "Film" }],
    });
    expect(nextOccurrence(v, at("2026-07-21"))!.time).toBe("8:00pm");
  });

  it("drops a past-dated theme silently", () => {
    // The engine only looks forward, so yesterday's theme can never surface.
    const v = venue({
      occurrences: [{ date: "2026-07-14", kind: "themed", theme: "Old news" }],
    });
    expect(nextOccurrence(v, at("2026-07-21"))!.overlay).toBeUndefined();
  });

  it("still cancels and still moves", () => {
    const cancelled = venue({
      occurrences: [{ date: "2026-07-21", kind: "cancelled" }],
    });
    expect(toISODate(nextOccurrence(cancelled, at("2026-07-21"))!.date)).toBe(
      "2026-07-28",
    );

    const moved = venue({
      occurrences: [
        { date: "2026-07-21", kind: "moved", newDate: "2026-07-23" },
      ],
    });
    expect(toISODate(nextOccurrence(moved, at("2026-07-21"))!.date)).toBe(
      "2026-07-23",
    );
  });
});

describe("mock data - exception notes tell the truth", () => {
  it("never promises a return date the engine disagrees with", async () => {
    // A notice saying "back 5 Jan" beside "Next quiz: 29 Dec" is exactly the
    // contradiction this product exists to prevent. Parse any date out of a
    // note and require the computed next occurrence to match it.
    const { getVenues } = await import("../data");
    const MONTHS = [
      "jan",
      "feb",
      "mar",
      "apr",
      "may",
      "jun",
      "jul",
      "aug",
      "sep",
      "oct",
      "nov",
      "dec",
    ];

    for (const v of getVenues()) {
      for (const e of v.occurrences ?? []) {
        const m = e.note?.match(/back (\d{1,2}) (\w{3})/i);
        if (!m) continue;
        const occ = nextOccurrence(v, at(e.date))!;
        expect(occ).not.toBeNull();
        expect(occ.date.getUTCDate()).toBe(Number(m[1]));
        expect(occ.date.getUTCMonth()).toBe(
          MONTHS.indexOf(m[2]!.toLowerCase()),
        );
      }
    }
  });
});
