# Occurrence Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compute and display the actual next date a quiz runs - `On tonight` / `Tomorrow` / `Next: Tue 21 Jul` - across weekly, fortnightly and monthly patterns, with one-off exceptions overriding the pattern.

**Architecture:** `lib/occurrence.ts` is a pure, dependency-free module: `nextOccurrence(venue, from)` generates candidate dates from the recurrence pattern, filters them through `exceptions`, and returns the first survivor plus a display label. All date arithmetic runs on UTC-midnight `Date` objects that stand in for local calendar days, so DST never shifts a result. The module later runs unchanged against `trivia_events` + `event_exceptions` in Supabase. Because labels are time-dependent and `/quiz/[city]/[slug]` is statically generated, components compute the label in `useEffect` and render a stable pattern-based fallback until mounted - this avoids both stale SSG output and hydration mismatches.

**Tech Stack:** TypeScript · React 19 · Next.js 16 (App Router) · Tailwind CSS v4 · Vitest + React Testing Library

---

## Decisions locked before writing this plan

These were open in the spec. Do not re-litigate them mid-build.

| Question                                        | Decision                                                | Consequence for the code                                                                                                              |
| ----------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Quiz starts 8pm; user checks 10:30pm same night | **Stays "On tonight" all day**, flips at local midnight | All comparisons are date-only. `startTime` never enters the label logic.                                                              |
| "On tonight" chip vs Mon–Sun chips              | **Mutually exclusive**                                  | One chip row, one selection. Setting `tonight` clears `day` and vice versa.                                                           |
| Fortnightly: `anchorDate` vs `day` disagree     | **`anchorDate` is authoritative**                       | Weekday derives from `anchorDate` for every pattern. `day` is display/filter only, and a test asserts the two agree in the mock data. |
| Report form submit with no backend              | **Pure client state, no network**                       | Out of scope for this plan - see "Not in this plan" below.                                                                            |

**Not in this plan:** the `ReportIssueForm` ("Spot something wrong?") from build spec §7. It shares no code with the occurrence engine and is independently shippable. It gets its own short plan.

---

## File Structure

```
lib/
  types.ts                    # MODIFY: FrequencyKey, EventException, new TriviaVenue
                              #   fields, FilterState.tonight
  dates.ts                    # CREATE: pure calendar helpers - UTC-midnight
                              #   normalisation, day arithmetic, short formatting
  occurrence.ts               # CREATE: nextOccurrence() - pattern generation +
                              #   exception resolution + label
  data.ts                     # MODIFY: new fields on all 9 mocks; tonight filter
  __tests__/dates.test.ts     # CREATE
  __tests__/occurrence.test.ts # CREATE
  __tests__/data.test.ts      # MODIFY: tonight filter + anchorDate/day agreement

components/
  OccurrenceLabel.tsx         # CREATE: client component, useEffect-computed label
  ExceptionNotice.tsx         # CREATE: presentational - cancelled/moved notice
  TonightChip.tsx             # CREATE: the "On tonight" chip
  DayChips.tsx                # MODIFY: host TonightChip, enforce exclusivity
  VenueCard.tsx               # MODIFY: render OccurrenceLabel
  ListingDetail.tsx           # MODIFY: render next date + ExceptionNotice
  HomeClient.tsx              # MODIFY: `now` state, tonight in filters + URL
  __tests__/OccurrenceLabel.test.tsx  # CREATE
  __tests__/ExceptionNotice.test.tsx  # CREATE
  __tests__/TonightChip.test.tsx      # CREATE

app/
  page.tsx                    # MODIFY: parse `tonight` search param
```

`lib/dates.ts` is split from `lib/occurrence.ts` deliberately: the calendar helpers are the part most likely to hide off-by-one and DST bugs, and they deserve their own focused test file.

---

## Task 1: Types for the recurrence pattern

**Files:**

- Modify: `lib/types.ts`

- [ ] **Step 1: Add the new types**

Replace the whole of `lib/types.ts` with:

```ts
export type VerificationSource = "pub" | "website";
export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type FrequencyKey = "weekly" | "fortnightly" | "monthly";

export interface Verification {
  source: VerificationSource;
  foundDate: string;
  emailDate: string;
  confirmedDate: string;
}

/** A one-off override to the recurrence pattern. `date` is the ISO date of the
 *  occurrence being overridden, not the replacement. Modelled as a discriminated
 *  union so a 'moved' exception cannot exist without somewhere to move to. */
export type EventException =
  | {
      date: string; // ISO 'YYYY-MM-DD'
      kind: "cancelled";
      note?: string; // 'Closed for Christmas'
    }
  | {
      date: string; // ISO 'YYYY-MM-DD'
      kind: "moved";
      newDate: string; // ISO 'YYYY-MM-DD' - required for a move
      newTime?: string; // '9:00pm'; omit to keep the venue's own time
      note?: string;
    };

export interface TriviaVenue {
  id: string;
  slug: string;
  name: string;
  area: string;
  city: string;
  lat: number;
  lng: number;
  day: DayKey;
  startTime: string;
  frequency: string; // display only: 'Weekly' | 'Monthly · first Thu'
  frequencyKey: FrequencyKey;
  weekOfMonth?: number; // 1–5. Only read for monthly patterns;
  // omitted for weekly and fortnightly.
  anchorDate: string; // ISO 'YYYY-MM-DD' - a known past occurrence.
  // Authoritative for weekday AND cycle phase.
  exceptions?: EventException[];
  entryFeeRaw: string;
  bookingRequired: boolean;
  host: string;
  generalNotes: string;
  foodDrinkDeals?: string;
  websiteUrl: string;
  verification: Verification;
}

export interface FilterState {
  day: DayKey | "any";
  within: number;
  q: string;
  tonight: boolean; // mutually exclusive with `day`
}
```

- [ ] **Step 2: Confirm the codebase now fails to compile**

Run: `npx tsc --noEmit`

Expected: FAIL. Errors in `lib/data.ts` (9 venue literals missing `frequencyKey` and `anchorDate`) and in `app/page.tsx` / `components/HomeClient.tsx` (`FilterState` missing `tonight`). This is expected - Tasks 6 and 9 fix them. Do not chase these errors now.

- [ ] **Step 3: Commit**

```bash
git add lib/types.ts
git commit -m "feat: add recurrence pattern types"
```

---

## Task 2: Calendar helpers

Every helper works on **UTC-midnight `Date` objects that represent a local calendar day**. Normalising to UTC removes DST entirely: adding 14 days to a UTC-midnight date can never land on 23:00 the previous day, which is exactly the bug that breaks naive local-time date maths every spring.

**Files:**

- Create: `lib/dates.ts`
- Create: `lib/__tests__/dates.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `lib/__tests__/dates.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  startOfLocalDay,
  parseISODate,
  toISODate,
  addDays,
  dayDiff,
  weekdayIndex,
  formatShort,
  nthWeekdayOfMonth,
} from "../dates";

describe("startOfLocalDay", () => {
  it("strips the time, keeping the local calendar date", () => {
    const d = startOfLocalDay(new Date(2026, 6, 21, 22, 30)); // 21 Jul 2026, 22:30 local
    expect(toISODate(d)).toBe("2026-07-21");
  });

  it("keeps late-evening times on the same calendar day", () => {
    const d = startOfLocalDay(new Date(2026, 6, 21, 23, 59));
    expect(toISODate(d)).toBe("2026-07-21");
  });
});

describe("parseISODate / toISODate", () => {
  it("round-trips an ISO date", () => {
    expect(toISODate(parseISODate("2026-07-21"))).toBe("2026-07-21");
  });

  it("zero-pads single-digit months and days", () => {
    expect(toISODate(parseISODate("2026-01-05"))).toBe("2026-01-05");
  });
});

describe("addDays", () => {
  it("adds days across a month boundary", () => {
    expect(toISODate(addDays(parseISODate("2026-07-28"), 7))).toBe(
      "2026-08-04",
    );
  });

  it("adds 14 days across the spring DST change without drifting", () => {
    // UK clocks go forward 29 Mar 2026
    expect(toISODate(addDays(parseISODate("2026-03-24"), 14))).toBe(
      "2026-04-07",
    );
  });

  it("handles negative offsets", () => {
    expect(toISODate(addDays(parseISODate("2026-07-01"), -1))).toBe(
      "2026-06-30",
    );
  });
});

describe("dayDiff", () => {
  it("returns 0 for the same date", () => {
    expect(
      dayDiff(parseISODate("2026-07-21"), parseISODate("2026-07-21")),
    ).toBe(0);
  });

  it("returns a positive count when b is after a", () => {
    expect(
      dayDiff(parseISODate("2026-07-21"), parseISODate("2026-08-04")),
    ).toBe(14);
  });

  it("returns a negative count when b is before a", () => {
    expect(
      dayDiff(parseISODate("2026-07-21"), parseISODate("2026-07-14")),
    ).toBe(-7);
  });
});

describe("weekdayIndex", () => {
  it("maps a known Tuesday to 2", () => {
    expect(weekdayIndex(parseISODate("2026-07-21"))).toBe(2);
  });

  it("maps a known Sunday to 0", () => {
    expect(weekdayIndex(parseISODate("2026-07-19"))).toBe(0);
  });
});

describe("formatShort", () => {
  it('formats as "Tue 21 Jul"', () => {
    expect(formatShort(parseISODate("2026-07-21"))).toBe("Tue 21 Jul");
  });

  it("does not zero-pad the day number", () => {
    expect(formatShort(parseISODate("2026-01-05"))).toBe("Mon 5 Jan");
  });
});

describe("nthWeekdayOfMonth", () => {
  it("finds the first Thursday of July 2026", () => {
    // 1 Jul 2026 is a Wednesday, so the first Thursday is the 2nd
    expect(toISODate(nthWeekdayOfMonth(2026, 6, 4, 1)!)).toBe("2026-07-02");
  });

  it("finds the third Tuesday of July 2026", () => {
    expect(toISODate(nthWeekdayOfMonth(2026, 6, 2, 3)!)).toBe("2026-07-21");
  });

  it("finds the fifth Thursday when the month has one", () => {
    // July 2026 does have a 5th Thursday: the 30th
    expect(toISODate(nthWeekdayOfMonth(2026, 6, 4, 5)!)).toBe("2026-07-30");
  });

  it("returns null when that occurrence does not exist in the month", () => {
    // August 2026 has only four Thursdays
    expect(nthWeekdayOfMonth(2026, 7, 4, 5)).toBeNull();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- lib/__tests__/dates.test.ts`

Expected: FAIL - `Cannot find module '../dates'`

- [ ] **Step 3: Implement `lib/dates.ts`**

```ts
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MS_PER_DAY = 86_400_000;

/** Normalise a real timestamp to UTC midnight on the same *local* calendar day.
 *  All other helpers assume their inputs are in this form. */
export function startOfLocalDay(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISODate(d: Date): string {
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${m}-${day}`;
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * MS_PER_DAY);
}

/** Whole days from `a` to `b`. Positive when `b` is later. */
export function dayDiff(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

/** 0 = Sunday … 6 = Saturday, matching Date#getUTCDay. */
export function weekdayIndex(d: Date): number {
  return d.getUTCDay();
}

/** 'Tue 21 Jul' */
export function formatShort(d: Date): string {
  return `${WEEKDAY_SHORT[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
}

/** The `nth` occurrence of `weekday` (0–6) in the given month (0-indexed).
 *  Returns null when the month has no such occurrence (e.g. a 5th Thursday). */
export function nthWeekdayOfMonth(
  year: number,
  month: number,
  weekday: number,
  nth: number,
): Date | null {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  const candidate = new Date(Date.UTC(year, month, 1 + offset + (nth - 1) * 7));
  return candidate.getUTCMonth() === month ? candidate : null;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- lib/__tests__/dates.test.ts`

Expected: PASS - `18 tests passed`

> **Executed-build note:** code review added four more tests here (autumn DST, year boundary, `nthWeekdayOfMonth` overflowing across a year boundary, and an absolute-value assertion for `parseISODate` - the round-trip tests alone could pass with compensating bugs in both directions), plus a JSDoc precondition on every export stating that inputs must be UTC-midnight Dates. The committed suite has **22** tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dates.ts lib/__tests__/dates.test.ts
git commit -m "feat: add DST-safe calendar helpers"
```

---

## Task 3: nextOccurrence - weekly and fortnightly

Weekly and fortnightly are the same algorithm with a different stride, so they share one code path. Both derive their weekday from `anchorDate`, per the locked decision.

**Files:**

- Create: `lib/occurrence.ts`
- Create: `lib/__tests__/occurrence.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `lib/__tests__/occurrence.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { nextOccurrence } from "../occurrence";
import { toISODate } from "../dates";
import type { TriviaVenue } from "../types";

/** Minimal venue builder - only the fields nextOccurrence reads. */
function venue(overrides: Partial<TriviaVenue> = {}): TriviaVenue {
  return {
    id: "x",
    slug: "x",
    name: "X",
    area: "A",
    city: "London",
    lat: 51.5,
    lng: -0.09,
    day: "tue",
    startTime: "8:00pm",
    frequency: "Weekly",
    frequencyKey: "weekly",
    anchorDate: "2026-07-07", // a Tuesday
    entryFeeRaw: "Free entry",
    bookingRequired: false,
    host: "In-house",
    generalNotes: "",
    websiteUrl: "https://x.co",
    verification: {
      source: "pub",
      foundDate: "2 Apr",
      emailDate: "5 Apr",
      confirmedDate: "12 Jun",
    },
    ...overrides,
  };
}

/** 'YYYY-MM-DD' at 09:00 local - a mid-morning "now". */
const at = (iso: string, hour = 9) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, hour);
};

describe("nextOccurrence - weekly", () => {
  it("returns today when today is the quiz day", () => {
    const occ = nextOccurrence(venue(), at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
  });

  it("returns the coming Tuesday from a Wednesday", () => {
    const occ = nextOccurrence(venue(), at("2026-07-22"))!;
    expect(toISODate(occ.date)).toBe("2026-07-28");
  });

  it("still returns today late on the quiz night", () => {
    const occ = nextOccurrence(venue(), at("2026-07-21", 23))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
    expect(occ.isTonight).toBe(true);
  });

  it('handles a "now" earlier than the anchor date', () => {
    const occ = nextOccurrence(
      venue({ anchorDate: "2026-07-07" }),
      at("2026-06-30"),
    )!;
    expect(toISODate(occ.date)).toBe("2026-07-07");
  });

  it("derives the weekday from anchorDate, not from `day`", () => {
    // anchor is a Tuesday but `day` claims Friday - anchorDate wins
    const occ = nextOccurrence(venue({ day: "fri" }), at("2026-07-22"))!;
    expect(toISODate(occ.date)).toBe("2026-07-28"); // a Tuesday
  });
});

describe("nextOccurrence - fortnightly", () => {
  const fortnightly = venue({
    frequencyKey: "fortnightly",
    anchorDate: "2026-07-07",
  });

  it("returns the anchor date itself when now is the anchor", () => {
    const occ = nextOccurrence(fortnightly, at("2026-07-07"))!;
    expect(toISODate(occ.date)).toBe("2026-07-07");
  });

  it("skips the off-week Tuesday", () => {
    // 14 Jul is a Tuesday but an off week
    const occ = nextOccurrence(fortnightly, at("2026-07-14"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
  });

  it("lands on the on-week Tuesday", () => {
    const occ = nextOccurrence(fortnightly, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
  });

  it("advances a full cycle across a month boundary", () => {
    const occ = nextOccurrence(fortnightly, at("2026-07-22"))!;
    expect(toISODate(occ.date)).toBe("2026-08-04");
  });
});

describe("nextOccurrence - labels", () => {
  it('labels the quiz day "On tonight"', () => {
    const occ = nextOccurrence(venue(), at("2026-07-21"))!;
    expect(occ.label).toBe("On tonight");
    expect(occ.isTonight).toBe(true);
  });

  it('labels the day before "Tomorrow"', () => {
    const occ = nextOccurrence(venue(), at("2026-07-20"))!;
    expect(occ.label).toBe("Tomorrow");
    expect(occ.isTonight).toBe(false);
  });

  it("labels anything further out with the date", () => {
    const occ = nextOccurrence(venue(), at("2026-07-22"))!;
    expect(occ.label).toBe("Next: Tue 28 Jul");
    expect(occ.isTonight).toBe(false);
  });

  it("carries the venue start time through", () => {
    const occ = nextOccurrence(venue(), at("2026-07-21"))!;
    expect(occ.time).toBe("8:00pm");
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- lib/__tests__/occurrence.test.ts`

Expected: FAIL - `Cannot find module '../occurrence'`

- [ ] **Step 3: Implement `lib/occurrence.ts`**

Monthly and exception handling are stubbed to keep this step minimal; Tasks 4 and 5 fill them in.

```ts
import type { TriviaVenue, EventException } from "./types";
import {
  startOfLocalDay,
  parseISODate,
  addDays,
  dayDiff,
  formatShort,
} from "./dates";

export interface Occurrence {
  /** UTC-midnight Date standing for the local calendar day the quiz next runs. */
  date: Date;
  /** Display time - a 'moved' exception can override the venue's startTime. */
  time: string;
  /** 'On tonight' | 'Tomorrow' | 'Next: Tue 28 Jul' */
  label: string;
  isTonight: boolean;
  /** Set when an exception changed or removed a candidate date. */
  exception?: EventException;
}

/** How many pattern candidates to examine before giving up. Bounds the loop when
 *  a run of exceptions cancels many consecutive occurrences. */
const MAX_CANDIDATES = 12;

function labelFor(daysAway: number, date: Date): string {
  if (daysAway === 0) return "On tonight";
  if (daysAway === 1) return "Tomorrow";
  return `Next: ${formatShort(date)}`;
}

/** The nth candidate date from a weekly/fortnightly pattern, at or after `start`. */
function strideCandidate(
  anchor: Date,
  start: Date,
  stride: number,
  n: number,
): Date {
  const elapsed = dayDiff(anchor, start);
  const cycles = Math.max(0, Math.ceil(elapsed / stride));
  return addDays(anchor, (cycles + n) * stride);
}

/**
 * The next date this venue's quiz actually runs, at or after `from`.
 *
 * Date-only: a quiz that started earlier this evening still counts as today,
 * and the label rolls over at local midnight.
 *
 * Returns null only if every candidate within MAX_CANDIDATES is cancelled.
 */
export function nextOccurrence(
  venue: TriviaVenue,
  from: Date,
): Occurrence | null {
  const start = startOfLocalDay(from);
  const anchor = parseISODate(venue.anchorDate);
  const stride = venue.frequencyKey === "fortnightly" ? 14 : 7;

  for (let n = 0; n < MAX_CANDIDATES; n++) {
    const date = strideCandidate(anchor, start, stride, n);
    const daysAway = dayDiff(start, date);
    return {
      date,
      time: venue.startTime,
      label: labelFor(daysAway, date),
      isTonight: daysAway === 0,
    };
  }

  return null;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- lib/__tests__/occurrence.test.ts`

Expected: PASS - `13 tests passed`

- [ ] **Step 5: Commit**

```bash
git add lib/occurrence.ts lib/__tests__/occurrence.test.ts
git commit -m "feat: weekly and fortnightly occurrence calculation"
```

---

## Task 4: nextOccurrence - monthly patterns

**Files:**

- Modify: `lib/occurrence.ts`
- Modify: `lib/__tests__/occurrence.test.ts`

- [ ] **Step 1: Add the failing tests**

Append to `lib/__tests__/occurrence.test.ts`:

```ts
describe("nextOccurrence - monthly", () => {
  // First Thursday of the month. 2 Jul 2026 is a Thursday.
  const monthly = venue({
    day: "thu",
    frequency: "Monthly · first Thu",
    frequencyKey: "monthly",
    weekOfMonth: 1,
    anchorDate: "2026-07-02",
  });

  it("returns this month's occurrence when it is still ahead", () => {
    const occ = nextOccurrence(monthly, at("2026-07-01"))!;
    expect(toISODate(occ.date)).toBe("2026-07-02");
  });

  it("returns today when today is the occurrence", () => {
    const occ = nextOccurrence(monthly, at("2026-07-02"))!;
    expect(toISODate(occ.date)).toBe("2026-07-02");
    expect(occ.isTonight).toBe(true);
  });

  it("rolls to next month once this month's has passed", () => {
    // First Thursday of Aug 2026 is the 6th
    const occ = nextOccurrence(monthly, at("2026-07-03"))!;
    expect(toISODate(occ.date)).toBe("2026-08-06");
  });

  it("rolls across a year boundary", () => {
    // First Thursday of Jan 2027 is the 7th
    const occ = nextOccurrence(monthly, at("2026-12-04"))!;
    expect(toISODate(occ.date)).toBe("2027-01-07");
  });

  it("skips a month that has no such occurrence", () => {
    // Fifth Thursday: Jul 2026 has one (30th), Aug 2026 does not,
    // Sep 2026 does not, Oct 2026 does (29th)
    const fifth = venue({
      day: "thu",
      frequencyKey: "monthly",
      weekOfMonth: 5,
      anchorDate: "2026-07-30",
    });
    const occ = nextOccurrence(fifth, at("2026-07-31"))!;
    expect(toISODate(occ.date)).toBe("2026-10-29");
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- lib/__tests__/occurrence.test.ts -t monthly`

Expected: FAIL - monthly venues currently fall through the weekly stride path and return a 7-day cadence, so `2026-08-06` comes back as `2026-07-09`.

- [ ] **Step 3: Add monthly candidate generation**

In `lib/occurrence.ts`, extend the imports from `./dates`:

```ts
import {
  startOfLocalDay,
  parseISODate,
  addDays,
  dayDiff,
  weekdayIndex,
  formatShort,
  nthWeekdayOfMonth,
} from "./dates";
```

Add this function directly below `strideCandidate`:

```ts
/** The nth candidate date from a monthly pattern, at or after `start`.
 *  Months with no matching occurrence (a 5th Thursday that doesn't exist) are
 *  skipped rather than counted. */
function monthlyCandidate(
  anchor: Date,
  start: Date,
  weekOfMonth: number,
  n: number,
): Date | null {
  const weekday = weekdayIndex(anchor);
  let found = -1;

  // 60 months is a five-year horizon - far beyond any real pattern gap.
  for (let i = 0; i < 60; i++) {
    const probe = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1),
    );
    const candidate = nthWeekdayOfMonth(
      probe.getUTCFullYear(),
      probe.getUTCMonth(),
      weekday,
      weekOfMonth,
    );
    if (!candidate || dayDiff(start, candidate) < 0) continue;
    found++;
    if (found === n) return candidate;
  }

  return null;
}
```

Then replace the body of the `for` loop in `nextOccurrence` so it picks the right generator:

```ts
export function nextOccurrence(
  venue: TriviaVenue,
  from: Date,
): Occurrence | null {
  const start = startOfLocalDay(from);
  const anchor = parseISODate(venue.anchorDate);
  const stride = venue.frequencyKey === "fortnightly" ? 14 : 7;

  for (let n = 0; n < MAX_CANDIDATES; n++) {
    const date =
      venue.frequencyKey === "monthly"
        ? monthlyCandidate(anchor, start, venue.weekOfMonth ?? 1, n)
        : strideCandidate(anchor, start, stride, n);

    if (!date) return null;

    const daysAway = dayDiff(start, date);
    return {
      date,
      time: venue.startTime,
      label: labelFor(daysAway, date),
      isTonight: daysAway === 0,
    };
  }

  return null;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- lib/__tests__/occurrence.test.ts`

Expected: PASS - `18 tests passed`

- [ ] **Step 5: Commit**

```bash
git add lib/occurrence.ts lib/__tests__/occurrence.test.ts
git commit -m "feat: monthly occurrence patterns"
```

---

## Task 5: Exceptions - cancelled and moved

Until now the loop always returns on its first iteration. This task makes it actually iterate: a cancelled candidate advances to the next one.

**Files:**

- Modify: `lib/occurrence.ts`
- Modify: `lib/__tests__/occurrence.test.ts`

- [ ] **Step 1: Add the failing tests**

Append to `lib/__tests__/occurrence.test.ts`:

```ts
describe("nextOccurrence - exceptions", () => {
  it("skips a cancelled occurrence and returns the following one", () => {
    const v = venue({
      exceptions: [
        {
          date: "2026-07-21",
          kind: "cancelled",
          note: "Closed for a private party",
        },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-28");
    expect(occ.isTonight).toBe(false);
  });

  it("attaches the exception that caused the skip", () => {
    const v = venue({
      exceptions: [
        { date: "2026-07-21", kind: "cancelled", note: "Closed for Christmas" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(occ.exception?.kind).toBe("cancelled");
    expect(occ.exception?.note).toBe("Closed for Christmas");
  });

  it("skips several consecutive cancellations", () => {
    const v = venue({
      exceptions: [
        { date: "2026-07-21", kind: "cancelled" },
        { date: "2026-07-28", kind: "cancelled" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-08-04");
  });

  it("honours a moved occurrence", () => {
    const v = venue({
      exceptions: [
        {
          date: "2026-07-21",
          kind: "moved",
          newDate: "2026-07-23",
          newTime: "9:00pm",
          note: "Moved for the football",
        },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-23");
    expect(occ.time).toBe("9:00pm");
    expect(occ.exception?.kind).toBe("moved");
  });

  it("keeps the venue start time when a move omits newTime", () => {
    const v = venue({
      exceptions: [
        { date: "2026-07-21", kind: "moved", newDate: "2026-07-23" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(occ.time).toBe("8:00pm");
  });

  it("relabels a move that lands on tomorrow", () => {
    const v = venue({
      exceptions: [
        { date: "2026-07-21", kind: "moved", newDate: "2026-07-22" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(occ.label).toBe("Tomorrow");
  });

  it("skips a move that lands in the past", () => {
    const v = venue({
      exceptions: [
        { date: "2026-07-21", kind: "moved", newDate: "2026-07-19" },
      ],
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-28");
  });

  it("ignores exceptions for dates that are not occurrences", () => {
    const v = venue({
      exceptions: [{ date: "2026-07-22", kind: "cancelled" }], // a Wednesday
    });
    const occ = nextOccurrence(v, at("2026-07-21"))!;
    expect(toISODate(occ.date)).toBe("2026-07-21");
    expect(occ.exception).toBeUndefined();
  });

  it("returns null when every candidate in range is cancelled", () => {
    const exceptions = Array.from({ length: 12 }, (_, i) => ({
      date: toISODate(addDays(parseISODate("2026-07-21"), i * 7)),
      kind: "cancelled" as const,
    }));
    expect(nextOccurrence(venue({ exceptions }), at("2026-07-21"))).toBeNull();
  });
});
```

Add the two imports this block needs to the top of the file:

```ts
import { toISODate, addDays, parseISODate } from "../dates";
```

(replacing the existing `import { toISODate } from '../dates';` line)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- lib/__tests__/occurrence.test.ts -t exceptions`

Expected: FAIL - exceptions are ignored, so the first test gets `2026-07-21` instead of `2026-07-28`.

- [ ] **Step 3: Apply exceptions in the loop**

In `lib/occurrence.ts`, add this helper below `monthlyCandidate`:

```ts
function exceptionFor(
  venue: TriviaVenue,
  date: Date,
): EventException | undefined {
  const iso = toISODate(date);
  return venue.exceptions?.find((e) => e.date === iso);
}
```

Add `toISODate` to the `./dates` import list.

Declare this immediately above the `for` loop - a skipped occurrence must be able to explain itself, or the spec's "No quiz 24 Dec - back 7 Jan" notice cannot be rendered (you need the cancelled date _and_ the return date):

```ts
// The exception that most recently caused a candidate to be skipped. Carried
// forward so the returned occurrence can say *why* it isn't the original date.
let skippedBy: EventException | undefined;
```

Replace the `for` loop body in `nextOccurrence` with:

```ts
for (let n = 0; n < MAX_CANDIDATES; n++) {
  const candidate =
    venue.frequencyKey === "monthly"
      ? monthlyCandidate(anchor, start, venue.weekOfMonth ?? 1, n)
      : strideCandidate(anchor, start, stride, n);

  if (!candidate) return null;

  const exception = exceptionFor(venue, candidate);

  // Cancelled - advance to the next candidate, remembering why.
  if (exception?.kind === "cancelled") {
    skippedBy = exception;
    continue;
  }

  let date = candidate;
  let time = venue.startTime;

  // `newDate` is guaranteed present - EventException is a discriminated union,
  // so a 'moved' exception cannot exist without somewhere to move to.
  if (exception?.kind === "moved") {
    const moved = parseISODate(exception.newDate);
    // A move into the past is no use to someone looking for the next quiz.
    if (dayDiff(start, moved) < 0) {
      skippedBy = exception;
      continue;
    }
    date = moved;
    if (exception.newTime) time = exception.newTime;
  }

  const daysAway = dayDiff(start, date);
  return {
    date,
    time,
    label: labelFor(daysAway, date),
    isTonight: daysAway === 0,
    // Either an exception on this very date, or the one that skipped us here.
    exception: exception ?? skippedBy,
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- lib/__tests__/occurrence.test.ts`

Expected: PASS - `27 tests passed`

- [ ] **Step 5: Commit**

```bash
git add lib/occurrence.ts lib/__tests__/occurrence.test.ts
git commit -m "feat: apply cancelled and moved exceptions to occurrences"
```

---

## Task 6: Mock data with the new fields

Build spec §9 requires at least one fortnightly venue and one with an exception, so both states get designed. This task goes further: **every variant the data model supports gets at least one instance**, so no UI state ships undesigned and no filter is a guaranteed dead end.

An audit of the current mock data found these uncovered variants:

| Variant                       | Before                                                            | Fix                  |
| ----------------------------- | ----------------------------------------------------------------- | -------------------- |
| `day: 'sat'`                  | **none** - the Sat chip always returned zero results              | new venue 10         |
| `frequencyKey: 'monthly'`     | none                                                              | venue 6 and venue 10 |
| `frequencyKey: 'fortnightly'` | venue 7 only (no `frequencyKey` field yet)                        | venue 7              |
| `weekOfMonth` other than 1    | none                                                              | venue 10 uses 3      |
| `exceptions` at all           | none                                                              | venues 8 and 10      |
| Exception with **no** `note`  | none - `ExceptionNotice`'s fallback copy was unreachable          | venue 10             |
| `moved` with **no** `newTime` | none - the "keep the venue's own start time" path was unreachable | venue 10             |

Already covered before this task, left as-is: both `verification.source` states, `bookingRequired` true and false, `foodDrinkDeals` present and absent, both `host` values, free and paid `entryFeeRaw`.

**Files:**

- Modify: `lib/data.ts`
- Modify: `lib/__tests__/data.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to `lib/__tests__/data.test.ts`:

```ts
import { parseISODate, weekdayIndex } from "../dates";
import { nextOccurrence } from "../occurrence";

const DAY_INDEX: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

describe("mock data - recurrence fields", () => {
  it("gives every venue a frequencyKey and an anchorDate", () => {
    for (const v of getVenues({ within: 100 })) {
      expect(v.frequencyKey).toBeDefined();
      expect(v.anchorDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("keeps anchorDate's weekday consistent with the `day` field", () => {
    for (const v of getVenues({ within: 100 })) {
      expect(weekdayIndex(parseISODate(v.anchorDate))).toBe(DAY_INDEX[v.day]);
    }
  });

  it("gives every monthly venue a weekOfMonth", () => {
    for (const v of getVenues({ within: 100 })) {
      if (v.frequencyKey === "monthly")
        expect(v.weekOfMonth).toBeGreaterThan(0);
    }
  });

  it("covers all three frequency patterns", () => {
    const keys = new Set(getVenues({ within: 100 }).map((v) => v.frequencyKey));
    expect(keys).toContain("weekly");
    expect(keys).toContain("fortnightly");
    expect(keys).toContain("monthly");
  });

  it("includes at least one venue with an exception", () => {
    const withException = getVenues({ within: 100 }).filter(
      (v) => v.exceptions?.length,
    );
    expect(withException.length).toBeGreaterThan(0);
  });

  it("resolves a next occurrence for every venue", () => {
    for (const v of getVenues({ within: 100 })) {
      expect(nextOccurrence(v, new Date(2026, 6, 21))).not.toBeNull();
    }
  });
});

describe("mock data - variant coverage", () => {
  const all = () => getVenues({ within: 100 });

  it("covers every day of the week, so no day chip is a dead end", () => {
    const days = new Set(all().map((v) => v.day));
    for (const d of ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]) {
      expect(days).toContain(d);
    }
  });

  it("covers a weekOfMonth other than the first", () => {
    const monthly = all().filter((v) => v.frequencyKey === "monthly");
    expect(monthly.some((v) => v.weekOfMonth === 1)).toBe(true);
    expect(monthly.some((v) => (v.weekOfMonth ?? 1) > 1)).toBe(true);
  });

  it("covers both exception kinds", () => {
    const kinds = new Set(
      all()
        .flatMap((v) => v.exceptions ?? [])
        .map((e) => e.kind),
    );
    expect(kinds).toContain("cancelled");
    expect(kinds).toContain("moved");
  });

  it("covers exceptions both with and without a note", () => {
    const exceptions = all().flatMap((v) => v.exceptions ?? []);
    expect(exceptions.some((e) => e.note)).toBe(true);
    expect(exceptions.some((e) => !e.note)).toBe(true);
  });

  it("covers a moved exception with and without a newTime", () => {
    // Narrow inline with `&&` - EventException is a discriminated union, so a
    // bare .filter() would not narrow the element type for the .newTime access.
    const exceptions = all().flatMap((v) => v.exceptions ?? []);
    expect(exceptions.some((e) => e.kind === "moved" && !!e.newTime)).toBe(
      true,
    );
    expect(exceptions.some((e) => e.kind === "moved" && !e.newTime)).toBe(true);
  });

  it("covers both verification sources", () => {
    const sources = new Set(all().map((v) => v.verification.source));
    expect(sources).toContain("pub");
    expect(sources).toContain("website");
  });

  it("covers booking required and not required", () => {
    expect(all().some((v) => v.bookingRequired)).toBe(true);
    expect(all().some((v) => !v.bookingRequired)).toBe(true);
  });

  it("covers venues with and without food & drink deals", () => {
    expect(all().some((v) => v.foodDrinkDeals)).toBe(true);
    expect(all().some((v) => !v.foodDrinkDeals)).toBe(true);
  });

  it("covers free and paid entry", () => {
    expect(all().some((v) => /free/i.test(v.entryFeeRaw))).toBe(true);
    expect(all().some((v) => v.entryFeeRaw.includes("£"))).toBe(true);
  });

  it("places every exception on a real occurrence of its venue", () => {
    // An exception on a date the pattern never produces is dead data.
    for (const v of all()) {
      for (const e of v.exceptions ?? []) {
        expect(weekdayIndex(parseISODate(e.date))).toBe(DAY_INDEX[v.day]);
      }
    }
  });
});
```

Also update the existing count assertion at the top of this file - the venue list grows from nine to ten:

```ts
it("returns all 10 venues when no filters", () => {
  expect(getVenues()).toHaveLength(10);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- lib/__tests__/data.test.ts`

Expected: FAIL - `v.frequencyKey` is undefined; the file also fails to type-check because the venue literals are missing required fields.

- [ ] **Step 3: Add the fields to all nine venues**

In `lib/data.ts`, add the recurrence fields to each entry in `RAW_VENUES`. Every `anchorDate` below is a real date whose weekday matches that venue's `day`, verified by the test above.

| id  | slug             | day | frequencyKey  | anchorDate   | extra                                                  |
| --- | ---------------- | --- | ------------- | ------------ | ------------------------------------------------------ |
| 1   | `foxed-badger`   | tue | `weekly`      | `2026-07-07` | -                                                      |
| 2   | `anchor-compass` | wed | `weekly`      | `2026-07-01` | -                                                      |
| 3   | `tipsy-vicar`    | mon | `weekly`      | `2026-07-06` | -                                                      |
| 4   | `brunels-arms`   | thu | `weekly`      | `2026-07-02` | -                                                      |
| 5   | `the-hopful`     | sun | `weekly`      | `2026-07-05` | -                                                      |
| 6   | `quill-quaver`   | wed | `monthly`     | `2026-07-01` | `weekOfMonth: 1`                                       |
| 7   | `salty-parrot`   | thu | `fortnightly` | `2026-07-02` | -                                                      |
| 8   | `wickham-tavern` | tue | `weekly`      | `2026-07-07` | exception                                              |
| 9   | `bell-whistle`   | fri | `weekly`      | `2026-07-03` | -                                                      |
| 10  | `crooked-anchor` | sat | `monthly`     | `2026-07-18` | `weekOfMonth: 3`, note-less exceptions - **new venue** |

Apply them like this - venue 1 as the pattern for the plain weekly entries:

```ts
  {
    id: '1', slug: 'foxed-badger', name: 'The Foxed Badger',
    area: 'Shoreditch', city: 'London', lat: 51.5220, lng: -0.0780,
    day: 'tue', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    generalNotes: 'Classic 6-round format - picture, music, general knowledge. Prize is a tab. Tables of up to 6.',
    websiteUrl: 'https://foxedbadger.co.uk',
    verification: { source: 'pub', foundDate: '2 Apr', emailDate: '5 Apr', confirmedDate: '12 Jun' },
  },
```

Venue 6 becomes monthly - update its `frequency` display string to match:

```ts
    day: 'wed', startTime: '8:00pm',
    frequency: 'Monthly · first Wed', frequencyKey: 'monthly',
    weekOfMonth: 1, anchorDate: '2026-07-01',
```

Venue 7 becomes fortnightly (its `frequency` already reads `Fortnightly`):

```ts
    day: 'thu', startTime: '9:00pm',
    frequency: 'Fortnightly', frequencyKey: 'fortnightly', anchorDate: '2026-07-02',
```

Venue 8 carries the exception:

```ts
    day: 'tue', startTime: '7:45pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
    exceptions: [
      { date: '2026-12-22', kind: 'cancelled', note: 'Closed for Christmas - back 5 Jan' },
      { date: '2026-08-04', kind: 'moved', newDate: '2026-08-05', newTime: '8:30pm',
        note: 'Moved for the bank holiday' },
    ],
```

Leave venues 2, 3, 4, 5 and 9 as plain weekly, adding only `frequencyKey: 'weekly'` and the `anchorDate` from the table.

- [ ] **Step 3b: Add venue 10 - the Saturday monthly**

Append this as a tenth entry in `RAW_VENUES`. It is the only Saturday venue, the only non-first `weekOfMonth`, and the only source of note-less exceptions.

Every date below is a real 3rd Saturday of its month (18 Jul, 19 Sep, 17 Oct 2026), so each exception lands on an actual occurrence. `2026-10-24` is the Saturday one week later.

```ts
  {
    id: '10', slug: 'crooked-anchor', name: 'The Crooked Anchor',
    area: 'Whitechapel', city: 'London', lat: 51.5190, lng: -0.0590,
    day: 'sat', startTime: '7:30pm',
    frequency: 'Monthly · third Sat', frequencyKey: 'monthly',
    weekOfMonth: 3, anchorDate: '2026-07-18',
    exceptions: [
      // No note - exercises ExceptionNotice's fallback copy.
      { date: '2026-09-19', kind: 'cancelled' },
      // No newTime - the occurrence keeps the venue's own 7:30pm.
      { date: '2026-10-17', kind: 'moved', newDate: '2026-10-24' },
    ],
    entryFeeRaw: '£3 per team', bookingRequired: true, host: 'QuizMasters Co.',
    generalNotes: 'Monthly big-format quiz - eight rounds and a cash prize. Teams of up to 6.',
    foodDrinkDeals: 'Two-for-one on house pints until the first round.',
    websiteUrl: 'https://crookedanchor.co.uk',
    verification: { source: 'website', foundDate: '18 Apr', emailDate: '20 Apr', confirmedDate: '' },
  },
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- lib/__tests__/data.test.ts`

Expected: PASS - `25 tests passed` (9 existing + 6 recurrence-field + 10 variant-coverage)

- [ ] **Step 5: Verify the whole project type-checks**

Run: `npx tsc --noEmit`

Expected: errors remain **only** in `app/page.tsx` and `components/HomeClient.tsx` about the missing `tonight` property. Task 9 fixes those. Any error in `lib/` means the venue literals are wrong - fix before continuing.

- [ ] **Step 6: Commit**

```bash
git add lib/data.ts lib/__tests__/data.test.ts
git commit -m "feat: add recurrence fields to mock venues"
```

---

## Task 7: OccurrenceLabel component

`/quiz/[city]/[slug]` is statically generated, so a label computed at render time would be frozen at build time - a page built on a Monday would claim "On tonight" forever. This component computes in `useEffect` instead, and renders a stable pattern-based fallback until then. That also rules out hydration mismatches when a page load straddles midnight.

**Files:**

- Create: `components/OccurrenceLabel.tsx`
- Create: `components/__tests__/OccurrenceLabel.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `components/__tests__/OccurrenceLabel.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import OccurrenceLabel from "../OccurrenceLabel";
import type { TriviaVenue } from "@/lib/types";

const venue: TriviaVenue = {
  id: "1",
  slug: "foxed-badger",
  name: "The Foxed Badger",
  area: "Shoreditch",
  city: "London",
  lat: 51.522,
  lng: -0.078,
  day: "tue",
  startTime: "8:00pm",
  frequency: "Weekly",
  frequencyKey: "weekly",
  anchorDate: "2026-07-07",
  entryFeeRaw: "£2 per person",
  bookingRequired: false,
  host: "In-house",
  generalNotes: "",
  websiteUrl: "https://foxedbadger.co.uk",
  verification: {
    source: "pub",
    foundDate: "2 Apr",
    emailDate: "5 Apr",
    confirmedDate: "12 Jun",
  },
};

describe("OccurrenceLabel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows "On tonight" on the quiz day', () => {
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(<OccurrenceLabel venue={venue} />);
    expect(screen.getByText("On tonight")).toBeInTheDocument();
  });

  it("shows the next date when the quiz is further out", () => {
    vi.setSystemTime(new Date(2026, 6, 22, 9));
    render(<OccurrenceLabel venue={venue} />);
    expect(screen.getByText("Next: Tue 28 Jul")).toBeInTheDocument();
  });

  it("emphasises the tonight state for screen readers and sighted users alike", () => {
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    const { container } = render(<OccurrenceLabel venue={venue} />);
    const el = container.firstChild as HTMLElement;
    expect(el.className).toMatch(/text-brass/);
  });

  it("does not emphasise a non-tonight label", () => {
    vi.setSystemTime(new Date(2026, 6, 22, 9));
    const { container } = render(<OccurrenceLabel venue={venue} />);
    const el = container.firstChild as HTMLElement;
    expect(el.className).not.toMatch(/text-brass/);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- components/__tests__/OccurrenceLabel.test.tsx`

Expected: FAIL - `Cannot find module '../OccurrenceLabel'`

- [ ] **Step 3: Create `components/OccurrenceLabel.tsx`**

```tsx
"use client";

import { useState, useEffect } from "react";
import { nextOccurrence, type Occurrence } from "@/lib/occurrence";
import { DAY_FULL } from "@/lib/days";
import type { TriviaVenue } from "@/lib/types";

interface Props {
  venue: TriviaVenue;
}

/** Renders the venue's next actual date. The label depends on "now", so it is
 *  computed after mount - this keeps statically generated listing pages from
 *  freezing a label at build time, and avoids a hydration mismatch when a page
 *  load straddles midnight. */
export default function OccurrenceLabel({ venue }: Props) {
  const [occurrence, setOccurrence] = useState<Occurrence | null>(null);

  useEffect(() => {
    setOccurrence(nextOccurrence(venue, new Date()));
  }, [venue]);

  // Pre-mount fallback: the pattern, which is true regardless of the date.
  if (!occurrence) {
    return (
      <span className="text-[11px] text-chalk-dim">
        {DAY_FULL[venue.day]}s · {venue.frequency}
      </span>
    );
  }

  return (
    <span
      className={[
        "text-[11px] font-medium",
        occurrence.isTonight ? "text-brass" : "text-chalk-dim",
      ].join(" ")}
    >
      {occurrence.label}
    </span>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- components/__tests__/OccurrenceLabel.test.tsx`

Expected: PASS - `4 tests passed`

- [ ] **Step 5: Commit**

```bash
git add components/OccurrenceLabel.tsx components/__tests__/OccurrenceLabel.test.tsx
git commit -m "feat: OccurrenceLabel component"
```

---

## Task 8: ExceptionNotice component

**Files:**

- Create: `components/ExceptionNotice.tsx`
- Create: `components/__tests__/ExceptionNotice.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `components/__tests__/ExceptionNotice.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import ExceptionNotice from "../ExceptionNotice";

describe("ExceptionNotice - cancelled", () => {
  it("shows the note", () => {
    render(
      <ExceptionNotice
        exception={{
          date: "2026-12-22",
          kind: "cancelled",
          note: "Closed for Christmas - back 5 Jan",
        }}
      />,
    );
    expect(screen.getByText(/closed for christmas/i)).toBeInTheDocument();
  });

  it("falls back to generic copy when no note is given", () => {
    render(
      <ExceptionNotice exception={{ date: "2026-12-22", kind: "cancelled" }} />,
    );
    expect(screen.getByText(/not running/i)).toBeInTheDocument();
  });
});

describe("ExceptionNotice - moved", () => {
  it("shows the note for a moved quiz", () => {
    render(
      <ExceptionNotice
        exception={{
          date: "2026-08-04",
          kind: "moved",
          newDate: "2026-08-05",
          note: "Moved for the bank holiday",
        }}
      />,
    );
    expect(screen.getByText(/moved for the bank holiday/i)).toBeInTheDocument();
  });

  it("falls back to generic copy for a move with no note", () => {
    render(
      <ExceptionNotice
        exception={{ date: "2026-08-04", kind: "moved", newDate: "2026-08-05" }}
      />,
    );
    expect(screen.getByText(/moved this week/i)).toBeInTheDocument();
  });
});

describe("ExceptionNotice - accessibility", () => {
  it("does not rely on colour alone", () => {
    render(
      <ExceptionNotice exception={{ date: "2026-12-22", kind: "cancelled" }} />,
    );
    // an icon carrying a text alternative sits alongside the copy
    expect(
      screen.getByRole("img", { name: /schedule change/i }),
    ).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- components/__tests__/ExceptionNotice.test.tsx`

Expected: FAIL - `Cannot find module '../ExceptionNotice'`

- [ ] **Step 3: Create `components/ExceptionNotice.tsx`**

```tsx
import { CalendarX } from "lucide-react";
import type { EventException } from "@/lib/types";

interface Props {
  exception: EventException;
}

const FALLBACK: Record<EventException["kind"], string> = {
  cancelled: "Not running on its usual date.",
  moved: "Moved this week - check the date above.",
};

export default function ExceptionNotice({ exception }: Props) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-dashed border-website/40 bg-website/8 px-3 py-2.5">
      <CalendarX
        size={15}
        className="text-website flex-shrink-0 mt-px"
        role="img"
        aria-label="Schedule change"
      />
      <p className="text-[12px] text-chalk leading-relaxed">
        {exception.note ?? FALLBACK[exception.kind]}
      </p>
    </div>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- components/__tests__/ExceptionNotice.test.tsx`

Expected: PASS - `5 tests passed`

- [ ] **Step 5: Commit**

```bash
git add components/ExceptionNotice.tsx components/__tests__/ExceptionNotice.test.tsx
git commit -m "feat: ExceptionNotice component"
```

---

## Task 9: TonightChip, filter state, and URL wiring

Per the locked decision, Tonight and the day chips are mutually exclusive: one row, one selection, one URL param at a time.

**Files:**

- Create: `components/TonightChip.tsx`
- Create: `components/__tests__/TonightChip.test.tsx`
- Modify: `components/DayChips.tsx`
- Modify: `lib/data.ts`
- Modify: `components/HomeClient.tsx`
- Modify: `app/page.tsx`

- [ ] **Step 1: Write the failing TonightChip test**

Create `components/__tests__/TonightChip.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import TonightChip from "../TonightChip";

describe("TonightChip", () => {
  it("renders with a clear label", () => {
    render(<TonightChip active={false} onChange={() => {}} />);
    expect(
      screen.getByRole("button", { name: /on tonight/i }),
    ).toBeInTheDocument();
  });

  it("reports its state to assistive tech", () => {
    render(<TonightChip active={true} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /on tonight/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("styles the active state", () => {
    render(<TonightChip active={true} onChange={() => {}} />);
    expect(
      screen.getByRole("button", { name: /on tonight/i }).className,
    ).toMatch(/bg-brass/);
  });

  it("turns on when clicked while inactive", async () => {
    const onChange = vi.fn();
    render(<TonightChip active={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /on tonight/i }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("turns off when clicked while active", async () => {
    const onChange = vi.fn();
    render(<TonightChip active={true} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /on tonight/i }));
    expect(onChange).toHaveBeenCalledWith(false);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- components/__tests__/TonightChip.test.tsx`

Expected: FAIL - `Cannot find module '../TonightChip'`

- [ ] **Step 3: Create `components/TonightChip.tsx`**

```tsx
"use client";

interface Props {
  active: boolean;
  onChange: (active: boolean) => void;
}

export default function TonightChip({ active, onChange }: Props) {
  return (
    <button
      onClick={() => onChange(!active)}
      aria-pressed={active}
      className={[
        "px-2.5 py-1 rounded-full border text-xs transition-colors cursor-pointer whitespace-nowrap",
        active
          ? "bg-brass border-brass text-ink font-semibold"
          : "border-line text-chalk-dim hover:border-brass hover:text-brass",
      ].join(" ")}
    >
      On tonight
    </button>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- components/__tests__/TonightChip.test.tsx`

Expected: PASS - `5 tests passed`

- [ ] **Step 5: Write the failing exclusivity tests**

Append to `components/__tests__/DayChips.test.tsx`:

```tsx
import TonightChipForExclusivity from "../TonightChip";

describe("DayChips - Tonight exclusivity", () => {
  it("renders the Tonight chip first, before Any", () => {
    render(
      <DayChips
        value="any"
        tonight={false}
        onChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveAccessibleName(/on tonight/i);
  });

  it("drops the day selection when Tonight is switched on", async () => {
    const onChange = vi.fn();
    const onTonightChange = vi.fn();
    render(
      <DayChips
        value="wed"
        tonight={false}
        onChange={onChange}
        onTonightChange={onTonightChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /on tonight/i }));
    expect(onTonightChange).toHaveBeenCalledWith(true);
    expect(onChange).toHaveBeenCalledWith("any");
  });

  it("switches Tonight off when a day is picked", async () => {
    const onChange = vi.fn();
    const onTonightChange = vi.fn();
    render(
      <DayChips
        value="any"
        tonight={true}
        onChange={onChange}
        onTonightChange={onTonightChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thu" }));
    expect(onChange).toHaveBeenCalledWith("thu");
    expect(onTonightChange).toHaveBeenCalledWith(false);
  });

  it("shows no day chip as active while Tonight is on", () => {
    render(
      <DayChips
        value="any"
        tonight={true}
        onChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    expect(
      screen.getByRole("button", { name: /^any$/i }).className,
    ).not.toMatch(/bg-brass/);
  });
});
```

Note: the existing `DayChips` tests in this file call the component without the two new props. Update each of those four `render(...)` calls to pass `tonight={false}` and `onTonightChange={() => {}}` as well, or they will not compile.

- [ ] **Step 6: Run the tests to verify they fail**

Run: `npm run test:run -- components/__tests__/DayChips.test.tsx`

Expected: FAIL - `DayChips` does not accept `tonight` / `onTonightChange`, and no Tonight button is rendered.

- [ ] **Step 7: Rewrite `components/DayChips.tsx`**

```tsx
"use client";

import TonightChip from "./TonightChip";
import type { DayKey } from "@/lib/types";

const DAYS: { key: DayKey; label: string }[] = [
  { key: "mon", label: "Mon" },
  { key: "tue", label: "Tue" },
  { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" },
  { key: "fri", label: "Fri" },
  { key: "sat", label: "Sat" },
  { key: "sun", label: "Sun" },
];

interface Props {
  value: DayKey | "any";
  tonight: boolean;
  onChange: (day: DayKey | "any") => void;
  onTonightChange: (tonight: boolean) => void;
}

export default function DayChips({
  value,
  tonight,
  onChange,
  onTonightChange,
}: Props) {
  // Tonight and a specific day are mutually exclusive - selecting either clears
  // the other, so the row always shows exactly one active chip.
  const selectDay = (day: DayKey | "any") => {
    onChange(day);
    if (tonight) onTonightChange(false);
  };

  const selectTonight = (next: boolean) => {
    onTonightChange(next);
    if (next && value !== "any") onChange("any");
  };

  const chipCls = (active: boolean) =>
    [
      "px-2.5 py-1 rounded-full border text-xs transition-colors cursor-pointer whitespace-nowrap",
      active
        ? "bg-brass border-brass text-ink font-semibold"
        : "border-line text-chalk-dim hover:border-brass hover:text-brass",
    ].join(" ");

  return (
    <div className="flex gap-1 overflow-x-auto scrollbar-hide">
      <TonightChip active={tonight} onChange={selectTonight} />
      <button
        className={chipCls(!tonight && value === "any")}
        onClick={() => selectDay("any")}
      >
        Any
      </button>
      {DAYS.map(({ key, label }) => (
        <button
          key={key}
          className={chipCls(!tonight && value === key)}
          onClick={() => selectDay(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 8: Run the tests to verify they pass**

Run: `npm run test:run -- components/__tests__/DayChips.test.tsx`

Expected: PASS - `8 tests passed`

- [ ] **Step 9: Write the failing tonight-filter test**

Append to `lib/__tests__/data.test.ts`:

```ts
describe("getVenues - tonight filter", () => {
  // 21 Jul 2026 is a Tuesday; venues 1 and 8 are weekly Tuesday quizzes.
  const tuesday = new Date(2026, 6, 21, 9);

  it("returns only venues running today", () => {
    const results = getVenues({ tonight: true, within: 100 }, tuesday);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((v) => v.day === "tue")).toBe(true);
  });

  it("returns everything when tonight is off", () => {
    const all = getVenues({ within: 100 }, tuesday);
    const tonight = getVenues({ tonight: true, within: 100 }, tuesday);
    expect(tonight.length).toBeLessThan(all.length);
  });

  it("excludes a venue whose occurrence today is cancelled", () => {
    // Venue 8 is cancelled on 22 Dec 2026, a Tuesday
    const results = getVenues(
      { tonight: true, within: 100 },
      new Date(2026, 11, 22, 9),
    );
    expect(results.some((v) => v.slug === "wickham-tavern")).toBe(false);
  });
});
```

- [ ] **Step 10: Run the tests to verify they fail**

Run: `npm run test:run -- lib/__tests__/data.test.ts -t tonight`

Expected: FAIL - `getVenues` ignores `tonight` and takes no second argument, so the first test returns every venue.

- [ ] **Step 11: Add the tonight filter to `lib/data.ts`**

Add the import at the top:

```ts
import { nextOccurrence } from "./occurrence";
```

Replace `getVenues` with:

```ts
export function getVenues(
  filters: Partial<FilterState> = {},
  now: Date = new Date(),
): VenueWithDistance[] {
  const { day = "any", within = 5, q = "", tonight = false } = filters;
  const lower = q.toLowerCase();

  return withDistance(
    RAW_VENUES.filter((v) => {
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
```

- [ ] **Step 12: Run the tests to verify they pass**

Run: `npm run test:run -- lib/__tests__/data.test.ts`

Expected: PASS - `28 tests passed` (25 from Task 6 + 3 tonight-filter)

- [ ] **Step 13: Wire `tonight` through the page and client**

In `app/page.tsx`, replace `parseFilters` and the `SearchParams` interface:

```tsx
interface SearchParams {
  day?: string;
  within?: string;
  q?: string;
  tonight?: string;
}

const VALID_DAYS = new Set(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

function parseFilters(params: SearchParams): FilterState {
  const tonight = params.tonight === "1";
  // Tonight and a day filter are mutually exclusive; tonight wins if both appear.
  const day =
    !tonight && VALID_DAYS.has(params.day ?? "")
      ? (params.day as DayKey)
      : "any";
  const within = Math.min(5, Math.max(0.5, Number(params.within) || 3));
  const q = typeof params.q === "string" ? params.q : "";
  return { day, within, q, tonight };
}
```

In `components/HomeClient.tsx`, add a `now` state so the tonight filter and the labels agree on a single timestamp, resolved after mount:

```tsx
const [now, setNow] = useState<Date | null>(null);

useEffect(() => {
  setNow(new Date());
}, []);

const venues = getVenues(
  now ? filters : { ...filters, tonight: false },
  now ?? new Date(),
);
```

Update the import at the top of the file to pull in `useEffect`:

```tsx
import { useState, useEffect, useCallback } from "react";
```

Extend the URL sync inside `updateFilter` - add this line immediately after the `q` line:

```tsx
if (next.tonight) params.set("tonight", "1");
```

And pass the new props down to `FilterRail`:

```tsx
<FilterRail
  day={filters.day}
  tonight={filters.tonight}
  within={filters.within}
  q={filters.q}
  onDayChange={(day) => updateFilter({ day })}
  onTonightChange={(tonight) => updateFilter({ tonight })}
  onWithinChange={(within) => updateFilter({ within })}
  onQChange={(q) => updateFilter({ q })}
/>
```

Finally, in `components/FilterRail.tsx`, thread the two new props through to `DayChips`:

```tsx
interface Props {
  day: DayKey | "any";
  tonight: boolean;
  within: number;
  q: string;
  onDayChange: (day: DayKey | "any") => void;
  onTonightChange: (tonight: boolean) => void;
  onWithinChange: (miles: number) => void;
  onQChange: (q: string) => void;
}
```

and change the `DayChips` usage inside it to:

```tsx
<DayChips
  value={day}
  tonight={tonight}
  onChange={onDayChange}
  onTonightChange={onTonightChange}
/>
```

- [ ] **Step 14: Verify the project type-checks and all tests pass**

```bash
npx tsc --noEmit
npm run test:run
```

Expected: `tsc` produces no output. All tests pass with no regressions.

- [ ] **Step 15: Commit**

```bash
git add components/TonightChip.tsx components/__tests__/TonightChip.test.tsx components/DayChips.tsx components/__tests__/DayChips.test.tsx components/FilterRail.tsx components/HomeClient.tsx app/page.tsx lib/data.ts lib/__tests__/data.test.ts
git commit -m "feat: On tonight filter chip with URL sync"
```

---

## Task 10: Render occurrences in the card and the detail

**Files:**

- Modify: `components/VenueCard.tsx`
- Modify: `components/ListingDetail.tsx`
- Modify: `components/__tests__/VenueCard.test.tsx`
- Modify: `components/__tests__/ListingDetail.test.tsx`

- [ ] **Step 1: Write the failing VenueCard test**

The existing mock venue in `components/__tests__/VenueCard.test.tsx` needs the new required fields. Update it, then append the new test:

```tsx
const mockVenue: VenueWithDistance = {
  id: "1",
  slug: "foxed-badger",
  name: "The Foxed Badger",
  area: "Shoreditch",
  city: "London",
  lat: 51.522,
  lng: -0.078,
  day: "tue",
  startTime: "8:00pm",
  frequency: "Weekly",
  frequencyKey: "weekly",
  anchorDate: "2026-07-07",
  entryFeeRaw: "£2 per person",
  bookingRequired: false,
  host: "In-house",
  generalNotes: "Great quiz.",
  websiteUrl: "https://foxedbadger.co.uk",
  verification: {
    source: "pub",
    foundDate: "2 Apr",
    emailDate: "5 Apr",
    confirmedDate: "12 Jun",
  },
  _distanceMiles: 0.4,
};

describe("VenueCard - occurrence", () => {
  it("shows the next-date label", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(<VenueCard venue={mockVenue} selected={false} onClick={() => {}} />);
    expect(screen.getByText("On tonight")).toBeInTheDocument();
    vi.useRealTimers();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test:run -- components/__tests__/VenueCard.test.tsx`

Expected: FAIL - no element with the text `On tonight`.

- [ ] **Step 3: Render the label in `components/VenueCard.tsx`**

Add the import:

```tsx
import OccurrenceLabel from "./OccurrenceLabel";
```

Replace the metadata row at the bottom of the card with:

```tsx
<div className="flex items-center gap-1.5 text-[11px] text-chalk-dim flex-wrap">
  <OccurrenceLabel venue={venue} />
  <span className="text-line">·</span>
  <span>
    {DAY_LABELS[venue.day]} {venue.startTime}
  </span>
  <span className="text-line">·</span>
  <span>{venue._distanceMiles.toFixed(1)} mi</span>
  <span className="text-line">·</span>
  <span className="text-brass font-medium">{venue.entryFeeRaw}</span>
</div>
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:run -- components/__tests__/VenueCard.test.tsx`

Expected: PASS - `4 tests passed`

- [ ] **Step 5: Write the failing ListingDetail test**

Update the mock venue in `components/__tests__/ListingDetail.test.tsx` with the new required fields (`frequencyKey: 'weekly'`, `anchorDate: '2026-07-07'`), then append:

```tsx
describe("ListingDetail - occurrence", () => {
  it("shows the next quiz date prominently", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 22, 9));
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(screen.getByText(/next: tue 28 jul/i)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("shows an exception notice when one applies", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    const withException = {
      ...venue,
      exceptions: [
        {
          date: "2026-07-21",
          kind: "cancelled" as const,
          note: "Closed for a private party",
        },
      ],
    };
    render(
      <ListingDetail
        venue={withException}
        distanceMiles={0.4}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText(/closed for a private party/i)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("shows no exception notice when none applies", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(
      screen.queryByRole("img", { name: /schedule change/i }),
    ).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});
```

- [ ] **Step 6: Run the tests to verify they fail**

Run: `npm run test:run -- components/__tests__/ListingDetail.test.tsx`

Expected: FAIL - neither the next-date line nor the exception notice is rendered.

- [ ] **Step 7: Render both in `components/ListingDetail.tsx`**

Add the imports:

```tsx
import { useState, useEffect } from "react";
import ExceptionNotice from "./ExceptionNotice";
import { nextOccurrence, type Occurrence } from "@/lib/occurrence";
import { formatShort } from "@/lib/dates";
```

Add this immediately inside the component body, above the `domain` line:

```tsx
const [occurrence, setOccurrence] = useState<Occurrence | null>(null);

useEffect(() => {
  setOccurrence(nextOccurrence(venue, new Date()));
}, [venue]);
```

Then insert this block directly after the area/distance paragraph and before the fields grid:

```tsx
{
  occurrence && (
    <div className="mb-4 flex flex-col gap-2">
      <p className="text-[13px] font-semibold text-brass">
        {occurrence.isTonight
          ? `On tonight · ${occurrence.time}`
          : `Next quiz: ${formatShort(occurrence.date)}, ${occurrence.time}`}
      </p>
      {occurrence.exception && (
        <ExceptionNotice exception={occurrence.exception} />
      )}
    </div>
  );
}
```

- [ ] **Step 8: Run the tests to verify they pass**

Run: `npm run test:run -- components/__tests__/ListingDetail.test.tsx`

Expected: PASS - `8 tests passed`

- [ ] **Step 9: Verify the whole suite, types, lint, and build**

```bash
npm run test:run
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all tests pass; `tsc` and `lint` produce no output; the build succeeds and statically generates **ten** `/quiz/london/*` pages - the tenth being `/quiz/london/crooked-anchor`.

- [ ] **Step 10: Commit**

```bash
git add components/VenueCard.tsx components/ListingDetail.tsx components/__tests__/VenueCard.test.tsx components/__tests__/ListingDetail.test.tsx
git commit -m "feat: show next occurrence and exceptions in card and detail"
```

---

## Self-review

**Spec coverage:**

| Requirement (build spec §5.1/§6/§7/§9/§11, mvp §4/§5.1)               | Task                       |
| --------------------------------------------------------------------- | -------------------------- |
| `lib/occurrence.ts` pure, unit-tested                                 | 3, 4, 5                    |
| `nextOccurrence(venue, from)` signature                               | 3                          |
| Weekly pattern                                                        | 3                          |
| Fortnightly cycle from `anchorDate`                                   | 3                          |
| Monthly pattern via `weekOfMonth`                                     | 4                          |
| `exceptions` - cancelled and moved                                    | 5                          |
| Labels `On tonight` / `Tomorrow` / `Next: Tue 21 Jul`                 | 3                          |
| `frequencyKey`, `weekOfMonth`, `anchorDate`, `exceptions` on the type | 1                          |
| Mock venue with a fortnightly cycle                                   | 6                          |
| Mock venue with an exception                                          | 6                          |
| One instance of every supported variant in the mock data              | 6                          |
| Occurrence label on every card                                        | 10                         |
| Next date shown prominently on detail                                 | 10                         |
| Exception notice on detail                                            | 8, 10                      |
| `On tonight` chip, first in the filter rail                           | 9                          |
| Tonight filter drives map + list + URL together                       | 9                          |
| Trust states / exceptions not colour-alone                            | 8 (icon with `aria-label`) |

**Placeholder scan:** none. Every code step carries complete code; every run step names the command and the expected result.

**Type consistency:** `Occurrence` is defined in Task 3 and imported by name in Tasks 7 and 10. `EventException` is defined in Task 1 and used in Tasks 5, 8, 10. `nextOccurrence(venue, from)` keeps the same two-argument shape everywhere. `getVenues(filters, now)` gains its second parameter in Task 9 Step 11, and every call site - Task 9 Step 13 in `HomeClient`, plus the tests in Task 6 and Task 9 - passes it or relies on the documented default. `DayChips` gains `tonight` / `onTonightChange` in Task 9 Step 7, and both its existing tests (Step 5 note) and `FilterRail` (Step 13) are updated to match.

**Variant coverage:** Task 6 adds a tenth venue and asserts coverage with tests rather than trusting the table. After it, the mock data contains at least one instance of: all seven weekdays; all three `frequencyKey` values; `weekOfMonth` of 1 and 3; both exception kinds; exceptions with and without a `note`; `moved` with and without a `newTime`; both `verification.source` states; `bookingRequired` true and false; `foodDrinkDeals` present and absent; free and paid entry. The coverage tests fail loudly if a later edit drops one - that is the point of asserting it rather than documenting it.

**Known follow-on, deliberately out of scope:** `app/quiz/[city]/[slug]/page.tsx` renders `ListingDetailStatic`, which wraps `ListingDetail` - so the static listing pages pick up the occurrence block automatically through Task 10, with the `useEffect` computation keeping them correct despite being statically generated. No change to that route is needed.
