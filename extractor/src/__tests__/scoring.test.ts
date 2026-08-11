import { describe, it, expect } from "vitest";
import { isOutreachLead } from "@shared/extractor";
import {
  TRAP_NAMES,
  HIGH_CONFIDENCE,
  accumulate,
  classifyFieldOutcome,
  emptyTotals,
  scoreField,
} from "../scoring";

describe("classifyFieldOutcome", () => {
  it("is correct on an exact match", () => {
    expect(classifyFieldOutcome("thu", "thu")).toBe("correct");
  });

  it("is correct when gold and prediction are both null", () => {
    expect(classifyFieldOutcome(null, null)).toBe("correct");
  });

  it("is null when the model declined to answer", () => {
    expect(classifyFieldOutcome("thu", null)).toBe("null");
  });

  it("is wrong when the model answered and missed", () => {
    expect(classifyFieldOutcome("thu", "fri")).toBe("wrong");
  });

  it("counts a value invented against a null gold as wrong, not null", () => {
    expect(classifyFieldOutcome(null, "fri")).toBe("wrong");
  });
});

describe("scoreField", () => {
  it("rewards a correct value", () => {
    expect(scoreField("correct", 0.99)).toBe(1);
  });

  it("neither rewards nor punishes a null", () => {
    expect(scoreField("null", undefined)).toBe(0);
  });

  it("punishes a wrong value more than a null is worth", () => {
    expect(scoreField("wrong", 0.5)).toBe(-2);
    expect(scoreField("wrong", 0.5)).toBeLessThan(scoreField("null", undefined));
  });

  it("doubles the penalty for a wrong value the model was confident in", () => {
    expect(scoreField("wrong", 0.99)).toBe(-4);
  });

  it("treats the threshold itself as not-high-confidence", () => {
    // Section 9's bar is "above 0.85", so 0.85 exactly is the ordinary penalty.
    expect(scoreField("wrong", HIGH_CONFIDENCE)).toBe(-2);
    expect(scoreField("wrong", HIGH_CONFIDENCE + 0.01)).toBe(-4);
  });

  it("treats a wrong value with no recorded confidence as the ordinary penalty", () => {
    expect(scoreField("wrong", undefined)).toBe(-2);
  });

  it("makes one confident wrong value cost four correct ones", () => {
    // The whole point of the weighting: filling fields cannot buy back a lie.
    const four = scoreField("correct", 1) * 4;
    expect(four + scoreField("wrong", 0.99)).toBe(0);
  });
});

describe("accumulate", () => {
  it("tallies outcomes and tracks the max attainable score", () => {
    const t = emptyTotals();
    accumulate(t, "correct", 0.9);
    accumulate(t, "null", undefined);
    accumulate(t, "wrong", 0.5);
    accumulate(t, "wrong", 0.99);
    expect(t).toEqual({
      score: 1 + 0 - 2 - 4,
      max: 4,
      correct: 1,
      nulls: 1,
      wrong: 2,
      wrongHighConfidence: 1,
    });
  });

  it("can go negative - a run can score worse than answering nothing", () => {
    const t = emptyTotals();
    accumulate(t, "wrong", 0.99);
    expect(t.score).toBeLessThan(0);
  });

  it("scores an all-null run at zero, not negative", () => {
    const t = emptyTotals();
    for (let i = 0; i < 5; i++) accumulate(t, "null", undefined);
    expect(t.score).toBe(0);
    expect(t.max).toBe(5);
  });
});

describe("trap vocabulary", () => {
  it("has no duplicates", () => {
    expect(new Set(TRAP_NAMES).size).toBe(TRAP_NAMES.length);
  });
});

describe("isOutreachLead", () => {
  it("treats a former quiz as a lead - the warmest one", () => {
    expect(isOutreachLead(["former"])).toBe(true);
  });

  it("treats an unconfirmed quiz mention as a lead", () => {
    expect(isOutreachLead(["one-off"])).toBe(true);
    expect(isOutreachLead(["passing-mention"])).toBe(true);
    expect(isOutreachLead(["other-venue"])).toBe(true);
  });

  it("does not treat a fruit machine as a lead", () => {
    // A quiz machine says nothing about whether a quiz night exists, so it is
    // as cold as a page with no quiz word at all. Emailing it wastes the ask.
    expect(isOutreachLead(["machine"])).toBe(false);
  });

  it("does not treat a page with no quiz signal as a lead", () => {
    expect(isOutreachLead(["no-signal"])).toBe(false);
    expect(isOutreachLead([])).toBe(false);
  });

  it("is a lead if ANY reason qualifies", () => {
    expect(isOutreachLead(["machine", "former"])).toBe(true);
  });
});
