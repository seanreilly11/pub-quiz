import { describe, it, expect } from "vitest";
import type { ClassifyResult, ExtractedFields } from "@shared/extractor";
import {
  computeOverallConfidence,
  computeNeedsHuman,
  type NeedsHumanInputs,
} from "../confidence";

// The function only checks `extracted === null` and reads fieldConfidence, so a
// bare object stands in for a non-null ExtractedFields.
const nonNull = {} as ExtractedFields;

describe("computeOverallConfidence", () => {
  it("is null when extracted is null", () => {
    expect(computeOverallConfidence(null, {})).toBeNull();
  });

  it("is 0 when no high-stakes field is present", () => {
    // formatTags is not high-stakes, so it doesn't rescue the score.
    expect(computeOverallConfidence(nonNull, { formatTags: 0.9 })).toBe(0);
  });

  it("is the single high-stakes value when only one is present", () => {
    expect(computeOverallConfidence(nonNull, { startTime: 0.82 })).toBe(0.82);
  });

  it("is the minimum across present high-stakes fields", () => {
    expect(
      computeOverallConfidence(nonNull, {
        day: 0.95,
        startTime: 0.7,
        frequencyKey: 0.9,
        bookingRequired: 0.88,
      }),
    ).toBe(0.7);
  });
});

const yesQuiz = (confidence: number): ClassifyResult => ({
  hasQuiz: true,
  confidence,
  reasoning: "x",
  quizMentions: [],
  rejectionReason: null,
});

const base: NeedsHumanInputs = {
  classify: yesQuiz(0.9),
  extractorFlagged: false,
  zodParseFailed: false,
  followedLinkNoMention: false,
  redirectedAway: false,
  overallConfidence: 0.9,
};

describe("computeNeedsHuman - each §8 rule in isolation", () => {
  it("is false for a clean, confident extraction", () => {
    expect(computeNeedsHuman(base)).toBe(false);
  });

  it("fires when classifier passed but confidence < 0.7", () => {
    expect(
      computeNeedsHuman({ ...base, classify: yesQuiz(0.6), overallConfidence: null }),
    ).toBe(true);
  });

  it("fires when the extractor self-flagged", () => {
    expect(computeNeedsHuman({ ...base, extractorFlagged: true })).toBe(true);
  });

  it("fires when Zod parse failed", () => {
    expect(computeNeedsHuman({ ...base, zodParseFailed: true })).toBe(true);
  });

  it("fires when a followed link's target didn't mention a quiz", () => {
    expect(computeNeedsHuman({ ...base, followedLinkNoMention: true })).toBe(
      true,
    );
  });

  it("fires when the page redirected to another domain", () => {
    expect(computeNeedsHuman({ ...base, redirectedAway: true })).toBe(true);
  });

  it("fires when overallConfidence is 0 (no high-stakes signal)", () => {
    expect(computeNeedsHuman({ ...base, overallConfidence: 0 })).toBe(true);
  });

  it("fires when overallConfidence is below 0.85", () => {
    expect(computeNeedsHuman({ ...base, overallConfidence: 0.84 })).toBe(true);
  });

  it("does not fire at exactly 0.85", () => {
    expect(computeNeedsHuman({ ...base, overallConfidence: 0.85 })).toBe(false);
  });

  it("does not fire when the classifier said no (extracted null path)", () => {
    expect(
      computeNeedsHuman({
        ...base,
        classify: {
          hasQuiz: false,
          confidence: 0.9,
          reasoning: "x",
          quizMentions: [],
          rejectionReason: ["no-signal"],
        },
        overallConfidence: null,
      }),
    ).toBe(false);
  });
});
