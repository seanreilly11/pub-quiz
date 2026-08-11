import { describe, it, expect } from "vitest";
import { parseFilters } from "../filters";

// A whole 'parseFilters - radius' describe block used to live here, covering
// the default/clamp/floor/cap behaviour of the `within` query param. That
// property doesn't exist any more: the viewport decides what's on screen now
// (lib/viewport.ts's parseViewport + boundsFromViewport), and distance is no
// longer something a URL can filter by at all. Deleted rather than adapted -
// there's nothing left in the new model for these tests to protect.

describe("parseFilters - day and tonight", () => {
  it("accepts a valid day", () => {
    expect(parseFilters({ day: "tue" }).days).toEqual(["tue"]);
  });

  it("accepts multiple comma-separated days and dedupes", () => {
    expect(parseFilters({ day: "tue,thu,tue" }).days).toEqual(["tue", "thu"]);
  });

  it("drops days it does not recognise", () => {
    expect(parseFilters({ day: "funday,wed" }).days).toEqual(["wed"]);
    expect(parseFilters({ day: "funday" }).days).toEqual([]);
  });

  it("lets tonight win over days, since the two are exclusive", () => {
    const f = parseFilters({ day: "tue", tonight: "1" });
    expect(f.tonight).toBe(true);
    expect(f.days).toEqual([]);
  });

  it("treats any tonight value other than 1 as off", () => {
    expect(parseFilters({ tonight: "true" }).tonight).toBe(false);
    expect(parseFilters({ tonight: "0" }).tonight).toBe(false);
  });
});

describe("parseFilters - search", () => {
  it("passes a query through", () => {
    expect(parseFilters({ q: "crown" }).q).toBe("crown");
  });

  it("defaults to an empty query rather than undefined", () => {
    expect(parseFilters({}).q).toBe("");
  });
});
