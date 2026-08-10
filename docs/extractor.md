# Round Two — Extractor Spec

_Week 1 of the bot build · v1.1 · 7 August 2026 · hand-off brief for Claude Code_

> **Scope.** The bot's first component: given a pub URL, decide whether the page describes a recurring quiz, and if so extract the listing fields as structured data with confidence and evidence. Standalone, headless, uses no database — writes JSON to disk. Weeks 2–4 will wire this into Supabase, the outreach loop, and the scheduler.
>
> **Billing.** This runs on the **Anthropic API** (`ANTHROPIC_API_KEY`, billed per token at console.anthropic.com) — not a Claude.ai subscription, which cannot authorise an automated pipeline. Costs are small (§8a) and the two-stage design keeps them that way. Set a spend limit in the console before first run.

---

## 1. What we're building

A two-stage pipeline, per URL:

```
url ──► [Playwright fetch] ──► html ──► [Claude classify] ──► has quiz? ──no──► reject, log
                                                          │
                                                          yes
                                                          ▼
                                             [Claude extract] ──► JSON candidate + proof
```

**Two calls, not one**, because most pages don't have a quiz — classifying cheap keeps extraction focused on the pages worth spending tokens on, and lets us tune the two independently. The classifier will run against thousands of pub sites; the extractor against hundreds.

The core function is one callable exported from `extractor/src/extractor.ts`:

```ts
export async function extract(
  url: string,
  opts?: ExtractOptions,
): Promise<ExtractResult>;
```

That's the whole contract with the rest of the system. Everything below is how that one function behaves.

---

## 2. Repo layout

The Next.js 16 app owns the repo root — routes at `app/`, `package.json` at the top, Vercel deploying from the root. We do NOT convert this to a workspace with the web app under `apps/web/`; that's a real refactor with Vercel config implications, and it's not necessary. The extractor lives in a **sibling directory** at the repo root instead, with its own `package.json`, isolated from the web app.

```
your-repo/
├── app/                        (Next.js 16 App Router routes — existing)
├── lib/                        (existing web app code)
├── public/
├── package.json                (web app; Vercel deploys from here)
├── tsconfig.json               (web app)
├── shared/                     ← NEW: cross-boundary types
│   ├── types.ts                re-exports from lib/types.ts (web-app-facing types)
│   └── extractor.ts            extractor-only types + FORMAT_TAGS constant
└── extractor/                  ← NEW: this project
    ├── package.json            its own deps — Playwright lives here, not root
    ├── tsconfig.json           extends nothing from web; standalone
    ├── .env                    gitignored
    ├── .env.example
    ├── src/
    │   ├── extractor.ts        the exported function
    │   ├── fetch.ts            Playwright wrapper
    │   ├── prompts/
    │   │   ├── classify.ts     system prompt for stage 1
    │   │   └── extract.ts      system prompt for stage 2
    │   ├── schema.ts           Zod schemas mirroring ../shared/types.ts
    │   └── snapshot.ts         writes to snapshots/
    ├── bin/
    │   ├── extract.ts          CLI wrapper: `npm run extract <url>`
    │   └── calibrate.ts        batch harness
    ├── fixtures/               the 40-pub calibration set (URLs + gold data)
    ├── snapshots/              gitignored; raw HTML + JSON per run
    └── reports/                gitignored; calibration outputs
```

**Sharing types — re-export, do not move.** The web app's existing `lib/types.ts` stays where it is; ~45 files already import from it and moving it is churn without value. Instead, `shared/types.ts` **re-exports** from `lib/types.ts`:

```ts
// shared/types.ts
export type {
  DayKey,
  VerificationSource,
  TriviaVenue /* etc */,
} from "../lib/types";
```

Extractor-only types (`ClassifyResult`, `ExtractedFields`, `EvidenceQuote`, `FormatTag`, `FORMAT_TAGS`) live in `shared/extractor.ts` — the web app doesn't need them, but they sit alongside so the mental model is "everything shared or cross-boundary is under `shared/`". Both apps import via a `@shared/*` `tsconfig` path alias. If workspaces are added later, `shared/` promotes cleanly to `packages/shared/`.

**Playwright, Zod, `@anthropic-ai/sdk` and any bot-only dependency stays in `extractor/package.json`.** Never install them at the repo root — Playwright's browser binaries are ~300MB and must not touch the Vercel deploy, which reads only the root `package.json`.

**Vercel behaviour.** By default Vercel installs from and builds the repo root, ignoring subdirectories. The `extractor/` folder is invisible to the deploy. **Add `extractor/` to `.vercelignore`** as a belt-and-braces guard so its files never enter build context if the CLI ever changes behaviour. `snapshots/` and `reports/` go in `.gitignore` and `.vercelignore`.

**Environment.** `extractor/.env` for `ANTHROPIC_API_KEY` and later Postmark. The web app's root `.env` stays as-is with `NEXT_PUBLIC_MAPBOX_TOKEN`. Never a shared root `.env` — a client-side leak of the Anthropic key is a bad Sunday.

**Commands.** Run the extractor from its own directory (`cd extractor && npm run extract ...`) or wire top-level scripts in the root `package.json` that `cd extractor` first — either works, but keep the extractor's own `package.json` as the source of truth for its scripts.

---

## 3. Types

**`ExtractedFields` is a _candidate_, not a `TriviaVenue`.** They intentionally differ. A candidate is what the extractor can honestly know from a page; a `TriviaVenue` is what a human curator produces from that candidate plus the fields no scrape can reliably give us. Conflating the two would push false confidence into downstream code.

**Fields the extractor produces vs the venue type:**

| Aspect         | Extractor (`ExtractedFields`)                                                 | Venue (`TriviaVenue`, `lib/types.ts`)                                                                      |
| -------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Frequency      | `frequencyKey` enum, includes `irregular` \| `other`                          | `frequencyKey: FrequencyKey` (weekly / fortnightly / monthly only) + `frequency` display string            |
| Cycle anchor   | Not produced                                                                  | `anchorDate` (required — set by a human at approval; the occurrence engine needs it for fortnightly phase) |
| Monthly detail | Free-text `frequencyDetail` ("first Tuesday of the month")                    | `weekOfMonth: number` (set by human at approval)                                                           |
| Fee            | Both `entryFeeRaw` (string) and structured `entryFeeAmount` / `entryFeeBasis` | Currently `entryFeeRaw` only; structured fields land when the schema catches up                            |
| Host           | `host` + `hostCompany`                                                        | `host` only                                                                                                |
| Format         | `formatTags: FormatTag[]` (see §7)                                            | Not yet on the venue type; surfaced from `tags` in the schema                                              |

Types live in `shared/extractor.ts`:

```ts
import type { DayKey } from "./types"; // re-exported from lib/types.ts
// FORMAT_TAGS and FormatTag are defined below (see §7) — do not import them.

// Named CandidateFrequencyKey, NOT FrequencyKey, so it can never collide with
// lib/types.ts's FrequencyKey (weekly | fortnightly | monthly). Same name +
// different members in two importable modules is exactly the conflation §3 warns
// against — the candidate enum carries two members the venue enum must not.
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
  formatTags: FormatTag[]; // controlled vocabulary; see §7
}

export interface ExtractResult {
  url: string;
  fetchedAt: string; // ISO timestamp
  classify: ClassifyResult | null; // null on the no-Claude paths: robots
  // disallowed, page_too_large, or a fetch/timeout error (see §6). A snapshot
  // still persists; the reason is in `errors`.
  pageVenue: string | null; // venue this page represents (og:title/JSON-LD/title);
  // scopes extraction to THIS venue's quiz on group/multi-venue sites (§5)
  redirectedAway: boolean; // page redirected to a different domain -> identity
  // suspect (e.g. a pub URL that redirects to a sibling's site); forces needsHuman
  extracted: ExtractedFields | null; // primary quiz; null when classify null or no
  additionalQuizzes: ExtractedFields[]; // other recurring quizzes at THIS venue -
  // a pub can run more than one (Wed + Fri); a human splits them into listings
  fieldConfidence: Partial<Record<keyof ExtractedFields, number>>; // primary quiz; ONLY non-null fields; see §8
  evidence: EvidenceQuote[]; // one quote per non-null primary field, except headlineNote (§5)
  overallConfidence: number | null; // null iff extracted is null; primary quiz; see §8
  needsHuman: boolean;
  errors: string[];
  cost: {
    classifyTokens: number;
    extractTokens: number;
    cachedInputTokens: number;
    estimatedUsd: number;
  };
}

export interface ExtractOptions {
  verbose?: boolean; // dump prompts and raw responses to stderr
  skipRobots?: boolean; // CLI-only; NEVER true in the calibration harness
  snapshotDir?: string; // override default snapshots/
}
```

**The Week-2 admin approval step becomes real work, not a rubber stamp.** For each candidate, the reviewer:

1. Confirms `frequencyKey` (or resolves `irregular`/`other`)
2. **Sets `anchorDate`** — "which recent Tuesday was the last quiz on?"
3. If `frequencyKey = 'monthly'` and `frequencyDetail` mentions an ordinal, sets `weekOfMonth`
4. Approves or edits the extracted fields

An extraction cannot become a listing without this step. Flag in the review UI when a field's evidence quote is thin.

Nulls carry meaning — see §5 for the prompt rule and §8 for how they interact with confidence.

---

## 4. Stage 1: classification

Called on every fetched page. Model pinned as `CLASSIFY_MODEL` in `src/extractor.ts` — starts on Haiku, escalates only if calibration demands. Short prompt, structured output. Do **not** attempt to extract fields at this stage.

**System prompt (essentials — write in full in `prompts/classify.ts`):**

> You are checking whether a pub's web page describes a **recurring quiz night**. Recurring means it runs on a regular schedule — weekly, fortnightly, monthly. One-off quiz events, quiz machines, "test your knowledge" games, or a mention that the pub _used to_ run one do NOT count. A former quiz that has ended is NOT a current quiz.
>
> Return JSON matching the ClassifyResult schema:
>
> - `hasQuiz`: boolean
> - `confidence`: 0–1 (your confidence in the yes/no answer)
> - `reasoning`: one sentence
> - `quizMentions`: exact phrases that led you to say yes, or that you rejected as not-a-quiz. Empty array if truly nothing.
>
> **Bias toward "no" when unsure.** A false positive here wastes an extraction call and a listing slot; a false negative can be caught by re-checks later.

**Input:** cleaned page text (see §6 for what "cleaned" means). If the classifier says no, we stop.

**Threshold:** proceed to extraction only when `hasQuiz=true` and `confidence >= 0.7`. Below that, mark `needsHuman = true` and stop — worth an eyeball but not an extraction call.

---

## 5. Stage 2: extraction

Called only when stage 1 passed. Model pinned as `EXTRACT_MODEL` alongside `CLASSIFY_MODEL` in `src/extractor.ts` — starts on Sonnet. Same page text plus the classifier's `quizMentions` as a hint.

**System prompt (essentials — write in full in `prompts/extract.ts`):**

> You are extracting structured details about a recurring pub quiz from a page. Return JSON matching the ExtractedFields schema, and for **every non-null field, provide an evidence quote** — the exact phrase in the page that supports that value, **drawn from this quiz's own listing** (not a neighbouring event: a gig or roast on the same page is not the quiz). If you cannot find a phrase, the value must be null. The quote supports the value; it need not equal it — `"every Thursday from 8pm"` supports `day: "thu"` and `startTime: "20:00"`.
>
> **Scope to THIS venue.** You are told the `PAGE VENUE`. Group/chain sites and shared events feeds list sibling branches' events; extract only a quiz held at THIS venue. If an event is explicitly at a **different named branch** (page is "Craft Beer Co Covent Garden", quiz is "at The Clement Attlee"), ignore it. _(A group-root URL whose branches all carry the group name — "Mother Kelly's Tottenham" — is still ambiguous and lands on `needsHuman`; the real fix is discovery-side, not extraction.)_
>
> **A venue can run more than one quiz.** Put the main one in `extracted`; return any others (Wed + Fri) in `additionalQuizzes`. Two distinct quizzes is not a contradiction — return both, don't force one.
>
> **`headlineNote` is the one exception.** It is your own one-line synthesis, not a phrase lifted from the page, so it carries no evidence quote — but it must still be grounded in facts the page states. Every other non-null field needs a quote.
>
> **Null means unknown, not absent.** A missing entry fee is `null`, not `0` and not `"free"`. `"Free entry"` is only correct when the page explicitly says so. This distinction is the whole point of the product; getting it wrong is worse than returning null.
>
> **Times are 24-hour ISO.** `"20:00"`, not `"8pm"` or `"8:00 PM"`.
>
> **Frequency `frequencyDetail`** captures anything the enum can't: "first Tuesday of the month", "alternate Wednesdays", etc.
>
> **`headlineNote`** is up to 60 characters — one line, the single most useful thing a stranger should know. Examples: "Booking essential on Fridays", "Arrive by 7:45 — fills fast", "£100 rollover jackpot". Not a slogan, not marketing copy.
>
> **`formatTags`** is a list from the controlled vocabulary: `music`, `picture`, `sport`, `film`, `general`, `themed`, `smartphone-app`, `bingo`. Only include tags the page directly supports.
>
> For each field, also return a **confidence 0–1**: how sure you are of that specific value. Time and day should be high-confidence when the page states them plainly; a fee inferred from a photo caption is low.
>
> **Flag `needsHuman = true`** if the page mentions two quizzes and you had to guess which is "the" quiz, or if you had to reconcile contradictory statements.

Extraction output is a single JSON object. **Zod-parse it** in `extractor.ts` before returning — malformed responses go to the errors array and the run is marked `needsHuman`.

---

## 6. Fetching pages

Playwright, headless Chromium, sensible defaults. What matters:

- **Respect `robots.txt`.** Fetch it first, cache per-domain for the session. Disallowed → record and return without calling Claude.
- **Descriptive User-Agent** including a contact URL: `Round Two Bot/0.1 (+https://roundtwo.example/bot)`.
- **One request per domain every 3s** minimum. Pubs are on cheap shared hosting.
- **Wait for network idle**, but with a 20s cap — some pub sites hang.
- **Follow up to one "quiz" or "events" link** from the homepage if the homepage doesn't mention a quiz. Log the follow.
- **Strip before sending to Claude**: scripts, styles, nav, footer, cookie banners. Send the visible text + main content HTML.
- **Do not chunk in Week 1.** If a cleaned page exceeds ~15k tokens after strip, mark `needsHuman = true` with `errors: ['page_too_large']` and stop — no classify, no extract call, snapshot still persists. Real pub sites don't hit this; the ones that do are Wetherspoons-scale chain pages that need bespoke handling anyway. Chunking becomes a decision only if the calibration report shows it costing meaningful recall.
- **Every fetch persists a snapshot** to `snapshots/{domain}/{iso-timestamp}--{url-slug}.{html,json}` — never `{iso-date}` alone, since a homepage fetch plus a followed events-page fetch happen the same day on the same domain and would overwrite. `iso-timestamp` is compact and sortable (`20260807T142153Z`); `url-slug` is the pathname slugified. This is what `scrape_snapshots` will import from later.

---

## 7. Format tags — controlled vocabulary

Defined **once, in `shared/extractor.ts`**, as a `const` array and a derived union type — so Zod can enforce the vocabulary and "never invent tags" isn't a promise, it's a parser error:

```ts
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
```

Zod schema: `z.array(z.enum(FORMAT_TAGS))`. A model response containing anything else fails parse, `errors: ['bad_format_tag']`, `needsHuman = true`. Empty list is legal — better than a wrong tag. New tags are a schema conversation, not a runtime decision.

---

## 8. Confidence and `needsHuman`

Two knobs. Get them right and everything downstream simplifies.

**Per-field confidence** is what Claude returns for each _non-null_ value. Nulls have **no confidence entry** — absent from the record, not `0`. A page that never mentions the entry fee gets `entryFeeAmount: null` and no `fieldConfidence.entryFeeAmount` key. The reason this matters: a fake `0` would flag almost every extraction as low-confidence; a fake `1` would hide real gaps. Absent is honest.

**High-stakes fields:** `day`, `startTime`, `frequencyKey`, `entryFeeAmount`, `bookingRequired`.

**`overallConfidence`** is derived:

```ts
const present = HIGH_STAKES.filter((k) => k in fieldConfidence);
overallConfidence =
  extracted === null
    ? null // classifier said no
    : present.length === 0
      ? 0 // no high-stakes signal at all
      : Math.min(...present.map((k) => fieldConfidence[k]!));
```

`overallConfidence` is `null` when `extracted` is null. `0` when the extractor got no high-stakes signal at all — which forces `needsHuman = true` below.

**`needsHuman = true`** whenever any of these are true:

- Classifier said `hasQuiz = true` with confidence < 0.7 (gated at §4)
- Extractor self-flagged (contradictory info, ambiguous "the" quiz, page too large — see §6)
- Zod parse failed on the response
- The scrape followed a "quiz" link but the target page didn't mention one (mixed signals)
- `overallConfidence === 0` (no high-stakes signal)
- `overallConfidence !== null && overallConfidence < 0.85`

Threshold is provisional. §9 tunes it.

**One consequence worth stating:** the ratio of extractions that hit `needsHuman` in the calibration report is the single most important operational number the Week-1 build produces. It sets the human-review load in steady state.

---

## 8a. Cost and caching

The extractor runs on API pricing. The design already minimises spend; these rules keep it minimal and prevent the one failure mode (a runaway loop) from mattering.

**Where the money goes.** Classification runs on every page (cheap model, ~3,500 pages for a London seed). Extraction runs only on the ~15% that pass the gate (larger model, a few hundred pages). Rough order of magnitude for the initial seed: single-digit dollars to classify everything, low-tens to extract the passers. Ongoing quarterly re-confirmation and reply parsing are a trickle. This is a small one-off, not a recurring drain — but treat it as real money and instrument it.

**Prompt caching (do this).** The classify and extract **system prompts are identical on every call**. Mark them as cache breakpoints (`cache_control: { type: 'ephemeral' }` on the system block) so the repeated portion is billed at the cached input rate after the first call. On a 3,500-page run this is a material saving on the largest, most repetitive part of the input. The per-page HTML is not cacheable (it differs every call) — only the fixed instructions are.

**Snapshot replay in calibration.** Every `npm run calibrate` over 40 fixtures is live API spend. Cache the fetched HTML in `snapshots/` and add a `--replay` flag that reuses saved HTML instead of re-fetching — so iterating on a _prompt_ re-calls Claude but skips Playwright, and iterating on _parsing/scoring logic_ can skip Claude too where the raw model response was saved. Default `calibrate` does a full live run; `--replay` is the fast, cheap inner loop.

**Report the spend.** The calibration report (§9) includes total classify tokens, total extract tokens, cached vs uncached input split, and an estimated cost line. Cost per confirmed listing is a real operating metric — surface it.

**Hard spend cap.** Set a monthly limit in the Anthropic console. A scraper bug that loops is the only way this gets expensive; a cap turns that from an incident into a stopped run. The extractor should also fail closed — an unexpected `429`/quota error stops the batch, it doesn't retry forever.

---

## 9. Calibration harness

The whole point of Week 1 is knowing how good this is before we build anything on it.

**Fixtures.** `fixtures/london-40.json`: 40 URLs plus your hand-verified "gold" answer for each (fields + expected `hasQuiz`). Include a mix: pubs with a quiz clearly stated on the homepage, quiz on a linked events page, no quiz at all, and one or two with something ambiguous (a monthly special, a former quiz, a machine).

**`npm run calibrate`** runs the extractor over the fixtures and writes `reports/{iso-timestamp}.md` with:

- Confusion matrix on `hasQuiz` — precision, recall. **Measured on the raw classifier boolean, pre-gate** — a true quiz the classifier caught at `hasQuiz=true` counts as recalled even if its confidence fell below the 0.7 extraction gate. Report the gated subset (caught but `confidence < 0.7`, so routed to `needsHuman` instead of extraction) as a **separate line**: those are recalled by the classifier but deferred by the pipeline, and the two numbers answer different questions.
- Field-by-field accuracy on the confirmed-quiz subset: correct / null / wrong.
- Overall confidence distribution, cross-tabbed against actual correctness. This is what tells you whether the confidence score is calibrated — a score of 0.9 should mean ~90% right.
- The specific rows where the extractor disagreed with the gold data, with the evidence quote it cited. This is the actual working document.
- Cost summary: classify vs extract tokens, cached vs uncached input split, estimated USD, and **cost per confirmed listing**.

**The bar to clear before Week 2 wires this to Supabase:**

- ≥95% precision on `hasQuiz` (a false positive publishes a wrong listing)
- ≥85% recall on `hasQuiz`, measured pre-gate on the classifier boolean (a false negative just delays a listing)
- Zero wrong values on `day`, `startTime`, `entryFeeAmount` above 0.85 confidence — nulls are fine, wrong values are not
- Confidence roughly calibrated (0.9 buckets are ~90% correct)

Miss it, iterate on prompts and thresholds. Do not proceed to Week 2 to make the numbers up in the outreach loop; the outreach loop can catch stale data, not wrong-out-of-the-gate data.

---

## 9a. Unit tests

Matching the repo's existing `vitest` convention (`vitest.config.ts`, `lib/__tests__/`). Unit tests are pure — they must not call the Anthropic API, and must not hit the network. Live-model behaviour is measured by the calibration harness (§9), which is a separate concern.

Required suites:

- **Zod schemas** — round-trip fixture JSONs; malformed inputs fail parse; `FORMAT_TAGS` union rejects invented tags.
- **`overallConfidence` calculation** across every null combination in `HIGH_STAKES` (extracted-null, no high-stakes signals present, single field present, all fields present at varying values).
- **`needsHuman` triggers** — every rule in §8, in isolation.
- **URL slugifier** used in the snapshot path — reserved characters, empty pathname, very long pathnames, unicode.
- **`robots.txt` parser** on saved fixture files — allow, disallow, wildcard, malformed.
- **Page-strip** on 3–4 saved HTML fixtures (a normal pub site, a JS-heavy site with a rendered fallback, a page containing an events section and a cookie banner) — asserts the stripped output contains the visible text and does not contain nav/footer/script content.
- **Prompt shape** — the exported system prompts are non-empty strings and contain the words the spec pins as essentials (`"recurring"`, `"null means unknown"`, `"evidence quote"`). Guards against silent prompt regressions.

Tests live under `extractor/src/__tests__/` and run with `npm test` inside `extractor/`. CI runs them; the calibration harness is manual (uses live API credits).

---

## 10. CLI usage

```bash
# single URL, prints ExtractResult to stdout, snapshots to disk
npm run extract https://the-foxed-badger.example

# --verbose for the full prompts + raw responses
npm run extract https://... --verbose

# batch calibration
npm run calibrate                       # runs all fixtures
npm run calibrate --only=15,17,22       # rerun specific rows after a prompt tweak
npm run calibrate --replay              # reuse saved HTML/responses — cheap inner loop
```

Both commands exit non-zero on unrecoverable errors; a per-URL failure is logged but doesn't fail the batch.

---

## 11. What this does NOT do (yet)

Deferred to later weeks — do not build. The Week-2 admin approval step (§3) is where several of these land:

- **No database writes.** Snapshots to disk are the interface. `scrape_snapshots` ingest is Week 2.
- **No `anchorDate`, no `weekOfMonth`.** Human-set at approval, per §3.
- **No slug generation, no area assignment, no facts sourcing.** All human-curated at approval; the extractor doesn't touch published-schema concerns. If a landed schema doc contradicts anything in this spec, the landed doc wins for the venue side — the extractor's job is candidate production only.
- **No email, no Postmark, no outreach cycles.** Week 3.
- **No scheduling or cron.** Week 4.
- **No admin UI.** Week 2.
- **No handling of the discovery cascade.** Extractor takes a URL, doesn't find pubs.
- **No re-scrape scheduling.** Week 4.
- **No parsing of reply emails.** Week 3 reuses the extractor's _prompt shape_ but is a separate function.

Keep the extractor pure. Every non-extraction concern that creeps in is a Week 2+ concern in disguise.

---

## 12. Acceptance criteria for Week 1

- [ ] `extractor/` sibling directory added; `shared/types.ts` imported by both the web app and the extractor via a `tsconfig` path alias; Playwright not present at repo root; `extractor/` in `.vercelignore`.
- [ ] `extract(url)` exported from `extractor/src/extractor.ts`, returning a Zod-validated `ExtractResult`.
- [ ] CLI: `npm run extract <url>` produces JSON to stdout and a snapshot to disk.
- [ ] Fixtures file with 40 hand-verified London pubs.
- [ ] `npm run calibrate` produces the report described in §9.
- [ ] Numbers meet the §9 bar, or the report explicitly identifies the gap and the prompt/logic change proposed.
- [ ] `robots.txt` honoured; per-domain rate limit enforced; snapshots persist for every run including rejections.
- [ ] Vitest suites in §9a all pass locally and in CI; no test hits the network or the Anthropic API.
- [ ] System prompts sent with `cache_control` set; the calibration report shows a non-zero cached-input token count on runs after the first.
- [ ] `calibrate --replay` reuses saved HTML without re-fetching; a monthly spend cap is documented in the README setup steps.
- [ ] `ANTHROPIC_API_KEY` lives only in `extractor/.env`; the root `.env` still contains only web-app variables; a fresh clone building the web app on Vercel succeeds without any extractor dependency present.
