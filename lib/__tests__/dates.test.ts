import { describe, it, expect } from "vitest";
import {
  startOfLocalDay,
  parseISODate,
  toISODate,
  addDays,
  dayDiff,
  weekdayIndex,
  formatShort,
  nthWeekdayOfMonth,
  to24Hour,
} from "../dates";

describe("startOfLocalDay", () => {
  it("strips the time, keeping the local calendar date", () => {
    const d = startOfLocalDay(new Date(2026, 6, 21, 22, 30)); // 21 Jul 2026, 22:30 local
    expect(toISODate(d)).toBe("2026-07-21");
  });

  it("keeps late-evening times on the same calendar day", () => {
    const d = startOfLocalDay(new Date(2026, 6, 21, 23, 59));
    expect(toISODate(d)).toBe("2026-07-21");
  });
});

describe("parseISODate / toISODate", () => {
  it("round-trips an ISO date", () => {
    expect(toISODate(parseISODate("2026-07-21"))).toBe("2026-07-21");
  });

  it("zero-pads single-digit months and days", () => {
    expect(toISODate(parseISODate("2026-01-05"))).toBe("2026-01-05");
  });

  it("parses to the exact UTC-midnight timestamp", () => {
    expect(parseISODate("2026-07-21").getTime()).toBe(Date.UTC(2026, 6, 21));
  });
});

describe("addDays", () => {
  it("adds days across a month boundary", () => {
    expect(toISODate(addDays(parseISODate("2026-07-28"), 7))).toBe(
      "2026-08-04",
    );
  });

  it("adds 14 days across the spring DST change without drifting", () => {
    // UK clocks go forward 29 Mar 2026
    expect(toISODate(addDays(parseISODate("2026-03-24"), 14))).toBe(
      "2026-04-07",
    );
  });

  it("handles negative offsets", () => {
    expect(toISODate(addDays(parseISODate("2026-07-01"), -1))).toBe(
      "2026-06-30",
    );
  });

  it("adds 14 days across the autumn DST change without drifting", () => {
    expect(toISODate(addDays(parseISODate("2026-10-20"), 14))).toBe(
      "2026-11-03",
    );
  });

  it("adds days across a year boundary", () => {
    expect(toISODate(addDays(parseISODate("2025-12-28"), 7))).toBe(
      "2026-01-04",
    );
  });
});

describe("dayDiff", () => {
  it("returns 0 for the same date", () => {
    expect(
      dayDiff(parseISODate("2026-07-21"), parseISODate("2026-07-21")),
    ).toBe(0);
  });

  it("returns a positive count when b is after a", () => {
    expect(
      dayDiff(parseISODate("2026-07-21"), parseISODate("2026-08-04")),
    ).toBe(14);
  });

  it("returns a negative count when b is before a", () => {
    expect(
      dayDiff(parseISODate("2026-07-21"), parseISODate("2026-07-14")),
    ).toBe(-7);
  });
});

describe("weekdayIndex", () => {
  it("maps a known Tuesday to 2", () => {
    expect(weekdayIndex(parseISODate("2026-07-21"))).toBe(2);
  });

  it("maps a known Sunday to 0", () => {
    expect(weekdayIndex(parseISODate("2026-07-19"))).toBe(0);
  });
});

describe("formatShort", () => {
  it('formats as "Tue 21 Jul"', () => {
    expect(formatShort(parseISODate("2026-07-21"))).toBe("Tue 21 Jul");
  });

  it("does not zero-pad the day number", () => {
    expect(formatShort(parseISODate("2026-01-05"))).toBe("Mon 5 Jan");
  });
});

describe("nthWeekdayOfMonth", () => {
  it("finds the first Thursday of July 2026", () => {
    // 1 Jul 2026 is a Wednesday, so the first Thursday is the 2nd
    expect(toISODate(nthWeekdayOfMonth(2026, 6, 4, 1)!)).toBe("2026-07-02");
  });

  it("finds the third Tuesday of July 2026", () => {
    expect(toISODate(nthWeekdayOfMonth(2026, 6, 2, 3)!)).toBe("2026-07-21");
  });

  it("finds the fifth Thursday when the month has one", () => {
    // July 2026 does have a 5th Thursday: the 30th
    expect(toISODate(nthWeekdayOfMonth(2026, 6, 4, 5)!)).toBe("2026-07-30");
  });

  it("returns null when that occurrence does not exist in the month", () => {
    // August 2026 has only four Thursdays
    expect(nthWeekdayOfMonth(2026, 7, 4, 5)).toBeNull();
  });

  it("returns null when the overflow crosses a year boundary", () => {
    // December 2026 has only four Sundays (6, 13, 20, 27); a 5th overflows into 2027
    expect(nthWeekdayOfMonth(2026, 11, 0, 5)).toBeNull();
  });
});

describe("to24Hour", () => {
  it("converts an evening display time", () => {
    expect(to24Hour("8:00pm")).toBe("20:00");
  });

  it("converts a half-hour", () => {
    expect(to24Hour("7:30pm")).toBe("19:30");
  });

  it("leaves noon at 12", () => {
    expect(to24Hour("12:00pm")).toBe("12:00");
  });

  it("maps midnight to 00", () => {
    expect(to24Hour("12:30am")).toBe("00:30");
  });

  it("pads a morning hour", () => {
    expect(to24Hour("9:15am")).toBe("09:15");
  });

  it("returns null for something it cannot parse", () => {
    // Better to omit startDate from the JSON-LD than to publish a wrong one.
    expect(to24Hour("evenings")).toBeNull();
  });

  it("rejects an out-of-range minute rather than publishing an invalid ISO time", () => {
    // '8:75pm' would otherwise become '20:75' - a wrong startDate published
    // to third parties is exactly what this function's doc comment exists
    // to prevent.
    expect(to24Hour("8:75pm")).toBeNull();
  });

  it("accepts the top of the valid minute range", () => {
    expect(to24Hour("8:59pm")).toBe("20:59");
  });
});
