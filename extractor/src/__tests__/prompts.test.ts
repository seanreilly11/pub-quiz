import { describe, it, expect } from "vitest";
import { CLASSIFY_SYSTEM_PROMPT } from "../prompts/classify";
import { EXTRACT_SYSTEM_PROMPT } from "../prompts/extract";

// Guards against silent prompt regressions - the spec pins these words as
// essentials (§9a). Matching is case-insensitive so casing tweaks don't break.
describe("prompt shape", () => {
  it("classify prompt is a non-empty string mentioning a recurring quiz", () => {
    expect(CLASSIFY_SYSTEM_PROMPT.length).toBeGreaterThan(0);
    expect(CLASSIFY_SYSTEM_PROMPT.toLowerCase()).toContain("recurring");
  });

  it("extract prompt pins the null rule, evidence quote, and recurring", () => {
    const p = EXTRACT_SYSTEM_PROMPT.toLowerCase();
    expect(EXTRACT_SYSTEM_PROMPT.length).toBeGreaterThan(0);
    expect(p).toContain("recurring");
    expect(p).toContain("null means unknown");
    expect(p).toContain("evidence quote");
  });
});
