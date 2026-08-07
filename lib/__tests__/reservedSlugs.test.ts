import { describe, it, expect } from "vitest";
import { RESERVED_SLUGS, isReservedSlug } from "../reservedSlugs";
import { HOLIDAYS } from "../holidays";
import { slugify } from "../slugify";

describe("isReservedSlug", () => {
  it("rejects every day name", () => {
    for (const day of [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ]) {
      expect(isReservedSlug(day), day).toBe(true);
    }
  });

  it("rejects the route words", () => {
    for (const w of [
      "quiz",
      "meet",
      "admin",
      "themes",
      "hosts",
      "privacy",
      "cookies",
      "terms",
      "api",
      "bank-holidays",
    ]) {
      expect(isReservedSlug(w), w).toBe(true);
    }
  });

  it("rejects a holiday slug", () => {
    expect(isReservedSlug("boxing-day")).toBe(true);
    expect(isReservedSlug("christmas-day")).toBe(true);
    expect(isReservedSlug("new-years-day")).toBe(true);
  });

  it("is case-insensitive, because a slug is lowercased on the way in", () => {
    expect(isReservedSlug("Tuesday")).toBe(true);
  });

  it("allows an ordinary venue or area slug", () => {
    expect(isReservedSlug("the-foxed-badger-shoreditch")).toBe(false);
    expect(isReservedSlug("shoreditch")).toBe(false);
    expect(isReservedSlug("london")).toBe(false);
  });

  it("only matches a whole segment, not a substring", () => {
    // 'the-quiz-house-camden' contains 'quiz' but could never collide with
    // /london/quiz - reserving it would rule out perfectly good pub names.
    expect(isReservedSlug("the-quiz-house-camden")).toBe(false);
    expect(isReservedSlug("sunday-league-tavern-brixton")).toBe(false);
  });
});

describe("the reserved list", () => {
  it("covers every holiday the calendar actually knows about", () => {
    // Derived, not hand-copied: a holiday added to lib/holidays.ts must not
    // silently become a legal venue slug.
    for (const h of HOLIDAYS) {
      expect(
        RESERVED_SLUGS.has(slugify(h.name)),
        `${h.name} -> ${slugify(h.name)}`,
      ).toBe(true);
    }
  });

  it("derives holiday slugs through the same slugify the checks use", () => {
    // If the list and the checks slugified differently, isReservedSlug would
    // be testing a different string from the one that reaches the URL.
    expect(slugify("New Year's Day")).toBe("new-years-day");
    expect(slugify("Boxing Day (substitute)")).toBe("boxing-day-substitute");
  });
});
