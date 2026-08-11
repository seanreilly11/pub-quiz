import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { REJECTION_REASONS } from "@shared/extractor";
import { TRAP_NAMES, SCORED_FIELDS, type TrapName } from "../scoring";

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_PATH = path.resolve(here, "../../fixtures/london-40.json");

interface Fixture {
  id: number;
  url: string;
  note?: string;
  traps?: string[];
  scoring?: string;
  excludeReason?: string;
  gold: Record<string, unknown> & { hasQuiz: boolean };
}

const fixtures: Fixture[] = JSON.parse(readFileSync(FIXTURES_PATH, "utf8"));

/**
 * Traps from the section 9b list that no fixture exercises yet. Each needs a
 * REAL, hand-verified London pub URL - inventing one would make the harness
 * lie, which is the exact failure the adversarial set exists to prevent.
 *
 * This list must only ever shrink. The test below pins it, so adding coverage
 * (or losing it) fails until someone updates this constant deliberately.
 */
const UNCOVERED_TRAPS: TrapName[] = [
  "former-quiz", // needs a pub whose page says the quiz has ended
  "fortnightly", // needs a genuinely fortnightly quiz
  "fee-in-image", // needs a fee stated only in a photo caption or alt text
];

describe("fixtures file", () => {
  it("parses to a non-empty array", () => {
    expect(Array.isArray(fixtures)).toBe(true);
    expect(fixtures.length).toBeGreaterThan(0);
  });

  it("has unique ids", () => {
    const ids = fixtures.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every row a parseable url", () => {
    for (const f of fixtures) {
      expect(() => new URL(f.url), `#${f.id} ${f.url}`).not.toThrow();
    }
  });

  it("gives every row an explicit traps array", () => {
    for (const f of fixtures) {
      expect(Array.isArray(f.traps), `#${f.id} has no traps array`).toBe(true);
    }
  });

  it("uses only names from the trap vocabulary", () => {
    const known = new Set<string>(TRAP_NAMES);
    for (const f of fixtures) {
      for (const t of f.traps ?? []) {
        expect(known.has(t), `#${f.id} has unknown trap "${t}"`).toBe(true);
      }
    }
  });

  it("gives every row a boolean hasQuiz gold", () => {
    for (const f of fixtures) {
      expect(typeof f.gold?.hasQuiz, `#${f.id}`).toBe("boolean");
    }
  });

  it("only puts scored field names in gold", () => {
    const allowed = new Set<string>([
      "hasQuiz",
      "rejectionReason",
      ...SCORED_FIELDS,
    ]);
    for (const f of fixtures) {
      for (const k of Object.keys(f.gold)) {
        expect(allowed.has(k), `#${f.id} gold has unscored key "${k}"`).toBe(
          true,
        );
      }
    }
  });

  it("never carries extracted-field gold on a row that is gold-no", () => {
    // A no-quiz row has nothing to extract; a stray day/time there would score
    // against a subset it can never appear in. rejectionReason is the exception:
    // it is precisely what a gold-no row asserts.
    for (const f of fixtures) {
      if (f.gold.hasQuiz) continue;
      expect(Object.keys(f.gold).sort(), `#${f.id}`).toEqual([
        "hasQuiz",
        "rejectionReason",
      ]);
    }
  });

  it("gives every gold-no row at least one valid rejection reason", () => {
    const known = new Set<string>(REJECTION_REASONS);
    for (const f of fixtures) {
      if (f.gold.hasQuiz) continue;
      const reasons = f.gold.rejectionReason as string[] | undefined;
      expect(Array.isArray(reasons), `#${f.id}`).toBe(true);
      expect(reasons!.length, `#${f.id} has an empty rejectionReason`).toBeGreaterThan(0);
      for (const r of reasons!) {
        expect(known.has(r), `#${f.id} has unknown reason "${r}"`).toBe(true);
      }
    }
  });

  it("never carries a rejection reason on a row that is gold-yes", () => {
    for (const f of fixtures) {
      if (!f.gold.hasQuiz) continue;
      expect(f.gold.rejectionReason, `#${f.id}`).toBeUndefined();
    }
  });

  it("keeps no-signal for rows that genuinely have no quiz signal", () => {
    // A trapped row was tagged BECAUSE it mentions a quiz, so "no-signal" there
    // would be a contradiction - and would drop a warm outreach lead.
    for (const f of fixtures) {
      if (f.gold.hasQuiz) continue;
      const reasons = (f.gold.rejectionReason as string[]) ?? [];
      if (!reasons.includes("no-signal")) continue;
      expect((f.traps ?? []).length, `#${f.id} is trapped but gold no-signal`).toBe(0);
    }
  });

  it("explains every row it holds out of scoring", () => {
    for (const f of fixtures) {
      if (f.scoring === undefined) continue;
      expect(f.scoring, `#${f.id}`).toBe("excluded");
      expect(
        (f.excludeReason ?? "").length,
        `#${f.id} is excluded with no reason`,
      ).toBeGreaterThan(20);
    }
  });

  it("covers every trap except the ones explicitly still missing", () => {
    const covered = new Set(fixtures.flatMap((f) => f.traps ?? []));
    const uncovered = TRAP_NAMES.filter((t) => !covered.has(t));
    // Fails both ways on purpose: if you add a fixture for a listed trap, or
    // drop the last fixture covering a trap, this forces the constant updated.
    expect([...uncovered].sort()).toEqual([...UNCOVERED_TRAPS].sort());
  });

  it("keeps the adversarial share high enough to be worth running", () => {
    // Section 9b: roughly a quarter of the set should be deliberately nasty.
    // A set of easy pages scores well and hardens nothing.
    const nasty = fixtures.filter((f) => (f.traps ?? []).length > 0).length;
    expect(nasty / fixtures.length).toBeGreaterThanOrEqual(0.25);
  });
});
