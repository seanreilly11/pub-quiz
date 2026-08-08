import "dotenv/config";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Anthropic from "@anthropic-ai/sdk";
import type { ExtractResult, ExtractedFields } from "@shared/extractor";
import { extract, extractFromHtml, closeBrowser } from "../src/extractor";
import { DEFAULT_SNAPSHOT_DIR } from "../src/snapshot";
import { compactTimestamp } from "../src/slug";

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_PATH = path.resolve(here, "../fixtures/london-40.json");
const REPORTS_DIR = path.resolve(here, "../reports");

type ScoredField =
  | "day"
  | "startTime"
  | "frequencyKey"
  | "entryFeeAmount"
  | "bookingRequired";
const SCORED_FIELDS: ScoredField[] = [
  "day",
  "startTime",
  "frequencyKey",
  "entryFeeAmount",
  "bookingRequired",
];
// The §9 bar forbids ANY wrong value above 0.85 confidence on these three.
const STRICT_FIELDS: ScoredField[] = ["day", "startTime", "entryFeeAmount"];

interface Fixture {
  id: number;
  url: string;
  note?: string;
  gold: { hasQuiz: boolean } & Partial<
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
  L.push(`- Fixtures scored: ${rows.length}`);
  L.push("");

  // --- hasQuiz confusion matrix ---
  let tp = 0,
    fp = 0,
    fn = 0,
    tn = 0,
    gated = 0;
  for (const { fixture, result } of rows) {
    const pred = result.classify ? result.classify.hasQuiz : false;
    const gold = fixture.gold.hasQuiz;
    if (gold && pred) tp++;
    else if (!gold && pred) fp++;
    else if (gold && !pred) fn++;
    else tn++;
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

  // --- Field accuracy on the confirmed-quiz subset ---
  const confirmed = rows.filter(
    (r) => r.fixture.gold.hasQuiz && r.result.extracted !== null,
  );
  L.push(`## Field accuracy (confirmed-quiz subset: ${confirmed.length})`);
  L.push("");
  L.push(`| field | correct | null | wrong |`);
  L.push(`| --- | --- | --- | --- |`);
  for (const field of SCORED_FIELDS) {
    let correct = 0,
      nulls = 0,
      wrong = 0;
    for (const { fixture, result } of confirmed) {
      if (fixture.gold[field] === undefined) continue;
      const gold = fixture.gold[field] ?? null;
      const pred = (result.extracted as ExtractedFields)[field];
      if (pred === gold) correct++;
      else if (pred === null) nulls++;
      else wrong++;
    }
    L.push(`| ${field} | ${correct} | ${nulls} | ${wrong} |`);
  }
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
  const needsHumanCount = rows.filter((r) => r.result.needsHuman).length;
  L.push(`## §9 bar`);
  L.push("");
  L.push(`- Precision ≥95%: ${precision >= 0.95 ? "PASS" : "FAIL"} (${pct(tp, tp + fp)})`);
  L.push(`- Recall ≥85%: ${recall >= 0.85 ? "PASS" : "FAIL"} (${pct(tp, tp + fn)})`);
  L.push(
    `- Zero wrong day/startTime/entryFeeAmount above 0.85 conf: ${strictHighConfWrong === 0 ? "PASS" : `FAIL (${strictHighConfWrong})`}`,
  );
  L.push(`- needsHuman rate: ${pct(needsHumanCount, rows.length)} (${needsHumanCount}/${rows.length})`);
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
