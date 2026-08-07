import { describe, it, expect } from "vitest";
import { headlineFor } from "../headline";
import type { TriviaVenue } from "../types";

const base: TriviaVenue = {
  id: "h1",
  slug: "test-pub-hoxton",
  eventSlug: "tuesday-quiz",
  name: "Test Pub",
  area: "Hoxton",
  street: "Pitfield St",
  houseNumber: "1",
  postcode: "N1 6EY",
  city: "London",
  lat: 51.53,
  lng: -0.08,
  day: "tue",
  startTime: "8:00pm",
  frequency: "Weekly",
  frequencyKey: "weekly",
  anchorDate: "2026-07-07",
  headlineNote: "Arrive by 7:45",
  entryFeeRaw: "£2 per person",
  bookingRequired: false,
  maxTeamSize: null,
  minAge: null,
  prize: null,
  host: "In-house",
  generalNotes: "Standing detail that never appears on a card.",
  websiteUrl: "https://example.com",
  verification: {
    source: "pub",
    foundDate: "2026-04-02",
    emailDate: "2026-04-05",
    confirmedDate: "2026-06-12",
  },
  status: "live",
};

const TUE = new Date(2026, 6, 21); // Tue 21 Jul 2026 - an occurrence day

describe("headlineFor", () => {
  it("falls back to the standing note when nothing is happening", () => {
    expect(headlineFor(base, TUE)).toBe("Arrive by 7:45");
  });

  it("lets tonight's occurrence note override the standing note", () => {
    // §7: 'true once' beats 'always true'. Charity night at £5 matters more
    // than the standing advice about arriving early.
    const v = {
      ...base,
      occurrences: [
        {
          date: "2026-07-21",
          kind: "special" as const,
          note: "Charity night - £5 entry",
        },
      ],
    };
    expect(headlineFor(v, TUE)).toBe("Charity night - £5 entry");
  });

  it("overrides for a note up to seven days out", () => {
    // Weekly cadence can't produce this case: if tonight isn't cancelled, tonight
    // itself IS "the next occurrence" (stride 7, so the gap to an uncancelled
    // next occurrence is at most 6 days) - a later dated note would describe a
    // *different* future night, not the one this card is about. Fortnightly
    // cadence can land the boundary honestly: from Tue 14 Jul (itself not a
    // fortnightly occurrence - the pattern only hits 7 Jul, 21 Jul, ...) the
    // next occurrence really is 21 Jul, exactly 7 days out.
    const v = {
      ...base,
      frequencyKey: "fortnightly" as const,
      frequency: "Fortnightly",
      occurrences: [
        {
          date: "2026-07-21",
          kind: "special" as const,
          note: "Jackpot rollover",
        },
      ],
    };
    expect(headlineFor(v, new Date(2026, 6, 14))).toBe("Jackpot rollover");
  });

  it("ignores an occurrence note further out than seven days", () => {
    // A fortnightly quiz whose next date is 14 days away: the standing note is
    // the more useful thing to show today.
    const v = {
      ...base,
      frequencyKey: "fortnightly" as const,
      frequency: "Fortnightly",
      anchorDate: "2026-07-07",
      occurrences: [
        {
          date: "2026-08-04",
          kind: "special" as const,
          note: "Jackpot rollover",
        },
      ],
    };
    expect(headlineFor(v, new Date(2026, 6, 22))).toBe("Arrive by 7:45");
  });

  it("uses a themed occurrence note when it has one", () => {
    const v = {
      ...base,
      occurrences: [
        {
          date: "2026-07-21",
          kind: "themed" as const,
          theme: "90s music",
          note: "Fancy dress encouraged",
        },
      ],
    };
    expect(headlineFor(v, TUE)).toBe("Fancy dress encouraged");
  });

  it("does not invent a line from a theme that carries no note", () => {
    // The theme is already surfaced by the status strip and the occurrence
    // label. Repeating it here would spend the card's one line on a duplicate.
    const v = {
      ...base,
      occurrences: [
        { date: "2026-07-21", kind: "themed" as const, theme: "90s music" },
      ],
    };
    expect(headlineFor(v, TUE)).toBe("Arrive by 7:45");
  });

  it("ignores a note attached to a night that was cancelled", () => {
    // The engine carries the skipped overlay forward so the occurrence can
    // explain itself, but that note is about a date the quiz is NOT running.
    // The cancellation is surfaced by the status strip on the listing; the
    // card's one line must describe the night it is actually advertising.
    const v = {
      ...base,
      occurrences: [
        {
          date: "2026-07-21",
          kind: "cancelled" as const,
          note: "Closed for a private party",
        },
      ],
    };
    expect(headlineFor(v, TUE)).toBe("Arrive by 7:45");
  });

  it("uses the note of a night the quiz moved TO", () => {
    // A `moved` overlay's own `date` is where it moved FROM, so matching on
    // `.date` alone would miss this.
    const v = {
      ...base,
      occurrences: [
        {
          date: "2026-07-21",
          kind: "moved" as const,
          newDate: "2026-07-22",
          note: "Moved for the football",
        },
      ],
    };
    expect(headlineFor(v, TUE)).toBe("Moved for the football");
  });

  it("returns null when there is nothing worth saying", () => {
    const quiet: TriviaVenue = { ...base, headlineNote: undefined };
    expect(headlineFor(quiet, TUE)).toBeNull();
  });

  it("never returns generalNotes", () => {
    // Standing detail belongs on the listing, not on a card. (Guarded with
    // `?? ''` because the result here is legitimately null - see the previous
    // test - and `.toContain` rejects a null receiver outright.)
    const quiet: TriviaVenue = { ...base, headlineNote: undefined };
    expect(headlineFor(quiet, TUE) ?? "").not.toContain("Standing detail");
  });

  it("falls back to the standing note for an ended quiz", () => {
    // No next occurrence, so there is no near-term note to prefer.
    const v = { ...base, status: "ended" as const };
    expect(headlineFor(v, TUE)).toBe("Arrive by 7:45");
  });
});
