import { describe, it, expect } from "vitest";
import { parseViewMode, DEFAULT_VIEW, isViewMode } from "../viewMode";

describe("parseViewMode", () => {
  it("accepts each valid mode", () => {
    expect(parseViewMode("map")).toBe("map");
    expect(parseViewMode("list")).toBe("list");
    expect(parseViewMode("split")).toBe("split");
  });

  it("defaults to split, the desktop default", () => {
    // §6: split is the desktop default - map + filter rail + results.
    expect(parseViewMode(undefined)).toBe("split");
    expect(DEFAULT_VIEW).toBe("split");
  });

  it("falls back to the default rather than trusting a hand-edited URL", () => {
    expect(parseViewMode("grid")).toBe("split");
    expect(parseViewMode("")).toBe("split");
    expect(parseViewMode("MAP")).toBe("split");
  });
});

describe("isViewMode", () => {
  it("narrows a known value", () => {
    expect(isViewMode("list")).toBe(true);
    expect(isViewMode("nonsense")).toBe(false);
  });

  it("rejects non-strings rather than coercing them", () => {
    expect(isViewMode(undefined)).toBe(false);
    expect(isViewMode(null)).toBe(false);
    expect(isViewMode(0)).toBe(false);
  });
});
