# Round Two — Extractor

Week-1 bot component. Given a pub URL, decide whether the page describes a
**recurring** quiz night and, if so, extract the listing fields as structured
data with per-field confidence and evidence quotes. Standalone, headless, writes
JSON to disk — no database. Spec: [`../docs/extractor.md`](../docs/extractor.md).

This is a **sibling package** to the web app. It has its own `package.json` and
dependencies (Playwright, the Anthropic SDK, Zod); none of them touch the Vercel
deploy, which builds only the repo root. `extractor/` is in `.vercelignore`.

## Setup

```bash
cd extractor
npm install                     # installs deps (Playwright browser NOT included)
npx playwright install chromium # one-time: the headless browser for live fetches
cp .env.example .env            # then paste your ANTHROPIC_API_KEY into .env
```

### Billing & spend cap (do this before the first live run)

The extractor runs on the **Anthropic API** (`ANTHROPIC_API_KEY`, billed per
token at console.anthropic.com) — not a Claude.ai subscription. Costs are small
(single-digit dollars to classify a London seed, low-tens to extract the
passers), but **set a monthly spend limit in the Anthropic console before the
first run**. A looping scraper bug is the only way this gets expensive; the cap
turns that from an incident into a stopped run. The extractor also fails
closed — a `429`/quota or auth error stops the batch rather than retrying
forever.

Prompt caching is on: the fixed classify/extract system prompts are sent as
cache breakpoints, so the repeated instructions bill at the cached-input rate
after the first call. The calibration report shows the cached-input token split.

## Commands

```bash
# Single URL -> ExtractResult JSON on stdout, snapshot on disk
npm run extract https://the-foxed-badger.example
npm run extract https://... --verbose        # full prompts + raw responses to stderr
npm run extract https://... --skip-robots     # CLI-only; never in calibration

# Batch calibration over fixtures/london-40.json -> reports/{timestamp}.md
npm run calibrate                 # full live run
npm run calibrate --only=1,3,5    # re-run specific fixture ids
npm run calibrate --replay        # reuse saved snapshot HTML (skips Playwright) — cheap inner loop

# Quality gates
npm test        # vitest — pure unit tests (no network, no API)
npm run typecheck
```

`--replay` reuses the most recent saved HTML per domain from `snapshots/`, so
iterating on a **prompt** re-calls Claude but skips the fetch. Run a live pass
first to populate `snapshots/`.

## Layout

```
src/
  extractor.ts   extract() — the exported contract; classify -> gate -> extract
  fetch.ts       Playwright wrapper: robots.txt, per-domain rate limit, link-follow
  robots.ts      robots.txt parser (pure)
  strip.ts       page-strip to visible text + main HTML (pure, cheerio)
  slug.ts        snapshot-filename slug + compact timestamp (pure)
  confidence.ts  overallConfidence + needsHuman (pure)
  schema.ts      Zod schemas — the model's JSON is validated here
  prompts/       classify + extract system prompts
  snapshot.ts    writes snapshots/{domain}/{ts}--{slug}.{html,json}
bin/
  extract.ts     CLI wrapper for one URL
  calibrate.ts   batch harness + report writer
fixtures/        the calibration set (URLs + hand-verified gold)
snapshots/       gitignored — raw HTML + parsed ExtractResult per run
reports/         gitignored — calibration outputs
```

Shared types live one level up in `../shared/` and are imported via the
`@shared/*` alias. `../shared/types.ts` re-exports the web app's `lib/types.ts`;
`../shared/extractor.ts` holds the extractor-only candidate types and
`FORMAT_TAGS`.

## Fixtures — action needed

`fixtures/london-40.json` currently ships a **small labelled SAMPLE set** (the
`.example` URLs won't resolve live) that demonstrates the schema and the harness.
Before the calibration numbers count for anything, replace it with **40 real,
hand-verified London pubs** and their gold answers — a mix of: quiz stated on the
homepage, quiz on a linked events page, no quiz, a former quiz, a monthly
special, a quiz machine. That hand-verification is the human step the whole
Week-1 bar depends on; it can't be auto-generated.
