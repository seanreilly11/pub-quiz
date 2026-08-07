import { describe, it, expect } from "vitest";
import { isPublicHoliday, publicHolidayOn } from "../holidays";
import { parseISODate } from "../dates";

describe("publicHolidayOn", () => {
  it("finds a known bank holiday", () => {
    expect(publicHolidayOn(parseISODate("2026-12-25"))?.name).toMatch(
      /christmas/i,
    );
  });

  it("returns undefined for an ordinary day", () => {
    expect(publicHolidayOn(parseISODate("2026-07-21"))).toBeUndefined();
  });
});

describe("isPublicHoliday", () => {
  it("is true on a holiday", () => {
    expect(isPublicHoliday(parseISODate("2026-12-25"))).toBe(true);
  });

  it("is false the day after", () => {
    expect(isPublicHoliday(parseISODate("2026-12-27"))).toBe(false);
  });

  it("covers the Monday-heavy bank holidays that hit quiz nights hardest", () => {
    // UK bank holidays are overwhelmingly Mondays, so Monday quizzes are
    // disrupted several times a year - the reason this exists at all.
    const mondays = ["2026-05-04", "2026-05-25", "2026-08-31"];
    for (const d of mondays)
      expect(isPublicHoliday(parseISODate(d))).toBe(true);
  });
});
