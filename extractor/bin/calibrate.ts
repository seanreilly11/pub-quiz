import "dotenv/config";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Anthropic from "@anthropic-ai/sdk";
import type {
  ExtractResult,
  ExtractedFields,
  RejectionReason,
} from "@shared/extractor";
import { REJECTION_REASONS, isOutreachLead } from "@shared/extractor";
import { extract, extractFromHtml, closeBrowser } from "../src/extractor";
import { DEFAULT_SNAPSHOT_DIR } from "../src/snapshot";
import { compactTimestamp } from "../src/slug";
import {
  SCORED_FIELDS,
  STRICT_FIELDS,
  TRAP_NAMES,
  HIGH_CONFIDENCE,
  accumulate,
  classifyFieldOutcome,
  emptyTotals,
  type ScoredField,
  type TrapName,
  type WeightedTotals,
} from "../src/scoring";

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_PATH = path.resolve(here, "../fixtures/london-40.json");
const REPORTS_DIR = path.resolve(here, "../reports");

interface Fixture {
  id: number;
  url: string;
  note?: string;
  traps?: TrapName[];
  /** "excluded": still run and still reported, but kept out of the precision /
   *  recall denominator because the row tests a layer the extractor doesn't own
   *  (see excludeReason). Never silent - the report lists every exclusion. */
  scoring?: "excluded";
  excludeReason?: string;
  gold: { hasQuiz: boolean; rejectionReason?: RejectionReason[] } & Partial<
    Pick<ExtractedFields, ScoredField>
  >;
}

interface Row {
  fixture: Fixture;
  result: ExtractResult;
}

function parseArgs() {
  const args = process.argv.slice(2);
  const replay = args.includes("--replay");
  const onlyArg = args.find((a) => a.startsWith("--only="));
  const only = onlyArg
    ? new Set(
        onlyArg
          .slice("--only=".length)
          .split(",")
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n)),
      )
    : null;
  return { replay, only };
}

/** Newest saved snapshot HTML for a URL's domain (timestamps sort lexically). */
async function latestSnapshotHtml(url: string): Promise<string | null> {
  let domain: string;
  try {
    domain = new URL(url).hostname;
  } catch {
    return null;
  }
  const dir = path.join(DEFAULT_SNAPSHOT_DIR, domain);
  let names: string[];
  try {
    names = (await fs.readdir(dir)).filter((n) => n.endsWith(".html")).sort();
  } catch {
    return null;
  }
  const last = names.at(-1);
  if (!last) return null;
  return fs.readFile(path.join(dir, last), "utf8");
}

function pct(n: number, d: number): string {
  return d === 0 ? "n/a" : `${((100 * n) / d).toFixed(1)}%`;
}

function fieldConfidenceOf(result: ExtractResult, field: string): number | undefined {
  return (result.fieldConfidence as Record<string, number | undefined>)[field];
}

function fmtReasons(r: readonly RejectionReason[] | null | undefined): string {
  if (r === null) return "_(yes)_";
  if (r === undefined || r.length === 0) return "—";
  return r.join(" + ");
}

function evidenceFor(result: ExtractResult, field: string): string {
  const q = result.evidence.find((e) => e.field === field);
  return q ? q.quote : "(no quote)";
}

function buildReport(rows: Row[], mode: string): string {
  const L: string[] = [];
  L.push(`# Calibration report`);
  L.push("");
  L.push(`- Generated: ${new Date().toISOString()}`);
  L.push(`- Mode: ${mode}`);
  const excluded = rows.filter((r) => r.fixture.scoring === "excluded");
  const scored = rows.filter((r) => r.fixture.scoring !== "excluded");
  L.push(`- Fixtures run: ${rows.length}`);
  L.push(`- Fixtures scored: ${scored.length}`);
  L.push("");

  if (excluded.length) {
    L.push(`## Excluded from scoring`);
    L.push("");
    L.push(
      `These rows ran but are held out of the precision/recall denominator. Listed in full so the headline numbers can never be quietly flattered.`,
    );
    L.push("");
    for (const { fixture, result } of excluded) {
      L.push(
        `- **#${fixture.id}** ${fixture.url} — pred \`hasQuiz=${result.classify?.hasQuiz ?? "n/a"}\`, gold \`${fixture.gold.hasQuiz}\`, needsHuman \`${result.needsHuman}\`. ${fixture.excludeReason ?? "(no reason given)"}`,
      );
    }
    L.push("");
  }

  // --- hasQuiz confusion matrix ---
  let tp = 0,
    fp = 0,
    fn = 0,
    tn = 0,
    gated = 0;
  const misclassified: Row[] = [];
  for (const row of scored) {
    const { fixture, result } = row;
    const pred = result.classify ? result.classify.hasQuiz : false;
    const gold = fixture.gold.hasQuiz;
    if (gold && pred) tp++;
    else if (!gold && pred) fp++;
    else if (gold && !pred) fn++;
    else tn++;
    if (pred !== gold) misclassified.push(row);
    if (result.classify?.hasQuiz && result.classify.confidence < 0.7) gated++;
  }
  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);

  L.push(`## hasQuiz`);
  L.push("");
  L.push(`| | pred yes | pred no |`);
  L.push(`| --- | --- | --- |`);
  L.push(`| **gold yes** | ${tp} (TP) | ${fn} (FN) |`);
  L.push(`| **gold no** | ${fp} (FP) | ${tn} (TN) |`);
  L.push("");
  L.push(`- Precision (pre-gate): **${pct(tp, tp + fp)}** (bar: ≥95%)`);
  L.push(`- Recall (pre-gate): **${pct(tp, tp + fn)}** (bar: ≥85%)`);
  L.push(
    `- Gated subset (caught but confidence < 0.7 → needsHuman, not extracted): **${gated}**`,
  );
  L.push("");

  // --- The rows the bar actually turns on (§9b: iterate on real failures) ---
  L.push(`### Misclassified rows`);
  L.push("");
  if (misclassified.length === 0) {
    L.push("_None._");
  } else {
    L.push(
      `| | # | url | conf | needsHuman | gold reason | pred reason | classifier reasoning |`,
    );
    L.push(`| --- | --- | --- | --- | --- | --- | --- | --- |`);
    for (const { fixture, result } of misclassified) {
      const kind = fixture.gold.hasQuiz ? "**FN**" : "**FP**";
      const conf = result.classify ? result.classify.confidence : "n/a";
      const why = (result.classify?.reasoning ?? "(no classify result)")
        .replace(/\|/g, "\\|")
        .replace(/\s+/g, " ");
      L.push(
        `| ${kind} | ${fixture.id} | ${fixture.url} | ${conf} | ${result.needsHuman} | ${fmtReasons(fixture.gold.rejectionReason)} | ${fmtReasons(result.classify?.rejectionReason)} | ${why} |`,
      );
    }
    L.push("");
    L.push(
      `Re-run just these: \`npm run calibrate -- --replay --only=${misclassified.map((r) => r.fixture.id).join(",")}\``,
    );
  }
  L.push("");

  // --- Field accuracy on the confirmed-quiz subset ---
  const confirmed = scored.filter(
    (r) => r.fixture.gold.hasQuiz && r.result.extracted !== null,
  );
  L.push(`## Field accuracy (confirmed-quiz subset: ${confirmed.length})`);
  L.push("");
  L.push(`| field | correct | null | wrong | wrong @>0.85 | weighted | of max |`);
  L.push(`| --- | --- | --- | --- | --- | --- | --- |`);
  const overall = emptyTotals();
  for (const field of SCORED_FIELDS) {
    const t = emptyTotals();
    for (const { fixture, result } of confirmed) {
      if (fixture.gold[field] === undefined) continue;
      const gold = fixture.gold[field] ?? null;
      const pred = (result.extracted as ExtractedFields)[field];
      const conf = fieldConfidenceOf(result, field);
      const outcome = classifyFieldOutcome(gold, pred);
      accumulate(t, outcome, conf);
      accumulate(overall, outcome, conf);
    }
    L.push(
      `| ${field} | ${t.correct} | ${t.nulls} | ${t.wrong} | ${t.wrongHighConfidence} | ${t.score} | ${t.max} |`,
    );
  }
  L.push(
    `| **total** | ${overall.correct} | ${overall.nulls} | ${overall.wrong} | ${overall.wrongHighConfidence} | **${overall.score}** | ${overall.max} |`,
  );
  L.push("");
  L.push(
    `Weighted score (§9b): correct \`+1\`, null \`0\`, wrong \`-2\`, wrong above ${HIGH_CONFIDENCE} confidence \`-4\`. ` +
      `A null routes to the email loop; a confident wrong value publishes a lie. **Optimise the weighted line, not the correct column.**`,
  );
  L.push("");

  // --- Confidence calibration ---
  L.push(`## Confidence calibration (overallConfidence vs correctness)`);
  L.push("");
  L.push(`| bucket | n | all-fields-correct | rate |`);
  L.push(`| --- | --- | --- | --- |`);
  const buckets = new Map<string, { n: number; ok: number }>();
  for (const { fixture, result } of confirmed) {
    if (result.overallConfidence === null) continue;
    const b = (Math.floor(result.overallConfidence * 10) / 10).toFixed(1);
    let allOk = true;
    for (const field of SCORED_FIELDS) {
      if (fixture.gold[field] === undefined) continue;
      const gold = fixture.gold[field] ?? null;
      if ((result.extracted as ExtractedFields)[field] !== gold) allOk = false;
    }
    const cur = buckets.get(b) ?? { n: 0, ok: 0 };
    cur.n++;
    if (allOk) cur.ok++;
    buckets.set(b, cur);
  }
  for (const b of [...buckets.keys()].sort()) {
    const { n, ok } = buckets.get(b)!;
    L.push(`| ${b} | ${n} | ${ok} | ${pct(ok, n)} |`);
  }
  L.push("");

  // --- Disagreements (the working document) ---
  L.push(`## Disagreements (extractor vs gold, with cited evidence)`);
  L.push("");
  const disagreements: string[] = [];
  let strictHighConfWrong = 0;
  for (const { fixture, result } of confirmed) {
    for (const field of SCORED_FIELDS) {
      if (fixture.gold[field] === undefined) continue;
      const gold = fixture.gold[field] ?? null;
      const pred = (result.extracted as ExtractedFields)[field];
      if (pred !== null && pred !== gold) {
        const conf = fieldConfidenceOf(result, field);
        disagreements.push(
          `- #${fixture.id} \`${field}\`: gold=${JSON.stringify(gold)} pred=${JSON.stringify(pred)} (conf ${conf ?? "n/a"}) — “${evidenceFor(result, field)}”`,
        );
        if (
          STRICT_FIELDS.includes(field) &&
          typeof conf === "number" &&
          conf > 0.85
        ) {
          strictHighConfWrong++;
        }
      }
    }
  }
  L.push(disagreements.length ? disagreements.join("\n") : "_None._");
  L.push("");

  // --- Why the classifier said no ------------------------------------------
  // Precision/recall only score the boolean. This scores the REASON, which is
  // what decides whether a rejected pub is worth an outreach email.
  const trueNegatives = scored.filter(
    (r) => !r.fixture.gold.hasQuiz && r.result.classify?.hasQuiz === false,
  );
  L.push(`## Rejection reasons (on correctly-rejected rows)`);
  L.push("");
  if (trueNegatives.length === 0) {
    L.push("_No correctly-rejected rows in this run._");
  } else {
    L.push(`| gold reason | rows | exact match | predicted instead |`);
    L.push(`| --- | --- | --- | --- |`);
    const byGold = new Map<string, { n: number; ok: number; other: string[] }>();
    for (const { fixture, result } of trueNegatives) {
      const gold = [...(fixture.gold.rejectionReason ?? [])].sort();
      const pred = [...(result.classify?.rejectionReason ?? [])].sort();
      const key = gold.join(" + ") || "—";
      const cur = byGold.get(key) ?? { n: 0, ok: 0, other: [] };
      cur.n++;
      if (key === (pred.join(" + ") || "—")) cur.ok++;
      else cur.other.push(`#${fixture.id} → ${fmtReasons(pred)}`);
      byGold.set(key, cur);
    }
    for (const key of [...byGold.keys()].sort()) {
      const { n, ok, other } = byGold.get(key)!;
      L.push(`| ${key} | ${n} | ${ok} | ${other.join("; ") || "—"} |`);
    }
    L.push("");

    // The operational payoff: everything except no-signal is a warm lead.
    const leads = trueNegatives.filter((r) =>
      isOutreachLead(r.result.classify?.rejectionReason ?? []),
    );
    L.push(
      `**Outreach leads: ${leads.length}/${trueNegatives.length} rejected rows.** These pubs plausibly have a quiz night we could not confirm - the Week-3 email loop asks them directly, using the phrase already captured in \`quizMentions\`. Rows rejected as \`no-signal\` or \`machine\` are dead ends and should not be emailed (a fruit machine says nothing about a quiz night).`,
    );
    if (leads.length) {
      L.push("");
      for (const { fixture, result } of leads) {
        const q = result.classify?.quizMentions[0] ?? "(no phrase captured)";
        L.push(
          `- **#${fixture.id}** ${fixture.url} — ${fmtReasons(result.classify?.rejectionReason)} — “${q.replace(/\s+/g, " ").slice(0, 120)}”`,
        );
      }
    }
    L.push("");
    const unused = REJECTION_REASONS.filter(
      (r) =>
        !trueNegatives.some((t) =>
          (t.result.classify?.rejectionReason ?? []).includes(r),
        ),
    );
    if (unused.length) {
      L.push(`_Reasons never used in this run: ${unused.join(", ")}._`);
    }
  }
  L.push("");

  // --- Trap coverage (§9b: the adversarial rows are the point of the set) ---
  L.push(`## Trap coverage`);
  L.push("");
  L.push(`| trap | rows | hasQuiz right | weighted fields |`);
  L.push(`| --- | --- | --- | --- |`);
  for (const trap of TRAP_NAMES) {
    const tagged = scored.filter((r) => (r.fixture.traps ?? []).includes(trap));
    if (tagged.length === 0) {
      L.push(`| ${trap} | **0 — NOT COVERED** | n/a | n/a |`);
      continue;
    }
    const right = tagged.filter(
      (r) =>
        (r.result.classify ? r.result.classify.hasQuiz : false) ===
        r.fixture.gold.hasQuiz,
    ).length;
    const t = emptyTotals();
    for (const { fixture, result } of tagged) {
      if (!result.extracted) continue;
      for (const field of SCORED_FIELDS) {
        if (fixture.gold[field] === undefined) continue;
        const gold = fixture.gold[field] ?? null;
        const pred = result.extracted[field];
        accumulate(
          t,
          classifyFieldOutcome(gold, pred),
          fieldConfidenceOf(result, field),
        );
      }
    }
    L.push(
      `| ${trap} | ${tagged.length} | ${right}/${tagged.length} | ${t.max ? `${t.score}/${t.max}` : "n/a"} |`,
    );
  }
  L.push("");

  // --- Cost ---
  const cost = rows.reduce(
    (acc, r) => {
      acc.classifyTokens += r.result.cost.classifyTokens;
      acc.extractTokens += r.result.cost.extractTokens;
      acc.cachedInputTokens += r.result.cost.cachedInputTokens;
      acc.estimatedUsd += r.result.cost.estimatedUsd;
      return acc;
    },
    { classifyTokens: 0, extractTokens: 0, cachedInputTokens: 0, estimatedUsd: 0 },
  );
  const confirmedListings = rows.filter((r) => r.result.extracted !== null).length;
  L.push(`## Cost`);
  L.push("");
  L.push(`- Classify tokens: ${cost.classifyTokens}`);
  L.push(`- Extract tokens: ${cost.extractTokens}`);
  L.push(`- Cached input tokens: ${cost.cachedInputTokens}`);
  L.push(`- Estimated cost: $${cost.estimatedUsd.toFixed(4)}`);
  L.push(
    `- Cost per confirmed listing: ${confirmedListings ? "$" + (cost.estimatedUsd / confirmedListings).toFixed(4) : "n/a"}`,
  );
  L.push("");

  // --- §9 bar ---
  const needsHumanCount = scored.filter((r) => r.result.needsHuman).length;
  L.push(`## §9 bar`);
  L.push("");
  L.push(`- Precision ≥95%: ${precision >= 0.95 ? "PASS" : "FAIL"} (${pct(tp, tp + fp)})`);
  L.push(`- Recall ≥85%: ${recall >= 0.85 ? "PASS" : "FAIL"} (${pct(tp, tp + fn)})`);
  L.push(
    `- Zero wrong day/startTime/entryFeeAmount above 0.85 conf: ${strictHighConfWrong === 0 ? "PASS" : `FAIL (${strictHighConfWrong})`}`,
  );
  L.push(`- needsHuman rate: ${pct(needsHumanCount, scored.length)} (${needsHumanCount}/${scored.length})`);
  L.push(
    `- Weighted field score (§9b): ${overall.score}/${overall.max} (${pct(Math.max(0, overall.score), overall.max)})`,
  );
  L.push("");

  return L.join("\n");
}

async function main() {
  const { replay, only } = parseArgs();
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(
      "ANTHROPIC_API_KEY is not set. Copy extractor/.env.example to extractor/.env and fill it in.",
    );
    process.exit(2);
  }

  let fixtures: Fixture[];
  try {
    fixtures = JSON.parse(await fs.readFile(FIXTURES_PATH, "utf8"));
  } catch (e) {
    console.error(`could not read fixtures: ${(e as Error).message}`);
    process.exit(1);
    return;
  }
  const selected = only ? fixtures.filter((f) => only.has(f.id)) : fixtures;

  const rows: Row[] = [];
  for (const fixture of selected) {
    try {
      let result: ExtractResult;
      if (replay) {
        const html = await latestSnapshotHtml(fixture.url);
        if (html === null) {
          console.error(`#${fixture.id} ${fixture.url}: no saved snapshot — skipping (run a live pass first)`);
          continue;
        }
        result = await extractFromHtml(fixture.url, html);
      } else {
        result = await extract(fixture.url);
      }
      rows.push({ fixture, result });
      console.error(
        `#${fixture.id} ${fixture.url}: hasQuiz=${result.classify?.hasQuiz ?? "n/a"} needsHuman=${result.needsHuman}`,
      );
    } catch (e) {
      // A rate-limit / auth error stops the whole batch (§8a: fail closed).
      if (
        e instanceof Anthropic.RateLimitError ||
        e instanceof Anthropic.AuthenticationError
      ) {
        console.error(`\nfatal (${(e as Error).message}) — stopping batch.`);
        await closeBrowser();
        process.exit(1);
      }
      console.error(`#${fixture.id} ${fixture.url}: failed — ${(e as Error).message}`);
    }
  }

  const mode = replay ? "replay (saved HTML)" : "live";
  const report = buildReport(rows, mode);
  await fs.mkdir(REPORTS_DIR, { recursive: true });
  const out = path.join(REPORTS_DIR, `${compactTimestamp(new Date())}.md`);
  await fs.writeFile(out, report, "utf8");
  console.error(`\nreport written: ${out}`);
}

main()
  .catch((err) => {
    console.error(`\nunrecoverable error: ${(err as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => closeBrowser());
