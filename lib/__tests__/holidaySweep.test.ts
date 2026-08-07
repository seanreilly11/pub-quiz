import { describe, it, expect, vi, afterEach } from "vitest";
import { holidaySweep } from "../holidaySweep";
import { allVenues } from "../data";
import { nextOccurrence } from "../occurrence";
import { holidayState } from "../status";
import * as dataModule from "../data";
import type { TriviaVenue } from "../types";

// These tests deliberately do NOT assert exact affected/on/off/unconfirmed
// counts. The dataset grows over time (17 rows landed in the same task that
// last touched this file, and silently broke every hard-coded number here) -
// a test that must be hand-edited every time the dataset grows is not
// protecting anything, and the temptation each time is to paste in whatever
// the code now returns, which is exactly how a real defect slips through.
// Instead: the parts must sum to the whole, a holiday that genuinely lands on
// quizzes must show affected>0, and - the part that actually catches a
// `holidayState` regression - a NAMED venue must land in the bucket its own
// dated occurrence says it should.
const SUMMER_BANK_HOLIDAY_LOOKAHEAD = new Date(2026, 7, 25); // 25 Aug 2026, Tue - 6 days before the 31 Aug bank holiday Monday
const NEW_YEAR_LOOKAHEAD = new Date(2026, 11, 29); // 29 Dec 2026, Tue - 3 days before New Year's Day
const QUIET_MIDSUMMER = new Date(2026, 6, 15); // 15 Jul 2026, Wed - over 10 days from every mock holiday
const CHRISTMAS_LOOKAHEAD = new Date(2026, 11, 20); // 20 Dec 2026, Sun - 5 days before Christmas Day

function venue(overrides: Partial<TriviaVenue> = {}): TriviaVenue {
  return {
    id: "x",
    slug: "x",
    eventSlug: "monday-quiz",
    name: "X",
    area: "A",
    street: "S",
    city: "London",
    lat: 51.5,
    lng: -0.09,
    day: "mon",
    startTime: "8:00pm",
    frequency: "Weekly",
    frequencyKey: "weekly",
    anchorDate: "2026-07-06",
    entryFeeRaw: null,
    bookingRequired: null,
    maxTeamSize: null,
    minAge: null,
    prize: null,
    host: null,
    generalNotes: null,
    websiteUrl: "https://x.co",
    status: "live",
    verification: {
      source: "pub",
      foundDate: "2026-01-01",
      emailDate: "2026-01-02",
      confirmedDate: "2026-06-01",
    },
    ...overrides,
  };
}

/**
 * The real dataset's own `holidayState` for one named venue on a given date -
 * the exact thing `holidaySweep` tallies internally. Pinning this for a named
 * venue is what actually catches a `holidayState` regression; a bare count
 * would still "pass" if two states swapped buckets in a way that cancelled out.
 */
function stateOf(slug: string, now: Date) {
  const v = allVenues().find((v) => v.slug === slug);
  if (!v) throw new Error(`fixture venue not found: ${slug}`);
  const occ = nextOccurrence(v, now);
  return occ ? holidayState(v, occ) : null;
}

describe("holidaySweep", () => {
  it("returns nothing when no holiday is near", () => {
    expect(holidaySweep(QUIET_MIDSUMMER)).toBeNull();
  });

  it("names the holiday and its date, and the three buckets sum to the whole", () => {
    const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
    expect(sweep).not.toBeNull();
    expect(sweep.holidayName).toBe("Summer bank holiday");
    expect(sweep.date).toBe("2026-08-31");
    expect(sweep.affected).toBeGreaterThan(0);
    // The invariant that actually matters: nothing is double-counted or
    // dropped between on/off/unconfirmed.
    expect(sweep.on + sweep.off + sweep.unconfirmed).toBe(sweep.affected);
  });

  it('counts a named venue with a dated "running as normal" row as on, not unconfirmed', () => {
    // The Tipsy Vicar carries an explicit 'special' occurrence for this exact
    // date. This is the one case a silent aggregate count could get backwards
    // (e.g. by miscategorising 'special' as unconfirmed) without the sum
    // invariant above ever catching it.
    const state = stateOf(
      "the-tipsy-vicar-clerkenwell",
      SUMMER_BANK_HOLIDAY_LOOKAHEAD,
    );
    expect(state?.kind).toBe("on");

    const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
    expect(sweep.on).toBeGreaterThanOrEqual(1);
  });

  it("reads a Monday quiz with no dated row for the holiday as unconfirmed", () => {
    // §7a: silence is never counted as confirmation. The Red Lion (Bermondsey)
    // has no occurrence for 31 Aug, so it must land here, not in `on`.
    const state = stateOf(
      "the-red-lion-bermondsey",
      SUMMER_BANK_HOLIDAY_LOOKAHEAD,
    );
    expect(state?.kind).toBe("unconfirmed");

    const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
    expect(sweep.unconfirmed).toBeGreaterThan(0);
  });

  it("can read as entirely unconfirmed when nothing settles the date", () => {
    // New Year's Day: every affected Friday quiz has no dated row for it -
    // §7a's central case, the gap that must stay visible.
    const sweep = holidaySweep(NEW_YEAR_LOOKAHEAD)!;
    expect(sweep.holidayName).toBe("New Year's Day");
    expect(sweep.affected).toBeGreaterThan(0);
    expect(sweep.on).toBe(0);
    expect(sweep.off).toBe(0);
    expect(sweep.unconfirmed).toBe(sweep.affected);
  });

  it("never counts a cancelled quiz as on - the exact review repro (Christmas Day 2026)", () => {
    // Bell & Whistle is cancelled Christmas Day; The Crown (Shepherdess Walk)
    // runs as normal. The old `confirmed` field counted both as "confirmed",
    // which read as if both were running - they must be split, and pinning
    // both by name is what would catch that regression coming back.
    const bellWhistle = stateOf("bell-whistle-hoxton", CHRISTMAS_LOOKAHEAD);
    expect(bellWhistle?.kind).toBe("off");

    const crownShepherdess = stateOf(
      "the-crown-hoxton-shepherdess-walk",
      CHRISTMAS_LOOKAHEAD,
    );
    expect(crownShepherdess?.kind).toBe("on");

    const sweep = holidaySweep(CHRISTMAS_LOOKAHEAD)!;
    expect(sweep.holidayName).toBe("Christmas Day");
    expect(sweep.date).toBe("2026-12-25");
    expect(sweep.on + sweep.off + sweep.unconfirmed).toBe(sweep.affected);
    expect(sweep.on).toBeGreaterThanOrEqual(1);
    expect(sweep.off).toBeGreaterThanOrEqual(1);
    // The other Friday quizzes have no dated row for this date - the gap
    // must stay visible rather than silently rounding up to "on".
    expect(sweep.unconfirmed).toBeGreaterThan(0);
  });

  it("folds a moved occurrence into off - it does not run on the holiday date itself", () => {
    // The Tipsy Vicar's Monday quiz moves off the Boxing Day substitute
    // (28 Dec) to the 29th. On the question the banner answers - "will I
    // find a quiz running here on the holiday date?" - a move answers no,
    // the same as a cancellation, even though the quiz itself still happens
    // (just not that day). Folding into `off` rather than `on` keeps that
    // question honest.
    const moved = venue({
      id: "moved",
      day: "mon",
      anchorDate: "2026-07-06",
      occurrences: [
        { date: "2026-12-28", kind: "moved" as const, newDate: "2026-12-29" },
      ],
    });
    vi.spyOn(dataModule, "allVenues").mockReturnValue(
      [moved].map((v) => ({ ...v, _distanceMiles: 0 })),
    );

    const sweep = holidaySweep(new Date(2026, 11, 26))!; // 26 Dec 2026, Sat
    expect(sweep.holidayName).toBe("Boxing Day (substitute)");
    expect(sweep.on).toBe(0);
    expect(sweep.off).toBe(1);
    vi.restoreAllMocks();
  });

  it("reports zero unconfirmed for a fully-settled holiday", () => {
    // Synthetic, deliberately: the real dataset always leaves some quizzes
    // silent for a given holiday (that gap being visible is the point of
    // §7a), so this edge - every affected venue settled one way or the
    // other - can only be exercised with a small fixture where it is true by
    // construction.
    const on = venue({
      id: "settled-on",
      slug: "settled-on",
      day: "mon",
      anchorDate: "2026-07-06",
      occurrences: [
        {
          date: "2026-08-31",
          kind: "special" as const,
          note: "Running as normal",
        },
      ],
    });
    const off = venue({
      id: "settled-off",
      slug: "settled-off",
      day: "mon",
      anchorDate: "2026-07-06",
      occurrences: [{ date: "2026-08-31", kind: "cancelled" as const }],
    });
    vi.spyOn(dataModule, "allVenues").mockReturnValue(
      [on, off].map((v) => ({ ...v, _distanceMiles: 0 })),
    );

    const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
    expect(sweep.holidayName).toBe("Summer bank holiday");
    expect(sweep.affected).toBe(2);
    expect(sweep.on).toBe(1);
    expect(sweep.off).toBe(1);
    expect(sweep.unconfirmed).toBe(0);
    vi.restoreAllMocks();
  });

  describe("ignores ended quizzes", () => {
    afterEach(() => vi.restoreAllMocks());

    it("does not count an ended venue in affected, on, off, or unconfirmed", () => {
      // The real dataset's ended venue (The Old Forge) runs Tuesdays, and no
      // mock holiday falls on a Tuesday, so this branch is unreachable
      // through real data alone - a small synthetic fixture exercises it
      // directly, the same technique app/quiz/[city]/[venue]'s partition test
      // uses for the equivalent live/ended gap.
      const ended = venue({ id: "ended", status: "ended" });
      const live = venue({ id: "live", status: "live" });
      vi.spyOn(dataModule, "allVenues").mockReturnValue(
        [ended, live].map((v) => ({ ...v, _distanceMiles: 0 })),
      );

      const sweep = holidaySweep(SUMMER_BANK_HOLIDAY_LOOKAHEAD)!;
      expect(sweep.affected).toBe(1);
      expect(sweep.on).toBe(0);
      expect(sweep.off).toBe(0);
      expect(sweep.unconfirmed).toBe(1);
    });
  });
});
