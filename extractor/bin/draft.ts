import "dotenv/config";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { ExtractResult, ExtractedFields } from "@shared/extractor";
import { extract, closeBrowser } from "../src/extractor";
import { compactTimestamp } from "../src/slug";

// Batch DRAFTING tool for building calibration fixtures. Runs extract() over a
// list of URLs and emits a fixtures-shaped JSON with the extracted values as
// DRAFT gold - which a human then verifies against the real page and corrects
// before merging into fixtures/london-40.json. The draft is a starting point,
// NOT ground truth: grading the extractor against its own unverified output
// would measure nothing.
//
// Usage:
//   npm run draft -- <url> [<url> ...]
//   npm run draft -- --file=urls.txt        # one URL per line, # comments ok
//   npm run draft -- --start=7 <url> ...     # number draft rows from 7

const here = path.dirname(fileURLToPath(import.meta.url));
const REPORTS_DIR = path.resolve(here, "../reports");

interface Args {
  urls: string[];
  file: string | null;
  start: number;
}

function parseArgs(): Args {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => a.startsWith("--file="));
  const startArg = args.find((a) => a.startsWith("--start="));
  return {
    urls: args.filter((a) => !a.startsWith("--")),
    file: fileArg ? fileArg.slice("--file=".length) : null,
    start: startArg ? Number(startArg.slice("--start=".length)) || 1 : 1,
  };
}

async function gatherUrls(a: Args): Promise<string[]> {
  const fromFile: string[] = [];
  if (a.file) {
    const text = await fs.readFile(a.file, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (t && !t.startsWith("#")) fromFile.push(t);
    }
  }
  return [...a.urls, ...fromFile];
}

function f(v: unknown): string {
  if (v === null || v === undefined) return "—";
  return String(v);
}

/** Pull the fixture-gold subset out of an ExtractResult. */
function draftGold(result: ExtractResult) {
  const e = result.extracted;
  return {
    hasQuiz: result.classify ? result.classify.hasQuiz : false,
    day: e?.day ?? null,
    startTime: e?.startTime ?? null,
    frequencyKey: e?.frequencyKey ?? null,
    entryFeeAmount: e?.entryFeeAmount ?? null,
    bookingRequired: e?.bookingRequired ?? null,
  };
}

function quoteFor(result: ExtractResult, field: string): string {
  return result.evidence.find((q) => q.field === field)?.quote ?? "—";
}

function buildReport(
  rows: { url: string; result: ExtractResult }[],
  start: number,
): string {
  const L: string[] = [];
  L.push(`# Fixture draft`);
  L.push("");
  L.push(`Generated ${new Date().toISOString()} · ${rows.length} URLs.`);
  L.push("");
  L.push(
    `> DRAFT gold from the extractor. **Verify each row against the real page and correct it** before merging into \`fixtures/london-40.json\`. Add deliberate negatives (no-quiz / former quiz / machine) by hand.`,
  );
  L.push("");

  // Scan table.
  L.push(`| # | quiz | conf | day | time | freq | fee | book | ⚑human | url |`);
  L.push(`| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`);
  rows.forEach(({ url, result }, i) => {
    const c = result.classify;
    const e = result.extracted;
    L.push(
      `| ${start + i} | ${c ? (c.hasQuiz ? "yes" : "no") : "—"} | ${c ? c.confidence : "—"} | ${f(e?.day)} | ${f(e?.startTime)} | ${f(e?.frequencyKey)} | ${f(e?.entryFeeAmount)} | ${f(e?.bookingRequired)} | ${result.needsHuman ? "yes" : ""} | ${url} |`,
    );
  });
  L.push("");

  // Per-URL detail for every row (not just successes), so failures and the
  // phrases the model keyed on are both visible when verifying.
  L.push(`## Per-URL detail`);
  L.push("");
  rows.forEach(({ url, result }, i) => {
    L.push(`**#${start + i} ${url}**`);
    if (result.url !== url) L.push(`- fetched: ${result.url}`);
    if (result.classify) {
      L.push(
        `- classify: ${result.classify.hasQuiz ? "yes" : "no"} (${result.classify.confidence}) — ${result.classify.reasoning}`,
      );
    }
    if (result.redirectedAway) L.push(`- ⚠ redirected to another domain — venue identity suspect`);
    if (result.errors.length) L.push(`- errors: ${result.errors.join(", ")}`);
    if (result.extracted) {
      for (const field of [
        "day",
        "startTime",
        "frequencyKey",
        "bookingRequired",
      ]) {
        const q = quoteFor(result, field);
        if (q !== "—") L.push(`- ${field}: “${q}”`);
      }
    }
    if (result.additionalQuizzes.length) {
      const extra = result.additionalQuizzes
        .map((q) => `${q.day ?? "?"} ${q.startTime ?? ""}`.trim())
        .join(", ");
      L.push(`- +${result.additionalQuizzes.length} more quiz at this venue: ${extra}`);
    }
    L.push("");
  });

  // Paste-ready draft fixture rows.
  const fixtureRows = rows.map(({ url, result }, i) => ({
    id: start + i,
    url,
    note: "DRAFT — verify against the page before trusting.",
    gold: draftGold(result),
  }));
  L.push(`## Draft fixture rows (verify, then paste into london-40.json)`);
  L.push("");
  L.push("```json");
  L.push(JSON.stringify(fixtureRows, null, 2));
  L.push("```");
  L.push("");
  return L.join("\n");
}

async function main() {
  const args = parseArgs();
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(
      "ANTHROPIC_API_KEY is not set. Copy extractor/.env.example to extractor/.env and fill it in.",
    );
    process.exit(2);
  }
  const urls = await gatherUrls(args);
  if (urls.length === 0) {
    console.error(
      "usage: npm run draft -- <url> [<url> ...]   |   --file=urls.txt   |   --start=N",
    );
    process.exit(2);
  }

  const rows: { url: string; result: ExtractResult }[] = [];
  for (const url of urls) {
    const result = await extract(url); // sequential: kinder to sites, easy to read
    rows.push({ url, result });
    const c = result.classify;
    console.error(
      `#${args.start + rows.length - 1} ${url} — quiz=${c ? c.hasQuiz : "n/a"} day=${f(result.extracted?.day)} time=${f(result.extracted?.startTime)} ⚑=${result.needsHuman}`,
    );
  }

  const report = buildReport(rows, args.start);
  await fs.mkdir(REPORTS_DIR, { recursive: true });
  const out = path.join(REPORTS_DIR, `draft-${compactTimestamp(new Date())}.md`);
  await fs.writeFile(out, report, "utf8");
  console.error(`\ndraft written: ${out}`);
}

main()
  .catch((err) => {
    console.error(`\nunrecoverable error: ${(err as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => closeBrowser());
