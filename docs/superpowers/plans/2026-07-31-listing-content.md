# §7 Listing Content Hierarchy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the listing detail page the fixed §7 section order, a status strip carrying the time-sensitive states, the theme schedule the last branch modelled but never displayed, and the stubbed "Spot something wrong?" form.

**Architecture:** §7's premise is that listing content varies enormously between pubs - one has a single note, another has a holiday closure _plus_ booking _plus_ a deal _plus_ a host. A fixed section order with sections that simply don't render when empty is what stops that variability becoming a layout problem. Derived state (holiday status, which theme is next) stays in pure `lib/` modules so it is testable without a DOM and swaps to Supabase unchanged.

**Tech Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · `lucide-react` · Vitest + React Testing Library

---

## The §7 order, and what exists today

| #   | Section                                                                                  | Today                                             |
| --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1   | Header - name, address, distance                                                         | ✅                                                |
| 2   | **Status strip** - next occurrence, this week's theme, holiday state, exception, booking | ⚠️ occurrence + exception only, no strip          |
| 3   | Trust stamp                                                                              | ⚠️ renders **below** the facts; §7 wants it above |
| 4   | The facts                                                                                | ✅                                                |
| 5   | Good to know (`generalNotes`)                                                            | ✅                                                |
| 6   | **Food & drink deals**                                                                   | ❌ in the type, never rendered                    |
| 7   | "How we know" trail                                                                      | ✅                                                |
| 8   | Website CTA                                                                              | ✅                                                |
| 9   | **"Spot something wrong?"**                                                              | ❌                                                |

---

## Decisions locked before this plan

| Question             | Decision                                                                                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Report form submit   | **Pure client state, no network.** Phase 1 forbids backend calls; a stub route would violate it and need tearing out.                                                                         |
| Holiday state source | Derived, per the table below - not stored.                                                                                                                                                    |
| `headlineNote`       | **Not in this plan.** §7 says detail shows the occurrence note in the strip and standing notes in their own section; `headlineNote` is a _card_ concern and belongs with the discovery chunk. |

**Out of scope:** `headlineNote`, Map/List/Split view modes, `HolidayBanner` on `/`, the route restructure, JSON-LD/sitemap/robots, growing the dataset to ~50.

---

## How holiday state is derived

§7 names four states. They map onto `occurrence_kind` exactly, because `schema.sql:66-71` documents `'special'` as _"runs as normal, other one-off note"_ - which is precisely what a positive holiday reply is.

| Next occurrence falls on a public holiday? | Overlay for that date | State                           |
| ------------------------------------------ | --------------------- | ------------------------------- |
| No                                         | -                     | _(nothing shown)_               |
| Yes                                        | `cancelled`           | **Off this week**               |
| Yes                                        | `moved`               | **Moved to {day}**              |
| Yes                                        | `special`             | **On as normal**                |
| Yes                                        | _none_                | **Not confirmed for this date** |

The last row is the §7a-honest one: we know a disruptive date is coming and have not heard back, so we say so rather than implying business as usual.

---

## File Structure

```
lib/
  holidays.ts             # CREATE: mock public_holidays + isPublicHoliday()
  status.ts               # CREATE: holidayState() + upcomingThemes() + themeFor()
  types.ts                # MODIFY: nothing new - occurrences[] already carries themes
  data.ts                 # MODIFY: holiday + theme fixtures
  __tests__/holidays.test.ts   # CREATE
  __tests__/status.test.ts     # CREATE

components/
  StatusStrip.tsx         # CREATE: §7 section 2
  ThemeSchedule.tsx       # CREATE: the upcoming-themes list
  ReportIssueForm.tsx     # CREATE: §7 section 9, stubbed
  ListingDetail.tsx       # MODIFY: reorder to §7, add deals + report
  __tests__/StatusStrip.test.tsx     # CREATE
  __tests__/ThemeSchedule.test.tsx   # CREATE
  __tests__/ReportIssueForm.test.tsx # CREATE
```

---

## Task 1: Public holidays

**Files:** Create `lib/holidays.ts`, `lib/__tests__/holidays.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from "vitest";
import { isPublicHoliday, publicHolidayOn } from "../holidays";
import { parseISODate } from "../dates";

describe("publicHolidayOn", () => {
  it("finds a known bank holiday", () => {
    expect(publicHolidayOn(parseISODate("2026-12-25"))?.name).toMatch(
      /christmas/i,
    );
  });

  it("returns undefined for an ordinary day", () => {
    expect(publicHolidayOn(parseISODate("2026-07-21"))).toBeUndefined();
  });
});

describe("isPublicHoliday", () => {
  it("is true on a holiday", () => {
    expect(isPublicHoliday(parseISODate("2026-12-25"))).toBe(true);
  });

  it("is false the day after", () => {
    expect(isPublicHoliday(parseISODate("2026-12-27"))).toBe(false);
  });

  it("covers the Monday-heavy bank holidays that hit quiz nights hardest", () => {
    // UK bank holidays are overwhelmingly Mondays, so Monday quizzes are
    // disrupted several times a year - the reason this exists at all.
    const mondays = ["2026-05-04", "2026-05-25", "2026-08-31"];
    for (const d of mondays)
      expect(isPublicHoliday(parseISODate(d))).toBe(true);
  });
});
```

- [ ] **Step 2: Run - expect FAIL** (`Cannot find module '../holidays'`)

- [ ] **Step 3: Implement `lib/holidays.ts`**

```ts
import { toISODate } from "./dates";

export interface PublicHoliday {
  date: string; // ISO 'YYYY-MM-DD'
  name: string;
  /** How likely this is to disrupt a pub's normal schedule. Mirrors
   *  `public_holidays.disruption`. */
  disruption: "high" | "medium" | "low";
}

/**
 * Mock of `public_holidays` for England and Wales, 2026–27.
 *
 * Deliberately a plain list: Phase 1 has no backend, and the shape mirrors the
 * table so the swap is mechanical. Note how many are Mondays - that is exactly
 * why holiday handling matters, since Monday quizzes get hit repeatedly.
 */
const HOLIDAYS: PublicHoliday[] = [
  { date: "2026-05-04", name: "Early May bank holiday", disruption: "medium" },
  { date: "2026-05-25", name: "Spring bank holiday", disruption: "medium" },
  { date: "2026-08-31", name: "Summer bank holiday", disruption: "medium" },
  { date: "2026-12-25", name: "Christmas Day", disruption: "high" },
  { date: "2026-12-26", name: "Boxing Day", disruption: "high" },
  { date: "2026-12-28", name: "Boxing Day (substitute)", disruption: "high" },
  { date: "2027-01-01", name: "New Year's Day", disruption: "high" },
];

export function publicHolidayOn(date: Date): PublicHoliday | undefined {
  const iso = toISODate(date);
  return HOLIDAYS.find((h) => h.date === iso);
}

export function isPublicHoliday(date: Date): boolean {
  return publicHolidayOn(date) !== undefined;
}
```

- [ ] **Step 4: Run - expect PASS** (5 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/holidays.ts lib/__tests__/holidays.test.ts
git commit -m "feat: add mock public holidays"
```

---

## Task 2: Derived status - holiday state and themes

**Files:** Create `lib/status.ts`, `lib/__tests__/status.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from "vitest";
import { holidayState, themeFor, upcomingThemes } from "../status";
import { nextOccurrence } from "../occurrence";
import type { TriviaVenue } from "../types";

function venue(overrides: Partial<TriviaVenue> = {}): TriviaVenue {
  return {
    id: "x",
    slug: "x",
    name: "X",
    area: "A",
    street: "S",
    city: "London",
    lat: 51.5,
    lng: -0.09,
    day: "fri",
    startTime: "8:00pm",
    frequency: "Weekly",
    frequencyKey: "weekly",
    anchorDate: "2026-12-25",
    entryFeeRaw: null,
    bookingRequired: null,
    host: null,
    generalNotes: null,
    websiteUrl: "https://x.co",
    status: "live",
    verification: {
      source: "pub",
      foundDate: "2026-01-01",
      emailDate: "2026-01-02",
      confirmedDate: "2026-06-01",
    },
    ...overrides,
  };
}
const at = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 9);
};

describe("holidayState", () => {
  it("is null when the next occurrence is not a holiday", () => {
    const v = venue({ anchorDate: "2026-07-03" }); // an ordinary Friday
    expect(holidayState(v, nextOccurrence(v, at("2026-07-01"))!)).toBeNull();
  });

  it('reports "not confirmed" when a holiday has no occurrence row', () => {
    // The honest gap: we know a disruptive date is coming and have not heard.
    const v = venue();
    expect(holidayState(v, nextOccurrence(v, at("2026-12-25"))!)?.kind).toBe(
      "unconfirmed",
    );
  });

  it('reports "on as normal" for a special row', () => {
    const v = venue({
      occurrences: [
        { date: "2026-12-25", kind: "special", note: "Running as usual" },
      ],
    });
    expect(holidayState(v, nextOccurrence(v, at("2026-12-25"))!)?.kind).toBe(
      "on",
    );
  });

  it('reports "off" when the holiday night is cancelled', () => {
    const v = venue({
      occurrences: [{ date: "2026-12-25", kind: "cancelled", note: "Closed" }],
    });
    // Cancelled pushes the occurrence to 1 Jan, itself a holiday with no row,
    // so the state describes the date we skipped.
    const occ = nextOccurrence(v, at("2026-12-25"))!;
    expect(holidayState(v, occ)?.kind).toBe("off");
  });

  it('reports "moved" with the new day', () => {
    const v = venue({
      occurrences: [
        { date: "2026-12-25", kind: "moved", newDate: "2026-12-24" },
      ],
    });
    const state = holidayState(v, nextOccurrence(v, at("2026-12-24"))!);
    expect(state?.kind).toBe("moved");
    expect(state?.label).toMatch(/thursday/i);
  });
});

describe("themeFor", () => {
  it("returns the theme on the next occurrence", () => {
    const v = venue({
      anchorDate: "2026-07-03",
      occurrences: [{ date: "2026-07-03", kind: "themed", theme: "90s music" }],
    });
    expect(themeFor(nextOccurrence(v, at("2026-07-03"))!)).toBe("90s music");
  });

  it("returns null when the night has no theme", () => {
    const v = venue({ anchorDate: "2026-07-03" });
    expect(themeFor(nextOccurrence(v, at("2026-07-03"))!)).toBeNull();
  });

  it("returns null for a cancellation, which is not a theme", () => {
    const v = venue({
      anchorDate: "2026-07-03",
      occurrences: [{ date: "2026-07-03", kind: "cancelled" }],
    });
    expect(themeFor(nextOccurrence(v, at("2026-07-03"))!)).toBeNull();
  });
});

describe("upcomingThemes", () => {
  const themed = venue({
    anchorDate: "2026-07-03",
    occurrences: [
      { date: "2026-06-26", kind: "themed", theme: "Old news" },
      { date: "2026-07-03", kind: "themed", theme: "Film" },
      { date: "2026-07-10", kind: "themed", theme: "Music" },
      { date: "2026-07-17", kind: "themed", theme: "General" },
      { date: "2026-07-24", kind: "special", note: "Charity night" },
    ],
  });

  it("lists future themes in date order", () => {
    const list = upcomingThemes(themed, at("2026-07-01"));
    expect(list.map((t) => t.theme)).toEqual(["Film", "Music", "General"]);
  });

  it("drops past-dated themes silently", () => {
    // §7: never show yesterday's theme.
    expect(
      upcomingThemes(themed, at("2026-07-01")).some(
        (t) => t.theme === "Old news",
      ),
    ).toBe(false);
  });

  it("ignores non-themed rows", () => {
    expect(
      upcomingThemes(themed, at("2026-07-01")).some(
        (t) => t.theme === undefined,
      ),
    ).toBe(false);
  });

  it("returns an empty list when nothing is themed", () => {
    expect(
      upcomingThemes(venue({ anchorDate: "2026-07-03" }), at("2026-07-01")),
    ).toEqual([]);
  });
});
```

- [ ] **Step 2: Run - expect FAIL**

- [ ] **Step 3: Implement `lib/status.ts`**

```ts
import type { TriviaVenue } from "./types";
import type { Occurrence } from "./occurrence";
import { publicHolidayOn } from "./holidays";
import {
  startOfLocalDay,
  parseISODate,
  dayDiff,
  toISODate,
  weekdayIndex,
} from "./dates";

const WEEKDAY_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export type HolidayStateKind = "on" | "off" | "moved" | "unconfirmed";

export interface HolidayState {
  kind: HolidayStateKind;
  label: string;
  holidayName: string;
}

/**
 * Whether a public holiday affects this venue's next occurrence, and what we
 * actually know about it.
 *
 * Derived, never stored. The `unconfirmed` case is the point of the feature:
 * a disruptive date is coming and no reply has landed, so the listing says so
 * rather than implying business as usual.
 */
export function holidayState(
  venue: TriviaVenue,
  occ: Occurrence,
): HolidayState | null {
  // A cancellation or move carries the date it applied to, which is the date
  // worth describing - the returned occurrence has already moved past it.
  const affected = occ.overlay ? parseISODate(occ.overlay.date) : occ.date;
  const holiday = publicHolidayOn(affected);
  if (!holiday) return null;

  const overlay = occ.overlay;
  if (!overlay || overlay.date !== toISODate(affected)) {
    return {
      kind: "unconfirmed",
      label: "Not confirmed for this date",
      holidayName: holiday.name,
    };
  }

  switch (overlay.kind) {
    case "cancelled":
      return { kind: "off", label: "Off this week", holidayName: holiday.name };
    case "moved": {
      const day = WEEKDAY_FULL[weekdayIndex(parseISODate(overlay.newDate))];
      return {
        kind: "moved",
        label: `Moved to ${day}`,
        holidayName: holiday.name,
      };
    }
    default:
      return { kind: "on", label: "On as normal", holidayName: holiday.name };
  }
}

/** The theme on this occurrence, or null. Never "unknown" - §7 is explicit
 *  that an absent theme is not missing data, it is simply no theme. */
export function themeFor(occ: Occurrence): string | null {
  const o = occ.overlay;
  if (!o) return null;
  if (o.kind === "themed") return o.theme;
  if (o.kind === "special" && o.theme) return o.theme;
  return null;
}

export interface UpcomingTheme {
  date: Date;
  theme: string;
}

/**
 * Forward-dated themes, soonest first.
 *
 * Pubs often plan themes weeks ahead, and a schedule is a planning tool -
 * people pick the night they are good at. Past dates drop silently.
 */
export function upcomingThemes(
  venue: TriviaVenue,
  from: Date,
): UpcomingTheme[] {
  const start = startOfLocalDay(from);
  return (venue.occurrences ?? [])
    .flatMap((o) => {
      const theme =
        o.kind === "themed"
          ? o.theme
          : o.kind === "special"
            ? o.theme
            : undefined;
      if (!theme) return [];
      const date = parseISODate(o.date);
      return dayDiff(start, date) < 0 ? [] : [{ date, theme }];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}
```

- [ ] **Step 4: Run - expect PASS** (12 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/status.ts lib/__tests__/status.test.ts
git commit -m "feat: derive holiday state and theme schedule"
```

---

## Task 3: StatusStrip

**Files:** Create `components/StatusStrip.tsx`, `components/__tests__/StatusStrip.test.tsx`

- [ ] **Step 1: Write the failing tests**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import StatusStrip from "../StatusStrip";
import { getVenueBySlug } from "@/lib/data";
import { nextOccurrence } from "@/lib/occurrence";

const venue = getVenueBySlug("london", "the-foxed-badger-shoreditch")!;
const occ = (from: Date) => nextOccurrence(venue, from)!;

describe("StatusStrip", () => {
  it("leads with the next occurrence", () => {
    render(
      <StatusStrip venue={venue} occurrence={occ(new Date(2026, 6, 22))} />,
    );
    expect(screen.getByText(/next quiz:/i)).toBeInTheDocument();
  });

  it('says "On tonight" when it is tonight', () => {
    render(
      <StatusStrip venue={venue} occurrence={occ(new Date(2026, 6, 21))} />,
    );
    expect(screen.getByText(/on tonight/i)).toBeInTheDocument();
  });

  it("shows a booking flag only when booking is required", () => {
    const booking = { ...venue, bookingRequired: true };
    render(
      <StatusStrip venue={booking} occurrence={occ(new Date(2026, 6, 22))} />,
    );
    expect(screen.getByText(/booking required/i)).toBeInTheDocument();
  });

  it("shows no booking flag when booking is not required", () => {
    render(
      <StatusStrip
        venue={{ ...venue, bookingRequired: false }}
        occurrence={occ(new Date(2026, 6, 22))}
      />,
    );
    expect(screen.queryByText(/booking required/i)).not.toBeInTheDocument();
  });

  it("shows no booking flag when booking is unknown", () => {
    // Unknown is not "required" - §7a. The facts grid says "not confirmed";
    // the strip stays silent rather than implying either way.
    render(
      <StatusStrip
        venue={{ ...venue, bookingRequired: null }}
        occurrence={occ(new Date(2026, 6, 22))}
      />,
    );
    expect(screen.queryByText(/booking required/i)).not.toBeInTheDocument();
  });

  it("surfaces this week's theme", () => {
    const themed = {
      ...venue,
      occurrences: [
        { date: "2026-07-21", kind: "themed" as const, theme: "90s music" },
      ],
    };
    render(
      <StatusStrip
        venue={themed}
        occurrence={nextOccurrence(themed, new Date(2026, 6, 21))!}
      />,
    );
    expect(screen.getByText(/this week: 90s music/i)).toBeInTheDocument();
  });

  it("shows nothing about themes when there is none", () => {
    render(
      <StatusStrip venue={venue} occurrence={occ(new Date(2026, 6, 22))} />,
    );
    expect(screen.queryByText(/this week:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/not confirmed/i)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run - expect FAIL**

- [ ] **Step 3: Implement `components/StatusStrip.tsx`**

```tsx
import { CalendarCheck, Sparkles, Ticket } from "lucide-react";
import ExceptionNotice from "./ExceptionNotice";
import { formatShort } from "@/lib/dates";
import { holidayState, themeFor } from "@/lib/status";
import type { Occurrence } from "@/lib/occurrence";
import type { TriviaVenue } from "@/lib/types";

interface Props {
  venue: TriviaVenue;
  occurrence: Occurrence;
}

/**
 * §7 section 2 - the time-sensitive states that change whether you should go
 * tonight. Sits above the facts deliberately: they must never be buried below
 * the entry fee. Renders nothing at all when nothing applies.
 */
export default function StatusStrip({ venue, occurrence }: Props) {
  const theme = themeFor(occurrence);
  const holiday = holidayState(venue, occurrence);
  // Booking shows only when definitely required. Unknown stays silent here -
  // the facts grid is where "not confirmed" belongs.
  const booking = venue.bookingRequired === true;

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-xl border border-line bg-ink px-3.5 py-3">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-brass">
        <CalendarCheck size={14} aria-hidden="true" />
        {occurrence.isTonight
          ? `On tonight · ${occurrence.time}`
          : `Next quiz: ${formatShort(occurrence.date)}, ${occurrence.time}`}
      </p>

      {theme && (
        <p className="flex items-center gap-2 text-[12px] text-chalk">
          <Sparkles size={13} className="text-brass-soft" aria-hidden="true" />
          This week: {theme}
        </p>
      )}

      {holiday && (
        <p className="text-[12px] text-chalk-dim">
          <span className="text-chalk">{holiday.label}</span> ·{" "}
          {holiday.holidayName}
        </p>
      )}

      {occurrence.overlay && (
        <ExceptionNotice occurrence={occurrence.overlay} />
      )}

      {booking && (
        <p className="flex items-center gap-2 text-[12px] text-website">
          <Ticket size={13} aria-hidden="true" />
          Booking required
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run - expect PASS** (7 tests)

- [ ] **Step 5: Commit**

```bash
git add components/StatusStrip.tsx components/__tests__/StatusStrip.test.tsx
git commit -m "feat: StatusStrip for the time-sensitive listing states"
```

---

## Task 4: ThemeSchedule

**Files:** Create `components/ThemeSchedule.tsx`, `components/__tests__/ThemeSchedule.test.tsx`

- [ ] **Step 1: Write the failing tests**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import ThemeSchedule from "../ThemeSchedule";
import { parseISODate } from "@/lib/dates";

const themes = [
  { date: parseISODate("2026-08-14"), theme: "Film" },
  { date: parseISODate("2026-08-21"), theme: "Music" },
  { date: parseISODate("2026-08-28"), theme: "General" },
];

describe("ThemeSchedule", () => {
  it("lists each upcoming theme with its date", () => {
    render(<ThemeSchedule themes={themes} />);
    expect(screen.getByText(/14 Aug/)).toBeInTheDocument();
    expect(screen.getByText(/Film/)).toBeInTheDocument();
    expect(screen.getByText(/28 Aug/)).toBeInTheDocument();
  });

  it("renders nothing when there are no themes", () => {
    // §7: where none is known, show nothing - never "not confirmed".
    const { container } = render(<ThemeSchedule themes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for a single theme, which the strip already shows", () => {
    const { container } = render(<ThemeSchedule themes={[themes[0]!]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
```

- [ ] **Step 2: Run - expect FAIL**

- [ ] **Step 3: Implement `components/ThemeSchedule.tsx`**

```tsx
import { formatShort } from "@/lib/dates";
import type { UpcomingTheme } from "@/lib/status";

interface Props {
  themes: UpcomingTheme[];
}

/**
 * The forward theme schedule. A planning tool, not a footnote - people pick
 * the night they are good at.
 *
 * Renders nothing for zero or one theme: with one, the status strip has
 * already said it, and repeating it would just be noise.
 */
export default function ThemeSchedule({ themes }: Props) {
  if (themes.length < 2) return null;

  return (
    <div className="mb-4">
      <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-2">
        Coming up
      </p>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-chalk-dim">
        {themes.map((t) => (
          <li key={t.date.toISOString()}>
            <span className="text-chalk">
              {formatShort(t.date).replace(/^\w+ /, "")}
            </span>
            {": "}
            {t.theme}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 4: Run - expect PASS** (3 tests)

- [ ] **Step 5: Commit**

```bash
git add components/ThemeSchedule.tsx components/__tests__/ThemeSchedule.test.tsx
git commit -m "feat: forward theme schedule on the listing"
```

---

## Task 5: ReportIssueForm

**Files:** Create `components/ReportIssueForm.tsx`, `components/__tests__/ReportIssueForm.test.tsx`

Phase 1 is **UI only**. §2 forbids backend calls and browser storage, so submitting flips local state to a thank-you panel - nothing to tear out when the real endpoint arrives.

- [ ] **Step 1: Write the failing tests**

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect } from "vitest";
import ReportIssueForm from "../ReportIssueForm";

describe("ReportIssueForm", () => {
  it("starts collapsed behind a link", () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    expect(
      screen.getByRole("button", { name: /spot something wrong/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("opens the form with the four reasons", async () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    await userEvent.click(
      screen.getByRole("button", { name: /spot something wrong/i }),
    );
    for (const label of [
      /not running/i,
      /details are wrong/i,
      /venue closed/i,
      /other/i,
    ]) {
      expect(screen.getByRole("radio", { name: label })).toBeInTheDocument();
    }
  });

  it("takes an optional comment", async () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    await userEvent.click(
      screen.getByRole("button", { name: /spot something wrong/i }),
    );
    expect(
      screen.getByRole("textbox", { name: /anything else/i }),
    ).toBeInTheDocument();
  });

  it("shows the thank-you state after submitting", async () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    await userEvent.click(
      screen.getByRole("button", { name: /spot something wrong/i }),
    );
    await userEvent.click(screen.getByRole("radio", { name: /not running/i }));
    await userEvent.click(screen.getByRole("button", { name: /send/i }));
    expect(screen.getByText(/thanks/i)).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("will not submit without a reason", async () => {
    render(<ReportIssueForm venueName="The Foxed Badger" />);
    await userEvent.click(
      screen.getByRole("button", { name: /spot something wrong/i }),
    );
    await userEvent.click(screen.getByRole("button", { name: /send/i }));
    expect(screen.queryByText(/thanks/i)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run - expect FAIL**

- [ ] **Step 3: Implement `components/ReportIssueForm.tsx`**

```tsx
"use client";

import { useState } from "react";
import { Flag } from "lucide-react";

const REASONS = [
  { value: "not_running", label: "It's not running" },
  { value: "details_wrong", label: "Details are wrong" },
  { value: "venue_closed", label: "Venue closed" },
  { value: "other", label: "Other" },
] as const;

interface Props {
  venueName: string;
}

/**
 * §7 section 9 - the crowd accuracy signal that fills the gap between
 * quarterly email sweeps.
 *
 * Phase 1 is UI only: §2 forbids backend calls and browser storage, so submit
 * flips local state to the thank-you panel. Nothing here needs tearing out
 * when this later posts a `user_report` to the review queue.
 */
export default function ReportIssueForm({ venueName }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <p className="mt-5 rounded-lg border border-confirmed/25 bg-confirmed/8 px-3 py-2.5 text-[12px] text-chalk">
        Thanks - we&apos;ll check this with {venueName}.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="mt-5 flex items-center gap-1.5 text-[12px] text-chalk-dim hover:text-brass transition-colors"
      >
        <Flag size={12} aria-hidden="true" />
        Spot something wrong?
      </button>
    );
  }

  return (
    <div className="mt-5 rounded-lg border border-line bg-ink p-3.5">
      <fieldset>
        <legend className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-2">
          What&apos;s wrong?
        </legend>
        <div role="radiogroup" className="flex flex-col gap-1.5 mb-3">
          {REASONS.map((r) => (
            <label
              key={r.value}
              className="flex items-center gap-2 text-[12px] text-chalk cursor-pointer"
            >
              <input
                type="radio"
                name="reason"
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
                className="accent-brass"
              />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label
        className="block text-[11px] text-chalk-dim mb-1"
        htmlFor="report-comment"
      >
        Anything else? (optional)
      </label>
      <textarea
        id="report-comment"
        rows={2}
        className="w-full rounded-md border border-line bg-bottle px-2 py-1.5 text-[12px] text-chalk outline-none focus-visible:border-brass"
      />

      <button
        onClick={() => reason && setSent(true)}
        className="mt-2.5 rounded-md bg-brass px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-brass-soft transition-colors disabled:opacity-40"
        disabled={!reason}
      >
        Send
      </button>
    </div>
  );
}
```

- [ ] **Step 4: Run - expect PASS** (5 tests)

- [ ] **Step 5: Commit**

```bash
git add components/ReportIssueForm.tsx components/__tests__/ReportIssueForm.test.tsx
git commit -m "feat: stubbed Spot something wrong report form"
```

---

## Task 6: Reorder ListingDetail to the §7 hierarchy

**Files:** Modify `components/ListingDetail.tsx`, `components/__tests__/ListingDetail.test.tsx`

Two structural bugs to fix alongside the additions: the trust stamp currently renders **below** the facts (§7 puts it above), and `foodDrinkDeals` exists on the type but is **never rendered at all**.

- [ ] **Step 1: Write the failing tests**

```tsx
describe("ListingDetail - §7 content hierarchy", () => {
  const venue = getVenueBySlug("london", "the-hopful-islington")!; // has foodDrinkDeals

  it("renders the food & drink deals section", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={1} onClose={() => {}} />,
    );
    expect(screen.getByText(/burger \+ pint/i)).toBeInTheDocument();
  });

  it("hides the deals section entirely when absent", () => {
    render(
      <ListingDetail
        venue={{ ...venue, foodDrinkDeals: undefined }}
        distanceMiles={1}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText(/food & drink/i)).not.toBeInTheDocument();
  });

  it("puts the trust stamp above the facts", () => {
    const { container } = render(
      <ListingDetail venue={venue} distanceMiles={1} onClose={() => {}} />,
    );
    const html = container.innerHTML;
    // §7 order: status strip -> trust stamp -> the facts.
    expect(html.indexOf("From their website")).toBeLessThan(
      html.indexOf("Frequency"),
    );
  });

  it("offers the report form", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={1} onClose={() => {}} />,
    );
    expect(
      screen.getByRole("button", { name: /spot something wrong/i }),
    ).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run - expect FAIL**

- [ ] **Step 3: Restructure the component body**

Replace the render body between the header and the trail so the order is exactly §7. Keep the existing `useMounted` guard on `occurrence` and the render-time `trust` computation - both were deliberate.

```tsx
{
  /* 2. Status strip - only when there is an occurrence to describe */
}
{
  occurrence && <StatusStrip venue={venue} occurrence={occurrence} />;
}

{
  /* Forward theme schedule sits directly below the strip */
}
{
  occurrence && <ThemeSchedule themes={upcomingThemes(venue, new Date())} />;
}

{
  /* 3. Trust stamp - above the facts, never buried below the fee */
}
<div className="mb-4">
  <TrustStamp verification={venue.verification} age={trust.age} />
</div>;

{
  /* 4. The facts */
}
<div className="grid grid-cols-2 gap-2.5 mb-4">
  {fields.map((f) => (
    <div key={f.label} className="bg-ink rounded-lg px-3 py-2.5">
      <p className="font-display text-[9px] tracking-[1.5px] uppercase text-chalk-dim mb-1">
        {f.label}
      </p>
      <FactValue label={f.label} value={f.value} accent={f.accent} />
    </div>
  ))}
</div>;

{
  /* 5. Good to know */
}
{
  venue.generalNotes !== null && (
    <div className="border-l-2 border-brass bg-ink rounded-r-lg px-3 py-2.5 mb-4 text-[12px] text-chalk-dim leading-relaxed">
      {venue.generalNotes}
    </div>
  );
}

{
  /* 6. Food & drink deals - hidden entirely when absent */
}
{
  venue.foodDrinkDeals && (
    <div className="mb-4">
      <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-1.5">
        Food &amp; drink
      </p>
      <p className="text-[12px] text-chalk-dim leading-relaxed">
        {venue.foodDrinkDeals}
      </p>
    </div>
  );
}
```

Then, after the existing trail and website CTA, add section 9:

```tsx
<ReportIssueForm venueName={venue.name} />
```

Remove the old inline occurrence block and the old `TrustStamp` placement, and add the imports:

```tsx
import StatusStrip from "./StatusStrip";
import ThemeSchedule from "./ThemeSchedule";
import ReportIssueForm from "./ReportIssueForm";
import { upcomingThemes } from "@/lib/status";
```

- [ ] **Step 4: Run the full suite - expect PASS**

Some existing `ListingDetail` assertions reference the old inline occurrence markup. Update them to match the strip; do not delete coverage.

- [ ] **Step 5: Verify order visually**

```bash
npm run dev
```

Open `/quiz/london/the-hopful-islington` and confirm top-to-bottom: header → status strip → coming up → trust stamp → facts → good to know → food & drink → how we know → website → report link.

- [ ] **Step 6: Commit**

```bash
git add components lib
git commit -m "feat: apply the §7 section order to the listing detail"
```

---

## Task 7: Mock data - holiday states and themes

§7 requires _at least one listing with an exception and two different holiday states_, plus §9's theme cases: a published run, a next-only, and none at all.

**Files:** Modify `lib/data.ts`, `lib/__tests__/data.test.ts`

- [ ] **Step 1: Write the failing coverage tests**

```ts
describe("mock data - §7 status and theme cases", () => {
  const all = () => getVenues({ within: 100 });

  it("covers at least two different holiday states", () => {
    const states = new Set(
      all().flatMap((v) => {
        const occ = nextOccurrence(v, new Date(2026, 11, 20));
        const s = occ ? holidayState(v, occ) : null;
        return s ? [s.kind] : [];
      }),
    );
    expect(states.size).toBeGreaterThanOrEqual(2);
  });

  it("includes a venue with a published run of upcoming themes", () => {
    const runs = all().filter(
      (v) => upcomingThemes(v, new Date(2026, 6, 21)).length >= 4,
    );
    expect(runs.length).toBeGreaterThanOrEqual(1);
  });

  it("includes a venue with only the next theme known", () => {
    const single = all().filter(
      (v) => upcomingThemes(v, new Date(2026, 6, 21)).length === 1,
    );
    expect(single.length).toBeGreaterThanOrEqual(1);
  });

  it("includes a venue with no theme at all", () => {
    const none = all().filter(
      (v) => upcomingThemes(v, new Date(2026, 6, 21)).length === 0,
    );
    expect(none.length).toBeGreaterThanOrEqual(1);
  });

  it("includes a special occurrence with a note but no theme", () => {
    const specials = all()
      .flatMap((v) => v.occurrences ?? [])
      .filter((o) => o.kind === "special" && o.note && !o.theme);
    expect(specials.length).toBeGreaterThanOrEqual(1);
  });

  it("gives every venue a themeRotation or none, never an empty string", () => {
    for (const v of all()) {
      if (v.themeRotation !== undefined)
        expect(v.themeRotation.length).toBeGreaterThan(0);
    }
  });
});
```

Add imports for `holidayState` and `upcomingThemes` from `../status`.

- [ ] **Step 2: Run - expect FAIL**

- [ ] **Step 3: Add the fixtures**

Add to existing venues (do **not** create new ones - the dataset grows to ~50 in a later chunk):

**`the-foxed-badger-shoreditch`** - a published run of four themes plus a rotation:

```ts
    themeRotation: 'Rotates: music, film, general',
    occurrences: [
      { date: '2026-07-21', kind: 'themed', theme: '90s music' },
      { date: '2026-07-28', kind: 'themed', theme: 'Film' },
      { date: '2026-08-04', kind: 'themed', theme: 'General knowledge' },
      { date: '2026-08-11', kind: 'themed', theme: 'Sport' },
    ],
```

**`anchor-compass-london-bridge`** - only the next theme known:

```ts
    occurrences: [{ date: '2026-07-22', kind: 'themed', theme: 'Christmas in July' }],
```

**`the-tipsy-vicar-clerkenwell`** - a Monday quiz, so bank-holiday-prone. Give it two holiday states across the dataset by confirming one and leaving another unconfirmed:

```ts
    occurrences: [
      // Confirmed running on the summer bank holiday - 'special' is exactly
      // "runs as normal, other one-off note".
      { date: '2026-08-31', kind: 'special', note: 'Bank holiday - on as normal' },
    ],
```

**`brunels-arms-bermondsey`** - a near-term special with a note and no theme, for the card precedence rule later:

```ts
    occurrences: [{ date: '2026-07-23', kind: 'special', note: 'Charity night - £5 entry' }],
```

`wickham-tavern-bethnal-green` already carries the Christmas cancellations, which supply the `off` state. Leave the remaining venues without occurrences so "no theme at all" is covered.

- [ ] **Step 4: Run the full suite - expect PASS**

Adding occurrences changes which venue is "on tonight" on given dates. If an existing tonight-filter or occurrence test breaks, check whether the new value is _correct_ before touching the test - a themed row must not change any date.

- [ ] **Step 5: Verify in the running app**

```bash
npm run dev
```

- `/quiz/london/the-foxed-badger-shoreditch` - strip shows "This week: …", "Coming up" lists four
- `/quiz/london/anchor-compass-london-bridge` - strip shows the theme, no "Coming up" list
- `/quiz/london/the-tipsy-vicar-clerkenwell` - around 31 Aug, "On as normal · Summer bank holiday"
- `/quiz/london/bell-whistle-hoxton` - no theme content anywhere, no "not confirmed"

- [ ] **Step 6: Commit**

```bash
git add lib
git commit -m "feat: add holiday and theme fixtures to the mock data"
```

---

## Self-review

**Spec coverage:**

| §7 requirement                             | Task                                                      |
| ------------------------------------------ | --------------------------------------------------------- |
| Fixed section order, empty sections hidden | 6                                                         |
| Status strip above the facts               | 3, 6                                                      |
| Next occurrence in the strip               | 3                                                         |
| This week's theme                          | 2, 3                                                      |
| Holiday state (4 kinds)                    | 1, 2, 3                                                   |
| Exception notice in the strip              | 3                                                         |
| Booking flag                               | 3                                                         |
| Upcoming themes list                       | 2, 4                                                      |
| Themes: absence renders nothing            | 2, 3, 4                                                   |
| Themes never affect the trust badge        | inherited - `confirmationState` reads only `verification` |
| Past themes drop silently                  | 2                                                         |
| Food & drink deals section                 | 6                                                         |
| "Spot something wrong?" stubbed            | 5                                                         |
| Mock: exception + two holiday states       | 7                                                         |
| Mock: theme run / next-only / none         | 7                                                         |

**Not covered here, deliberately:** `headlineNote` and the card precedence rule (discovery chunk), `HolidayBanner` on `/` (discovery chunk), the route restructure and SEO.

**Type consistency:** `HolidayState`/`UpcomingTheme` defined in Task 2, consumed in Tasks 3, 4, 6, 7. `StatusStrip` takes `(venue, occurrence)` throughout. `ThemeSchedule` takes `UpcomingTheme[]`, produced only by `upcomingThemes`.

**Watch for:** Task 3's tests build venues by spreading a real one from `lib/data.ts`. If Task 7 later gives that venue `occurrences`, a Task 3 assertion about "no theme" could start failing. Task 3 uses `the-foxed-badger-shoreditch`, which Task 7 _does_ give themes - so Task 7 must re-point those two "no theme" assertions at a venue that still has none, e.g. `bell-whistle-hoxton`.
