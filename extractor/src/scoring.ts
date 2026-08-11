import type { ExtractedFields } from "@shared/extractor";

/**
 * Adversarial cases the gold set must keep covering (docs section 9b).
 *
 * The fixture-coverage test fails if any name here is unrepresented, so the
 * set can't decay back into 40 easy pages without CI noticing.
 */
export const TRAP_NAMES = [
  "former-quiz",
  "two-quizzes",
  "fortnightly",
  "monthly-ordinal",
  "quiz-machine",
  "one-off",
  "fee-in-image",
  "linked-events-page",
  "passing-mention",
  "multi-venue",
  "js-booking-widget",
  "contradictory",
] as const;
export type TrapName = (typeof TRAP_NAMES)[number];

/** Fields the calibration harness scores against gold. */
export const SCORED_FIELDS = [
  "day",
  "startTime",
  "frequencyKey",
  "entryFeeAmount",
  "bookingRequired",
] as const satisfies readonly (keyof ExtractedFields)[];
export type ScoredField = (typeof SCORED_FIELDS)[number];

/** The section 9 bar forbids ANY wrong value above 0.85 confidence on these three. */
export const STRICT_FIELDS: readonly ScoredField[] = [
  "day",
  "startTime",
  "entryFeeAmount",
];

export type FieldOutcome = "correct" | "null" | "wrong";

/**
 * Weights (docs section 9b). The product sells honesty about the unknown: a
 * null routes to the pub via the email loop, which is designed for exactly
 * that, while a confident wrong value publishes a lie. So a wrong value costs
 * more than a null saves, and a wrong value the model was SURE of costs double
 * again - that's the failure mode that survives review.
 */
export const OUTCOME_WEIGHTS = {
  correct: 1,
  null: 0,
  wrong: -2,
  wrongHighConfidence: -4,
} as const;

/** Confidence above which a wrong value is treated as the severe case. */
export const HIGH_CONFIDENCE = 0.85;

export function classifyFieldOutcome(
  gold: unknown,
  predicted: unknown,
): FieldOutcome {
  if (predicted === gold) return "correct";
  if (predicted === null) return "null";
  return "wrong";
}

/** Score one field. `confidence` is undefined for null predictions (section 8). */
export function scoreField(
  outcome: FieldOutcome,
  confidence: number | undefined,
): number {
  if (outcome === "correct") return OUTCOME_WEIGHTS.correct;
  if (outcome === "null") return OUTCOME_WEIGHTS.null;
  return typeof confidence === "number" && confidence > HIGH_CONFIDENCE
    ? OUTCOME_WEIGHTS.wrongHighConfidence
    : OUTCOME_WEIGHTS.wrong;
}

export interface WeightedTotals {
  score: number;
  /** Score if every field had been correct - the denominator for a percentage. */
  max: number;
  correct: number;
  nulls: number;
  wrong: number;
  wrongHighConfidence: number;
}

export function emptyTotals(): WeightedTotals {
  return {
    score: 0,
    max: 0,
    correct: 0,
    nulls: 0,
    wrong: 0,
    wrongHighConfidence: 0,
  };
}

export function accumulate(
  totals: WeightedTotals,
  outcome: FieldOutcome,
  confidence: number | undefined,
): WeightedTotals {
  totals.score += scoreField(outcome, confidence);
  totals.max += OUTCOME_WEIGHTS.correct;
  if (outcome === "correct") totals.correct++;
  else if (outcome === "null") totals.nulls++;
  else {
    totals.wrong++;
    if (typeof confidence === "number" && confidence > HIGH_CONFIDENCE) {
      totals.wrongHighConfidence++;
    }
  }
  return totals;
}
