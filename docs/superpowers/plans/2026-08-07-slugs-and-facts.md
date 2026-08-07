# Reserved Slugs + Three Listing Fields

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Close the last two unbuilt Phase-1 acceptance criteria - the reserved-slug list that protects the future landing-page namespace, and the three listing fields §7 and §9 added (`maxTeamSize`, `minAge`, `prize`).

**Architecture:** Two independent pieces sharing a branch because each is too small for its own cycle. They touch no common files beyond `lib/data.ts`, so do them in order and commit separately.

**Tech Stack:** TypeScript, Vitest + RTL, Next.js 16.

---

## Task 1: Reserved slug words

§6a: _"Venue, area and city slugs must never take: the seven day names, `quiz`, `meet`, `admin`, `themes`, `hosts`, `privacy`, `cookies`, `terms`, `api`, `bank-holidays`, and all holiday slugs. **Enforce this in the slug generator rather than assuming it.**"_

**Why it matters:** the landing pages deferred in §6a will live at `/[city]/[segment]` - `/london/tuesday`, `/london/shoreditch`. A venue or area whose slug is `tuesday` would collide with that namespace, and §7a forbids ever changing a slug once issued. The cost of getting this wrong is not a bug, it is a URL that can never be fixed.

**There is no slug generator in Phase 1** - slugs are hand-authored in `lib/data.ts`, and §7a says they are "generated once and stored, never derived at read time". So this task ships the guard and the assertion; the generator consumes it when it arrives.

**Files:**

- Create: `lib/reservedSlugs.ts`, `lib/__tests__/reservedSlugs.test.ts`
- Modify: `lib/__tests__/data.test.ts`

- [ ] **Step 1: Write the failing test**

`lib/__tests__/reservedSlugs.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { RESERVED_SLUGS, isReservedSlug } from "../reservedSlugs";
import { UK_HOLIDAYS } from "../holidays";

describe("isReservedSlug", () => {
  it("rejects every day name", () => {
    for (const day of [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ]) {
      expect(isReservedSlug(day), day).toBe(true);
    }
  });

  it("rejects the route words", () => {
    for (const word of [
      "quiz",
      "meet",
      "admin",
      "themes",
      "hosts",
      "privacy",
      "cookies",
      "terms",
      "api",
      "bank-holidays",
    ]) {
      expect(isReservedSlug(word), word).toBe(true);
    }
  });

  it("rejects a holiday slug", () => {
    expect(isReservedSlug("boxing-day")).toBe(true);
    expect(isReservedSlug("christmas-day")).toBe(true);
  });

  it("is case-insensitive, because a slug is lowercased on the way in", () => {
    expect(isReservedSlug("Tuesday")).toBe(true);
  });

  it("allows an ordinary venue slug", () => {
    expect(isReservedSlug("the-foxed-badger-shoreditch")).toBe(false);
    expect(isReservedSlug("shoreditch")).toBe(false);
  });

  it("only matches a whole segment, not a substring", () => {
    // 'the-quiz-house-camden' contains 'quiz' but could never collide with
    // /london/quiz - reserving it would rule out perfectly good pub names.
    expect(isReservedSlug("the-quiz-house-camden")).toBe(false);
    expect(isReservedSlug("sunday-league-tavern-brixton")).toBe(false);
  });
});

describe("the reserved list", () => {
  it("covers every holiday the calendar actually knows about", () => {
    // Derived, not hand-copied: a holiday added to lib/holidays.ts must not
    // silently become a legal venue slug.
    for (const h of UK_HOLIDAYS) {
      const slug = h.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      expect(RESERVED_SLUGS.has(slug), `${h.name} -> ${slug}`).toBe(true);
    }
  });
});
```

**Check `lib/holidays.ts`'s real export name and shape first** - `UK_HOLIDAYS` is an assumption. If the array is not exported, export it (it is mock data, not a secret) and say so.

- [ ] **Step 2: Run, watch it fail, then write `lib/reservedSlugs.ts`**

Build the set from three sources: the seven day names, the literal route words from §6a, and **holiday slugs derived from `lib/holidays.ts`** rather than hand-copied. `isReservedSlug` compares the whole slug, lowercased - a substring match would rule out legitimate names like `the-quiz-house-camden`.

- [ ] **Step 3: Assert it against the real dataset**

Add to `lib/__tests__/data.test.ts`:

```ts
describe("slugs and the reserved namespace", () => {
  it("never issues a venue slug that would collide with a landing page", () => {
    // §6a: /[city]/[segment] is reserved for the deferred landing pages, and
    // §7a forbids ever changing a slug once issued - so a collision here is
    // not a bug, it is a URL that can never be fixed.
    for (const v of allVenues()) {
      expect(isReservedSlug(v.slug), v.slug).toBe(false);
    }
  });

  it("never issues a colliding AREA slug either", () => {
    // Areas become /london/shoreditch in the same namespace.
    for (const v of allVenues()) {
      const areaSlug = v.area
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      expect(isReservedSlug(areaSlug), `${v.area} -> ${areaSlug}`).toBe(false);
    }
  });

  it("never issues a colliding city slug", () => {
    for (const v of allVenues()) {
      expect(isReservedSlug(v.city.toLowerCase()), v.city).toBe(false);
    }
  });
});
```

If any of these fail, **the data is wrong, not the test** - rename the venue or area and say which.

- [ ] **Step 4: Verify and commit**

```
npx vitest run --fileParallelism=false
npx tsc --noEmit
npm run lint
```

```bash
git commit -am "feat: reserve slug words for the landing-page namespace"
```

---

## Task 2: `maxTeamSize`, `minAge`, `prize`

§9 declares them; §7's facts grid lists them.

**The one judgement call, already made - implement it, don't re-litigate.** §7 line 130 says both _"age limit (only when one is stated)"_ and _"rows for null values render as 'not confirmed'"_. Those pull against each other. §9's own field comment settles it:

```ts
minAge: number | null; // 18 = over-18s only; null = no stated limit
```

`null` there means **there is no limit**, not **we failed to find out**. So:

| field         | null means          | renders when null               |
| ------------- | ------------------- | ------------------------------- |
| `maxTeamSize` | unknown             | "Max team size not confirmed"   |
| `prize`       | unknown             | "Prize not confirmed"           |
| `minAge`      | **no limit exists** | **nothing - the row is hidden** |

This is the same distinction §7a already draws for themes: _"A missing theme renders as nothing - never 'not confirmed' - because absence of a theme isn't missing data."_ Most pubs have no age limit, so "Age limit: not confirmed" would invent a gap that isn't there.

**Files:**

- Modify: `lib/types.ts`, `lib/data.ts`
- Modify: `components/ListingDetail.tsx`, `components/__tests__/ListingDetail.test.tsx`
- Modify: `lib/__tests__/data.test.ts`

- [ ] **Step 1: Write the failing tests**

Data coverage, in `lib/__tests__/data.test.ts`:

```ts
describe("the three §9 facts fields", () => {
  const all = () => allVenues();

  it("has venues with and without a known max team size", () => {
    expect(all().some((v) => typeof v.maxTeamSize === "number")).toBe(true);
    expect(all().some((v) => v.maxTeamSize === null)).toBe(true);
  });

  it("has venues with and without a known prize", () => {
    expect(all().some((v) => typeof v.prize === "string")).toBe(true);
    expect(all().some((v) => v.prize === null)).toBe(true);
  });

  it("has at least one venue with a stated age limit, and many without", () => {
    // Both paths need building: the row renders for the few that state one and
    // is absent for everyone else.
    expect(all().some((v) => typeof v.minAge === "number")).toBe(true);
    expect(all().some((v) => v.minAge === null)).toBe(true);
  });

  it("states a plausible age limit where it states one at all", () => {
    for (const v of all()) {
      if (v.minAge === null) continue;
      expect(v.minAge, v.slug).toBeGreaterThanOrEqual(18);
      expect(v.minAge, v.slug).toBeLessThanOrEqual(21);
    }
  });

  it("keeps max team size a sane number", () => {
    for (const v of all()) {
      if (v.maxTeamSize === null) continue;
      expect(v.maxTeamSize, v.slug).toBeGreaterThan(1);
      expect(v.maxTeamSize, v.slug).toBeLessThanOrEqual(12);
    }
  });
});
```

Rendering, in `components/__tests__/ListingDetail.test.tsx`:

```tsx
it("shows a known max team size and prize", () => {
  /* … */
});

it('says "not confirmed" for an unknown max team size', () => {
  /* … */
});

it('says "not confirmed" for an unknown prize', () => {
  /* … */
});

it("shows an age limit when one is stated", () => {
  /* … */
});

it("renders NO age-limit row when there is no stated limit", () => {
  // §7a's theme rule applied to age: absence is a fact, not a gap. Most pubs
  // have no limit, so "Age limit: not confirmed" would invent one.
  // Assert the LABEL is absent, not just the value.
});
```

Follow the file's existing conventions for building a venue - read it first.

- [ ] **Step 2: Add the fields**

`lib/types.ts`, after `bookingRequired`, with comments carrying the null semantics - especially `minAge`, since it is the one that differs:

```ts
/** Largest team the pub allows. null = unknown. */
maxTeamSize: number | null;
/** 18 = over-18s only. null = **no stated limit**, which is the norm - so
 *  this renders as nothing rather than "not confirmed" (§7a: absence is not
 *  the same as missing data). */
minAge: number | null;
/** Free text as captured: '£50 bar tab', 'rollover jackpot'. null = unknown. */
prize: string | null;
```

- [ ] **Step 3: Populate the data**

All three are required (not optional) on `TriviaVenue`, so **every one of the ~50 rows needs all three** - most as `null`. Aim for roughly:

- `maxTeamSize` on ~60% of rows, `null` on the rest
- `prize` on ~50%, `null` on the rest
- `minAge` on **2–3 rows only** (`18`), `null` everywhere else - a stated age limit is genuinely rare

Where a row's `headlineNote` or `generalNotes` already mentions a team size or prize, make the field agree with it. Report any you had to reconcile.

**Edit with the Write/Edit tools, never a shell heredoc** - that has produced `Â£` mojibake before. Read the file back and confirm every `£`.

- [ ] **Step 4: Render them**

In `components/ListingDetail.tsx` the facts grid is built from a `fields` array. §7's order is: night + frequency, start time, entry fee, booking, **max team size, age limit, prize**, host. Insert the three in that position - §7 says "Fixed rows, consistent every time" and forbids reordering per listing.

`FactValue` already handles the null → "not confirmed" case. **The age-limit row is different**: filter it out of the array entirely when `minAge === null`, rather than passing null to `FactValue`.

- [ ] **Step 5: Verify**

```
npx vitest run --fileParallelism=false
npx tsc --noEmit
npm run lint
npm run build
```

Then run the app and confirm on a real listing page: a venue with all three shows all three; a venue with none shows "not confirmed" twice and **no age row at all**. Report which venues you checked and what you saw.

- [ ] **Step 6: Commit**

```bash
git commit -am "feat: add max team size, age limit and prize to listings"
```

---

## Task 3: Tick the spec

- [ ] Tick §11's slug-generator line and note that Phase 1 ships the guard and the dataset assertion, the generator consuming it when it exists.
- [ ] Tick §11's "listing detail shows all MVP fields" line if the three new fields complete it.
- [ ] Commit: `docs: tick the reserved-slug and facts criteria`

---

## Done when

- [ ] No venue, area or city slug in the dataset collides with a reserved word
- [ ] Holiday slugs are derived from `lib/holidays.ts`, not hand-copied
- [ ] `maxTeamSize` and `prize` render "not confirmed" when unknown
- [ ] The age-limit row is **absent** when no limit is stated, not "not confirmed"
- [ ] The facts grid follows §7's fixed order
- [ ] `npx vitest run --fileParallelism=false`, `npx tsc --noEmit`, `npm run lint`, `npm run build` all clean

## Not in this chunk

- The slug _generator_ itself - there is nothing to generate from until scraping exists
- `seo-landing-pages-spec.md` and the landing pages - deferred by §6a, and the spec file does not exist
- Restoring §5 - the user has declined it; the dangling `(§5)` references in §3 and §7 stay for now
