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

/** Why the classifier said no. Same const-array + derived-union pattern as
 *  FORMAT_TAGS, so Zod rejects an invented reason rather than trusting it.
 *
 *  `hasQuiz: false` on its own conflates two very different pages: one with no
 *  quiz signal at all (a dead end) and one that clearly mentions a quiz we
 *  rejected for a specific reason (a warm lead for the Week-3 outreach loop -
 *  "we saw your quiz night on the 30th, do you run one regularly?"). Everything
 *  other than `no-signal` is a lead, and it already carries the quote that
 *  justifies the email. This is a lead-quality axis, deliberately NOT folded
 *  into `needsHuman` - that flag is about whether an extraction can be trusted,
 *  and its ratio is the operational number (section 8). Keep them separate. */
export const REJECTION_REASONS = [
  "one-off", // a single dated quiz event, not a recurring one
  "former", // the page describes a quiz that has ended
  "machine", // a quiz machine / "test your knowledge" game
  "passing-mention", // "quizzes" in a list of offerings, no schedule anchor
  "other-venue", // a real recurring quiz, but at a different named branch
  "no-signal", // nothing quiz-related on the page at all
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

/** The rejection reasons that make a pub worth an outreach email.
 *
 *  Deliberately NOT "everything except no-signal". A `machine` rejection means
 *  the page mentioned a fruit machine - that tells us nothing about whether the
 *  pub runs a quiz night, so it is as cold a lead as a page with no quiz word on
 *  it at all. The four below each mean a real quiz night is plausibly in reach:
 *  `former` is the warmest (they ran one and stopped - ask why), `one-off` and
 *  `passing-mention` mean quiz activity with no confirmed schedule, and
 *  `other-venue` means the group runs quizzes at sibling branches. */
export const OUTREACH_LEAD_REASONS = [
  "former",
  "one-off",
  "passing-mention",
  "other-venue",
] as const satisfies readonly RejectionReason[];

export function isOutreachLead(reasons: readonly RejectionReason[]): boolean {
  return reasons.some((r) =>
    (OUTREACH_LEAD_REASONS as readonly RejectionReason[]).includes(r),
  );
}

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
  /** Why the answer was no. `null` iff `hasQuiz` is true; otherwise a non-empty
   *  array - a page can be rejected for more than one reason at once (a one-off
   *  quiz at a sibling branch is both `one-off` and `other-venue`), and forcing
   *  a single pick would throw half the signal away. */
  rejectionReason: RejectionReason[] | null;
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
