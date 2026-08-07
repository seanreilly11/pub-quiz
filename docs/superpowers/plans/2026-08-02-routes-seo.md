# Routes + SEO Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every quiz its final, canonical, three-segment URL (`/quiz/[city]/[venue]/[event]`), make those pages discoverable and machine-readable (JSON-LD `Event`, sitemap, robots, canonicals, real titles), and stop ended quizzes appearing in `/` results without taking their page away.

**Architecture:** The URL shape is the last data-shape change before the dataset grows to ~50 venues, so it lands first. A row in `RAW_VENUES` is _one quiz_, not one pub - a pub with two quizzes is two rows sharing `slug` and differing in `eventSlug`. That makes `/quiz/[city]/[venue]` a route with two behaviours: 307-redirect when the venue has exactly one quiz, render a chooser when it has more. URL construction is centralised in `lib/urls.ts` so the sitemap, JSON-LD, canonical tags and internal links cannot drift apart.

**Tech Stack:** Next.js 16 App Router (`app/sitemap.ts` / `app/robots.ts` file conventions, `redirect()` = 307, `permanentRedirect()` = 308, `metadataBase` + `alternates.canonical`), React 19, TypeScript, Vitest + React Testing Library.

**Verified against the installed docs** (`node_modules/next/dist/docs/`), not from memory:

- `app/sitemap.ts` - default export returning `MetadataRoute.Sitemap` (`03-api-reference/03-file-conventions/01-metadata/sitemap.md`)
- `app/robots.ts` - default export returning `MetadataRoute.Robots` (`.../robots.md`)
- `redirect(path, type)` serves **307** outside Server Actions; `permanentRedirect()` serves **308** (`03-api-reference/04-functions/redirect.md`)
- `metadataBase` + `alternates.canonical` (`03-api-reference/04-functions/generate-metadata.md:392,823`)

**Two deviations from the spec, both deliberate - flag them in the PR:**

1. §4 says retired slugs "301". Next's `permanentRedirect()` emits **308**, which is the modern permanent redirect and is treated identically by Google. Getting a literal 301 would mean hard-coding every alias into `next.config.ts` with `statusCode: 301`, which cannot be driven from the dataset. We use 308.
2. `SITE_URL` defaults to `https://roundtwo.london` because no domain has been chosen. It is read from `NEXT_PUBLIC_SITE_URL` so the real domain is a one-line change, but **the placeholder must be replaced before deploy** or every canonical and sitemap URL points at the wrong host.

**Run every test command from PowerShell.** Running vitest through the Bash tool in this repo intermittently fails all files at once with `TypeError: Cannot read properties of undefined (reading 'config')`. That is a shell artefact, not a real failure.

---

### Task 1: Central URL construction

Every canonical tag, sitemap entry, JSON-LD `url`, and internal link needs the same path. Build it once.

**Files:**

- Create: `lib/site.ts`
- Create: `lib/urls.ts`
- Create: `lib/__tests__/urls.test.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/urls.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { SITE_URL } from "../site";
import { eventPath, venuePath, absoluteUrl } from "../urls";

const venue = {
  city: "London",
  slug: "the-foxed-badger-shoreditch",
  eventSlug: "tuesday-quiz",
};

describe("eventPath", () => {
  it("builds the three-segment path with a lowercased city", () => {
    expect(eventPath(venue)).toBe(
      "/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz",
    );
  });
});

describe("venuePath", () => {
  it("builds the two-segment venue-level path", () => {
    expect(venuePath(venue)).toBe("/quiz/london/the-foxed-badger-shoreditch");
  });
});

describe("absoluteUrl", () => {
  it("prefixes a path with the site origin", () => {
    expect(absoluteUrl("/quiz/london/x/y")).toBe(`${SITE_URL}/quiz/london/x/y`);
  });

  it("does not double the slash when the origin already ends in one", () => {
    // SITE_URL is normalised at source, so this pins the normalisation rather
    // than the current literal value.
    expect(absoluteUrl("/")).toBe(`${SITE_URL}/`);
    expect(absoluteUrl("/")).not.toContain("//quiz");
    expect(SITE_URL.endsWith("/")).toBe(false);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

PowerShell:

```
npx vitest run lib/__tests__/urls.test.ts
```

Expected: FAIL - `Failed to resolve import "../site"`.

- [ ] **Step 3: Write `lib/site.ts`**

```ts
/**
 * The public origin, with no trailing slash.
 *
 * PLACEHOLDER DOMAIN - no domain has been registered yet. Set
 * NEXT_PUBLIC_SITE_URL before deploying, or every canonical tag and sitemap
 * entry will name a host we do not own.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://roundtwo.london"
).replace(/\/+$/, "");
```

- [ ] **Step 4: Write `lib/urls.ts`**

```ts
import type { TriviaVenue } from "./types";
import { SITE_URL } from "./site";

/** The fields a URL is built from - narrower than TriviaVenue so the sitemap,
 *  JSON-LD and tests can all call these without constructing a whole venue. */
type Addressable = Pick<TriviaVenue, "city" | "slug" | "eventSlug">;

/**
 * The canonical path for one quiz.
 *
 * Centralised because the canonical tag, the sitemap, the JSON-LD `url` and
 * every internal link must agree exactly - a mismatch between any two of them
 * is an SEO bug that renders as nothing visible.
 */
export function eventPath(v: Addressable): string {
  return `/quiz/${v.city.toLowerCase()}/${v.slug}/${v.eventSlug}`;
}

/** The venue-level path - redirects to the single quiz, or lists them. */
export function venuePath(v: Pick<TriviaVenue, "city" | "slug">): string {
  return `/quiz/${v.city.toLowerCase()}/${v.slug}`;
}

/** A path promoted to a fully-qualified URL, for sitemaps and JSON-LD. */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}
```

Note `Addressable` references `eventSlug`, which Task 2 adds to `TriviaVenue`. Until then `lib/urls.ts` will not type-check. That is expected and is fixed in Task 2 - the test above passes regardless because Vitest transpiles without type-checking. Do **not** run `npx tsc --noEmit` until Task 2 is committed.

- [ ] **Step 5: Run the test and watch it pass**

PowerShell:

```
npx vitest run lib/__tests__/urls.test.ts
```

Expected: PASS, 4 tests.

- [ ] **Step 6: Commit**

```bash
git add lib/site.ts lib/urls.ts lib/__tests__/urls.test.ts
git commit -m "feat: centralise listing URL construction"
```

---

### Task 2: `eventSlug` on the type and on every mock row

**Files:**

- Modify: `lib/types.ts` (the `TriviaVenue` interface)
- Modify: `lib/data.ts` (all 15 rows in `RAW_VENUES`)
- Modify: `lib/__tests__/data.test.ts` (add a new `describe` block at the end)

- [ ] **Step 1: Write the failing test**

Append to `lib/__tests__/data.test.ts`:

```ts
describe("event slugs", () => {
  const all = () => getVenues({ within: 100 });

  it("gives every row an event slug", () => {
    for (const v of all()) {
      expect(v.eventSlug, `${v.slug} eventSlug`).toBeTruthy();
    }
  });

  it("uses only lowercase, digits and hyphens", () => {
    for (const v of all()) {
      expect(v.eventSlug, `${v.slug}/${v.eventSlug}`).toMatch(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
      );
    }
  });

  it("keeps venue slug + event slug unique across the dataset", () => {
    // The venue slug alone is no longer unique - a pub with two quizzes is two
    // rows sharing it. The pair is what a URL resolves on, so the pair is what
    // must be unique.
    const keys = all().map((v) => `${v.slug}/${v.eventSlug}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
```

Also **replace** the existing `it('keeps every slug unique across the dataset', ...)` (around `lib/__tests__/data.test.ts:220`) with:

```ts
it("keeps one venue slug pinned to one pub", () => {
  // Two rows may share a venue slug (a pub with two quizzes), but only if
  // they are genuinely the same pub - otherwise the venue-level route would
  // list quizzes from two different places.
  const byVenueSlug = new Map<string, Set<string>>();
  for (const v of getVenues({ within: 100 })) {
    if (!byVenueSlug.has(v.slug)) byVenueSlug.set(v.slug, new Set());
    byVenueSlug.get(v.slug)!.add(`${v.name}|${v.postcode}`);
  }
  for (const [slug, identities] of byVenueSlug) {
    expect(identities.size, `${slug} maps to more than one pub`).toBe(1);
  }
});
```

- [ ] **Step 2: Run it and watch it fail**

PowerShell:

```
npx vitest run lib/__tests__/data.test.ts
```

Expected: FAIL - `gives every row an event slug` fails with `expected undefined to be truthy`.

- [ ] **Step 3: Add `eventSlug` to the type**

In `lib/types.ts`, inside `interface TriviaVenue`, immediately after the `slug` field:

```ts
/** Slug for this specific quiz, unique within the venue - e.g.
 *  'thursday-quiz'. Separate from `slug` because one pub can run more than
 *  one quiz; the URL carries both. Generated once and stored, never derived
 *  at read time (§7a). */
eventSlug: string;
```

- [ ] **Step 4: Add `eventSlug` to all 15 rows**

Each row gets an `eventSlug` on the same line as `slug`. Use the quiz's day, since every current venue runs exactly one quiz:

| id  | slug                                | eventSlug        |
| --- | ----------------------------------- | ---------------- |
| 1   | `the-foxed-badger-shoreditch`       | `tuesday-quiz`   |
| 2   | `anchor-compass-london-bridge`      | `wednesday-quiz` |
| 3   | `the-tipsy-vicar-clerkenwell`       | `monday-quiz`    |
| 4   | `brunels-arms-bermondsey`           | `thursday-quiz`  |
| 5   | `the-hopful-islington`              | `sunday-quiz`    |
| 6   | `quill-quaver-city-of-london`       | `wednesday-quiz` |
| 7   | `salty-parrot-southwark`            | `thursday-quiz`  |
| 8   | `wickham-tavern-bethnal-green`      | `tuesday-quiz`   |
| 9   | `bell-whistle-hoxton`               | `friday-quiz`    |
| 10  | `crooked-anchor-whitechapel`        | `saturday-quiz`  |
| 15  | `the-old-forge-peckham`             | `tuesday-quiz`   |
| 11  | `the-red-lion-hoxton`               | `thursday-quiz`  |
| 12  | `the-red-lion-bermondsey`           | `monday-quiz`    |
| 13  | `the-crown-hoxton-pitfield-street`  | `wednesday-quiz` |
| 14  | `the-crown-hoxton-shepherdess-walk` | `friday-quiz`    |

**The eventSlug must match the row's actual `day` field.** Read each row's `day` before writing its `eventSlug` and use the table only to confirm - if a row's `day` disagrees with the table, the row wins and the table is stale.

Example of the edit for row 1:

```ts
    id: '1', slug: 'the-foxed-badger-shoreditch', eventSlug: 'tuesday-quiz', name: 'The Foxed Badger',
```

- [ ] **Step 5: Run the tests and type-check**

PowerShell:

```
npx vitest run
npx tsc --noEmit
```

Expected: all tests PASS; `tsc` clean (this is where `lib/urls.ts` from Task 1 starts type-checking).

- [ ] **Step 6: Commit**

```bash
git add lib/types.ts lib/data.ts lib/__tests__/data.test.ts
git commit -m "feat: add eventSlug to every listing"
```

---

### Task 3: A venue that runs two quizzes

Without this, the chooser branch of the venue-level route is unreachable and therefore untested.

**Files:**

- Modify: `lib/data.ts` (two new rows in `RAW_VENUES`)
- Modify: `lib/__tests__/data.test.ts` (add an assertion to the `event slugs` block)

- [ ] **Step 1: Write the failing test**

Add to the `describe('event slugs', ...)` block created in Task 2:

```ts
it("includes one pub running two quizzes", () => {
  const rows = all().filter((v) => v.slug === "the-brass-monkey-deptford");
  expect(rows).toHaveLength(2);
  expect(new Set(rows.map((v) => v.eventSlug)).size).toBe(2);
  // Same pub, so the address and coordinates must be identical - the
  // chooser page reads them from whichever row it happens to pick first.
  expect(new Set(rows.map((v) => `${v.lat},${v.lng},${v.postcode}`)).size).toBe(
    1,
  );
});
```

- [ ] **Step 2: Run it and watch it fail**

PowerShell:

```
npx vitest run lib/__tests__/data.test.ts -t "two quizzes"
```

Expected: FAIL - `expected [] to have a length of 2 but got 0`.

- [ ] **Step 3: Add both rows**

Insert into `RAW_VENUES` in `lib/data.ts`, after the row with `id: '10'`:

```ts
  {
    id: '16', slug: 'the-brass-monkey-deptford', eventSlug: 'monday-music-quiz', name: 'The Brass Monkey',
    area: 'Deptford', street: 'Deptford High St', houseNumber: '91', postcode: 'SE8 4NS', city: 'London', lat: 51.4785, lng: -0.0265,
    day: 'mon', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    generalNotes: 'Music-only quiz - intros, lyrics, one-hit wonders. Teams of up to 5.',
    foodDrinkDeals: '£4 pints during the quiz',
    websiteUrl: 'https://brassmonkeydeptford.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-10', emailDate: '2026-04-12', confirmedDate: '2026-06-20' },
    status: 'live',
  },
  {
    id: '17', slug: 'the-brass-monkey-deptford', eventSlug: 'thursday-quiz', name: 'The Brass Monkey',
    area: 'Deptford', street: 'Deptford High St', houseNumber: '91', postcode: 'SE8 4NS', city: 'London', lat: 51.4785, lng: -0.0265,
    day: 'thu', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-02',
    entryFeeRaw: '£2 per person', bookingRequired: true, host: 'Quizmaster Dev',
    generalNotes: 'General knowledge, 6 rounds. Book a table - it fills up.',
    websiteUrl: 'https://brassmonkeydeptford.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-10', emailDate: '2026-04-12', confirmedDate: '2026-06-20' },
    status: 'live',
  },
```

- [ ] **Step 4: Fix the hard-coded count**

`lib/__tests__/data.test.ts:13-15` currently reads:

```ts
it("returns all 15 venues when no filters", () => {
  expect(getVenues()).toHaveLength(15);
});
```

Adding two rows breaks it. It cannot be rewritten against `allVenues` yet - that arrives in Task 4 - so for now assert the property the test was really protecting, that the default view is a radius filter and nothing else:

```ts
it("returns every venue inside the default radius and no others", () => {
  // Not a hand-maintained number: the figure moves whenever the dataset does.
  // What matters is that the only thing dropped is distance.
  const all = getVenues({ within: 100 });
  const expected = all.filter((v) => v._distanceMiles <= 5).length;
  expect(getVenues()).toHaveLength(expected);
  expect(expected).toBeGreaterThan(0);
});
```

Task 4 tightens this to `allVenues()` once ended quizzes start being filtered out.

- [ ] **Step 5: Run the whole data suite and watch it pass**

PowerShell:

```
npx vitest run lib/__tests__/data.test.ts
```

Expected: PASS, including `includes one pub running two quizzes`.

- [ ] **Step 6: Commit**

```bash
git add lib/data.ts lib/__tests__/data.test.ts
git commit -m "feat: add a pub running two quizzes"
```

---

### Task 4: Live-only results, and lookups keyed on both slugs

`getVenues` powers `/` - ended quizzes must not appear there. Everything that needs the whole dataset (the sitemap, the listing page, the §7a data-shape assertions) uses a new `allVenues`.

**Files:**

- Modify: `lib/data.ts`
- Modify: `lib/__tests__/data.test.ts` (imports + the `all` helpers)
- Modify: `lib/__tests__/address.test.ts:42` (`getVenues` → `allVenues`)
- Modify: `lib/nearby.ts:15` (`getVenues` → `allVenues`)

- [ ] **Step 1: Write the failing test**

Add to `lib/__tests__/data.test.ts`, as a new top-level `describe`:

```ts
describe("ended quizzes", () => {
  it("are hidden from results", () => {
    // §7a: an ended quiz keeps its page but must not be offered as somewhere
    // to go tonight.
    expect(getVenues({ within: 100 }).some((v) => v.status === "ended")).toBe(
      false,
    );
  });

  it("are still in the full dataset", () => {
    expect(allVenues().some((v) => v.status === "ended")).toBe(true);
  });

  it("still resolve to a page", () => {
    const v = getEventBySlug("london", "the-old-forge-peckham", "tuesday-quiz");
    expect(v?.status).toBe("ended");
  });
});

describe("getEventBySlug", () => {
  it("finds a quiz by city, venue slug and event slug", () => {
    const v = getEventBySlug(
      "london",
      "the-brass-monkey-deptford",
      "thursday-quiz",
    );
    expect(v?.day).toBe("thu");
  });

  it("is case-insensitive on the city", () => {
    expect(
      getEventBySlug("London", "the-foxed-badger-shoreditch", "tuesday-quiz"),
    ).toBeDefined();
  });

  it("returns undefined when the event slug does not belong to the venue", () => {
    expect(
      getEventBySlug("london", "the-foxed-badger-shoreditch", "friday-quiz"),
    ).toBeUndefined();
  });
});

describe("getVenueQuizzes", () => {
  it("returns both quizzes for a two-quiz pub", () => {
    const quizzes = getVenueQuizzes("london", "the-brass-monkey-deptford");
    expect(quizzes).toHaveLength(2);
  });

  it("returns one quiz for a single-quiz pub", () => {
    expect(
      getVenueQuizzes("london", "the-foxed-badger-shoreditch"),
    ).toHaveLength(1);
  });

  it("returns an ended pub rather than nothing", () => {
    expect(getVenueQuizzes("london", "the-old-forge-peckham")).toHaveLength(1);
  });

  it("returns an empty array for an unknown venue", () => {
    expect(getVenueQuizzes("london", "no-such-pub-nowhere")).toEqual([]);
  });
});
```

Change the import at `lib/__tests__/data.test.ts:2` to:

```ts
import { getVenues, allVenues, getEventBySlug, getVenueQuizzes } from "../data";
```

Tighten the default-radius test rewritten in Task 3 - now that ended quizzes are filtered, the baseline must come from `allVenues`:

```ts
it("returns every live venue inside the default radius and no others", () => {
  const expected = allVenues().filter(
    (v) => v.status === "live" && v._distanceMiles <= 5,
  ).length;
  expect(getVenues()).toHaveLength(expected);
  expect(expected).toBeGreaterThan(0);
});
```

The existing `describe('mock data - §7a required edge cases')` block declares `const all = () => getVenues({ within: 100 });`. **Change it to `const all = () => allVenues();`** - its `includes exactly one ended listing` assertion depends on the ended venue being present.

Do the same for the `const all` in the `event slugs` block from Task 2.

The existing `it('finds a venue by city and slug', ...)` and `it('returns undefined for unknown slug', ...)` around `lib/__tests__/data.test.ts:53-61` call `getVenueBySlug`, which this task removes. Delete both - they are superseded by the `getEventBySlug` block above.

In `lib/__tests__/address.test.ts`, change line 42 from `for (const v of getVenues({ within: 100 })) {` to `for (const v of allVenues()) {` and line 56 from `getVenues({ within: 100 })` to `allVenues()`, updating the import on line 3 to `import { getEventBySlug, allVenues } from '../data';`. Line 49 calls `getVenueBySlug('london', 'the-red-lion-hoxton')` - change to `getEventBySlug('london', 'the-red-lion-hoxton', 'thursday-quiz')`.

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run lib/__tests__/data.test.ts
```

Expected: FAIL - `No "allVenues" export is defined on the "../data" mock` / import error.

- [ ] **Step 3: Rewrite the exports in `lib/data.ts`**

Replace the whole block from `export function getVenues(` to the end of the file with:

```ts
/**
 * Every listing, ended included, sorted by distance.
 *
 * Callers that render *choices* want `getVenues`; callers that render *the
 * record* - the listing page, the sitemap, the dataset assertions - want this.
 */
export function allVenues(): VenueWithDistance[] {
  return withDistance(RAW_VENUES);
}

export function getVenues(
  filters: Partial<FilterState> = {},
  now: Date = new Date(),
): VenueWithDistance[] {
  const { day = "any", within = 5, q = "", tonight = false } = filters;
  const lower = q.toLowerCase();

  return withDistance(
    RAW_VENUES.filter((v) => {
      // An ended quiz keeps its page (§7a) but is never somewhere to go.
      if (v.status !== "live") return false;
      if (tonight && !nextOccurrence(v, now)?.isTonight) return false;
      if (!tonight && day !== "any" && v.day !== day) return false;
      if (
        q &&
        !v.name.toLowerCase().includes(lower) &&
        !v.area.toLowerCase().includes(lower)
      )
        return false;
      return true;
    }),
  ).filter((v) => v._distanceMiles <= within);
}

/** One quiz, resolved from a full three-segment URL. Ended quizzes resolve. */
export function getEventBySlug(
  city: string,
  venueSlug: string,
  eventSlug: string,
): TriviaVenue | undefined {
  return RAW_VENUES.find(
    (v) =>
      v.city.toLowerCase() === city.toLowerCase() &&
      v.slug === venueSlug &&
      v.eventSlug === eventSlug,
  );
}

/** Every quiz at one pub. Empty when the venue slug is unknown. */
export function getVenueQuizzes(
  city: string,
  venueSlug: string,
): TriviaVenue[] {
  return RAW_VENUES.filter(
    (v) => v.city.toLowerCase() === city.toLowerCase() && v.slug === venueSlug,
  );
}
```

- [ ] **Step 4: Point `lib/nearby.ts` at the full dataset**

`nearestLive` currently calls `getVenues({ within: Infinity })`, which now filters ended rows itself - harmless but misleading, since the function's own `.filter(v => v.status === 'live')` is what expresses the intent. Change line 2 to:

```ts
import { allVenues } from "./data";
```

and line 15 to:

```ts
return allVenues();
```

- [ ] **Step 5: Run the full suite**

PowerShell:

```
npx vitest run
npx tsc --noEmit
```

Expected: all PASS. If `components/__tests__/*.test.tsx` fail on a missing `getVenueBySlug`, update those call sites to `getEventBySlug` the same way.

- [ ] **Step 6: Commit**

```bash
git add lib components
git commit -m "feat: hide ended quizzes from results, key lookups on both slugs"
```

---

### Task 5: Move the listing page to three segments

**Files:**

- Delete: `app/quiz/[city]/[slug]/page.tsx`
- Create: `app/quiz/[city]/[venue]/[event]/page.tsx`
- Modify: `components/EndedNotice.tsx:37`
- Modify: `lib/useMounted.ts:12` (the stale path in the comment)
- Create: `app/quiz/[city]/[venue]/[event]/__tests__/page.test.tsx`

Next.js refuses two different param names at the same position (`[slug]` and `[venue]`), so the directory must be **renamed**, not added alongside.

- [ ] **Step 1: Write the failing test**

Create `app/quiz/[city]/[venue]/[event]/__tests__/page.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { generateStaticParams } from "../page";
import { allVenues } from "@/lib/data";

describe("generateStaticParams", () => {
  it("emits one entry per listing, ended included", () => {
    const params = generateStaticParams();
    expect(params).toHaveLength(allVenues().length);
  });

  it("emits all three segments", () => {
    const params = generateStaticParams();
    expect(params).toContainEqual({
      city: "london",
      venue: "the-brass-monkey-deptford",
      event: "thursday-quiz",
    });
  });

  it("includes the ended listing, so its page is still built", () => {
    expect(generateStaticParams()).toContainEqual({
      city: "london",
      venue: "the-old-forge-peckham",
      event: "tuesday-quiz",
    });
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run "app/quiz/[city]/[venue]/[event]/__tests__/page.test.tsx"
```

Expected: FAIL - cannot resolve `../page`.

- [ ] **Step 3: Move the directory and rewrite the page**

```bash
git mv "app/quiz/[city]/[slug]" "app/quiz/[city]/[venue]"
mkdir "app/quiz/[city]/[venue]/[event]"
git mv "app/quiz/[city]/[venue]/page.tsx" "app/quiz/[city]/[venue]/[event]/page.tsx"
```

Then replace the contents of `app/quiz/[city]/[venue]/[event]/page.tsx` with:

```tsx
import { notFound } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import ListingDetailStatic from "@/components/ListingDetailStatic";
import EndedNotice from "@/components/EndedNotice";
import { getEventBySlug, allVenues } from "@/lib/data";
import { distanceMilesFromUser } from "@/lib/geo";

interface Params {
  city: string;
  venue: string;
  event: string;
}

export function generateStaticParams(): Params[] {
  // Ended listings included on purpose: §7a keeps their page rather than
  // 404ing it, which only works if the page is actually built.
  return allVenues().map((v) => ({
    city: v.city.toLowerCase(),
    venue: v.slug,
    event: v.eventSlug,
  }));
}

export default async function ListingPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { city, venue: venueSlug, event } = await params;
  const venue = getEventBySlug(city, venueSlug, event);
  if (!venue) notFound();

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        <Link
          href="/"
          className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors"
        >
          ← All quizzes
        </Link>
        {venue.status === "ended" ? (
          <EndedNotice venue={venue} />
        ) : (
          <ListingDetailStatic
            venue={venue}
            distanceMiles={distanceMilesFromUser(venue.lat, venue.lng)}
          />
        )}
      </main>
    </div>
  );
}
```

`generateMetadata` is deliberately dropped here - Task 8 puts back a better one. The page keeps its default title from the root layout in the meantime.

- [ ] **Step 4: Point internal links at the new shape**

`components/EndedNotice.tsx` - add to the imports:

```tsx
import { eventPath } from "@/lib/urls";
```

and change line 37 from:

```tsx
              href={`/quiz/${v.city.toLowerCase()}/${v.slug}`}
```

to:

```tsx
              href={eventPath(v)}
```

In `lib/useMounted.ts:12`, change the comment's `` `/quiz/[city]/[slug]` `` to `` `/quiz/[city]/[venue]/[event]` ``.

`components/__tests__/EndedNotice.test.tsx` asserts the nearby links' `href`. Update any two-segment expectation there to the three-segment path - read the file rather than guessing which assertions exist.

- [ ] **Step 5: Run the tests and build**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run build
```

Expected: all tests PASS; `tsc` clean; build succeeds and its route table shows `/quiz/[city]/[venue]/[event]`.

- [ ] **Step 6: Commit**

```bash
git add app components lib
git commit -m "feat: move listing pages to /quiz/city/venue/event"
```

---

### Task 6: The venue-level route - redirect one, choose between many

**Files:**

- Create: `app/quiz/[city]/[venue]/page.tsx`
- Create: `components/QuizChooser.tsx`
- Create: `components/__tests__/QuizChooser.test.tsx`
- Create: `app/quiz/[city]/[venue]/__tests__/page.test.tsx`

- [ ] **Step 1: Write the failing chooser component test**

Create `components/__tests__/QuizChooser.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import QuizChooser from "../QuizChooser";
import { getVenueQuizzes } from "@/lib/data";

const quizzes = getVenueQuizzes("london", "the-brass-monkey-deptford");

describe("QuizChooser", () => {
  it("names the pub and says how many quizzes it runs", () => {
    render(<QuizChooser quizzes={quizzes} />);
    expect(
      screen.getByText(/The Brass Monkey runs two quizzes/i),
    ).toBeInTheDocument();
  });

  it("links to each quiz by its full three-segment path", () => {
    render(<QuizChooser quizzes={quizzes} />);
    expect(screen.getByRole("link", { name: /Monday/ })).toHaveAttribute(
      "href",
      "/quiz/london/the-brass-monkey-deptford/monday-music-quiz",
    );
    expect(screen.getByRole("link", { name: /Thursday/ })).toHaveAttribute(
      "href",
      "/quiz/london/the-brass-monkey-deptford/thursday-quiz",
    );
  });

  it("counts in words up to four and in digits beyond", () => {
    const many = [...quizzes, ...quizzes, ...quizzes].map((q, i) => ({
      ...q,
      id: `x${i}`,
    }));
    render(<QuizChooser quizzes={many} />);
    expect(screen.getByText(/runs 6 quizzes/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run components/__tests__/QuizChooser.test.tsx
```

Expected: FAIL - cannot resolve `../QuizChooser`.

- [ ] **Step 3: Write `components/QuizChooser.tsx`**

```tsx
import Link from "next/link";
import { DAY_FULL } from "@/lib/days";
import { eventPath } from "@/lib/urls";
import { formatAddress } from "@/lib/address";
import type { TriviaVenue } from "@/lib/types";

interface Props {
  quizzes: TriviaVenue[];
}

const WORDS = ["no", "one", "two", "three", "four"];

/** 'two' reads better than '2' in a sentence, but only while the number is
 *  small enough to have a familiar word. Beyond that, digits. */
function count(n: number): string {
  return WORDS[n] ?? String(n);
}

/**
 * Shown at `/quiz/[city]/[venue]` when a pub runs more than one quiz.
 *
 * The venue-level URL is what a landlord's email or a pub's own site links to,
 * so it has to land somewhere useful rather than guessing which quiz was meant.
 */
export default function QuizChooser({ quizzes }: Props) {
  const pub = quizzes[0];

  return (
    <section className="rounded-xl border border-line bg-bottle p-5">
      <h1 className="font-display text-[15px] tracking-[1px] uppercase text-chalk mb-1">
        {pub.name} runs {count(quizzes.length)} quizzes
      </h1>
      <p className="text-[12px] text-chalk-dim mb-5">{formatAddress(pub)}</p>

      <ul className="flex flex-col gap-1.5">
        {quizzes.map((q) => (
          <li key={q.id}>
            <Link
              href={eventPath(q)}
              className="flex items-baseline justify-between gap-3 rounded-lg bg-ink px-3 py-2 hover:bg-bottle2 transition-colors"
            >
              <span className="text-[13px] text-chalk">{DAY_FULL[q.day]}</span>
              <span className="text-[11px] text-chalk-dim">{q.startTime}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 4: Run the chooser test and watch it pass**

PowerShell:

```
npx vitest run components/__tests__/QuizChooser.test.tsx
```

Expected: PASS, 3 tests.

- [ ] **Step 5: Write the failing route test**

Create `app/quiz/[city]/[venue]/__tests__/page.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";

const redirect = vi.fn((path: string) => {
  throw new Error(`REDIRECT:${path}`);
});
const notFound = vi.fn(() => {
  throw new Error("NOT_FOUND");
});

vi.mock("next/navigation", () => ({ redirect, notFound }));

const { default: VenuePage } = await import("../page");

beforeEach(() => {
  redirect.mockClear();
  notFound.mockClear();
});

describe("/quiz/[city]/[venue]", () => {
  it("redirects to the only quiz when there is one", async () => {
    await expect(
      VenuePage({
        params: Promise.resolve({
          city: "london",
          venue: "the-foxed-badger-shoreditch",
        }),
      }),
    ).rejects.toThrow(
      "REDIRECT:/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz",
    );
  });

  it("uses a temporary redirect, never a permanent one", async () => {
    // §4: a one-quiz venue can gain a second, at which point this URL must
    // start rendering the chooser. A cached 301/308 would make that unfixable
    // in browsers that already saw it.
    await expect(
      VenuePage({
        params: Promise.resolve({
          city: "london",
          venue: "the-foxed-badger-shoreditch",
        }),
      }),
    ).rejects.toThrow();
    expect(redirect).toHaveBeenCalledOnce();
  });

  it("renders the chooser when there is more than one", async () => {
    const el = await VenuePage({
      params: Promise.resolve({
        city: "london",
        venue: "the-brass-monkey-deptford",
      }),
    });
    expect(el).toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("redirects to an ended quiz rather than 404ing", async () => {
    await expect(
      VenuePage({
        params: Promise.resolve({
          city: "london",
          venue: "the-old-forge-peckham",
        }),
      }),
    ).rejects.toThrow(
      "REDIRECT:/quiz/london/the-old-forge-peckham/tuesday-quiz",
    );
  });

  it("404s an unknown venue", async () => {
    await expect(
      VenuePage({
        params: Promise.resolve({
          city: "london",
          venue: "no-such-pub-nowhere",
        }),
      }),
    ).rejects.toThrow("NOT_FOUND");
  });
});
```

- [ ] **Step 6: Run and watch it fail**

PowerShell:

```
npx vitest run "app/quiz/[city]/[venue]/__tests__/page.test.tsx"
```

Expected: FAIL - cannot resolve `../page`.

- [ ] **Step 7: Write `app/quiz/[city]/[venue]/page.tsx`**

```tsx
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import QuizChooser from "@/components/QuizChooser";
import { getVenueQuizzes } from "@/lib/data";
import { eventPath } from "@/lib/urls";

interface Params {
  city: string;
  venue: string;
}

export default async function VenuePage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { city, venue } = await params;
  const quizzes = getVenueQuizzes(city, venue);
  if (quizzes.length === 0) notFound();

  // 307, not 308. §4: a venue with one quiz today can add a second next month,
  // at which point this URL must stop redirecting and start rendering the
  // chooser - a cached permanent redirect would be unfixable in browsers that
  // had already seen it. `redirect()` is 307 outside Server Actions.
  if (quizzes.length === 1) redirect(eventPath(quizzes[0]));

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        <Link
          href="/"
          className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors"
        >
          ← All quizzes
        </Link>
        <QuizChooser quizzes={quizzes} />
      </main>
    </div>
  );
}
```

- [ ] **Step 8: Run the tests and build**

PowerShell:

```
npx vitest run
npm run build
```

Expected: all PASS; build shows both `/quiz/[city]/[venue]` and `/quiz/[city]/[venue]/[event]`.

- [ ] **Step 9: Manual check in the running app**

PowerShell:

```
npm run dev
```

Then visit:

- `http://localhost:3000/quiz/london/the-foxed-badger-shoreditch` → lands on `.../tuesday-quiz`
- `http://localhost:3000/quiz/london/the-brass-monkey-deptford` → shows the chooser with two links
- `http://localhost:3000/quiz/london/nope` → 404

- [ ] **Step 10: Commit**

```bash
git add app components
git commit -m "feat: venue-level route redirects or lists quizzes"
```

---

### Task 7: Retired slugs redirect permanently

**Files:**

- Create: `lib/aliases.ts`
- Create: `lib/__tests__/aliases.test.ts`
- Modify: `app/quiz/[city]/[venue]/page.tsx`
- Modify: `app/quiz/[city]/[venue]/[event]/page.tsx`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/aliases.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { resolveVenueAlias, VENUE_SLUG_ALIASES } from "../aliases";
import { allVenues } from "../data";

describe("resolveVenueAlias", () => {
  it("maps a retired slug to the current one", () => {
    expect(resolveVenueAlias("london", "the-foxed-badger")).toBe(
      "the-foxed-badger-shoreditch",
    );
  });

  it("is case-insensitive on the city", () => {
    expect(resolveVenueAlias("London", "the-foxed-badger")).toBe(
      "the-foxed-badger-shoreditch",
    );
  });

  it("returns undefined for a slug that was never retired", () => {
    expect(
      resolveVenueAlias("london", "the-foxed-badger-shoreditch"),
    ).toBeUndefined();
  });
});

describe("the alias table", () => {
  it("never points at a slug that does not exist", () => {
    const live = new Set(allVenues().map((v) => v.slug));
    for (const [from, to] of Object.entries(VENUE_SLUG_ALIASES)) {
      expect(live.has(to), `${from} → ${to}`).toBe(true);
    }
  });

  it("never shadows a slug that is currently in use", () => {
    // §7a: a retired slug is never reused. If an alias key were also a live
    // slug, the alias would hijack a real page.
    const live = new Set(allVenues().map((v) => `london/${v.slug}`));
    for (const key of Object.keys(VENUE_SLUG_ALIASES)) {
      expect(live.has(key), `${key} is both an alias and a live slug`).toBe(
        false,
      );
    }
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run lib/__tests__/aliases.test.ts
```

Expected: FAIL - cannot resolve `../aliases`.

- [ ] **Step 3: Write `lib/aliases.ts`**

```ts
/**
 * Retired venue slugs, keyed `'<city>/<old-slug>'` → current slug.
 *
 * Mirrors the `venue_slug_aliases` table. §7a: a slug is never reused and an
 * old link must never silently resolve to a different pub, so retirement is
 * recorded rather than dropped.
 *
 * The one entry here is a mock - `the-foxed-badger` predates the rule that
 * every slug carries its area - and exists so the redirect is built rather
 * than assumed.
 */
export const VENUE_SLUG_ALIASES: Record<string, string> = {
  "london/the-foxed-badger": "the-foxed-badger-shoreditch",
};

/** The current slug for a retired one, or undefined if it was never retired. */
export function resolveVenueAlias(
  city: string,
  venueSlug: string,
): string | undefined {
  return VENUE_SLUG_ALIASES[`${city.toLowerCase()}/${venueSlug}`];
}
```

- [ ] **Step 4: Run the alias test and watch it pass**

PowerShell:

```
npx vitest run lib/__tests__/aliases.test.ts
```

Expected: PASS, 5 tests.

- [ ] **Step 5: Wire the alias into both routes**

In `app/quiz/[city]/[venue]/page.tsx`, change the imports:

```tsx
import { redirect, permanentRedirect, notFound } from "next/navigation";
```

```tsx
import { eventPath, venuePath } from "@/lib/urls";
import { resolveVenueAlias } from "@/lib/aliases";
```

and replace the `if (quizzes.length === 0) notFound();` line with:

```tsx
if (quizzes.length === 0) {
  // §7a: a retired slug redirects permanently rather than 404ing, so links
  // and accumulated SEO equity survive a rename. Next's permanentRedirect
  // emits 308 - the modern equivalent of the spec's 301.
  const current = resolveVenueAlias(city, venue);
  if (current) permanentRedirect(venuePath({ city, slug: current }));
  notFound();
}
```

In `app/quiz/[city]/[venue]/[event]/page.tsx`, change the imports:

```tsx
import { notFound, permanentRedirect } from "next/navigation";
```

```tsx
import { eventPath } from "@/lib/urls";
import { resolveVenueAlias } from "@/lib/aliases";
```

and replace `if (!venue) notFound();` with:

```tsx
if (!venue) {
  const current = resolveVenueAlias(city, venueSlug);
  if (current)
    permanentRedirect(eventPath({ city, slug: current, eventSlug: event }));
  notFound();
}
```

- [ ] **Step 6: Extend the route test**

Add to `app/quiz/[city]/[venue]/__tests__/page.test.tsx`. The mock at the top must gain `permanentRedirect`:

```tsx
const permanentRedirect = vi.fn((path: string) => {
  throw new Error(`PERMANENT:${path}`);
});

vi.mock("next/navigation", () => ({ redirect, permanentRedirect, notFound }));
```

add `permanentRedirect.mockClear();` to the `beforeEach`, and append:

```tsx
it("permanently redirects a retired venue slug", async () => {
  await expect(
    VenuePage({
      params: Promise.resolve({ city: "london", venue: "the-foxed-badger" }),
    }),
  ).rejects.toThrow("PERMANENT:/quiz/london/the-foxed-badger-shoreditch");
  expect(notFound).not.toHaveBeenCalled();
});
```

- [ ] **Step 7: Run everything**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run build
```

Expected: all PASS.

- [ ] **Step 8: Commit**

```bash
git add lib app
git commit -m "feat: redirect retired venue slugs"
```

---

### Task 8: Titles, descriptions and canonical URLs from real data

**Files:**

- Modify: `app/layout.tsx` (add `metadataBase`)
- Modify: `app/page.tsx` (canonical on `/`)
- Modify: `app/quiz/[city]/[venue]/page.tsx` (`generateMetadata`)
- Modify: `app/quiz/[city]/[venue]/[event]/page.tsx` (`generateMetadata`)
- Create: `lib/listingMeta.ts`
- Create: `lib/__tests__/listingMeta.test.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/listingMeta.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { listingTitle, listingDescription } from "../listingMeta";
import { getEventBySlug } from "../data";

const foxed = getEventBySlug(
  "london",
  "the-foxed-badger-shoreditch",
  "tuesday-quiz",
)!;
const free = getEventBySlug(
  "london",
  "anchor-compass-london-bridge",
  "wednesday-quiz",
)!;
const unknownFee = getEventBySlug(
  "london",
  "the-red-lion-hoxton",
  "thursday-quiz",
)!;
const ended = getEventBySlug(
  "london",
  "the-old-forge-peckham",
  "tuesday-quiz",
)!;

describe("listingTitle", () => {
  it("leads with the day and the pub, the way the query is typed", () => {
    expect(listingTitle(foxed)).toBe(
      "Tuesday Pub Quiz at The Foxed Badger, Shoreditch | Round Two",
    );
  });

  it("marks an ended quiz in the title, so the SERP snippet is honest", () => {
    expect(listingTitle(ended)).toContain("(ended)");
  });
});

describe("listingDescription", () => {
  it("carries day, time and price", () => {
    expect(listingDescription(foxed)).toBe(
      "The Foxed Badger runs a pub quiz every Tuesday at 8:00pm in Shoreditch, London. £2 per person.",
    );
  });

  it("says free entry when entry is free", () => {
    expect(listingDescription(free)).toContain("Free entry.");
  });

  it("omits the price entirely when it is unknown", () => {
    // §7a: an unknown fact is never invented. A missing price is silence, not
    // an implied "free".
    const text = listingDescription(unknownFee);
    expect(text).not.toMatch(/free/i);
    expect(text).not.toContain("£");
    expect(text.endsWith("London.")).toBe(true);
  });

  it("describes an ended quiz in the past tense", () => {
    expect(listingDescription(ended)).toContain("no longer runs");
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run lib/__tests__/listingMeta.test.ts
```

Expected: FAIL - cannot resolve `../listingMeta`.

- [ ] **Step 3: Write `lib/listingMeta.ts`**

```ts
import type { TriviaVenue } from "./types";
import { DAY_FULL } from "./days";

/**
 * The `<title>` for a listing page.
 *
 * Ordered day-first because that is how the query is typed - "tuesday pub quiz
 * shoreditch" - and the first 60 characters are what the SERP shows.
 */
export function listingTitle(v: TriviaVenue): string {
  const ended = v.status === "ended" ? " (ended)" : "";
  return `${DAY_FULL[v.day]} Pub Quiz at ${v.name}, ${v.area}${ended} | Round Two`;
}

/**
 * The meta description, built from facts we actually hold.
 *
 * An unknown entry fee produces no clause at all. §7a: never imply a fact we
 * do not have - and "free" is exactly what a missing price would read as.
 */
export function listingDescription(v: TriviaVenue): string {
  if (v.status === "ended") {
    return `${v.name} in ${v.area}, ${v.city} no longer runs a ${DAY_FULL[v.day]} pub quiz. Here are the nearest quizzes still running.`;
  }

  const base = `${v.name} runs a pub quiz every ${DAY_FULL[v.day]} at ${v.startTime} in ${v.area}, ${v.city}.`;
  return v.entryFeeRaw ? `${base} ${v.entryFeeRaw}.` : base;
}
```

- [ ] **Step 4: Run and watch it pass**

PowerShell:

```
npx vitest run lib/__tests__/listingMeta.test.ts
```

Expected: PASS, 6 tests.

- [ ] **Step 5: Add `metadataBase` to the root layout**

In `app/layout.tsx`, add the import:

```tsx
import { SITE_URL } from "@/lib/site";
```

and add as the first field of the exported `metadata` object:

```tsx
  // Lets every child route give `alternates.canonical` a relative path.
  // Without it, a relative URL-based metadata field is a build error.
  metadataBase: new URL(SITE_URL),
```

- [ ] **Step 6: Canonicalise `/`**

`/` reflects `day`, `within`, `q`, `tonight` and `view` in the query string, and the listing overlay opens without changing the URL. Every one of those permutations is the same page to a crawler. Add to `app/page.tsx` - if the file already exports a `metadata` object, add the field to it; if not, add the whole export near the top:

```tsx
import type { Metadata } from "next";

export const metadata: Metadata = {
  // Filters are query parameters and the detail overlay does not change the
  // URL, so every permutation of `/` is the same document. §4 requires the
  // overlay never to become a second indexable copy of a listing.
  alternates: { canonical: "/" },
};
```

- [ ] **Step 7: Add `generateMetadata` to the event page**

In `app/quiz/[city]/[venue]/[event]/page.tsx`, add:

```tsx
import type { Metadata } from "next";
import { listingTitle, listingDescription } from "@/lib/listingMeta";
```

```tsx
export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { city, venue: venueSlug, event } = await params;
  const venue = getEventBySlug(city, venueSlug, event);
  if (!venue) return {};

  const title = listingTitle(venue);
  const description = listingDescription(venue);

  return {
    title,
    description,
    alternates: { canonical: eventPath(venue) },
    openGraph: { title, description, type: "website", url: eventPath(venue) },
  };
}
```

- [ ] **Step 8: Add `generateMetadata` to the venue page**

In `app/quiz/[city]/[venue]/page.tsx`, add:

```tsx
import type { Metadata } from "next";
```

```tsx
export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { city, venue } = await params;
  const quizzes = getVenueQuizzes(city, venue);
  if (quizzes.length === 0) return {};

  const pub = quizzes[0];
  // Only ever rendered for a multi-quiz venue - the single-quiz case redirects
  // before this page renders, and the event page carries the canonical there.
  return {
    title: `Pub Quizzes at ${pub.name}, ${pub.area} | Round Two`,
    description: `${pub.name} in ${pub.area}, ${pub.city} runs ${quizzes.length} pub quizzes a week.`,
    alternates: { canonical: venuePath(pub) },
  };
}
```

- [ ] **Step 9: Test the metadata**

Append to `app/quiz/[city]/[venue]/[event]/__tests__/page.test.tsx`:

```tsx
import { generateMetadata } from "../page";

describe("generateMetadata", () => {
  it("canonicalises to the page itself", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({
        city: "london",
        venue: "the-foxed-badger-shoreditch",
        event: "tuesday-quiz",
      }),
    });
    expect(meta.alternates?.canonical).toBe(
      "/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz",
    );
  });

  it("returns empty metadata for an unknown listing rather than throwing", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ city: "london", venue: "nope", event: "nope" }),
    });
    expect(meta).toEqual({});
  });
});
```

- [ ] **Step 10: Run everything**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run build
```

Expected: all PASS.

- [ ] **Step 11: Verify the rendered head**

PowerShell:

```
npm run dev
```

View source at `http://localhost:3000/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz` and confirm:

- `<title>Tuesday Pub Quiz at The Foxed Badger, Shoreditch | Round Two</title>`
- `<link rel="canonical" href="https://roundtwo.london/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz"/>`

- [ ] **Step 12: Commit**

```bash
git add app lib
git commit -m "feat: real titles, descriptions and canonicals on listings"
```

---

### Task 9: JSON-LD `Event` on every listing page

**Files:**

- Modify: `lib/dates.ts` (add `to24Hour`)
- Modify: `lib/__tests__/dates.test.ts`
- Create: `lib/jsonld.ts`
- Create: `lib/__tests__/jsonld.test.ts`
- Create: `components/JsonLd.tsx`
- Modify: `app/quiz/[city]/[venue]/[event]/page.tsx`

- [ ] **Step 1: Write the failing time-parsing test**

Append to `lib/__tests__/dates.test.ts`:

```ts
describe("to24Hour", () => {
  it("converts an evening display time", () => {
    expect(to24Hour("8:00pm")).toBe("20:00");
  });

  it("converts a half-hour", () => {
    expect(to24Hour("7:30pm")).toBe("19:30");
  });

  it("leaves noon at 12", () => {
    expect(to24Hour("12:00pm")).toBe("12:00");
  });

  it("maps midnight to 00", () => {
    expect(to24Hour("12:30am")).toBe("00:30");
  });

  it("pads a morning hour", () => {
    expect(to24Hour("9:15am")).toBe("09:15");
  });

  it("returns null for something it cannot parse", () => {
    // Better to omit startDate from the JSON-LD than to publish a wrong one.
    expect(to24Hour("evenings")).toBeNull();
  });
});
```

and add `to24Hour` to the existing import from `../dates` at the top of that file.

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run lib/__tests__/dates.test.ts
```

Expected: FAIL - `to24Hour is not a function`.

- [ ] **Step 3: Add `to24Hour` to `lib/dates.ts`**

```ts
/**
 * A display time like '8:00pm' as 24-hour 'HH:mm'.
 *
 * Returns null when the string is not a clock time. JSON-LD `startDate` is
 * machine-read, so an unparseable time must drop the field rather than guess -
 * a wrong startDate is worse for rich results than a missing one.
 */
export function to24Hour(display: string): string | null {
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(display.trim());
  if (!m) return null;

  const minutes = m[2];
  const meridiem = m[3].toLowerCase();
  let hours = Number(m[1]);
  if (hours < 1 || hours > 12) return null;

  if (meridiem === "pm" && hours !== 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;

  return `${String(hours).padStart(2, "0")}:${minutes}`;
}
```

- [ ] **Step 4: Run and watch it pass**

PowerShell:

```
npx vitest run lib/__tests__/dates.test.ts
```

Expected: PASS.

- [ ] **Step 5: Write the failing JSON-LD test**

Create `lib/__tests__/jsonld.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { eventJsonLd } from "../jsonld";
import { getEventBySlug } from "../data";
import { nextOccurrence } from "../occurrence";
import { SITE_URL } from "../site";

const NOW = new Date(2026, 6, 21); // Tue 21 Jul 2026

function ld(venueSlug: string, eventSlug: string, now = NOW) {
  const v = getEventBySlug("london", venueSlug, eventSlug)!;
  return eventJsonLd(v, nextOccurrence(v, now));
}

describe("eventJsonLd", () => {
  it("is a schema.org Event", () => {
    const j = ld("the-foxed-badger-shoreditch", "tuesday-quiz");
    expect(j!["@context"]).toBe("https://schema.org");
    expect(j!["@type"]).toBe("Event");
  });

  it("names the event by day and pub", () => {
    expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.name).toBe(
      "Tuesday Pub Quiz at The Foxed Badger",
    );
  });

  it("takes startDate from the computed next occurrence, with the real time", () => {
    // 21 Jul 2026 is a Tuesday and the venue runs weekly, so tonight is it.
    expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.startDate).toBe(
      "2026-07-21T20:00",
    );
  });

  it("gives the location a full PostalAddress", () => {
    const j = ld("the-foxed-badger-shoreditch", "tuesday-quiz")!;
    expect(j.location).toEqual({
      "@type": "Place",
      name: "The Foxed Badger",
      address: {
        "@type": "PostalAddress",
        streetAddress: "62 Rivington St",
        addressLocality: "Shoreditch",
        addressRegion: "London",
        postalCode: "EC2A 3AY",
        addressCountry: "GB",
      },
      geo: { "@type": "GeoCoordinates", latitude: 51.522, longitude: -0.078 },
    });
  });

  it("points url at the canonical absolute listing URL", () => {
    expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.url).toBe(
      `${SITE_URL}/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz`,
    );
  });

  it("prices a paid quiz in GBP", () => {
    expect(
      ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.offers,
    ).toMatchObject({
      "@type": "Offer",
      price: "2",
      priceCurrency: "GBP",
      availability: "https://schema.org/InStock",
    });
  });

  it("prices a free quiz at zero", () => {
    expect(
      ld("anchor-compass-london-bridge", "wednesday-quiz")!.offers,
    ).toMatchObject({ price: "0" });
  });

  it("omits offers entirely when the fee is unknown", () => {
    // §7a: an unknown fee is not free. Publishing price 0 would be a lie a
    // machine repeats.
    expect(ld("the-red-lion-hoxton", "thursday-quiz")!.offers).toBeUndefined();
  });

  it("is EventScheduled by default", () => {
    expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.eventStatus).toBe(
      "https://schema.org/EventScheduled",
    );
  });

  it("carries the theme in the description when the night is themed", () => {
    expect(
      ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.description,
    ).toContain("90s music");
  });

  it("returns null for an ended quiz", () => {
    // There is no next occurrence, so there is no Event to describe. The page
    // still exists and is still indexed - it just is not an event any more.
    const v = getEventBySlug(
      "london",
      "the-old-forge-peckham",
      "tuesday-quiz",
    )!;
    expect(eventJsonLd(v, nextOccurrence(v, NOW))).toBeNull();
  });
});
```

- [ ] **Step 6: Run and watch it fail**

PowerShell:

```
npx vitest run lib/__tests__/jsonld.test.ts
```

Expected: FAIL - cannot resolve `../jsonld`.

- [ ] **Step 7: Write `lib/jsonld.ts`**

```ts
import type { TriviaVenue } from "./types";
import type { Occurrence } from "./occurrence";
import { DAY_FULL } from "./days";
import { addressLine1 } from "./address";
import { toISODate, to24Hour } from "./dates";
import { eventPath, absoluteUrl } from "./urls";

export interface EventLd {
  "@context": "https://schema.org";
  "@type": "Event";
  name: string;
  url: string;
  eventStatus: string;
  eventAttendanceMode: string;
  startDate?: string;
  previousStartDate?: string;
  description?: string;
  location: {
    "@type": "Place";
    name: string;
    address: {
      "@type": "PostalAddress";
      streetAddress: string;
      addressLocality: string;
      addressRegion: string;
      postalCode?: string;
      addressCountry: "GB";
    };
    geo: { "@type": "GeoCoordinates"; latitude: number; longitude: number };
  };
  offers?: {
    "@type": "Offer";
    price: string;
    priceCurrency: "GBP";
    availability: string;
    url: string;
  };
}

/**
 * A price in pounds parsed out of the free-text fee, or null when we hold no
 * price at all.
 *
 * 'Free entry' is a known value and becomes 0; a null `entryFeeRaw` is an
 * unknown and produces no offer (§7a) - publishing 0 for it would be a claim
 * we cannot support, repeated by machines.
 */
function priceFrom(raw: string | null): string | null {
  if (raw === null) return null;
  if (/free/i.test(raw)) return "0";
  const m = /£\s*(\d+(?:\.\d{1,2})?)/.exec(raw);
  return m ? m[1] : null;
}

/**
 * `Event` structured data for one listing.
 *
 * Null when there is no next occurrence - an ended quiz keeps its page but is
 * not an event, and a fabricated startDate would be worse than no markup.
 */
export function eventJsonLd(
  venue: TriviaVenue,
  occ: Occurrence | null,
): EventLd | null {
  if (!occ || venue.status !== "live") return null;

  const time = to24Hour(occ.time);
  const price = priceFrom(venue.entryFeeRaw);
  const moved =
    occ.overlay?.kind === "moved" && occ.overlay.newDate === toISODate(occ.date)
      ? occ.overlay
      : undefined;

  const theme =
    occ.overlay && "theme" in occ.overlay && occ.overlay.theme && !moved
      ? occ.overlay.theme
      : undefined;

  const description = [
    venue.generalNotes,
    theme ? `This week's theme: ${theme}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: `${DAY_FULL[venue.day]} Pub Quiz at ${venue.name}`,
    url: absoluteUrl(eventPath(venue)),
    eventStatus: moved
      ? "https://schema.org/EventRescheduled"
      : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    ...(time ? { startDate: `${toISODate(occ.date)}T${time}` } : {}),
    ...(moved ? { previousStartDate: moved.date } : {}),
    ...(description ? { description } : {}),
    location: {
      "@type": "Place",
      name: venue.name,
      address: {
        "@type": "PostalAddress",
        streetAddress: addressLine1(venue),
        addressLocality: venue.area,
        addressRegion: venue.city,
        ...(venue.postcode ? { postalCode: venue.postcode } : {}),
        addressCountry: "GB",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: venue.lat,
        longitude: venue.lng,
      },
    },
    ...(price !== null
      ? {
          offers: {
            "@type": "Offer" as const,
            price,
            priceCurrency: "GBP" as const,
            availability: "https://schema.org/InStock",
            url: absoluteUrl(eventPath(venue)),
          },
        }
      : {}),
  };
}
```

- [ ] **Step 8: Run and watch it pass**

PowerShell:

```
npx vitest run lib/__tests__/jsonld.test.ts
```

Expected: PASS, 11 tests.

If `startDate` or `description` assertions fail, read the actual occurrence the engine returns for 21 Jul 2026 rather than editing the expectation to match the output - the test encodes the intent.

- [ ] **Step 9: Write the script tag component**

Create `components/JsonLd.tsx`:

```tsx
interface Props {
  data: object;
}

/**
 * Renders structured data as an `application/ld+json` script.
 *
 * `JSON.stringify` output is escaped for `<` because a `</script>` sequence
 * inside any string field would otherwise close the tag early - the standard
 * XSS vector for inline JSON.
 */
export default function JsonLd({ data }: Props) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
```

- [ ] **Step 10: Render it on the listing page**

In `app/quiz/[city]/[venue]/[event]/page.tsx`, add the imports:

```tsx
import JsonLd from "@/components/JsonLd";
import { eventJsonLd } from "@/lib/jsonld";
import { nextOccurrence } from "@/lib/occurrence";
```

Inside the component, after the `notFound()` guard:

```tsx
const ld = eventJsonLd(venue, nextOccurrence(venue, new Date()));
```

and as the first child of `<main>`:

```tsx
{
  ld && <JsonLd data={ld} />;
}
```

`nextOccurrence` is called during render here. **Correction - an earlier draft of this plan claimed that alone makes the route dynamic. It does not.** With `cacheComponents` off (this repo's config), a bare `new Date()` is not a request-time API, so Next prerenders once at build and bakes that day's date in - precisely the staleness this was meant to avoid. Verified from the build's route marker, not assumed.

Add a revalidation window to the same file:

```tsx
// nextOccurrence(venue, new Date()) is read during render, so without a
// revalidation window Next would prerender once at build time and bake in that
// day's date - the JSON-LD startDate would go stale the next morning.
//
// An hour, not force-dynamic: these are the pages we most want a crawler to get
// from cache, and the value only moves when a calendar day turns over, so
// per-request rendering would buy nothing. generateStaticParams still governs
// which paths exist.
export const revalidate = 3600;
```

Confirm in `npm run build` that the route reads `● /quiz/[city]/[venue]/[event]` with `Revalidate 1h` - SSG _and_ fresh. `force-dynamic` also fixes the staleness but gives up caching on the pages that most need it.

- [ ] **Step 11: Test the escaping**

Create `components/__tests__/JsonLd.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import JsonLd from "../JsonLd";

describe("JsonLd", () => {
  it("emits an ld+json script", () => {
    const html = renderToString(<JsonLd data={{ "@type": "Event" }} />);
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain('"@type":"Event"');
  });

  it("cannot be broken out of with a closing script tag", () => {
    const html = renderToString(
      <JsonLd data={{ name: "</script><img onerror=x>" }} />,
    );
    expect(html).not.toContain("</script><img");
    expect(html).toContain("\\u003c/script");
  });
});
```

- [ ] **Step 12: Run everything and validate in the browser**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run build
npm run dev
```

View source at `http://localhost:3000/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz`, copy the `ld+json` block, and paste it into https://validator.schema.org/ - expect zero errors. Record the result in the PR.

- [ ] **Step 13: Commit**

```bash
git add lib components app
git commit -m "feat: JSON-LD Event structured data on listings"
```

---

### Task 10: `sitemap.xml`

**Files:**

- Create: `app/sitemap.ts`
- Create: `app/__tests__/sitemap.test.ts`

- [ ] **Step 1: Write the failing test**

Create `app/__tests__/sitemap.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import sitemap from "../sitemap";
import { allVenues } from "@/lib/data";
import { SITE_URL } from "@/lib/site";

const urls = () => sitemap().map((e) => e.url);

describe("sitemap", () => {
  it("includes the home page", () => {
    expect(urls()).toContain(SITE_URL);
  });

  it("includes every listing", () => {
    const listed = urls();
    for (const v of allVenues()) {
      expect(listed, `${v.slug}/${v.eventSlug}`).toContain(
        `${SITE_URL}/quiz/london/${v.slug}/${v.eventSlug}`,
      );
    }
  });

  it("includes the ended listing, which keeps its SEO equity", () => {
    expect(urls()).toContain(
      `${SITE_URL}/quiz/london/the-old-forge-peckham/tuesday-quiz`,
    );
  });

  it("includes the static pages", () => {
    const listed = urls();
    for (const path of ["/meet", "/privacy", "/cookies", "/terms"]) {
      expect(listed).toContain(`${SITE_URL}${path}`);
    }
  });

  it("omits /admin, which is not for the public", () => {
    expect(urls().some((u) => u.includes("/admin"))).toBe(false);
  });

  it("omits venue-level URLs, which redirect", () => {
    // A URL that 307s is not a destination, and listing it invites the crawler
    // to spend budget rediscovering the redirect.
    expect(urls()).not.toContain(
      `${SITE_URL}/quiz/london/the-foxed-badger-shoreditch`,
    );
  });

  it("lists the chooser, which does render", () => {
    expect(urls()).toContain(
      `${SITE_URL}/quiz/london/the-brass-monkey-deptford`,
    );
  });

  it("contains no duplicates", () => {
    const listed = urls();
    expect(new Set(listed).size).toBe(listed.length);
  });

  it("dates each listing from when we last checked it", () => {
    const entry = sitemap().find(
      (e) =>
        e.url ===
        `${SITE_URL}/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz`,
    )!;
    // confirmedDate '2026-06-12' beats foundDate '2026-04-02'.
    expect((entry.lastModified as Date).toISOString().slice(0, 10)).toBe(
      "2026-06-12",
    );
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run app/__tests__/sitemap.test.ts
```

Expected: FAIL - cannot resolve `../sitemap`.

- [ ] **Step 3: Write `app/sitemap.ts`**

```ts
import type { MetadataRoute } from "next";
import { allVenues } from "@/lib/data";
import { eventPath, venuePath, absoluteUrl } from "@/lib/urls";
import { parseISODate } from "@/lib/dates";

const STATIC_PATHS = ["/meet", "/privacy", "/cookies", "/terms"];

export default function sitemap(): MetadataRoute.Sitemap {
  const venues = allVenues();

  // A venue-level URL is only a destination when the pub runs more than one
  // quiz. With one quiz it 307s, and listing a redirect just spends crawl
  // budget rediscovering it.
  const quizCount = new Map<string, number>();
  for (const v of venues)
    quizCount.set(v.slug, (quizCount.get(v.slug) ?? 0) + 1);

  const choosers = [
    ...new Set(
      venues.filter((v) => quizCount.get(v.slug)! > 1).map((v) => v.slug),
    ),
  ].map((slug) => {
    const v = venues.find((x) => x.slug === slug)!;
    return {
      url: absoluteUrl(venuePath(v)),
      lastModified: lastChecked(
        v.verification.confirmedDate ?? v.verification.foundDate,
      ),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    };
  });

  return [
    {
      url: absoluteUrl(""),
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
    ...STATIC_PATHS.map((path) => ({
      url: absoluteUrl(path),
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
    ...choosers,
    // Ended listings included: §7a keeps them indexed so a search result that
    // still points here converts into an onward journey rather than a bounce.
    ...venues.map((v) => ({
      url: absoluteUrl(eventPath(v)),
      lastModified: lastChecked(
        v.verification.confirmedDate ?? v.verification.foundDate,
      ),
      changeFrequency: "weekly" as const,
      priority: v.status === "live" ? 0.8 : 0.4,
    })),
  ];
}

/** `lastModified` is a claim about when the page's facts were last verified -
 *  the confirmation date, not the build time. Bumping every URL on every
 *  deploy trains crawlers to ignore the field. */
function lastChecked(iso: string): Date {
  return parseISODate(iso);
}
```

Note `absoluteUrl('')` yields `SITE_URL` with no trailing slash, which is what the home-page test asserts.

- [ ] **Step 4: Run and watch it pass**

PowerShell:

```
npx vitest run app/__tests__/sitemap.test.ts
```

Expected: PASS, 9 tests. The `/privacy`, `/cookies` and `/terms` pages do not exist yet - Task 12 creates them. Listing a not-yet-existing path in the sitemap is a real defect, so **do not open a PR before Task 12 is done.**

- [ ] **Step 5: Commit**

```bash
git add app/sitemap.ts app/__tests__/sitemap.test.ts
git commit -m "feat: generate sitemap from the dataset"
```

---

### Task 11: `robots.txt`

**Files:**

- Create: `app/robots.ts`
- Create: `app/__tests__/robots.test.ts`

- [ ] **Step 1: Write the failing test**

Create `app/__tests__/robots.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import robots from "../robots";
import { SITE_URL } from "@/lib/site";

describe("robots", () => {
  it("allows everything by default", () => {
    const rules = robots().rules;
    expect(Array.isArray(rules) ? rules[0] : rules).toMatchObject({
      userAgent: "*",
      allow: "/",
    });
  });

  it("keeps crawlers out of /admin", () => {
    const rules = robots().rules;
    const first = Array.isArray(rules) ? rules[0] : rules;
    expect(first.disallow).toContain("/admin");
  });

  it("points at the sitemap", () => {
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });

  it("sets the canonical host", () => {
    expect(robots().host).toBe(SITE_URL);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run app/__tests__/robots.test.ts
```

Expected: FAIL - cannot resolve `../robots`.

- [ ] **Step 3: Write `app/robots.ts`**

```ts
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { absoluteUrl } from "@/lib/urls";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // /admin is a placeholder in Phase 1 and an operator tool after that -
        // never a search result.
        disallow: ["/admin"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: SITE_URL,
  };
}
```

- [ ] **Step 4: Run and watch it pass**

PowerShell:

```
npx vitest run app/__tests__/robots.test.ts
```

Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add app/robots.ts app/__tests__/robots.test.ts
git commit -m "feat: add robots.txt"
```

---

### Task 12: Stub the legal pages

`/privacy` is needed before the outreach loop emails a single pub (UK GDPR), and `/cookies` before Mapbox loads for a real user. They are also already in the sitemap.

**Files:**

- Create: `app/privacy/page.tsx`
- Create: `app/cookies/page.tsx`
- Create: `app/terms/page.tsx`
- Create: `components/LegalPage.tsx`
- Create: `components/__tests__/LegalPage.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `components/__tests__/LegalPage.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import LegalPage from "../LegalPage";

describe("LegalPage", () => {
  it("renders the title as the page heading", () => {
    render(
      <LegalPage title="Privacy" updated="2026-08-02">
        <p>Body</p>
      </LegalPage>,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Privacy",
    );
  });

  it("says when it was last updated", () => {
    render(
      <LegalPage title="Privacy" updated="2026-08-02">
        <p>Body</p>
      </LegalPage>,
    );
    expect(screen.getByText(/Last updated 2 Aug 2026/)).toBeInTheDocument();
  });

  it("renders its children", () => {
    render(
      <LegalPage title="Terms" updated="2026-08-02">
        <p>Specific text</p>
      </LegalPage>,
    );
    expect(screen.getByText("Specific text")).toBeInTheDocument();
  });

  it("links back home", () => {
    render(
      <LegalPage title="Terms" updated="2026-08-02">
        <p>x</p>
      </LegalPage>,
    );
    expect(screen.getByRole("link", { name: /All quizzes/ })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run components/__tests__/LegalPage.test.tsx
```

Expected: FAIL - cannot resolve `../LegalPage`.

- [ ] **Step 3: Write `components/LegalPage.tsx`**

Three near-identical pages is exactly the duplication CLAUDE.md forbids, so the chrome lives in one component and each page supplies only its words.

```tsx
import Link from "next/link";
import Header from "./Header";
import { formatBadgeDate } from "@/lib/trust";

interface Props {
  title: string;
  /** ISO 'YYYY-MM-DD'. */
  updated: string;
  children: React.ReactNode;
}

export default function LegalPage({ title, updated, children }: Props) {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        <Link
          href="/"
          className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors"
        >
          ← All quizzes
        </Link>
        <h1 className="font-display text-[18px] tracking-[1px] uppercase text-chalk mb-1">
          {title}
        </h1>
        <p className="text-[11px] text-chalk-dim mb-6">
          Last updated {formatBadgeDate(updated)}
        </p>
        <div className="flex flex-col gap-4 text-[13px] text-chalk-dim leading-relaxed">
          {children}
        </div>
      </main>
    </div>
  );
}
```

If `formatBadgeDate('2026-08-02')` does not return `'2 Aug 2026'`, read `lib/trust.ts` and align the test's expected string with the real format rather than changing the formatter - it is already pinned by the trust badge tests.

- [ ] **Step 4: Write the three pages**

`app/privacy/page.tsx`:

```tsx
import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy | Round Two",
  description: "How Round Two handles personal data.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <LegalPage title="Privacy" updated="2026-08-02">
      <p>
        Round Two lists pub quiz nights in London. This page is a placeholder
        while the service is in development and will be replaced with a full UK
        GDPR privacy notice before any personal data is collected.
      </p>
      <p>
        <strong className="text-chalk">What we collect today:</strong> nothing
        that identifies you. The site holds no accounts and sets no analytics
        cookies.
      </p>
      <p>
        <strong className="text-chalk">Pub contact details:</strong> we email
        pubs to confirm their quiz details, using business contact information
        published by the pub. Any pub can ask to be removed from the directory.
      </p>
      <p>
        <strong className="text-chalk">Maps:</strong> the map is served by
        Mapbox, which receives your IP address in order to deliver map tiles.
      </p>
    </LegalPage>
  );
}
```

`app/cookies/page.tsx`:

```tsx
import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Cookies | Round Two",
  description: "What Round Two stores in your browser.",
  alternates: { canonical: "/cookies" },
};

export default function Cookies() {
  return (
    <LegalPage title="Cookies" updated="2026-08-02">
      <p>
        This page is a placeholder while the service is in development and will
        be replaced with a full cookie notice, and a consent banner, before any
        non-essential storage is used.
      </p>
      <p>
        <strong className="text-chalk">Today:</strong> Round Two sets no cookies
        of its own and runs no analytics.
      </p>
      <p>
        <strong className="text-chalk">Mapbox:</strong> the map library stores
        data in your browser to cache map tiles and remember its own state.
      </p>
    </LegalPage>
  );
}
```

`app/terms/page.tsx`:

```tsx
import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Terms | Round Two",
  description: "Terms of use for Round Two.",
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <LegalPage title="Terms" updated="2026-08-02">
      <p>
        This page is a placeholder while the service is in development and will
        be replaced with full terms of use.
      </p>
      <p>
        <strong className="text-chalk">Accuracy:</strong> we check listings with
        the pub and show you when each one was last confirmed, but quizzes get
        cancelled and details change. Check with the pub before travelling.
      </p>
      <p>
        <strong className="text-chalk">Corrections:</strong> if a listing is
        wrong, use the report link on the listing page.
      </p>
    </LegalPage>
  );
}
```

- [ ] **Step 5: Run everything**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all PASS, lint clean, build succeeds and lists `/privacy`, `/cookies`, `/terms`.

- [ ] **Step 6: Commit**

```bash
git add app components
git commit -m "feat: stub privacy, cookies and terms pages"
```

---

### Task 13: An internal link from `/` to each listing page

Right now nothing on `/` links to a listing page - cards open the overlay instead. A page reachable only from the sitemap is a page with no internal link equity, and the SEO work in Tasks 8–10 is worth much less without it.

**Files:**

- Modify: `components/ListingDetail.tsx`
- Modify: `components/__tests__/ListingDetail.test.tsx`

- [ ] **Step 1: Write the failing test**

Append to `components/__tests__/ListingDetail.test.tsx`, inside its existing top-level `describe`:

```tsx
it("links to the listing page, so the overlay is not a dead end for crawlers", () => {
  // The overlay does not change the URL, so without this link the listing
  // page has no inbound internal link at all.
  render(
    <ListingDetail venue={venue} distanceMiles={1.2} onClose={() => {}} />,
  );
  expect(screen.getByRole("link", { name: /full listing/i })).toHaveAttribute(
    "href",
    `/quiz/london/${venue.slug}/${venue.eventSlug}`,
  );
});
```

Use whatever fixture the existing tests in that file already bind to `venue`; if the fixture is a literal rather than a real row, add `eventSlug` to it.

- [ ] **Step 2: Run and watch it fail**

PowerShell:

```
npx vitest run components/__tests__/ListingDetail.test.tsx
```

Expected: FAIL - `Unable to find an accessible element with the role "link" and name /full listing/i`.

- [ ] **Step 3: Add the link**

In `components/ListingDetail.tsx`, add the imports:

```tsx
import Link from "next/link";
import { eventPath } from "@/lib/urls";
```

and place this immediately after the website link at `components/ListingDetail.tsx:119`, matching the surrounding link's classes:

```tsx
<Link
  href={eventPath(venue)}
  className="text-[12px] text-chalk-dim hover:text-chalk transition-colors"
>
  View full listing →
</Link>
```

- [ ] **Step 4: Run and watch it pass**

PowerShell:

```
npx vitest run components/__tests__/ListingDetail.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Full verification**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

Expected: everything green. Record the final test count in the PR.

- [ ] **Step 6: Manual pass over the running app**

PowerShell:

```
npm run dev
```

Walk every route and confirm:

- `/` - no ended quiz in the list, no "The Old Forge" pin
- `/` → open a card → "View full listing" → the three-segment URL
- `/quiz/london/the-foxed-badger-shoreditch` → 307 to `.../tuesday-quiz`
- `/quiz/london/the-brass-monkey-deptford` → chooser, both links work
- `/quiz/london/the-foxed-badger` → 308 to `/quiz/london/the-foxed-badger-shoreditch`, then 307 onward
- `/quiz/london/the-old-forge-peckham/tuesday-quiz` → 200 with the ended notice and nearby list
- `/sitemap.xml` → every listing, no `/admin`
- `/robots.txt` → `Disallow: /admin` and the sitemap line
- `/privacy`, `/cookies`, `/terms` → render

- [ ] **Step 7: Commit**

```bash
git add components
git commit -m "feat: link the overlay to the full listing page"
```

---

## Done when

- [ ] `/quiz/[city]/[venue]/[event]` renders every listing, ended included
- [ ] `/quiz/[city]/[venue]` 307s for one quiz and renders a chooser for two
- [ ] Retired venue slugs redirect permanently (308) rather than 404
- [ ] JSON-LD `Event` validates at validator.schema.org with zero errors
- [ ] Titles and descriptions are built from real data; unknown facts stay silent
- [ ] Canonicals on `/`, the chooser and every listing; the overlay adds no second indexable URL
- [ ] `sitemap.xml` and `robots.txt` generate from the dataset
- [ ] Ended quizzes are gone from `/` but keep their page and their sitemap entry
- [ ] `/privacy`, `/cookies`, `/terms` exist
- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run lint` and `npm run build` all clean

## Spec items already satisfied, not re-done here

- **"Themed nights are searchable"** (§4). `ThemeSchedule` already renders upcoming themes in the listing page's server HTML - it shipped in the §7 listing-content chunk - and Task 9 additionally carries the current night's theme into the JSON-LD `description`. Confirm the themes appear in view-source during Task 13's manual pass; if they only render client-side, that is a real defect and needs fixing before the PR.
- **Filters reflected in the URL on `/`** (§4). Done in the discovery work; `view` is not implemented yet and belongs with the Map/List/Split chunk.

## Deliberately not in this chunk

- Growing the dataset to ~50 venues and clustering pins at shared coordinates (the two Brass Monkey rows sit on one point - expected, and the clustering work belongs with the dataset chunk)
- `/themes/[theme]/[city]` - §4 calls it a later play, not Phase 1
- OG images
- Replacing the placeholder domain (needs a real one)
