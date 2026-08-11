import { z } from "zod";
import { FORMAT_TAGS, REJECTION_REASONS } from "@shared/extractor";
import type { RejectionReason } from "@shared/extractor";

// Zod schemas mirroring the shared types. The model's JSON is parsed through
// these before anything downstream trusts it - a malformed response is caught
// here, pushed to errors, and the run is marked needsHuman.

export const DAY_KEYS = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;

export const CANDIDATE_FREQUENCY_KEYS = [
  "weekly",
  "fortnightly",
  "monthly",
  "irregular",
  "other",
] as const;

export const ENTRY_FEE_BASES = [
  "per_person",
  "per_team",
  "free",
  "other",
] as const;

/**
 * Enforce the `rejectionReason` invariant rather than trusting the model to
 * hold it: null exactly when hasQuiz is true, otherwise a non-empty deduped
 * array. A "yes" that also ships a reason is contradicting itself, and a "no"
 * with no reason is the lossy boolean we added the field to replace - so a
 * reasonless no falls back to `no-signal` instead of failing the parse. The
 * page is still correctly classified; only the lead quality is unknown.
 */
export function normalizeRejectionReasons(
  hasQuiz: boolean,
  raw: readonly RejectionReason[] | null | undefined,
): RejectionReason[] | null {
  if (hasQuiz) return null;
  const deduped = [...new Set(raw ?? [])];
  return deduped.length > 0 ? deduped : ["no-signal"];
}

export const classifyResultSchema = z
  .object({
    hasQuiz: z.boolean(),
    confidence: z.number().min(0).max(1),
    reasoning: z.string(),
    quizMentions: z.array(z.string()),
    // Permissive on the way in, normalized on the way out: an omitted or
    // invented reason must not cost us the whole classification.
    rejectionReason: z
      .array(z.enum(REJECTION_REASONS))
      .nullish()
      .catch(null)
      .transform((v) => v ?? null),
  })
  .transform((r) => ({
    ...r,
    rejectionReason: normalizeRejectionReasons(r.hasQuiz, r.rejectionReason),
  }));

export const evidenceQuoteSchema = z.object({
  field: z.string(),
  quote: z.string(),
  location: z.string().optional(),
});

export const extractedFieldsSchema = z.object({
  day: z.enum(DAY_KEYS).nullable(),
  startTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "startTime must be 24h ISO, e.g. '20:00'")
    .nullable(),
  frequencyKey: z.enum(CANDIDATE_FREQUENCY_KEYS).nullable(),
  frequencyDetail: z.string().nullable(),
  entryFeeRaw: z.string().nullable(),
  entryFeeAmount: z.number().nullable(),
  entryFeeBasis: z.enum(ENTRY_FEE_BASES).nullable(),
  bookingRequired: z.boolean().nullable(),
  maxTeamSize: z.number().int().nullable(),
  minAge: z.number().int().nullable(),
  host: z.string().nullable(),
  hostCompany: z.string().nullable(),
  prize: z.string().nullable(),
  themeRotation: z.string().nullable(),
  generalNotes: z.string().nullable(),
  // headlineNote is the extractor's own <=60-char synthesis. When the model
  // overruns slightly, truncate rather than fail the whole extraction over a
  // cosmetic line (losing day/time/fee with it). The human verifies it anyway.
  headlineNote: z
    .string()
    .transform((s) => s.slice(0, 60))
    .nullable(),
  // The FORMAT_TAGS union is what makes "never invent tags" a parser error.
  formatTags: z.array(z.enum(FORMAT_TAGS)),
});

/**
 * The extraction model returns the candidate fields plus, for each non-null
 * field, a confidence and an evidence quote, plus its own needsHuman flag.
 * `fieldConfidence` is keyed by field name (only non-null fields appear).
 */
export const extractionResponseSchema = z.object({
  fields: extractedFieldsSchema, // the primary quiz
  fieldConfidence: z.record(z.string(), z.number().min(0).max(1)),
  evidence: z.array(evidenceQuoteSchema),
  // Additional distinct recurring quizzes at THIS venue (a pub can run more than
  // one). Fields only - the human splits them into listings at approval.
  additionalQuizzes: z.array(extractedFieldsSchema).optional().default([]),
  needsHuman: z.boolean(),
});

export type ClassifyResponse = z.infer<typeof classifyResultSchema>;
export type ExtractionResponse = z.infer<typeof extractionResponseSchema>;
