import Anthropic from "@anthropic-ai/sdk";
import type {
  ClassifyResult,
  EvidenceQuote,
  ExtractedFields,
  ExtractOptions,
  ExtractResult,
} from "@shared/extractor";
import { CLASSIFY_SYSTEM_PROMPT } from "./prompts/classify";
import { EXTRACT_SYSTEM_PROMPT } from "./prompts/extract";
import { classifyResultSchema, extractionResponseSchema } from "./schema";
import {
  computeNeedsHuman,
  computeOverallConfidence,
  type FieldConfidence,
} from "./confidence";
import { estimateTokens, stripPage } from "./strip";
import { bookingQuizSignal } from "./signals";
import { extractPageVenue } from "./identity";
import { writeSnapshot } from "./snapshot";
import { fetchPage } from "./fetch";

export { closeBrowser } from "./fetch";

// Models are pinned here (docs §4/§5). Classify is cheap; extract is Sonnet-tier.
export const CLASSIFY_MODEL = "claude-haiku-4-5";
export const EXTRACT_MODEL = "claude-sonnet-4-6";

const CLASSIFY_MAX_TOKENS = 1024;
const EXTRACT_MAX_TOKENS = 4096;
const PAGE_TOKEN_CAP = 15_000;

// List pricing per 1M tokens (USD). Cached reads bill at ~0.1x input, writes ~1.25x.
const PRICING: Record<string, { in: number; out: number }> = {
  "claude-haiku-4-5": { in: 1.0, out: 5.0 },
  "claude-sonnet-4-6": { in: 3.0, out: 15.0 },
};

type Cost = ExtractResult["cost"];
type InternalOpts = ExtractOptions & {
  followedLink?: boolean;
  followedLinkNoMention?: boolean;
  redirectedAway?: boolean;
};

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic();
  return client;
}

function emptyCost(): Cost {
  return {
    classifyTokens: 0,
    extractTokens: 0,
    cachedInputTokens: 0,
    estimatedUsd: 0,
  };
}

function accrue(
  cost: Cost,
  stage: "classify" | "extract",
  model: string,
  usage: Anthropic.Usage,
): void {
  const p = PRICING[model] ?? { in: 0, out: 0 };
  const inTok = usage.input_tokens ?? 0;
  const outTok = usage.output_tokens ?? 0;
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const usd =
    (inTok * p.in +
      cacheRead * p.in * 0.1 +
      cacheWrite * p.in * 1.25 +
      outTok * p.out) /
    1e6;
  const total = inTok + outTok + cacheRead + cacheWrite;
  if (stage === "classify") cost.classifyTokens += total;
  else cost.extractTokens += total;
  cost.cachedInputTokens += cacheRead;
  cost.estimatedUsd += usd;
}

/** A 429 or auth error stops the whole batch - it doesn't retry forever (§8a). */
function rethrowIfFatal(e: unknown): void {
  if (
    e instanceof Anthropic.RateLimitError ||
    e instanceof Anthropic.AuthenticationError
  ) {
    throw e;
  }
}

function parseJsonLoose(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  const slice = start !== -1 && end !== -1 ? body.slice(start, end + 1) : body;
  return JSON.parse(slice);
}

async function callClaude(
  model: string,
  system: string,
  user: string,
  maxTokens: number,
  opts: InternalOpts,
): Promise<{ data: unknown; usage: Anthropic.Usage }> {
  const msg = await getClient().messages.create({
    model,
    max_tokens: maxTokens,
    // The system prompt is identical on every call - mark it as a cache
    // breakpoint so the repeated portion bills at the cached input rate (§8a).
    system: [
      { type: "text", text: system, cache_control: { type: "ephemeral" } },
    ],
    messages: [{ role: "user", content: user }],
  });
  const text = msg.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("\n");
  if (opts.verbose) {
    console.error(
      `\n[${model}] system(${system.length} chars) user(${user.length} chars)\n[${model}] raw:\n${text}\n`,
    );
  }
  return { data: parseJsonLoose(text), usage: msg.usage };
}

/** Keep confidence only for non-null fields; drop stray/ null-field keys. */
function cleanFieldConfidence(
  extracted: ExtractedFields,
  raw: Record<string, number>,
): FieldConfidence {
  const out: FieldConfidence = {};
  for (const key of Object.keys(extracted) as (keyof ExtractedFields)[]) {
    const v = extracted[key];
    const nonNull = Array.isArray(v) ? v.length > 0 : v !== null;
    const c = raw[key];
    if (nonNull && typeof c === "number") out[key] = c;
  }
  return out;
}

interface AssembleInput {
  url: string;
  classify: ClassifyResult | null;
  extracted: ExtractedFields | null;
  fieldConfidence: FieldConfidence;
  evidence: EvidenceQuote[];
  errors: string[];
  extractorFlagged: boolean;
  zodParseFailed: boolean;
  followedLinkNoMention: boolean;
  needsHumanExtra?: boolean;
  cost: Cost;
  pageVenue?: string | null;
  redirectedAway?: boolean;
  additionalQuizzes?: ExtractedFields[];
}

function assemble(a: AssembleInput): ExtractResult {
  const overallConfidence = computeOverallConfidence(
    a.extracted,
    a.fieldConfidence,
  );
  const redirectedAway = a.redirectedAway ?? false;
  const needsHuman =
    (a.needsHumanExtra ?? false) ||
    computeNeedsHuman({
      classify: a.classify,
      extractorFlagged: a.extractorFlagged,
      zodParseFailed: a.zodParseFailed,
      followedLinkNoMention: a.followedLinkNoMention,
      redirectedAway,
      overallConfidence,
    });
  return {
    url: a.url,
    fetchedAt: new Date().toISOString(),
    classify: a.classify,
    pageVenue: a.pageVenue ?? null,
    redirectedAway,
    extracted: a.extracted,
    additionalQuizzes: a.additionalQuizzes ?? [],
    fieldConfidence: a.fieldConfidence,
    evidence: a.evidence,
    overallConfidence,
    needsHuman,
    errors: a.errors,
    cost: a.cost,
  };
}

async function persist(
  url: string,
  html: string,
  result: ExtractResult,
  opts: InternalOpts,
): Promise<ExtractResult> {
  try {
    await writeSnapshot({ url, html, result, dir: opts.snapshotDir });
  } catch (e) {
    result.errors.push(`snapshot_failed: ${(e as Error).message}`);
  }
  return result;
}

/**
 * Run the classify + extract pipeline against already-fetched HTML. This is the
 * seam the calibration harness reuses for `--replay` (saved HTML, no Playwright).
 * The token cap (page_too_large) is enforced here so it applies to both live and
 * replay runs.
 */
export async function extractFromHtml(
  url: string,
  html: string,
  opts: InternalOpts = {},
): Promise<ExtractResult> {
  const followedLinkNoMention = opts.followedLinkNoMention ?? false;
  const { text } = stripPage(html);
  const cost = emptyCost();

  // A page that strips to nothing (JS-only render, blocked, or a redirect stub)
  // has no content to classify - sending an empty user message is a 400. Stop
  // here and flag it rather than calling Claude.
  if (text.trim().length === 0) {
    return persist(
      url,
      html,
      assemble({
        url,
        classify: null,
        extracted: null,
        fieldConfidence: {},
        evidence: [],
        errors: ["empty_page"],
        extractorFlagged: true,
        zodParseFailed: false,
        followedLinkNoMention,
        cost,
      }),
      opts,
    );
  }

  if (estimateTokens(text) > PAGE_TOKEN_CAP) {
    return persist(
      url,
      html,
      assemble({
        url,
        classify: null,
        extracted: null,
        fieldConfidence: {},
        evidence: [],
        errors: ["page_too_large"],
        extractorFlagged: true,
        zodParseFailed: false,
        followedLinkNoMention,
        cost,
      }),
      opts,
    );
  }

  // The venue this page represents - scopes both stages to THIS venue's own quiz
  // on multi-venue/group sites (see identity.ts). A cross-domain redirect is
  // carried from fetch and flags the run for human review.
  const pageVenue = extractPageVenue(html);
  const redirectedAway = opts.redirectedAway ?? false;
  const venueLine = pageVenue ? `PAGE VENUE: ${pageVenue}\n\n` : "";

  // A booking-widget quiz signal (DesignMyNight et al.) hints the classifier -
  // these quizzes are exposed only as a bookable option, invisible to a plain
  // text read (see signals.ts). Feeds both stages and a needsHuman safety net.
  const bookingSignal = bookingQuizSignal(html, text);
  const classifyUser =
    venueLine +
    (bookingSignal
      ? `${text}\n\n[BOOKING SIGNAL] This page embeds an online booking system offering a dedicated "Quiz"/"Pub Quiz" booking option - strong evidence of a recurring quiz even if no schedule is written above.`
      : text);

  // --- Stage 1: classify -------------------------------------------------
  let classify: ClassifyResult;
  try {
    const { data, usage } = await callClaude(
      CLASSIFY_MODEL,
      CLASSIFY_SYSTEM_PROMPT,
      classifyUser,
      CLASSIFY_MAX_TOKENS,
      opts,
    );
    accrue(cost, "classify", CLASSIFY_MODEL, usage);
    const parsed = classifyResultSchema.safeParse(data);
    if (!parsed.success) {
      return persist(
        url,
        html,
        assemble({
          url,
          classify: null,
          extracted: null,
          fieldConfidence: {},
          evidence: [],
          errors: ["classify_parse_failed"],
          extractorFlagged: false,
          zodParseFailed: false,
          followedLinkNoMention,
          needsHumanExtra: true,
          pageVenue,
          redirectedAway,
          cost,
        }),
        opts,
      );
    }
    classify = parsed.data;
  } catch (e) {
    rethrowIfFatal(e);
    return persist(
      url,
      html,
      assemble({
        url,
        classify: null,
        extracted: null,
        fieldConfidence: {},
        evidence: [],
        errors: [`classify_failed: ${(e as Error).message}`],
        extractorFlagged: false,
        zodParseFailed: false,
        followedLinkNoMention,
        needsHumanExtra: true,
        pageVenue,
        redirectedAway,
        cost,
      }),
      opts,
    );
  }

  // Gate: stop unless hasQuiz && confidence >= 0.7 (docs §4).
  if (!classify.hasQuiz || classify.confidence < 0.7) {
    // Safety net: if the classifier still said no but a booking widget offers a
    // quiz, don't silently drop it - route to a human.
    const flaggedBySignal = bookingSignal && !classify.hasQuiz;
    return persist(
      url,
      html,
      assemble({
        url,
        classify,
        extracted: null,
        fieldConfidence: {},
        evidence: [],
        errors: flaggedBySignal ? ["booking_widget_quiz_signal"] : [],
        extractorFlagged: false,
        zodParseFailed: false,
        followedLinkNoMention,
        needsHumanExtra: flaggedBySignal,
        pageVenue,
        redirectedAway,
        cost,
      }),
      opts,
    );
  }

  // --- Stage 2: extract (one retry on a malformed response) --------------
  // The extraction JSON occasionally fails validation on an otherwise-good page
  // (LLM non-determinism - the same input usually parses on the next call).
  // Retry once before giving up, and surface the exact Zod issue so a
  // persistent failure names the offending field instead of a bare code.
  const hint = classify.quizMentions.join("; ") || "(none)";
  const bookingNote = bookingSignal
    ? " | NOTE: the page embeds a booking widget with a Quiz option; the day/time may not be in the text - return null for anything you cannot ground in a quote."
    : "";
  const userExtract = `${venueLine}Classifier quiz mentions: ${hint}${bookingNote}\n\n--- PAGE TEXT ---\n${text}`;
  let extractErrors: string[] = ["extract_failed: no response"];
  let zodFailed = false;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { data, usage } = await callClaude(
        EXTRACT_MODEL,
        EXTRACT_SYSTEM_PROMPT,
        userExtract,
        EXTRACT_MAX_TOKENS,
        opts,
      );
      accrue(cost, "extract", EXTRACT_MODEL, usage);
      const parsed = extractionResponseSchema.safeParse(data);
      if (parsed.success) {
        const extracted = parsed.data.fields;
        const fieldConfidence = cleanFieldConfidence(
          extracted,
          parsed.data.fieldConfidence,
        );
        return persist(
          url,
          html,
          assemble({
            url,
            classify,
            extracted,
            fieldConfidence,
            evidence: parsed.data.evidence,
            errors: [],
            extractorFlagged: parsed.data.needsHuman,
            zodParseFailed: false,
            followedLinkNoMention,
            pageVenue,
            redirectedAway,
            additionalQuizzes: parsed.data.additionalQuizzes,
            cost,
          }),
          opts,
        );
      }
      const badTag = parsed.error.issues.some((i) =>
        i.path.includes("formatTags"),
      );
      const detail = parsed.error.issues
        .slice(0, 4)
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("; ");
      extractErrors = [
        badTag ? `bad_format_tag: ${detail}` : `extract_parse_failed: ${detail}`,
      ];
      zodFailed = true;
    } catch (e) {
      rethrowIfFatal(e);
      extractErrors = [`extract_failed: ${(e as Error).message}`];
      zodFailed = false;
    }
    if (opts.verbose && attempt === 1) {
      console.error(`[extract] attempt 1 failed (${extractErrors[0]}); retrying`);
    }
  }

  // Both attempts failed.
  return persist(
    url,
    html,
    assemble({
      url,
      classify,
      extracted: null,
      fieldConfidence: {},
      evidence: [],
      errors: extractErrors,
      extractorFlagged: false,
      zodParseFailed: zodFailed,
      followedLinkNoMention,
      // The JSON-throw path isn't covered by zodParseFailed, so flag it here.
      needsHumanExtra: !zodFailed,
      pageVenue,
      redirectedAway,
      cost,
    }),
    opts,
  );
}

/**
 * The contract with the rest of the system: given a pub URL, decide whether the
 * page describes a recurring quiz and, if so, extract listing fields with
 * confidence and evidence. Writes a snapshot for every run - including
 * rejections - and returns a Zod-validated ExtractResult.
 */
export async function extract(
  url: string,
  opts: ExtractOptions = {},
): Promise<ExtractResult> {
  const fp = await fetchPage(url, opts);

  if (fp.robotsDisallowed) {
    return persist(
      url,
      "",
      assemble({
        url,
        classify: null,
        extracted: null,
        fieldConfidence: {},
        evidence: [],
        errors: ["robots_disallowed"],
        extractorFlagged: false,
        zodParseFailed: false,
        followedLinkNoMention: false,
        cost: emptyCost(),
      }),
      opts,
    );
  }

  if (fp.error) {
    return persist(
      url,
      fp.html,
      assemble({
        url,
        classify: null,
        extracted: null,
        fieldConfidence: {},
        evidence: [],
        errors: [fp.error],
        extractorFlagged: false,
        zodParseFailed: false,
        followedLinkNoMention: false,
        cost: emptyCost(),
      }),
      opts,
    );
  }

  return extractFromHtml(fp.finalUrl, fp.html, {
    ...opts,
    followedLink: fp.followedLink,
    followedLinkNoMention: fp.followedLinkNoMention,
    redirectedAway: fp.redirectedAway,
  });
}
