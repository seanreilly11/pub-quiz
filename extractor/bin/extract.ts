import "dotenv/config";
import { extract, closeBrowser } from "../src/extractor";

// Usage: npm run extract <url> [--verbose] [--skip-robots]
async function main() {
  const args = process.argv.slice(2);
  const url = args.find((a) => !a.startsWith("--"));
  const verbose = args.includes("--verbose");
  const skipRobots = args.includes("--skip-robots");

  if (!url) {
    console.error("usage: npm run extract <url> [--verbose] [--skip-robots]");
    process.exit(2);
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(
      "ANTHROPIC_API_KEY is not set. Copy extractor/.env.example to extractor/.env and fill it in.",
    );
    process.exit(2);
  }

  const result = await extract(url, { verbose, skipRobots });
  // The ExtractResult goes to stdout; logs (via --verbose) go to stderr, so
  // stdout stays clean JSON for piping.
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}

main()
  .catch((err) => {
    console.error(`\nunrecoverable error: ${(err as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => closeBrowser());
