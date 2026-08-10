import type {
  ClassifyResult,
  ExtractedFields,
} from "@shared/extractor";

/** The high-stakes fields. `overallConfidence` is the minimum confidence across
 *  these - a confident "picture round" tag doesn't save a fuzzy time. */
export const HIGH_STAKES = [
  "day",
  "startTime",
  "frequencyKey",
  "entryFeeAmount",
  "bookingRequired",
] as const satisfies readonly (keyof ExtractedFields)[];

export type FieldConfidence = Partial<Record<keyof ExtractedFields, number>>;

/**
 * overallConfidence is derived (docs section 8):
 *   - null when extracted is null (classifier said no, or never ran)
 *   - 0 when the extractor got no high-stakes signal at all (forces needsHuman)
 *   - else the minimum confidence across the high-stakes fields that ARE present
 *
 * A null field has no entry in `fieldConfidence` - it drops out of the min
 * rather than being counted as 0. Absent is honest.
 */
export function computeOverallConfidence(
  extracted: ExtractedFields | null,
  fieldConfidence: FieldConfidence,
): number | null {
  if (extracted === null) return null;
  const present = HIGH_STAKES.filter((k) => k in fieldConfidence);
  if (present.length === 0) return 0;
  return Math.min(...present.map((k) => fieldConfidence[k]!));
}

export interface NeedsHumanInputs {
  /** null on the no-Claude paths (robots/too-large/fetch error). */
  classify: ClassifyResult | null;
  /** Extractor self-flagged: contradictory info, ambiguous "the" quiz, or
   *  page_too_large (docs section 6). */
  extractorFlagged: boolean;
  /** Zod parse failed on the extraction response. */
  zodParseFailed: boolean;
  /** The scrape followed a "quiz"/"events" link but the target didn't mention
   *  one - mixed signals. */
  followedLinkNoMention: boolean;
  /** The page redirected to a different domain - the venue identity is suspect. */
  redirectedAway: boolean;
  overallConfidence: number | null;
}

/** needsHuman = true whenever any rule in docs section 8 fires. */
export function computeNeedsHuman(i: NeedsHumanInputs): boolean {
  // Classifier said hasQuiz=true with confidence < 0.7 (gated at section 4).
  if (i.classify && i.classify.hasQuiz && i.classify.confidence < 0.7) {
    return true;
  }
  if (i.extractorFlagged) return true;
  if (i.zodParseFailed) return true;
  if (i.followedLinkNoMention) return true;
  // Redirected to another domain - can't trust which venue this is.
  if (i.redirectedAway) return true;
  // No high-stakes signal at all.
  if (i.overallConfidence === 0) return true;
  // Below the review threshold (but present).
  if (i.overallConfidence !== null && i.overallConfidence < 0.85) return true;
  return false;
}
