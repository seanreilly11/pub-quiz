# Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the discovery surface on `/` - a headline note on every card that follows the three-tier precedence rule, Map/List/Split view modes persisted in the URL, and a site-wide holiday banner.

**Architecture:** Three independent pieces that happen to share a screen. The headline note is a _derivation_ (`lib/headline.ts`) over data the occurrence engine already produces, rendered by a dumb component. The view mode is _one piece of state_ that replaces the current desktop-implicit / mobile-explicit split. The banner is a _count_ over the dataset. Keeping the derivations in `lib/` and out of the components is what makes them testable without rendering anything.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind v4, Vitest + React Testing Library.

**Decisions already taken by the user - do not revisit:**

1. **`headlineNote` is optional (`headlineNote?: string`) and the card line collapses when there is none.** §9 types it as a required `string`, but §7a's rule that we never invent content wins: a pub with nothing notable to say gets no note rather than filler. Cards will vary in height by one line and that is accepted.
2. **This chunk lands before the ~50-venue dataset**, because `headlineNote` is a new field on `TriviaVenue` and adding it afterwards would mean editing 50 rows.

**Carried forward from the routes+SEO chunk - these bit us there, do not repeat them:**

- **Two updaters writing the same URL will clobber each other.** `updateFilter` already keeps a `filtersRef` because reading React state in a handler that fires twice in one tick gives both calls the same stale value, silently dropping a filter from a shared link. `view` is a _second_ thing writing that same query string, so it needs the same treatment - see Task 5.
- **Verify every fact against the running app, not the test suite.** Three plan errors last chunk passed a green suite and were only caught by fetching the real page.
- **A date read during render does not make a route dynamic** under this repo's config.

---

## File structure

| File                            | Responsibility                                                        |
| ------------------------------- | --------------------------------------------------------------------- |
| `lib/headline.ts`               | _(new)_ The precedence rule: which single line a card shows. Pure.    |
| `lib/viewMode.ts`               | _(new)_ The `ViewMode` union and its URL parsing/serialisation. Pure. |
| `lib/holidaySweep.ts`           | _(new)_ The banner's counts over the dataset. Pure.                   |
| `components/HeadlineNote.tsx`   | _(new)_ One line, truncated. Renders nothing when there is no note.   |
| `components/ViewModeToggle.tsx` | _(new)_ Desktop Map/List/Split control.                               |
| `components/HolidayBanner.tsx`  | _(new)_ Dismissible strip.                                            |
| `components/VenueCard.tsx`      | Gains the headline line and the List-view extra line.                 |
| `components/ResultList.tsx`     | Gains a `wide` mode for full-width List view.                         |
| `components/HomeClient.tsx`     | Owns `view` state and its URL persistence; lays out per mode.         |
| `app/page.tsx`                  | Parses `view` from the query string.                                  |
| `lib/types.ts`, `lib/data.ts`   | `headlineNote` field and its mock values.                             |

---

### Task 1: `headlineNote` on the type and in the data

**Files:**

- Modify: `lib/types.ts`
- Modify: `lib/data.ts`
- Modify: `lib/__tests__/data.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `lib/__tests__/data.test.ts`:

```ts
describe("headline notes", () => {
  const all = () => allVenues();

  it("gives most listings a headline note", () => {
    // Optional by design (§7a: never invent content), but if almost nothing
    // carried one the card line would be dead weight.
    const withNote = all().filter((v) => v.headlineNote);
    expect(withNote.length).toBeGreaterThanOrEqual(Math.ceil(all().length / 2));
  });

  it("leaves at least one listing without one, so the collapsed card is built", () => {
    expect(all().some((v) => !v.headlineNote)).toBe(true);
  });

  it("keeps every note to one short line", () => {
    // The card truncates with an ellipsis, but a note that always truncates is
    // a note nobody can read. Authoring discipline, enforced.
    for (const v of all()) {
      if (!v.headlineNote) continue;
      expect(
        v.headlineNote.length,
        `${v.slug}: "${v.headlineNote}"`,
      ).toBeLessThanOrEqual(60);
      expect(v.headlineNote, v.slug).not.toContain("\n");
    }
  });

  it("does not restate what the facts grid already shows", () => {
    // "Every Tuesday, 8pm" is not a headline note - the card already says that.
    // The note earns its line by saying something the fields cannot.
    for (const v of all()) {
      if (!v.headlineNote) continue;
      expect(v.headlineNote.toLowerCase(), v.slug).not.toContain(
        v.startTime.toLowerCase(),
      );
    }
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

PowerShell: `npx vitest run lib/__tests__/data.test.ts`
Expected: FAIL - `expected 0 to be greater than or equal to 9`.

- [ ] **Step 3: Add the field**

In `lib/types.ts`, in `TriviaVenue`, after `generalNotes`:

```ts
  /** ONE short line for the card - the single most useful thing a stranger
   *  needs to know ('Booking essential on Fridays', 'Arrive by 7:45').
   *
   *  Optional: a pub with nothing notable to say gets no note rather than
   *  filler, and the card line collapses (§7a - never invent content). Distinct
   *  from `generalNotes`, which is standing detail shown only on the listing,
   *  and from an occurrence `note`, which is true for one night only. */
  headlineNote?: string;
```

- [ ] **Step 4: Author the notes**

Add `headlineNote` to the rows below. Each must say something the card's other fields do **not** already say - no restating the day, time or fee.

| slug                                              | headlineNote                                           |
| ------------------------------------------------- | ------------------------------------------------------ |
| `the-foxed-badger-shoreditch`                     | `Tables of 6 max - arrive by 7:45, it fills up`        |
| `anchor-compass-london-bridge`                    | `Thames-side terrace open in summer`                   |
| `the-tipsy-vicar-clerkenwell`                     | `Cash prizes; bar tab for the runners-up`              |
| `brunels-arms-bermondsey`                         | `Dog-friendly - the quiz runs in the back room`        |
| `the-hopful-islington`                            | `Sunday roast served until the quiz starts`            |
| `quill-quaver-city-of-london`                     | `City crowd - quieter in August`                       |
| `salty-parrot-southwark`                          | `Teams of 4 max, strictly enforced`                    |
| `wickham-tavern-bethnal-green`                    | `Book ahead in December - it sells out`                |
| `bell-whistle-hoxton`                             | `Wheelchair accessible; step-free from the street`     |
| `crooked-anchor-whitechapel`                      | `Late licence - the quiz starts after the football`    |
| `the-red-lion-hoxton`                             | `Two rooms; the quiz is upstairs`                      |
| `the-red-lion-bermondsey`                         | `Quiz moves to the garden in summer`                   |
| `the-crown-hoxton-pitfield-street`                | `Kitchen closes at 9, order before you start`          |
| `the-brass-monkey-deptford` (`monday-music-quiz`) | `Vinyl rounds - bring someone who knows their B-sides` |
| `the-brass-monkey-deptford` (`thursday-quiz`)     | `Book a table, it fills up by 7`                       |

**Leave `the-crown-hoxton-shepherdess-walk` and `the-old-forge-peckham` without a note** - the first so the collapsed-card path is exercised in a live listing, the second because an ended quiz has nothing to headline.

Check each against the row's own `startTime` before writing it, so the "does not restate the facts" assertion holds. Watch the `£` characters if you touch any nearby line - this repo has had mojibake before.

- [ ] **Step 5: Run and watch it pass**

PowerShell: `npx vitest run lib/__tests__/data.test.ts` then `npx tsc --noEmit`
Expected: PASS; tsc clean.

- [ ] **Step 6: Commit**

```bash
git add lib/types.ts lib/data.ts lib/__tests__/data.test.ts
git commit -m "feat: add an optional headline note to listings"
```

---

### Task 2: The headline precedence rule

§7 defines three tiers and their precedence: **a near-term occurrence note (tonight, or the next occurrence if within ~7 days) overrides the standing `headlineNote`.** If tonight is charity night at £5, that matters more than "arrive by 7:45".

**Files:**

- Create: `lib/headline.ts`
- Create: `lib/__tests__/headline.test.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/headline.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { headlineFor } from "../headline";
import type { TriviaVenue } from "../types";

const base: TriviaVenue = {
  id: "h1",
  slug: "test-pub-hoxton",
  eventSlug: "tuesday-quiz",
  name: "Test Pub",
  area: "Hoxton",
  street: "Pitfield St",
  houseNumber: "1",
  postcode: "N1 6EY",
  city: "London",
  lat: 51.53,
  lng: -0.08,
  day: "tue",
  startTime: "8:00pm",
  frequency: "Weekly",
  frequencyKey: "weekly",
  anchorDate: "2026-07-07",
  headlineNote: "Arrive by 7:45",
  entryFeeRaw: "£2 per person",
  bookingRequired: false,
  host: "In-house",
  generalNotes: "Standing detail that never appears on a card.",
  websiteUrl: "https://example.com",
  verification: {
    source: "pub",
    foundDate: "2026-04-02",
    emailDate: "2026-04-05",
    confirmedDate: "2026-06-12",
  },
  status: "live",
};

const TUE = new Date(2026, 6, 21); // Tue 21 Jul 2026 - an occurrence day

describe("headlineFor", () => {
  it("falls back to the standing note when nothing is happening", () => {
    expect(headlineFor(base, TUE)).toBe("Arrive by 7:45");
  });

  it("lets tonight's occurrence note override the standing note", () => {
    // §7: 'true once' beats 'always true'. Charity night at £5 matters more
    // than the standing advice about arriving early.
    const v = {
      ...base,
      occurrences: [
        {
          date: "2026-07-21",
          kind: "special" as const,
          note: "Charity night - £5 entry",
        },
      ],
    };
    expect(headlineFor(v, TUE)).toBe("Charity night - £5 entry");
  });

  it("overrides for a note up to seven days out", () => {
    const v = {
      ...base,
      occurrences: [
        {
          date: "2026-07-28",
          kind: "special" as const,
          note: "Jackpot rollover",
        },
      ],
    };
    // From Tue 21 Jul the next occurrence is 28 Jul - exactly 7 days.
    expect(headlineFor(v, TUE)).toBe("Jackpot rollover");
  });

  it("ignores an occurrence note further out than seven days", () => {
    // A fortnightly quiz whose next date is 14 days away: the standing note is
    // the more useful thing to show today.
    const v = {
      ...base,
      frequencyKey: "fortnightly" as const,
      frequency: "Fortnightly",
      anchorDate: "2026-07-07",
      occurrences: [
        {
          date: "2026-08-04",
          kind: "special" as const,
          note: "Jackpot rollover",
        },
      ],
    };
    expect(headlineFor(v, new Date(2026, 6, 22))).toBe("Arrive by 7:45");
  });

  it("uses a themed occurrence note when it has one", () => {
    const v = {
      ...base,
      occurrences: [
        {
          date: "2026-07-21",
          kind: "themed" as const,
          theme: "90s music",
          note: "Fancy dress encouraged",
        },
      ],
    };
    expect(headlineFor(v, TUE)).toBe("Fancy dress encouraged");
  });

  it("does not invent a line from a theme that carries no note", () => {
    // The theme is already surfaced by the status strip and the occurrence
    // label. Repeating it here would spend the card's one line on a duplicate.
    const v = {
      ...base,
      occurrences: [
        { date: "2026-07-21", kind: "themed" as const, theme: "90s music" },
      ],
    };
    expect(headlineFor(v, TUE)).toBe("Arrive by 7:45");
  });

  it("returns null when there is nothing worth saying", () => {
    const { headlineNote: _drop, ...quiet } = base;
    expect(headlineFor(quiet as TriviaVenue, TUE)).toBeNull();
  });

  it("never returns generalNotes", () => {
    // Standing detail belongs on the listing, not on a card.
    const { headlineNote: _drop, ...quiet } = base;
    expect(headlineFor(quiet as TriviaVenue, TUE)).not.toContain(
      "Standing detail",
    );
  });

  it("falls back to the standing note for an ended quiz", () => {
    // No next occurrence, so there is no near-term note to prefer.
    const v = { ...base, status: "ended" as const };
    expect(headlineFor(v, TUE)).toBe("Arrive by 7:45");
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell: `npx vitest run lib/__tests__/headline.test.ts`
Expected: FAIL - cannot resolve `../headline`.

- [ ] **Step 3: Write `lib/headline.ts`**

```ts
import type { TriviaVenue, EventOccurrence } from "./types";
import { nextOccurrence, type Occurrence } from "./occurrence";
import { startOfLocalDay, dayDiff, toISODate } from "./dates";

/** How far ahead a one-night note still beats the standing note. §7 says
 *  "tonight, or the next occurrence if within ~7 days" - a week is the horizon
 *  someone is actually planning within. */
const NEAR_TERM_DAYS = 7;

/**
 * The overlay describing the night we are actually returning, or undefined.
 *
 * `Occurrence.overlay` is ambiguous by design: it is either the overlay that
 * applies to the returned date, or a `skippedBy` - one that sits on an *earlier*
 * date and caused it to be skipped. Only the former describes the night a card
 * is about. For a `moved` overlay the row's own `date` is the date it moved
 * *from*, so `newDate` is what must match.
 */
function overlayOn(occ: Occurrence): EventOccurrence | undefined {
  const overlay = occ.overlay;
  if (!overlay) return undefined;
  const on = toISODate(occ.date);
  if (overlay.kind === "moved")
    return overlay.newDate === on ? overlay : undefined;
  return overlay.date === on ? overlay : undefined;
}

/**
 * The single line a card shows, or null.
 *
 * §7's three tiers, in precedence order: an occurrence `note` is true for one
 * night only, `headlineNote` is always true, and `generalNotes` is standing
 * detail that belongs on the listing and never on a card. 'True once' wins over
 * 'always true' while it is near enough to act on - if tonight is charity night
 * at £5, that matters more than the standing advice about arriving early.
 */
export function headlineFor(venue: TriviaVenue, now: Date): string | null {
  const occ = nextOccurrence(venue, now);

  if (occ) {
    const note = overlayOn(occ)?.note;
    const daysAway = dayDiff(startOfLocalDay(now), occ.date);
    if (note && daysAway >= 0 && daysAway <= NEAR_TERM_DAYS) return note;
  }

  return venue.headlineNote ?? null;
}
```

Verified against `lib/occurrence.ts` before writing: the engine returns `overlay ?? skippedBy`, applies a `moved` by setting `date = parseISODate(overlay.newDate)`, and lets `themed`/`special` annotate the date the pattern already produced. `overlayOn` is what separates those cases.

Add one more test for the skipped case, which the list above does not cover:

```ts
it("ignores a note attached to a night that was cancelled", () => {
  // The engine carries the skipped overlay forward so the occurrence can
  // explain itself, but that note is about a date the quiz is NOT running.
  // The cancellation is surfaced by the status strip on the listing; the
  // card's one line must describe the night it is actually advertising.
  const v = {
    ...base,
    occurrences: [
      {
        date: "2026-07-21",
        kind: "cancelled" as const,
        note: "Closed for a private party",
      },
    ],
  };
  expect(headlineFor(v, TUE)).toBe("Arrive by 7:45");
});
```

- [ ] **Step 4: Run and watch it pass**

PowerShell: `npx vitest run lib/__tests__/headline.test.ts`
Expected: PASS, 9 tests plus whatever you added in Step 3.

If an expectation fails, read the actual occurrence the engine returns before touching the test - the expectations encode §7's intent, not the current behaviour.

- [ ] **Step 5: Commit**

```bash
git add lib/headline.ts lib/__tests__/headline.test.ts
git commit -m "feat: derive the card headline note by precedence"
```

---

### Task 3: The headline line on the card

**Files:**

- Create: `components/HeadlineNote.tsx`
- Create: `components/__tests__/HeadlineNote.test.tsx`
- Modify: `components/VenueCard.tsx`
- Modify: `components/__tests__/VenueCard.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `components/__tests__/HeadlineNote.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import HeadlineNote from "../HeadlineNote";

describe("HeadlineNote", () => {
  it("renders the note", () => {
    render(<HeadlineNote note="Arrive by 7:45" />);
    expect(screen.getByText("Arrive by 7:45")).toBeInTheDocument();
  });

  it("renders nothing at all when there is no note", () => {
    // §7a: the line collapses rather than reserving empty space - a pub with
    // nothing notable to say gets no note, not a blank one.
    const { container } = render(<HeadlineNote note={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("constrains a long note to a single truncated line", () => {
    render(<HeadlineNote note={"x".repeat(200)} />);
    const el = screen.getByText("x".repeat(200));
    expect(el.className).toContain("truncate");
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell: `npx vitest run components/__tests__/HeadlineNote.test.tsx`
Expected: FAIL - cannot resolve `../HeadlineNote`.

- [ ] **Step 3: Write `components/HeadlineNote.tsx`**

```tsx
interface Props {
  note: string | null;
}

/**
 * The card's one headline line.
 *
 * Always exactly one line, truncated with an ellipsis, so cards stay scannable
 * however much a given pub has going on (§6). Renders nothing when there is no
 * note - the line collapses rather than reserving empty space.
 */
export default function HeadlineNote({ note }: Props) {
  if (!note) return null;

  return (
    <p className="truncate text-[11px] text-chalk-dim/90 mt-1.5" title={note}>
      {note}
    </p>
  );
}
```

- [ ] **Step 4: Wire it into the card**

In `components/VenueCard.tsx`, add:

```tsx
import HeadlineNote from "./HeadlineNote";
import { headlineFor } from "@/lib/headline";
```

and extend `Props`:

```tsx
  /** The instant to resolve the headline against. Supplied by the list so
   *  every card on screen agrees about what "tonight" means. */
  now: Date;
  /** Full-width List view has room for one more line (§6). */
  wide?: boolean;
```

Inside the component, after the `trust` line:

```tsx
const headline = headlineFor(venue, now);
// §6: in full List view cards are wider and may carry one extra line -
// whichever of deals or host we actually hold. Never both, and never a
// placeholder for one we do not have (§7a).
const extraLine = wide
  ? (venue.foodDrinkDeals ?? (venue.host ? `Host: ${venue.host}` : null))
  : null;
```

Render `<HeadlineNote note={headline} />` immediately below the fact row (the `flex items-center gap-1.5 …` div), and below that:

```tsx
{
  extraLine && (
    <p
      className="truncate text-[11px] text-chalk-dim/70 mt-1"
      title={extraLine}
    >
      {extraLine}
    </p>
  );
}
```

Every existing `<VenueCard …>` call site and test now needs a `now` prop. Update `components/ResultList.tsx` to accept `now: Date` and pass it down, and `components/HomeClient.tsx` to pass the `now` it already computes. Fix every test that renders either component.

- [ ] **Step 5: Test the card**

Add to `components/__tests__/VenueCard.test.tsx`:

```tsx
it("shows the headline note", () => {
  render(
    <VenueCard
      venue={venueWithNote}
      selected={false}
      onClick={() => {}}
      now={new Date(2026, 6, 21)}
    />,
  );
  expect(screen.getByText(/arrive by 7:45/i)).toBeInTheDocument();
});

it("shows no note line when the venue has none", () => {
  render(
    <VenueCard
      venue={quietVenue}
      selected={false}
      onClick={() => {}}
      now={new Date(2026, 6, 21)}
    />,
  );
  expect(screen.queryByText(/arrive by/i)).not.toBeInTheDocument();
});

it("adds an extra line only in wide mode", () => {
  const { rerender } = render(
    <VenueCard
      venue={venueWithDeals}
      selected={false}
      onClick={() => {}}
      now={new Date(2026, 6, 21)}
    />,
  );
  expect(screen.queryByText(/burger/i)).not.toBeInTheDocument();
  rerender(
    <VenueCard
      venue={venueWithDeals}
      selected={false}
      onClick={() => {}}
      now={new Date(2026, 6, 21)}
      wide
    />,
  );
  expect(screen.getByText(/burger/i)).toBeInTheDocument();
});
```

Bind `venueWithNote`, `quietVenue` and `venueWithDeals` to real rows via `getEventBySlug` - read the file's existing conventions first and follow them. `the-hopful-islington`/`sunday-quiz` has `foodDrinkDeals`; `the-crown-hoxton-shepherdess-walk` has no headline note. Verify both with `grep` before relying on them.

- [ ] **Step 6: Verify**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run lint
```

- [ ] **Step 7: Commit**

```bash
git add components lib
git commit -m "feat: show the headline note on result cards"
```

---

### Task 4: The `ViewMode` type and its URL round-trip

**Files:**

- Create: `lib/viewMode.ts`
- Create: `lib/__tests__/viewMode.test.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/viewMode.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { parseViewMode, DEFAULT_VIEW, isViewMode } from "../viewMode";

describe("parseViewMode", () => {
  it("accepts each valid mode", () => {
    expect(parseViewMode("map")).toBe("map");
    expect(parseViewMode("list")).toBe("list");
    expect(parseViewMode("split")).toBe("split");
  });

  it("defaults to split, the desktop default", () => {
    // §6: split is the desktop default - map + filter rail + results.
    expect(parseViewMode(undefined)).toBe("split");
    expect(DEFAULT_VIEW).toBe("split");
  });

  it("falls back to the default rather than trusting a hand-edited URL", () => {
    expect(parseViewMode("grid")).toBe("split");
    expect(parseViewMode("")).toBe("split");
  });
});

describe("isViewMode", () => {
  it("narrows a known value", () => {
    expect(isViewMode("list")).toBe(true);
    expect(isViewMode("nonsense")).toBe(false);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

PowerShell: `npx vitest run lib/__tests__/viewMode.test.ts`
Expected: FAIL - cannot resolve `../viewMode`.

- [ ] **Step 3: Write `lib/viewMode.ts`**

```ts
/** §6: the map answers *where*, the list answers *what*, and split shows both.
 *  List is a first-class full-width view, not a mobile fallback - it is the
 *  right tool when someone is comparing five pubs on detail rather than
 *  location. */
export type ViewMode = "map" | "list" | "split";

const MODES: ViewMode[] = ["map", "list", "split"];

/** Split is the desktop default: map + filter rail + results together. */
export const DEFAULT_VIEW: ViewMode = "split";

export function isViewMode(value: unknown): value is ViewMode {
  return typeof value === "string" && (MODES as string[]).includes(value);
}

/** A `view` query param, or the default. Never throws on a hand-edited URL. */
export function parseViewMode(value: string | undefined): ViewMode {
  return isViewMode(value) ? value : DEFAULT_VIEW;
}
```

- [ ] **Step 4: Run and watch it pass, then commit**

```bash
npx vitest run lib/__tests__/viewMode.test.ts
git add lib/viewMode.ts lib/__tests__/viewMode.test.ts
git commit -m "feat: add the view mode type and URL parsing"
```

---

### Task 5: The toggle, and `view` in the URL

**This is the task most likely to introduce a regression.** `view` becomes a _second_ writer of the same query string that `updateFilter` already owns. Read the `filtersRef` comment in `components/HomeClient.tsx` before starting - it exists because two updaters firing in one tick each read stale state and the second overwrote the first, silently dropping a filter from a shared link. Do not reintroduce that.

**Files:**

- Create: `components/ViewModeToggle.tsx`
- Create: `components/__tests__/ViewModeToggle.test.tsx`
- Modify: `app/page.tsx`
- Modify: `components/HomeClient.tsx`
- Modify: `components/__tests__/HomeClient.test.tsx`

- [ ] **Step 1: Write the failing toggle test**

Create `components/__tests__/ViewModeToggle.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ViewModeToggle from "../ViewModeToggle";

describe("ViewModeToggle", () => {
  it("offers all three modes", () => {
    render(<ViewModeToggle value="split" onChange={() => {}} />);
    for (const label of ["Map", "List", "Split"]) {
      expect(screen.getByRole("radio", { name: label })).toBeInTheDocument();
    }
  });

  it("marks the current mode as selected", () => {
    render(<ViewModeToggle value="list" onChange={() => {}} />);
    expect(screen.getByRole("radio", { name: "List" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Map" })).not.toBeChecked();
  });

  it("reports a change", async () => {
    const onChange = vi.fn();
    render(<ViewModeToggle value="split" onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "Map" }));
    expect(onChange).toHaveBeenCalledWith("map");
  });
});
```

`role="radio"` and `toBeChecked()` require a real radiogroup - a set of `<button role="radio" aria-checked={…}>` inside a `<div role="radiogroup">` satisfies both, and is the accessible shape for a mutually-exclusive control. Do not use plain buttons and then weaken the test.

- [ ] **Step 2: Run and watch it fail**

PowerShell: `npx vitest run components/__tests__/ViewModeToggle.test.tsx`
Expected: FAIL - cannot resolve `../ViewModeToggle`.

- [ ] **Step 3: Write `components/ViewModeToggle.tsx`**

```tsx
"use client";

import { Map, List, Columns2 } from "lucide-react";
import type { ViewMode } from "@/lib/viewMode";

interface Props {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
}

const MODES: { mode: ViewMode; label: string; Icon: typeof Map }[] = [
  { mode: "map", label: "Map", Icon: Map },
  { mode: "list", label: "List", Icon: List },
  { mode: "split", label: "Split", Icon: Columns2 },
];

/** Desktop only - mobile keeps its own Map/List toggle (§6), because split has
 *  nowhere to go on a phone. */
export default function ViewModeToggle({ value, onChange }: Props) {
  return (
    <div
      role="radiogroup"
      aria-label="View mode"
      className="hidden md:flex items-center gap-0.5 rounded-lg border border-line bg-ink p-0.5"
    >
      {MODES.map(({ mode, label, Icon }) => (
        <button
          key={mode}
          role="radio"
          aria-checked={value === mode}
          onClick={() => onChange(mode)}
          className={[
            "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors",
            value === mode
              ? "bg-bottle2 text-chalk"
              : "text-chalk-dim hover:text-chalk",
          ].join(" ")}
        >
          <Icon size={13} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
```

Confirm `Columns2` exists in the installed `lucide-react` before using it - check `node_modules/lucide-react`. If not, pick another icon that is actually exported and say which.

- [ ] **Step 4: Parse `view` on the server**

In `app/page.tsx`, add `view?: string` to `SearchParams`, import `parseViewMode` and `type ViewMode` from `@/lib/viewMode`, and pass `initialView={parseViewMode(params.view)}` to `HomeClient`.

- [ ] **Step 5: Own `view` in `HomeClient`, without clobbering the filters**

Add `initialView: ViewMode` to `Props`. Then replace the URL-writing machinery so **one function builds the whole query string from both refs**:

```tsx
const [view, setView] = useState<ViewMode>(initialView);

const filtersRef = useRef(filters);
const viewRef = useRef(view);

// One writer for the whole query string. `view` and the filters are two
// independent things updating the same URL, so each must serialise from the
// other's current value - building params from only one of them is how a
// shared link silently loses the other.
const pushUrl = useCallback(() => {
  const f = filtersRef.current;
  const params = new URLSearchParams();
  if (f.day !== "any") params.set("day", f.day);
  if (f.within !== 3) params.set("within", String(f.within));
  if (f.q) params.set("q", f.q);
  if (f.tonight) params.set("tonight", "1");
  if (viewRef.current !== DEFAULT_VIEW) params.set("view", viewRef.current);
  router.replace(params.toString() ? `/?${params}` : "/", { scroll: false });
}, [router]);

const updateFilter = useCallback(
  (patch: Partial<FilterState>) => {
    filtersRef.current = { ...filtersRef.current, ...patch };
    setFilters(filtersRef.current);
    pushUrl();
  },
  [pushUrl],
);

const updateView = useCallback(
  (next: ViewMode) => {
    viewRef.current = next;
    setView(next);
    pushUrl();
  },
  [pushUrl],
);
```

Import `DEFAULT_VIEW` alongside `ViewMode`.

- [ ] **Step 6: Lay out per mode**

Render `<ViewModeToggle value={view} onChange={updateView} />` in the filter bar, after `FilterRail`, before the mobile filter button (give the button `ml-auto` so it stays right-aligned).

Drive the existing mobile toggle from the same state - it only knows Map and List, so split reads as map there:

```tsx
<MobileViewToggle
  value={view === "list" ? "list" : "map"}
  onChange={updateView}
/>
```

Then make the desktop layout conditional. Today the map is always rendered and the result list is `hidden md:flex`. The rules:

| mode    | desktop                 | mobile                   |
| ------- | ----------------------- | ------------------------ |
| `split` | map + result list       | map + bottom sheet       |
| `map`   | map only                | map + bottom sheet       |
| `list`  | result list, full width | result list, full screen |

Concretely: the map container becomes `hidden` on desktop when `view === 'list'`; the desktop result list renders only when `view === 'split' || view === 'list'`, and takes `w-[340px]` in split but `flex-1` (full width) in list; `ResultList` gets `wide={view === 'list'}` so its cards carry the extra line.

**Keep the map mounted** rather than unmounting it when switching to List - remounting Mapbox re-initialises the GL context and loses pin state on every toggle. Hide it with a class instead. Say in your report which you did and confirm the toggle stays instant.

- [ ] **Step 7: Test the URL round-trip**

Add to `components/__tests__/HomeClient.test.tsx` (follow its existing conventions for mocking `next/navigation`):

```tsx
it("puts a non-default view in the URL", async () => {
  // ...render, click List...
  expect(replace).toHaveBeenCalledWith(
    expect.stringContaining("view=list"),
    expect.anything(),
  );
});

it("keeps the filters when the view changes", async () => {
  // The regression this guards: two updaters writing one query string, the
  // second built from stale state and dropping the first's field.
  // ...render with day=tue, then click List...
  const url = replace.mock.calls.at(-1)![0] as string;
  expect(url).toContain("day=tue");
  expect(url).toContain("view=list");
});

it("keeps the view when a filter changes", async () => {
  // ...render with view=list, then pick a day...
  const url = replace.mock.calls.at(-1)![0] as string;
  expect(url).toContain("view=list");
  expect(url).toContain("day=");
});

it("omits the default view from the URL", async () => {
  // Split is the default, so `?view=split` is noise that makes every shared
  // link longer without saying anything.
  // ...render in list, click Split...
  expect(replace.mock.calls.at(-1)![0]).not.toContain("view=");
});
```

Fill in the render/click bodies against the file's existing helpers. **Watch the second and third fail before writing the `pushUrl` refactor** if you can stage it that way - they are the whole point of the task.

- [ ] **Step 8: Verify in the running app**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
cmd.exe /c npm run dev
```

Check by hand and report what you observed:

- `/` → Split by default, URL has no `view` param
- Click List → full-width list, wider cards with an extra line, URL becomes `/?view=list`
- Add a day filter → URL keeps **both** `day` and `view`
- Reload `/?view=list&day=tue` → list view _and_ Tuesday still selected
- Click Map → map fills the pane, no result list, URL `?view=map`
- Click Split → URL loses `view` entirely
- Toggling Map↔List repeatedly → the map does not flash or re-initialise
- Narrow the window to mobile → the Map/List toggle appears and works

Stop only the PIDs you started. Never `Start-Process npm` - it opens the script in Notepad.

- [ ] **Step 9: Commit**

```bash
git add app components lib
git commit -m "feat: Map/List/Split view modes persisted in the URL"
```

---

### Task 6: The holiday banner

§7a: _"A site-wide holiday banner on `/` ('Bank holiday Monday - 6 of 9 Monday quizzes confirmed on') is the most visible proof of the accuracy claim; build it as a dismissible strip from mock data."_

**Files:**

- Create: `lib/holidaySweep.ts`
- Create: `lib/__tests__/holidaySweep.test.ts`
- Create: `components/HolidayBanner.tsx`
- Create: `components/__tests__/HolidayBanner.test.tsx`
- Modify: `components/HomeClient.tsx`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/holidaySweep.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { holidaySweep } from "../holidaySweep";

describe("holidaySweep", () => {
  it("returns nothing when no holiday is near", () => {
    expect(holidaySweep(new Date(2026, 6, 21))).toBeNull();
  });

  it("names the holiday and counts the quizzes it lands on", () => {
    // 28 Dec 2026 is a substitute bank holiday Monday in the mock calendar.
    const sweep = holidaySweep(new Date(2026, 11, 22))!;
    expect(sweep).not.toBeNull();
    expect(sweep.holidayName).toMatch(/./);
    expect(sweep.affected).toBeGreaterThan(0);
    expect(sweep.confirmed).toBeLessThanOrEqual(sweep.affected);
  });

  it("counts as confirmed only what a dated occurrence actually settles", () => {
    // §7a: an unconfirmed holiday night is the whole point of the feature -
    // it must never be counted as confirmed just because nobody said otherwise.
    const sweep = holidaySweep(new Date(2026, 11, 22))!;
    expect(sweep.confirmed).toBeLessThan(sweep.affected);
  });
});
```

**Verify these dates against `lib/holidays.ts` before writing the test** - read the mock calendar and pick a date whose holiday genuinely falls within the lookahead and genuinely lands on some venue's occurrence. Adjust the fixtures to the real data and report what you used. Do not adjust an expectation to match output without deciding the output is right.

- [ ] **Step 2: Run and watch it fail**

PowerShell: `npx vitest run lib/__tests__/holidaySweep.test.ts`
Expected: FAIL - cannot resolve `../holidaySweep`.

- [ ] **Step 3: Write `lib/holidaySweep.ts`**

```ts
import { allVenues } from "./data";
import { nextOccurrence } from "./occurrence";
import { holidayState } from "./status";
import { publicHolidayOn } from "./holidays";
import { startOfLocalDay, addDays } from "./dates";

/** How far ahead to look. Long enough to be useful for planning, short enough
 *  that the banner is about *this* holiday rather than a distant one. */
const LOOKAHEAD_DAYS = 10;

export interface HolidaySweep {
  holidayName: string;
  /** Quizzes whose next occurrence lands on the holiday. */
  affected: number;
  /** Of those, the ones a dated occurrence actually settles either way. */
  confirmed: number;
}

/**
 * The site-wide holiday picture, or null when no holiday is near.
 *
 * §7a calls this the most visible proof of the accuracy claim: on a bank
 * holiday Monday, saying "6 of 9 Monday quizzes confirmed on" is a claim no
 * competitor can make. The unconfirmed remainder is deliberately visible -
 * counting silence as confirmation is exactly the failure this exists to
 * disprove.
 */
export function holidaySweep(now: Date): HolidaySweep | null {
  const start = startOfLocalDay(now);

  for (let i = 0; i <= LOOKAHEAD_DAYS; i++) {
    const holiday = publicHolidayOn(addDays(start, i));
    if (!holiday) continue;

    let affected = 0;
    let confirmed = 0;
    for (const venue of allVenues()) {
      if (venue.status !== "live") continue;
      const occ = nextOccurrence(venue, now);
      if (!occ) continue;
      const state = holidayState(venue, occ);
      if (!state || state.holidayName !== holiday.name) continue;
      affected++;
      if (state.kind !== "unconfirmed") confirmed++;
    }

    if (affected === 0) continue;
    return { holidayName: holiday.name, affected, confirmed };
  }

  return null;
}
```

Check `addDays` and `publicHolidayOn` signatures in `lib/dates.ts` and `lib/holidays.ts` before relying on them.

- [ ] **Step 4: Write the banner**

Create `components/HolidayBanner.tsx`:

```tsx
"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { HolidaySweep } from "@/lib/holidaySweep";

interface Props {
  sweep: HolidaySweep;
}

/**
 * §7a's most visible accuracy claim: on a bank holiday, how many of the
 * affected quizzes we have actually confirmed.
 *
 * Dismissal is in-memory only - a Phase-1 acceptance criterion is no browser
 * storage at all, so this deliberately returns on reload rather than
 * persisting a preference.
 */
export default function HolidayBanner({ sweep }: Props) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="flex items-center gap-3 border-b border-line bg-brass/10 px-4 md:px-5 py-2 text-[12px] text-chalk">
      <p className="flex-1">
        <strong className="font-semibold">{sweep.holidayName}</strong>
        {" - "}
        {sweep.confirmed} of {sweep.affected} affected{" "}
        {sweep.affected === 1 ? "quiz" : "quizzes"} confirmed
      </p>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss holiday notice"
        className="text-chalk-dim hover:text-chalk transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  );
}
```

Create `components/__tests__/HolidayBanner.test.tsx` covering: it states both counts; it disappears when dismissed; and - importantly - that a sweep with `confirmed < affected` does **not** read as if everything were confirmed.

- [ ] **Step 5: Wire it in**

In `components/HomeClient.tsx`, compute `const sweep = holidaySweep(now);` alongside `venues`, and render `{sweep && <HolidayBanner sweep={sweep} />}` directly above the filter bar.

`now` here is already `mounted ? new Date() : new Date(serverNow)`, so the banner is server-rendered correctly and stays honest after midnight - no `useMounted` gate needed.

- [ ] **Step 6: Verify**

PowerShell:

```
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

The banner will **not** appear on `/` today unless a mock holiday falls within the lookahead. Prove it renders by temporarily rendering `HolidayBanner` with a hand-built sweep in a scratch test, or by checking the component test output - and say in your report exactly how you proved it, and whether the real `/` shows it today.

- [ ] **Step 7: Commit**

```bash
git add lib components
git commit -m "feat: add the site-wide holiday banner"
```

---

## Done when

- [ ] Every card shows at most one headline line, truncated, collapsing when there is no note
- [ ] A near-term occurrence note overrides the standing `headlineNote`; a theme without a note does not
- [ ] Map / List / Split all work on desktop; List is full-width and carries one extra line
- [ ] `view` persists in the URL and survives a filter change in **both** directions
- [ ] The default view is absent from the URL
- [ ] Mobile keeps its Map/List toggle, driven by the same state
- [ ] The holiday banner states confirmed-of-affected and is dismissible in memory
- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build` all clean

## Deliberately not in this chunk

- The ~50-venue dataset and pin clustering - clustering only becomes testable at that density
- `/themes/[theme]/[city]` - §4 calls it a later play
- Persisting the banner dismissal (no browser storage in Phase 1)
