# §7a Accuracy Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop the UI stating things it can't back up - render unknown fields as unknown, decay confirmation strength with age, keep ended quizzes at their URL, and disambiguate duplicate pub names.

**Architecture:** Build spec §7a says "the natural implementation of each of these is subtly dishonest". Each rule becomes a pure, date-driven derivation rather than a stored flag: `lib/trust.ts` computes freshness from a timestamp so it cannot rot, nullable fields render a distinct "not confirmed" state rather than defaulting, and `status: 'ended'` serves a real page rather than a 404. All of it runs on mock data via `lib/data.ts`.

**Tech Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Vitest + React Testing Library

---

## Decisions locked before this plan

| Question                       | Decision                                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tonight label after start time | **Stays "On tonight" all day**, flips at midnight. §7a's "Started 8:00pm" rule was rejected and the spec amended in `99c9ac4`. Nothing to build - `lib/occurrence.ts` is already date-only. |
| City                           | **London.** Spec realigned to the code in `99c9ac4`.                                                                                                                                        |
| Sequence                       | §7a first, so the ~50-venue dataset is authored once against the final shape.                                                                                                               |

**Out of scope, deliberately:** the `/quiz/[city]/[venue]/[event]` route restructure, `eventSlug`, `venue_slug_aliases` + redirects, `headlineNote`, view modes, `StatusStrip`, `HolidayBanner`, `ReportIssueForm`, JSON-LD/sitemap/robots, and growing the dataset to ~50. Task 7 lands the _slug rule_ (area always included) because the data model needs it, but the redirect behaviour needs the route and belongs with it.

**Themes: model now, render later.** Task 1b migrates `exceptions[]` to `occurrences[]` with all four kinds, because it rewrites the same types, mock data and tests as the rest of this plan - splitting it would mean migrating the dataset twice. But themes _surface_ in the status strip and the upcoming-themes list, which are §7 content-hierarchy work explicitly excluded here. So this plan makes `themed` and `special` rows exist, be type-safe, and correctly not affect scheduling or trust; displaying them is the next plan's job.

---

## The blocker Task 1 exists to clear

Verification dates are currently display strings with no year:

```ts
verification: { source: 'pub', foundDate: '2 Apr', emailDate: '5 Apr', confirmedDate: '12 Jun' }
```

§7a requires deriving fresh / ageing / stale from _how old_ a confirmation is. That is impossible from `'12 Jun'` - there is no year, and parsing a localised display string is the wrong direction anyway. §9's own preamble already says these map to `last_confirmed_at` and `last_scraped_at`, so the fix is ISO storage plus a display formatter. Every later task depends on it.

---

## File Structure

```
lib/
  types.ts          # MODIFY: ISO verification dates, nullable fields, status
  trust.ts          # CREATE: confirmationState() + formatBadgeDate()
  data.ts           # MODIFY: ISO dates, nulls, ended + stale + duplicate venues
  nearby.ts         # CREATE: nearestLive() for the ended-quiz page
  __tests__/trust.test.ts    # CREATE
  __tests__/nearby.test.ts   # CREATE

components/
  TrustPill.tsx     # MODIFY: three freshness states
  TrustStamp.tsx    # MODIFY: three freshness states
  VerificationTrail.tsx # MODIFY: formatted ISO dates
  FactValue.tsx     # CREATE: the unknown/known/explicit-negative renderer
  ListingDetail.tsx # MODIFY: use FactValue; show full address
  EndedNotice.tsx   # CREATE: ended-quiz state + nearby alternatives
  VenueCard.tsx     # MODIFY: street escalation on visible name collision
  ResultList.tsx    # MODIFY: detect collisions, pass the flag down

app/quiz/[city]/[slug]/page.tsx  # MODIFY: serve ended state, never 404 for ended
```

---

## Task 1: ISO verification dates

**Files:**

- Modify: `lib/types.ts`, `lib/data.ts`
- Create: `lib/trust.ts`, `lib/__tests__/trust.test.ts`
- Modify: `components/TrustPill.tsx`, `TrustStamp.tsx`, `VerificationTrail.tsx`, `VenueCard.tsx` and their tests

- [ ] **Step 1: Write the failing formatter test**

Create `lib/__tests__/trust.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { formatBadgeDate } from "../trust";

describe("formatBadgeDate", () => {
  it("formats an ISO date as a short badge date", () => {
    expect(formatBadgeDate("2026-06-12")).toBe("12 Jun");
  });

  it("does not zero-pad the day", () => {
    expect(formatBadgeDate("2026-04-02")).toBe("2 Apr");
  });

  it("returns null for a missing date", () => {
    expect(formatBadgeDate(null)).toBeNull();
  });
});
```

- [ ] **Step 2: Run - expect FAIL**

`npm run test:run -- lib/__tests__/trust.test.ts` → `Cannot find module '../trust'`

- [ ] **Step 3: Create `lib/trust.ts`**

```ts
import { parseISODate, formatShort } from "./dates";

/** '2026-06-12' → '12 Jun'. Null in, null out - an absent date is not an error. */
export function formatBadgeDate(iso: string | null): string | null {
  if (!iso) return null;
  // formatShort gives 'Fri 12 Jun'; the badge wants only the day and month.
  return formatShort(parseISODate(iso)).split(" ").slice(1).join(" ");
}
```

- [ ] **Step 4: Run - expect PASS** (3 tests)

- [ ] **Step 5: Change the `Verification` type**

In `lib/types.ts`, replace `Verification`:

```ts
export interface Verification {
  source: VerificationSource;
  /** ISO 'YYYY-MM-DD'. Maps to `last_scraped_at`. */
  foundDate: string;
  /** ISO 'YYYY-MM-DD'. Date the pub was emailed. */
  emailDate: string;
  /** ISO 'YYYY-MM-DD', or null when never confirmed by reply.
   *  Maps to `last_confirmed_at`. Stored as a date, never as a
   *  precomputed freshness flag - see lib/trust.ts. */
  confirmedDate: string | null;
}
```

- [ ] **Step 6: Convert every mock date in `lib/data.ts`**

All nine existing venues use 2026 dates. Convert as follows, and change every `confirmedDate: ''` to `confirmedDate: null`:

| Was        | Becomes        |
| ---------- | -------------- |
| `'2 Apr'`  | `'2026-04-02'` |
| `'5 Apr'`  | `'2026-04-05'` |
| `'12 Jun'` | `'2026-06-12'` |
| `'10 Mar'` | `'2026-03-10'` |
| `'12 Mar'` | `'2026-03-12'` |
| `'1 Jun'`  | `'2026-06-01'` |
| `'1 Mar'`  | `'2026-03-01'` |
| `'3 Mar'`  | `'2026-03-03'` |
| `'15 May'` | `'2026-05-15'` |
| `'15 Mar'` | `'2026-03-15'` |
| `'17 Mar'` | `'2026-03-17'` |
| `'8 Jun'`  | `'2026-06-08'` |
| `'20 Mar'` | `'2026-03-20'` |
| `'22 Mar'` | `'2026-03-22'` |
| `'5 Apr'`  | `'2026-04-05'` |
| `'7 Apr'`  | `'2026-04-07'` |
| `'20 May'` | `'2026-05-20'` |
| `'12 Apr'` | `'2026-04-12'` |
| `'14 Apr'` | `'2026-04-14'` |
| `'18 Apr'` | `'2026-04-18'` |
| `'20 Apr'` | `'2026-04-20'` |

- [ ] **Step 7: Format at the render boundary**

Components currently interpolate the raw string. Each must now call `formatBadgeDate`.

`components/TrustStamp.tsx` - replace the `<p>` body:

```tsx
<p className="text-[12px] text-chalk-dim mt-0.5">
  {isConfirmed
    ? `Confirmed by reply · ${formatBadgeDate(verification.confirmedDate)}`
    : `Awaiting pub reply · since ${formatBadgeDate(verification.foundDate)}`}
</p>
```

and add `import { formatBadgeDate } from '@/lib/trust';`.

`components/VenueCard.tsx` - the `date` prop passed to `TrustPill`:

```tsx
<TrustPill
  source={venue.verification.source}
  date={
    formatBadgeDate(
      venue.verification.source === "pub"
        ? venue.verification.confirmedDate
        : venue.verification.foundDate,
    )!
  }
/>
```

`components/VerificationTrail.tsx` - wrap the three date interpolations in `formatBadgeDate(...)`.

- [ ] **Step 8: Update the test fixtures**

Every component test with a `verification` literal (`VenueCard`, `ListingDetail`, `ResultList`, `TrustStamp`, `VerificationTrail`, `HomeClient`) needs ISO dates. Their existing assertions on `/12 Jun/` still hold, because the components now format for display.

- [ ] **Step 9: Run the full suite, typecheck, lint**

```bash
npm run test:run
npx tsc --noEmit
npm run lint
```

All must pass. Note: run tests via PowerShell - the Bash shell intermittently throws a spurious `TypeError: Cannot read properties of undefined (reading 'config')` that fails every file at once.

- [ ] **Step 10: Commit**

```bash
git add lib/types.ts lib/trust.ts lib/data.ts lib/__tests__/trust.test.ts components app
git commit -m "refactor: store verification dates as ISO, format at render"
```

---

## Task 1b: `exceptions[]` → `occurrences[]`

`schema.sql` now defines **`event_occurrences`** - one optional row per specific date answering "is there anything to say about this particular night?", keyed `unique (event_id, occurrence_date)`. **One table, not two**, because cancellations, moves and rotating themes share that access pattern exactly; splitting them would duplicate it.

The distinction that matters in code: `cancelled` and `moved` change **when the quiz runs**. `themed` and `special` change **what there is to say about it** and must not touch scheduling at all.

`schema.sql:313-316` is emphatic that a theme is low-stakes content, not a verification signal - themed rows must never decay the trust badge, trigger a confirmation cycle, or make a listing look stale, and **absence of a theme is not "unknown"**. That last point is the one likely to be got wrong here, because Task 4 is simultaneously teaching the codebase to render absence as "not confirmed". Themes are the exception to that rule.

**Files:**

- Modify: `lib/types.ts`, `lib/occurrence.ts`, `lib/data.ts`
- Modify: `lib/__tests__/occurrence.test.ts`, `lib/__tests__/data.test.ts`
- Modify: `components/ExceptionNotice.tsx` + its test

- [ ] **Step 1: Replace the type**

In `lib/types.ts`, rename `EventException` to `EventOccurrence` and widen it. Keep it a discriminated union, mirroring which columns the SQL actually populates per kind - a `moved` row cannot exist without a `newDate`, and a `themed` row must carry a theme:

```ts
/** A per-date overlay on the recurring pattern - mirrors `event_occurrences`.
 *  `cancelled` and `moved` change WHEN the quiz runs; `themed` and `special`
 *  only change what there is to say about it. */
export type EventOccurrence =
  | { date: string; kind: "cancelled"; note?: string }
  | {
      date: string;
      kind: "moved";
      newDate: string;
      newTime?: string;
      note?: string;
    }
  | { date: string; kind: "themed"; theme: string; note?: string }
  | { date: string; kind: "special"; note: string; theme?: string };
```

On `TriviaVenue`, rename the field and add the published cycle:

```ts
  occurrences?: EventOccurrence[];
  /** Published rotation, e.g. 'Rotates: music, film, general'. Maps to
   *  `trivia_events.theme_rotation`. Distinct from dated themes: this is the
   *  pattern, those are specific nights. */
  themeRotation?: string;
```

- [ ] **Step 2: Write the failing engine tests**

Append to `lib/__tests__/occurrence.test.ts`:

```ts
describe("nextOccurrence - themed and special do not affect scheduling", () => {
  it("returns the themed night itself, not the one after", () => {
    const v = venue({
      occurrences: [{ date: "2026-07-21", kind: "themed", theme: "90s music" }],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
    expect(occ.isTonight).toBe(true);
  });

  it("attaches the theme as an overlay", () => {
    const v = venue({
      occurrences: [{ date: "2026-07-21", kind: "themed", theme: "90s music" }],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(occ.overlay?.kind).toBe("themed");
    expect(occ.overlay?.kind === "themed" && occ.overlay.theme).toBe(
      "90s music",
    );
  });

  it("does not move a special night", () => {
    const v = venue({
      occurrences: [
        { date: "2026-07-21", kind: "special", note: "Charity night" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
    expect(occ.overlay?.note).toBe("Charity night");
  });

  it("keeps the venue start time for a themed night", () => {
    const v = venue({
      occurrences: [{ date: "2026-07-21", kind: "themed", theme: "Film" }],
    });
    expect(nextOccurrence(v, at("2026-07-21"))!.time).toBe("8:00pm");
  });

  it("drops a past-dated theme silently", () => {
    // The engine only looks forward, so yesterday's theme can never surface.
    const v = venue({
      occurrences: [{ date: "2026-07-14", kind: "themed", theme: "Old news" }],
    });
    expect(nextOccurrence(v, at("2026-07-21"))!.overlay).toBeUndefined();
  });

  it("still cancels and still moves", () => {
    const cancelled = venue({
      occurrences: [{ date: "2026-07-21", kind: "cancelled" }],
    });
    expect(toISODate(nextOccurrence(cancelled, at("2026-07-21"))!.date)).toBe(
      "2026-07-28",
    );

    const moved = venue({
      occurrences: [
        { date: "2026-07-21", kind: "moved", newDate: "2026-07-23" },
      ],
    });
    expect(toISODate(nextOccurrence(moved, at("2026-07-21"))!.date)).toBe(
      "2026-07-23",
    );
  });
});
```

- [ ] **Step 3: Run - expect FAIL** (`occurrences` is not a property of `TriviaVenue`; `overlay` is not on `Occurrence`)

- [ ] **Step 4: Update `lib/occurrence.ts`**

Rename the `Occurrence.exception` field to `overlay` - it is no longer only exceptional:

```ts
  /** The per-date row for this night, if any: a theme, a special, or the
   *  cancellation/move that pushed us here. */
  overlay?: EventOccurrence;
```

Rename `exceptionFor` to `overlayFor` and read `venue.occurrences`. In the loop, only the scheduling kinds branch - `themed` and `special` fall straight through to the return, which is the whole point:

```ts
const overlay = overlayFor(venue, candidate);

// Only 'cancelled' removes a night.
if (overlay?.kind === "cancelled") {
  skippedBy ??= overlay;
  continue;
}

let date = candidate;
let time = venue.startTime;

// Only 'moved' relocates one. 'themed' and 'special' deliberately do
// neither - they annotate the night the pattern already produced.
if (overlay?.kind === "moved") {
  const moved = parseISODate(overlay.newDate);
  if (dayDiff(start, moved) < 0) {
    skippedBy ??= overlay;
    continue;
  }
  date = moved;
  if (overlay.newTime) time = overlay.newTime;
}
```

and return `overlay: overlay ?? skippedBy`.

- [ ] **Step 5: Run - expect PASS**

- [ ] **Step 6: Update `ExceptionNotice` for the wider type**

It renders schedule changes only. Give it an `EventOccurrence` prop and render nothing for a theme - a theme is not a schedule change, and per `schema.sql:316` its absence is not "unknown":

```tsx
export default function ExceptionNotice({ occurrence }: Props) {
  // Themes are content, surfaced elsewhere; this component is for schedule
  // changes. Rendering nothing is correct, not a missing state.
  if (occurrence.kind === "themed") return null;
  // ...existing cancelled/moved rendering, with `special` using its note
}
```

Update its test for the renamed prop and add a case asserting `themed` renders nothing.

- [ ] **Step 7: Rename the field across the data and tests**

`exceptions:` becomes `occurrences:` on every venue in `lib/data.ts`, and in the `lib/__tests__/data.test.ts` coverage tests that read `v.exceptions`.

- [ ] **Step 8: Full suite, typecheck, lint. Commit**

```bash
git add lib components
git commit -m "refactor: unify schedule changes and themes as per-date occurrences"
```

---

## Task 2: Confirmation staleness

Per §7a a badge reading "Checked with the pub · 12 Jun" looks equally authoritative at six weeks and sixteen months. It shouldn't.

**Files:**

- Modify: `lib/trust.ts`, `lib/__tests__/trust.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to `lib/__tests__/trust.test.ts`:

```ts
import { confirmationState } from "../trust";
import type { Verification } from "../types";

const pub = (confirmedDate: string | null): Verification => ({
  source: "pub",
  foundDate: "2026-01-05",
  emailDate: "2026-01-07",
  confirmedDate,
});
const web = (foundDate: string): Verification => ({
  source: "website",
  foundDate,
  emailDate: foundDate,
  confirmedDate: null,
});
const now = new Date(2026, 6, 21); // 21 Jul 2026

describe("confirmationState", () => {
  it("is fresh under 3 months", () => {
    expect(confirmationState(pub("2026-06-12"), now).age).toBe("fresh");
  });

  it("is ageing between 3 and 6 months", () => {
    expect(confirmationState(pub("2026-03-01"), now).age).toBe("ageing");
  });

  it("is stale beyond 6 months", () => {
    expect(confirmationState(pub("2025-09-01"), now).age).toBe("stale");
  });

  it("ages a website listing from its scrape date", () => {
    expect(confirmationState(web("2025-08-01"), now).age).toBe("stale");
  });

  it("reports the date it derived the age from", () => {
    expect(confirmationState(pub("2026-06-12"), now).date).toBe("2026-06-12");
    expect(confirmationState(web("2026-06-12"), now).date).toBe("2026-06-12");
  });

  it("treats an unconfirmed pub listing as website-sourced for ageing", () => {
    // No reply yet, so the only date we have is the scrape.
    const v: Verification = { ...pub(null), foundDate: "2025-08-01" };
    expect(confirmationState(v, now).date).toBe("2025-08-01");
  });

  it("is exactly on the boundary at 3 months", () => {
    expect(confirmationState(pub("2026-04-21"), now).age).toBe("ageing");
  });
});
```

- [ ] **Step 2: Run - expect FAIL** (`confirmationState` not exported)

- [ ] **Step 3: Implement**

Append to `lib/trust.ts`:

```ts
import type { Verification } from "./types";
import { startOfLocalDay, dayDiff } from "./dates";

export type ConfirmationAge = "fresh" | "ageing" | "stale";

export interface ConfirmationState {
  age: ConfirmationAge;
  /** The ISO date the age was derived from. */
  date: string;
  /** True only when a real pub reply backs this listing. */
  confirmedByPub: boolean;
}

// Roughly 3 and 6 months. Days rather than calendar months: the exact
// boundary does not matter, and day arithmetic has no edge cases.
const AGEING_AFTER_DAYS = 91;
const STALE_AFTER_DAYS = 182;

/**
 * How much weight a listing's confirmation still carries.
 *
 * Derived from the date every time, never stored: a stored "fresh" flag is
 * true the day it is written and quietly wrong forever after.
 */
export function confirmationState(
  v: Verification,
  now: Date,
): ConfirmationState {
  // A pub reply is the strong signal; without one, the scrape date is all we have.
  const confirmedByPub = v.source === "pub" && v.confirmedDate !== null;
  const date = confirmedByPub ? v.confirmedDate! : v.foundDate;

  const days = dayDiff(parseISODate(date), startOfLocalDay(now));
  const age: ConfirmationAge =
    days >= STALE_AFTER_DAYS
      ? "stale"
      : days >= AGEING_AFTER_DAYS
        ? "ageing"
        : "fresh";

  return { age, date, confirmedByPub };
}
```

- [ ] **Step 4: Run - expect PASS** (10 tests in the file)

- [ ] **Step 5: Commit**

```bash
git add lib/trust.ts lib/__tests__/trust.test.ts
git commit -m "feat: derive confirmation staleness from date"
```

---

## Task 3: Render the three freshness states

**Files:**

- Modify: `components/TrustPill.tsx`, `components/TrustStamp.tsx`
- Modify: their test files

- [ ] **Step 1: Write the failing tests**

Append to `components/__tests__/TrustPill.test.tsx`:

```tsx
describe("TrustPill - staleness", () => {
  it("shows a stale pub confirmation as demoted, not as a fresh seal", () => {
    const { container } = render(
      <TrustPill source="pub" date="12 Jun" age="stale" />,
    );
    expect(screen.getByText(/last confirmed/i)).toBeInTheDocument();
    // Demoted to roughly website-level trust: no solid confirmed border.
    expect((container.firstChild as HTMLElement).className).not.toMatch(
      /border-confirmed/,
    );
  });

  it("keeps the full seal when fresh", () => {
    const { container } = render(
      <TrustPill source="pub" date="12 Jun" age="fresh" />,
    );
    expect(screen.getByText(/checked with pub/i)).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).className).toMatch(
      /border-confirmed/,
    );
  });

  it("mutes an ageing confirmation but keeps the wording", () => {
    render(<TrustPill source="pub" date="1 Mar" age="ageing" />);
    expect(screen.getByText(/checked with pub/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run - expect FAIL** (`age` is not a prop)

- [ ] **Step 3: Implement `components/TrustPill.tsx`**

```tsx
import type { VerificationSource } from "@/lib/types";
import type { ConfirmationAge } from "@/lib/trust";

interface Props {
  source: VerificationSource;
  date: string;
  age?: ConfirmationAge;
}

export default function TrustPill({ source, date, age = "fresh" }: Props) {
  // A stale pub confirmation is demoted to roughly website-level trust: the
  // reply happened, but it is too old to still assert as current fact.
  const stale = age === "stale";
  const isConfirmed = source === "pub" && !stale;

  const label = stale
    ? `Last confirmed ${date} - checking again soon`
    : isConfirmed
      ? `Checked with pub · ${date}`
      : `From pub's site · ${date}`;

  return (
    <span
      className={[
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-[0.3px] border whitespace-nowrap",
        isConfirmed
          ? "bg-confirmed/15 border-confirmed text-confirmed"
          : "bg-website/10 border-dashed border-website text-website",
        age === "ageing" ? "opacity-75" : "",
      ].join(" ")}
    >
      <span
        className={[
          "w-1.5 h-1.5 rounded-full flex-shrink-0",
          isConfirmed ? "bg-confirmed" : "bg-website",
        ].join(" ")}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
```

- [ ] **Step 4: Apply the same three states to `TrustStamp.tsx`**

Add an `age` prop with the same default, demote to the dashed treatment when `stale`, apply `opacity-75` when `ageing`, and use the copy `Last confirmed {date} - checking again soon` in the stale case.

- [ ] **Step 5: Pass `age` from the call sites**

`VenueCard` and `ListingDetail` both compute it:

```tsx
const trust = confirmationState(venue.verification, new Date());
```

and pass `age={trust.age}`. Both are already client components computing time-dependent values behind `useMounted`; reuse that guard so a statically generated page cannot bake a freshness state into its HTML.

- [ ] **Step 6: Run the full suite - expect PASS**

- [ ] **Step 7: Commit**

```bash
git add components lib
git commit -m "feat: demote stale confirmations in the trust badges"
```

---

## Task 4: Unknown ≠ absent ≠ free

§7a calls this "the most likely accidental bug in the build". Rendering a null fee as "Free entry" is exactly the confident-but-wrong data the product exists to eliminate.

**Files:**

- Modify: `lib/types.ts`, `lib/data.ts`
- Create: `components/FactValue.tsx`, `components/__tests__/FactValue.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `components/__tests__/FactValue.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import FactValue from "../FactValue";

describe("FactValue", () => {
  it("renders a known value", () => {
    render(<FactValue label="Entry" value="£2 per person" />);
    expect(screen.getByText("£2 per person")).toBeInTheDocument();
  });

  it("renders an explicit negative as a real answer", () => {
    render(<FactValue label="Entry" value="Free entry" />);
    expect(screen.getByText("Free entry")).toBeInTheDocument();
    expect(screen.queryByText(/not confirmed/i)).not.toBeInTheDocument();
  });

  it('renders null as "not confirmed", never as free or absent', () => {
    render(<FactValue label="Entry" value={null} />);
    expect(screen.getByText(/entry not confirmed/i)).toBeInTheDocument();
  });

  it("marks the unknown state up differently from a known one", () => {
    const { container } = render(<FactValue label="Entry" value={null} />);
    expect(container.querySelector('[data-unknown="true"]')).not.toBeNull();
  });

  it("does not mark a known value as unknown", () => {
    const { container } = render(
      <FactValue label="Entry" value="Free entry" />,
    );
    expect(container.querySelector('[data-unknown="true"]')).toBeNull();
  });
});
```

- [ ] **Step 2: Run - expect FAIL**

- [ ] **Step 3: Create `components/FactValue.tsx`**

```tsx
interface Props {
  label: string;
  value: string | null;
  accent?: boolean;
}

/**
 * The three states of an optional field, per build spec §7a.
 *
 * A known value and an explicit negative ("Free entry") are both answers and
 * render as such. Null means we do not know, and must say so - defaulting it
 * to the friendly-sounding option is the exact dishonesty this product exists
 * to eliminate.
 */
export default function FactValue({ label, value, accent }: Props) {
  if (value === null) {
    return (
      <p
        data-unknown="true"
        className="text-[13px] font-medium text-chalk-dim italic"
      >
        {label} not confirmed
      </p>
    );
  }

  return (
    <p
      className={[
        "text-[13px] font-medium",
        accent ? "text-brass" : "text-chalk",
      ].join(" ")}
    >
      {value}
    </p>
  );
}
```

- [ ] **Step 4: Run - expect PASS** (5 tests)

- [ ] **Step 5: Make the fields nullable**

In `lib/types.ts`, within `TriviaVenue`:

```ts
entryFeeRaw: string | null; // null = UNKNOWN. 'Free entry' is a known
// value, not a null.
bookingRequired: boolean | null; // null = unknown
host: string | null; // null = unknown
generalNotes: string | null; // null = unknown
```

- [ ] **Step 6: Use `FactValue` in `ListingDetail`**

Replace the fields grid so each cell renders `<FactValue />`, and derive booking as:

```tsx
    { label: 'Booking', value:
        venue.bookingRequired === null ? null
        : venue.bookingRequired ? 'Required' : 'Not required' },
```

Render "Good to know" only when `generalNotes !== null`.

- [ ] **Step 7: Run the full suite, typecheck, lint, commit**

```bash
git add lib components
git commit -m "feat: render unknown fields as unknown, never as free or absent"
```

---

## Task 5: Ended quizzes keep their page

**Files:**

- Modify: `lib/types.ts`, `lib/data.ts`, `app/quiz/[city]/[slug]/page.tsx`
- Create: `lib/nearby.ts`, `lib/__tests__/nearby.test.ts`
- Create: `components/EndedNotice.tsx`, `components/__tests__/EndedNotice.test.tsx`

- [ ] **Step 1: Add `status` to the type**

```ts
/** 'ended' serves the ended-quiz page rather than a 404 - see §7a. */
status: "live" | "ended";
```

Add `status: 'live'` to all ten existing venues.

- [ ] **Step 2: Write the failing `nearby` tests**

Create `lib/__tests__/nearby.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { nearestLive } from "../nearby";
import { getVenueBySlug } from "../data";

describe("nearestLive", () => {
  it("returns the closest live venues to the given one", () => {
    const from = getVenueBySlug("london", "foxed-badger")!;
    const results = nearestLive(from, 3);
    expect(results).toHaveLength(3);
    expect(results.every((v) => v.status === "live")).toBe(true);
  });

  it("never includes the venue itself", () => {
    const from = getVenueBySlug("london", "foxed-badger")!;
    expect(nearestLive(from, 5).some((v) => v.id === from.id)).toBe(false);
  });

  it("orders by ascending distance", () => {
    const from = getVenueBySlug("london", "foxed-badger")!;
    const d = nearestLive(from, 5).map((v) => v._distanceMiles);
    for (let i = 1; i < d.length; i++)
      expect(d[i]).toBeGreaterThanOrEqual(d[i - 1]!);
  });

  it("excludes ended venues from the alternatives", () => {
    const ended = getVenueBySlug("london", "the-old-forge")!;
    expect(nearestLive(ended, 10).some((v) => v.status === "ended")).toBe(
      false,
    );
  });
});
```

- [ ] **Step 3: Run - expect FAIL**

- [ ] **Step 4: Create `lib/nearby.ts`**

```ts
import type { TriviaVenue } from "./types";
import { getVenues } from "./data";
import { haversineKm, kmToMiles } from "./geo";

export type NearbyVenue = TriviaVenue & { _distanceMiles: number };

/**
 * The closest still-running quizzes to a given venue.
 *
 * Distance is measured from that venue, not from the user's origin: someone
 * landing on an ended listing wants what is near *that pub*.
 */
export function nearestLive(from: TriviaVenue, limit: number): NearbyVenue[] {
  return getVenues({ within: Infinity })
    .filter((v) => v.id !== from.id && v.status === "live")
    .map((v) => ({
      ...v,
      _distanceMiles: kmToMiles(haversineKm(from.lat, from.lng, v.lat, v.lng)),
    }))
    .sort((a, b) => a._distanceMiles - b._distanceMiles)
    .slice(0, limit);
}
```

- [ ] **Step 5: Run - expect PASS** once the ended venue from Task 8 exists. If Task 8 has not run yet, add the ended venue now (see Task 8, venue `the-old-forge`) - this task depends on it.

- [ ] **Step 6: Write the failing `EndedNotice` test**

Create `components/__tests__/EndedNotice.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import EndedNotice from "../EndedNotice";
import { getVenueBySlug } from "@/lib/data";

const ended = getVenueBySlug("london", "the-old-forge")!;

describe("EndedNotice", () => {
  it("states plainly that the quiz has ended", () => {
    render(<EndedNotice venue={ended} />);
    expect(screen.getByText(/this quiz has ended/i)).toBeInTheDocument();
  });

  it("names the pub and the night that stopped", () => {
    render(<EndedNotice venue={ended} />);
    expect(screen.getByText(/the old forge/i)).toBeInTheDocument();
  });

  it("offers nearby alternatives rather than a dead end", () => {
    render(<EndedNotice venue={ended} />);
    expect(screen.getByText(/here's what's nearby/i)).toBeInTheDocument();
    expect(screen.getAllByRole("link").length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 7: Create `components/EndedNotice.tsx`**

```tsx
import Link from "next/link";
import { nearestLive } from "@/lib/nearby";
import { formatBadgeDate } from "@/lib/trust";
import { DAY_FULL } from "@/lib/days";
import type { TriviaVenue } from "@/lib/types";

interface Props {
  venue: TriviaVenue;
}

/**
 * Shown instead of a 404 when a quiz has ended. A 404 throws away accumulated
 * SEO equity and gives someone searching for the pub's quiz a dead end - the
 * exact experience this product exists to prevent.
 */
export default function EndedNotice({ venue }: Props) {
  const alternatives = nearestLive(venue, 5);
  const last = formatBadgeDate(
    venue.verification.confirmedDate ?? venue.verification.foundDate,
  );

  return (
    <section className="rounded-xl border border-line bg-bottle p-5">
      <h2 className="font-display text-[15px] tracking-[1px] uppercase text-chalk mb-2">
        This quiz has ended
      </h2>
      <p className="text-[13px] text-chalk-dim leading-relaxed mb-5">
        {venue.name} stopped running their {DAY_FULL[venue.day]} quiz.
        {last ? ` Last confirmed ${last}.` : ""}
      </p>

      <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-2">
        Here&apos;s what&apos;s nearby
      </p>
      <ul className="flex flex-col gap-1.5">
        {alternatives.map((v) => (
          <li key={v.id}>
            <Link
              href={`/quiz/${v.city.toLowerCase()}/${v.slug}`}
              className="flex items-baseline justify-between gap-3 rounded-lg bg-ink px-3 py-2 hover:bg-bottle2 transition-colors"
            >
              <span className="text-[13px] text-chalk">{v.name}</span>
              <span className="text-[11px] text-chalk-dim">
                {v.area} · {v._distanceMiles.toFixed(1)} mi
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 8: Serve it from the route**

In `app/quiz/[city]/[slug]/page.tsx`, after the `notFound()` guard for a genuinely unknown slug, branch on status - an ended venue must still render its page and stay indexed:

```tsx
if (venue.status === "ended") {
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
        <EndedNotice venue={venue} />
      </main>
    </div>
  );
}
```

- [ ] **Step 9: Run the full suite, typecheck, lint, build. Commit**

```bash
git add lib components app
git commit -m "feat: serve an ended state instead of 404 for ended quizzes"
```

---

## Task 6: Duplicate pub names

**Files:**

- Modify: `lib/data.ts` (slugs), `components/ResultList.tsx`, `components/VenueCard.tsx`, `components/ListingDetail.tsx`
- Modify: `lib/__tests__/data.test.ts`

- [ ] **Step 1: Write the failing slug tests**

Append to `lib/__tests__/data.test.ts`:

```ts
describe("venue slugs", () => {
  it("includes the area in every slug, not only duplicates", () => {
    // Always, so a new duplicate never disturbs an existing URL and no venue
    // wins the clean slug by scrape order.
    for (const v of getVenues({ within: 100 })) {
      const areaSlug = v.area
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      expect(v.slug.endsWith(areaSlug)).toBe(true);
    }
  });

  it("gives same-named venues in different areas distinct slugs", () => {
    const reds = getVenues({ within: 100 }).filter(
      (v) => v.name === "The Red Lion",
    );
    expect(reds.length).toBeGreaterThanOrEqual(2);
    expect(new Set(reds.map((v) => v.slug)).size).toBe(reds.length);
  });

  it("keeps every slug unique across the dataset", () => {
    const slugs = getVenues({ within: 100 }).map((v) => v.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
```

- [ ] **Step 2: Run - expect FAIL** (current slugs omit the area)

- [ ] **Step 3: Rewrite every slug to include its area**

E.g. `foxed-badger` → `the-foxed-badger-shoreditch`, `the-hopful` → `the-hopful-islington`. Slugs are authored and stored, never derived at read time, so the value in the data is the source of truth. Update `getVenueBySlug` call sites and any test referencing an old slug.

- [ ] **Step 4: Write the failing escalation test**

Append to `components/__tests__/ResultList.test.tsx`:

```tsx
describe("ResultList - duplicate names on screen", () => {
  const twin = (
    id: string,
    area: string,
    street: string,
  ): VenueWithDistance => ({
    ...makeVenue(id, "The Red Lion"),
    area,
    street,
    id,
    slug: `the-red-lion-${id}`,
  });

  it("shows the street when two identical names share the visible result set", () => {
    render(
      <ResultList
        venues={[
          twin("a", "Hoxton", "Pitfield St"),
          twin("b", "Hoxton", "Hoxton Sq"),
        ]}
        selectedId={null}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByText(/pitfield st/i)).toBeInTheDocument();
    expect(screen.getByText(/hoxton sq/i)).toBeInTheDocument();
  });

  it("does not show the street when names are unique on screen", () => {
    render(
      <ResultList
        venues={[makeVenue("1", "Pub One"), makeVenue("2", "Pub Two")]}
        selectedId={null}
        onSelect={() => {}}
      />,
    );
    expect(screen.queryByText(/pitfield st/i)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 5: Add `street` to the type and data, and implement escalation**

Add `street: string;` to `TriviaVenue` and populate it for every venue.

In `ResultList`, compute which names collide _in the rendered set_ and pass a flag down - ambiguity only needs solving when the collision is actually on screen:

```tsx
const duplicated = new Set(
  venues.map((v) => v.name).filter((name, i, all) => all.indexOf(name) !== i),
);
```

then `<VenueCard ... showStreet={duplicated.has(v.id ? v.name : v.name)} />`, and in `VenueCard` render `{showStreet ? `${venue.street}, ${venue.area}` : venue.area}`.

- [ ] **Step 6: Show the full address on detail**

In `ListingDetail`, render `{venue.street}, {venue.area}` under the name so a shared link is never ambiguous.

- [ ] **Step 7: Run the full suite, typecheck, lint. Commit**

```bash
git add lib components
git commit -m "feat: disambiguate duplicate pub names in slugs and on screen"
```

---

## Task 7: Mock data edge cases

§7a repeatedly says each state must exist in the data so its layout gets _designed rather than assumed_. This task makes the required cases real.

**Files:**

- Modify: `lib/data.ts`, `lib/__tests__/data.test.ts`

- [ ] **Step 1: Write the failing coverage tests**

Append to `lib/__tests__/data.test.ts`:

```ts
describe("mock data - §7a required edge cases", () => {
  const all = () => getVenues({ within: 100 });

  it("includes at least two listings with a null entry fee, booking or host", () => {
    const unknowns = all().filter(
      (v) =>
        v.entryFeeRaw === null || v.bookingRequired === null || v.host === null,
    );
    expect(unknowns.length).toBeGreaterThanOrEqual(2);
  });

  it('distinguishes a null fee from an explicit "Free entry"', () => {
    expect(all().some((v) => v.entryFeeRaw === null)).toBe(true);
    expect(all().some((v) => v.entryFeeRaw === "Free entry")).toBe(true);
  });

  it("includes a stale listing, confirmed more than six months ago", () => {
    const now = new Date(2026, 6, 21);
    expect(
      all().some((v) => confirmationState(v.verification, now).age === "stale"),
    ).toBe(true);
  });

  it("includes an ageing listing", () => {
    const now = new Date(2026, 6, 21);
    expect(
      all().some(
        (v) => confirmationState(v.verification, now).age === "ageing",
      ),
    ).toBe(true);
  });

  it("includes exactly one ended listing", () => {
    expect(all().filter((v) => v.status === "ended")).toHaveLength(1);
  });

  it("includes two venues sharing a name in different areas", () => {
    const byName = new Map<string, Set<string>>();
    for (const v of all()) {
      if (!byName.has(v.name)) byName.set(v.name, new Set());
      byName.get(v.name)!.add(v.area);
    }
    expect([...byName.values()].some((areas) => areas.size >= 2)).toBe(true);
  });

  it("includes two venues sharing a name in the SAME area", () => {
    const seen = new Map<string, number>();
    for (const v of all()) {
      const key = `${v.name}|${v.area}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    expect([...seen.values()].some((n) => n >= 2)).toBe(true);
  });
});
```

Add `import { confirmationState } from '../trust';`.

- [ ] **Step 2: Run - expect FAIL**

- [ ] **Step 3: Add the required venues**

Append to `RAW_VENUES`. Every date is ISO; `now` for staleness reasoning is 21 Jul 2026.

```ts
  {
    id: '11', slug: 'the-red-lion-hoxton', name: 'The Red Lion',
    area: 'Hoxton', street: 'Pitfield Street', city: 'London',
    lat: 51.5295, lng: -0.0845,
    day: 'thu', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-02',
    entryFeeRaw: null,               // unknown - must render "Entry not confirmed"
    bookingRequired: null,
    host: null,
    generalNotes: null,
    websiteUrl: 'https://redlionhoxton.co.uk',
    status: 'live',
    verification: { source: 'website', foundDate: '2026-04-18', emailDate: '2026-04-20', confirmedDate: null },
  },
  {
    id: '12', slug: 'the-red-lion-bermondsey', name: 'The Red Lion',
    area: 'Bermondsey', street: 'Tower Bridge Road', city: 'London',
    lat: 51.4972, lng: -0.0812,
    day: 'mon', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
    entryFeeRaw: 'Free entry',       // an explicit negative, NOT a null
    bookingRequired: false, host: 'In-house',
    generalNotes: 'Small back room - twelve tables at most.',
    websiteUrl: 'https://redlionbermondsey.co.uk',
    status: 'live',
    // Stale: confirmed >6 months before 21 Jul 2026.
    verification: { source: 'pub', foundDate: '2025-11-03', emailDate: '2025-11-05', confirmedDate: '2025-12-01' },
  },
  {
    id: '13', slug: 'the-crown-hoxton-pitfield', name: 'The Crown',
    area: 'Hoxton', street: 'Pitfield Street', city: 'London',
    lat: 51.5301, lng: -0.0851,
    day: 'wed', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-01',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    generalNotes: 'Six rounds, cash prize.',
    websiteUrl: 'https://crownhoxton.co.uk',
    status: 'live',
    // Ageing: between 3 and 6 months before 21 Jul 2026.
    verification: { source: 'pub', foundDate: '2026-02-10', emailDate: '2026-02-12', confirmedDate: '2026-03-05' },
  },
  {
    id: '14', slug: 'the-crown-hoxton-shepherdess', name: 'The Crown',
    area: 'Hoxton', street: 'Shepherdess Walk', city: 'London',
    lat: 51.5324, lng: -0.0903,
    day: 'fri', startTime: '8:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-03',
    entryFeeRaw: '£1 per person', bookingRequired: true, host: 'QuizMasters Co.',
    generalNotes: null,
    websiteUrl: 'https://crownshepherdess.co.uk',
    status: 'live',
    verification: { source: 'pub', foundDate: '2026-05-02', emailDate: '2026-05-04', confirmedDate: '2026-06-20' },
  },
  {
    id: '15', slug: 'the-old-forge-peckham', name: 'The Old Forge',
    area: 'Peckham', street: 'Rye Lane', city: 'London',
    lat: 51.4700, lng: -0.0690,
    day: 'tue', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    generalNotes: 'Ran for eleven years.',
    websiteUrl: 'https://theoldforgepeckham.co.uk',
    status: 'ended',                 // drives the ended-quiz page
    verification: { source: 'pub', foundDate: '2025-10-01', emailDate: '2025-10-03', confirmedDate: '2025-11-12' },
  },
```

Note venues 13 and 14 share a name _and_ an area, so street escalation is genuinely required to tell them apart. Venues 11 and 12 share a name across areas.

- [ ] **Step 4: Update the venue-count assertion**

`toHaveLength(10)` becomes `toHaveLength(15)`. Note `getVenues` excludes nothing by status - the ended venue still appears in the dataset; whether it appears in _results_ is a separate question this plan does not settle (see Open question below).

- [ ] **Step 5: Run the full suite, typecheck, lint, build. Commit**

```bash
git add lib
git commit -m "feat: add §7a edge cases to the mock dataset"
```

---

## Open question for the author

**Should `status: 'ended'` venues appear in `/` results at all?** §7a says the ended _page_ must survive for SEO, but says nothing about the list. Showing them pollutes browse; hiding them makes the page reachable only from search. This plan leaves them visible in `getVenues` and handles status only at the route. Worth an explicit decision before Task 7 lands - it is a one-line filter either way.

---

## Self-review

**Spec coverage:**

| §7a requirement                                                             | Task                                             |
| --------------------------------------------------------------------------- | ------------------------------------------------ |
| Day rollover at midnight                                                    | already built - `lib/occurrence.ts` is date-only |
| Unknown ≠ absent ≠ free                                                     | 4                                                |
| Null fee never renders as free                                              | 4, 7                                             |
| Confirmations decay with age                                                | 2, 3                                             |
| Staleness derived, never stored                                             | 2                                                |
| Website listings age from scrape date                                       | 2                                                |
| Ended quizzes keep their page                                               | 5                                                |
| Ended page offers nearby alternatives                                       | 5                                                |
| Area in every slug                                                          | 6                                                |
| Street escalation on visible collision                                      | 6                                                |
| Full address on detail                                                      | 6                                                |
| Required edge cases in mock data                                            | 7                                                |
| `event_occurrences` model: 4 kinds, themes never affect scheduling or trust | 1b                                               |
| `theme_rotation` on the event                                               | 1b                                               |

**Prerequisite not in §7a but required by it:** ISO verification dates (Task 1) - staleness cannot be derived from `'12 Jun'`.

**The trap in this plan:** Task 4 teaches the codebase that an absent value renders as "not confirmed", while Task 1b requires that an absent _theme_ renders as nothing at all (`schema.sql:316`). These are opposite rules landing in adjacent tasks. The distinction is that a missing fee is missing _data_ we should have, whereas a night with no theme simply has no theme - there is nothing unknown about it.

**Type consistency:** `ConfirmationState`/`ConfirmationAge` defined in Task 2, consumed in Tasks 3 and 7. `FactValue` defined in Task 4, used in Task 4's `ListingDetail` change. `NearbyVenue` defined in Task 5, used by `EndedNotice`. `street` added in Task 6 and populated for the Task 7 venues.

**Ordering dependency:** Task 5's `nearby` tests need the ended venue from Task 7. Task 5 Step 5 calls this out and adds it early if needed.
