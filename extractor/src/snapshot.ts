import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { ExtractResult } from "@shared/extractor";
import { slugifyPath, compactTimestamp } from "./slug";

// fileURLToPath (not new URL().pathname) - the latter yields '/C:/...' on
// Windows, which path.resolve turns into a bogus 'C:\C:\...'.
export const DEFAULT_SNAPSHOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "snapshots",
);

function domainOf(url: string): string {
  try {
    return new URL(url).hostname || "unknown-domain";
  } catch {
    return "unknown-domain";
  }
}

function pathnameOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
}

/**
 * Persist a snapshot for every run - including rejections (robots-disallowed,
 * page_too_large, fetch errors). Writes two sibling files:
 *   snapshots/{domain}/{iso-timestamp}--{url-slug}.html   (raw HTML)
 *   snapshots/{domain}/{iso-timestamp}--{url-slug}.json   (the ExtractResult)
 *
 * The timestamp keeps a homepage fetch and a followed events-page fetch on the
 * same domain the same day from overwriting each other. Returns the base path
 * (without extension) written.
 */
export async function writeSnapshot(opts: {
  url: string;
  html: string;
  result: ExtractResult;
  dir?: string;
  now?: Date;
}): Promise<string> {
  const dir = opts.dir ?? DEFAULT_SNAPSHOT_DIR;
  const domain = domainOf(opts.url);
  const stamp = compactTimestamp(opts.now ?? new Date());
  const slug = slugifyPath(pathnameOf(opts.url));
  const domainDir = path.join(dir, domain);
  await fs.mkdir(domainDir, { recursive: true });

  const base = path.join(domainDir, `${stamp}--${slug}`);
  await fs.writeFile(`${base}.html`, opts.html, "utf8");
  await fs.writeFile(
    `${base}.json`,
    JSON.stringify(opts.result, null, 2),
    "utf8",
  );
  return base;
}
