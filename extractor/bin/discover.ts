import { promises as fs } from "fs";

// Discovery helper: pull pub websites from OpenStreetMap via the Overpass API
// (free, no key) into a urls file for the draft -> verify -> calibrate loop.
// This is fixture SOURCING, not the production discovery cascade (§11) - but it
// gives an UNBIASED sample (all pubs, not just quiz ones), which is what the
// precision bar needs.
//
// Usage:
//   npm run discover -- --area="Greenwich"
//   npm run discover -- --bbox=51.51,-0.08,51.55,-0.02      # south,west,north,east
//   npm run discover -- --area="Hackney" --include-bars --limit=80 --out=urls.txt

const OVERPASS = "https://overpass-api.de/api/interpreter";
// NB: Overpass's front-end returns 406 for User-Agents containing "Bot"/the
// "(+http...)" pattern, so this differs from the scraper's UA in fetch.ts. Keep
// it plain (no parens/URL). Output format is driven by the query's [out:json],
// not an Accept header - sending Accept: application/json also 406s.
const UA = "RoundTwo-Discovery/0.1";

interface Args {
  area: string | null;
  bbox: string | null;
  out: string;
  includeBars: boolean;
  limit: number;
}

function parseArgs(): Args {
  const args = process.argv.slice(2);
  const get = (p: string) => {
    const a = args.find((x) => x.startsWith(p));
    return a ? a.slice(p.length) : null;
  };
  const limitRaw = get("--limit=");
  return {
    area: get("--area="),
    bbox: get("--bbox="),
    out: get("--out=") ?? "discovered-urls.txt",
    includeBars: args.includes("--include-bars"),
    limit: limitRaw ? Number(limitRaw) || 60 : 60,
  };
}

function buildQuery(a: Args): string {
  const amenity = a.includeBars
    ? '["amenity"~"^(pub|bar)$"]'
    : '["amenity"="pub"]';
  if (a.bbox) {
    return `[out:json][timeout:60];
(
  node${amenity}(${a.bbox});
  way${amenity}(${a.bbox});
);
out tags center;`;
  }
  // Area by name. Prefer --bbox for precision; named areas can be ambiguous.
  const name = (a.area ?? "").replace(/"/g, '\\"');
  return `[out:json][timeout:60];
area["name"="${name}"]->.a;
(
  node${amenity}(area.a);
  way${amenity}(area.a);
);
out tags center;`;
}

interface OsmElement {
  tags?: Record<string, string>;
}

function websiteOf(tags: Record<string, string>): string | null {
  return tags.website ?? tags["contact:website"] ?? tags.url ?? null;
}

function normalize(raw: string): string | null {
  let u = raw.trim();
  if (!/^https?:\/\//i.test(u)) u = "https://" + u.replace(/^\/+/, "");
  try {
    return new URL(u).href;
  } catch {
    return null;
  }
}

function hostKey(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return url;
  }
}

async function main() {
  const a = parseArgs();
  if (!a.area && !a.bbox) {
    console.error(
      'usage: npm run discover -- --area="Greenwich"   |   --bbox=south,west,north,east   [--include-bars] [--limit=N] [--out=file]',
    );
    process.exit(2);
  }

  const query = buildQuery(a);
  console.error(`Querying Overpass for pubs in ${a.area ?? `bbox ${a.bbox}`}...`);
  const res = await fetch(OVERPASS, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": UA,
    },
    body: "data=" + encodeURIComponent(query),
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    console.error(
      `Overpass error ${res.status}. It may be busy - wait a moment and retry.\n${body}`,
    );
    process.exit(1);
  }

  const data = (await res.json()) as { elements?: OsmElement[] };
  const elements = data.elements ?? [];

  const seen = new Set<string>();
  const rows: { name: string; url: string }[] = [];
  let withoutSite = 0;
  for (const el of elements) {
    const tags = el.tags ?? {};
    const raw = websiteOf(tags);
    if (!raw) {
      withoutSite++;
      continue;
    }
    const url = normalize(raw);
    if (!url) continue;
    const key = hostKey(url);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ name: tags.name ?? "(unnamed pub)", url });
    if (rows.length >= a.limit) break;
  }

  const header = [
    `# Pubs in ${a.area ?? `bbox ${a.bbox}`} from OpenStreetMap (Overpass)`,
    `# ${rows.length} with websites · ${withoutSite} pubs had no website tag · generated ${new Date().toISOString()}`,
    `# Verify each against its page. Add negatives/edge cases by hand. Feed to: npm run draft -- --file=${a.out}`,
    "",
  ];
  const lines = rows.flatMap((r) => [`# ${r.name}`, r.url]);
  await fs.writeFile(a.out, header.concat(lines).join("\n") + "\n", "utf8");

  console.error(
    `\n${rows.length} pub URLs written to ${a.out} (${elements.length} pubs found, ${withoutSite} without a website).`,
  );
  if (rows.length === 0) {
    console.error(
      "No websites found. Try --bbox for a precise area, a larger area, or --include-bars.",
    );
  }
}

main().catch((err) => {
  console.error(`\nunrecoverable error: ${(err as Error).message}`);
  process.exitCode = 1;
});
