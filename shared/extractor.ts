// Extractor-only types: the shape the extractor produces per URL.
//
// An `ExtractedFields` is a CANDIDATE, not a `TriviaVenue`. A candidate is what
// the extractor can honestly know from a page; a `TriviaVenue` is what a human
// curator produces from that candidate plus fields no scrape can reliably give
// us (anchorDate, weekOfMonth, slugs, area). They intentionally differ - see
// docs/extractor.md sections 3 and 11.

import type { DayKey } from "./types"; // re-exported from lib/types.ts
// FORMAT_TAGS and FormatTag are defined below (section 7) - do not import them.

/** Controlled vocabulary for `formatTags`. Defined once, here, as a const array
 *  plus a derived union so Zod can enforce it - "never invent tags" isn't a
 *  promise, it's a parser error. New tags are a schema conversation. */
export const FORMAT_TAGS = [
  "general",
  "music",
  "picture",
  "sport",
  "film",
  "themed",
  "smartphone-app",
  "bingo",
] as const;
export type FormatTag = (typeof FORMAT_TAGS)[number];

/** Named CandidateFrequencyKey, NOT FrequencyKey, so it can never collide with
 *  lib/types.ts's FrequencyKey (weekly | fortnightly | monthly). The candidate
 *  enum carries two members the venue enum must not - a human resolves
 *  irregular/other at approval. */
export type CandidateFrequencyKey =
  | "weekly"
  | "fortnightly"
  | "monthly"
  | "irregular"
  | "other";

export type EntryFeeBasis = "per_person" | "per_team" | "free" | "other";

export interface EvidenceQuote {
  field: string; // 'startTime'
  quote: string; // "The quiz starts at 8pm sharp"
  location?: string; // 'main content' | 'events page' | 'footer'
}

export interface ClassifyResult {
  hasQuiz: boolean;
  confidence: number; // 0..1
  reasoning: string;
  quizMentions: string[]; // exact phrases that led to the answer
}

export interface ExtractedFields {
  day: DayKey | null;
  startTime: string | null; // '20:00' ISO 24h, not '8pm'
  frequencyKey: CandidateFrequencyKey | null;
  frequencyDetail: string | null; // free-text: "first Tuesday", "alternate Wednesdays"
  entryFeeRaw: string | null;
  entryFeeAmount: number | null;
  entryFeeBasis: EntryFeeBasis | null;
  bookingRequired: boolean | null;
  maxTeamSize: number | null;
  minAge: number | null;
  host: string | null;
  hostCompany: string | null;
  prize: string | null;
  themeRotation: string | null;
  generalNotes: string | null;
  headlineNote: string | null; // <=60 chars, extractor's own summary
  formatTags: FormatTag[]; // controlled vocabulary; see FORMAT_TAGS
}

export interface ExtractResult {
  url: string;
  fetchedAt: string; // ISO timestamp
  /** null on the no-Claude paths: robots disallowed, page_too_large, or a
   *  fetch/timeout error (see docs section 6). A snapshot still persists; the
   *  reason is in `errors`. */
  classify: ClassifyResult | null;
  /** The venue this page represents (og:title / JSON-LD name / <h1> / title),
   *  used to scope extraction to THIS venue's own quiz on multi-venue/group
   *  sites. null when it can't be determined. */
  pageVenue: string | null;
  /** True when the page redirected to a different domain (e.g. a pub URL that
   *  redirects to a sibling's site) - the identity is suspect, so the run is
   *  flagged for human review. */
  redirectedAway: boolean;
  extracted: ExtractedFields | null; // primary quiz; null when classify null or no
  /** Additional distinct recurring quizzes at THIS venue - a pub can run more
   *  than one (e.g. a Wed and a Fri quiz). Kept light (fields only); a human
   *  splits them into separate listings at approval. Empty for the common case. */
  additionalQuizzes: ExtractedFields[];
  /** ONLY present for non-null fields of the primary quiz; a null field has no
   *  entry (not 0). */
  fieldConfidence: Partial<Record<keyof ExtractedFields, number>>;
  evidence: EvidenceQuote[]; // one quote per non-null primary field, except headlineNote
  overallConfidence: number | null; // null iff extracted is null; primary quiz
  needsHuman: boolean;
  errors: string[];
  cost: {
    classifyTokens: number;
    extractTokens: number;
    /** Input tokens served from the prompt cache (the fixed system prompts,
     *  billed at the cached rate). Non-zero once the cache is warm - §8a. */
    cachedInputTokens: number;
    estimatedUsd: number;
  };
}

export interface ExtractOptions {
  verbose?: boolean; // dump prompts and raw responses to stderr
  skipRobots?: boolean; // CLI-only; NEVER true in the calibration harness
  snapshotDir?: string; // override default snapshots/
}
