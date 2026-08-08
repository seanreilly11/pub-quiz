import { describe, it, expect } from "vitest";
import { slugifyPath, compactTimestamp } from "../slug";

describe("slugifyPath", () => {
  it("slugs a normal pathname", () => {
    expect(slugifyPath("/whats-on/quiz-night")).toBe("whats-on-quiz-night");
  });

  it("maps an empty pathname to 'root'", () => {
    expect(slugifyPath("")).toBe("root");
    expect(slugifyPath("/")).toBe("root");
  });

  it("strips reserved URL characters", () => {
    const s = slugifyPath("/events?tab=quiz#top");
    expect(s).toBe("events-tab-quiz-top");
    expect(/[?#=&/]/.test(s)).toBe(false);
  });

  it("strips unicode to an ascii filename slug", () => {
    const s = slugifyPath("/café-münchen");
    expect(/^[a-z0-9-]+$/.test(s)).toBe(true);
    expect(s).not.toMatch(/[éü]/);
  });

  it("truncates a very long pathname and leaves no trailing dash", () => {
    const s = slugifyPath("/" + "a-".repeat(200));
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith("-")).toBe(false);
  });
});

describe("compactTimestamp", () => {
  it("produces a compact sortable UTC stamp", () => {
    expect(compactTimestamp(new Date("2026-08-07T14:21:53.123Z"))).toBe(
      "20260807T142153Z",
    );
  });
});
