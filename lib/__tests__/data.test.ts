import { describe, it, expect } from "vitest";
import {
  getVenues,
  allVenues,
  coverageBounds,
  getEventBySlug,
  getVenueQuizzes,
} from "../data";
import { parseISODate, weekdayIndex } from "../dates";
import { nextOccurrence } from "../occurrence";
import { confirmationState, lastCheckedDate } from "../trust";
import { holidayState, upcomingThemes } from "../status";
import { headlineFor } from "../headline";
import { DAY_FULL } from "../days";
import type { Bounds } from "../cluster";
import { boundsContain } from "../viewport";
import { isReservedSlug } from "../reservedSlugs";
import { slugify } from "../slugify";

const DAY_INDEX: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

describe("getVenues", () => {
  it("filters by day", () => {
    const results = getVenues({ days: ["tue"] });
    expect(results.every((v) => v.day === "tue")).toBe(true);
    expect(results.length).toBeGreaterThan(0);
  });

  it("filters by search query (pub name)", () => {
    const results = getVenues({ q: "Foxed" });
    expect(results.some((v) => v.name.includes("Foxed"))).toBe(true);
  });

  it("filters by search query (area)", () => {
    const results = getVenues({ q: "shoreditch" });
    expect(
      results.some((v) => v.area.toLowerCase().includes("shoreditch")),
    ).toBe(true);
  });

  it("returns empty array when nothing matches", () => {
    expect(getVenues({ q: "zzznomatch" })).toHaveLength(0);
  });

  it("returns venues sorted by distance ascending", () => {
    const venues = getVenues();
    const distances = venues.map((v) => v._distanceMiles);
    for (let i = 1; i < distances.length; i++) {
      expect(distances[i]).toBeGreaterThanOrEqual(distances[i - 1]!);
    }
  });
});

describe("getVenues - geography", () => {
  it("returns only venues inside the bounds", () => {
    const bounds: Bounds = [-0.12, 51.5, -0.05, 51.56];
    const out = getVenues({ bounds });
    expect(out.length).toBeGreaterThan(0);
    for (const v of out) {
      expect(boundsContain(bounds, v.lat, v.lng), v.slug).toBe(true);
    }
  });

  it("excludes venues outside the bounds", () => {
    // The whole point: panning away from an area must drop it from the results.
    const bounds: Bounds = [-0.12, 51.5, -0.05, 51.56];
    const outside = allVenues().filter(
      (v) => !boundsContain(bounds, v.lat, v.lng),
    );
    expect(outside.length).toBeGreaterThan(0);
    const slugs = new Set(getVenues({ bounds }).map((v) => v.slug));
    for (const v of outside) expect(slugs.has(v.slug), v.slug).toBe(false);
  });

  it("returns every live venue when no bounds are given", () => {
    // /meet and the dataset assertions want the whole set; geography is the
    // map's concern, not the data layer's default.
    expect(getVenues()).toHaveLength(
      allVenues().filter((v) => v.status === "live").length,
    );
  });

  it("measures distance from the supplied origin, not a fixed point", () => {
    // Panning to Camden must not leave every card reading its distance from
    // the old hard-coded origin.
    const camden = { lat: 51.539, lng: -0.143 };
    const all = getVenues({ origin: camden });
    const near = all.find((v) => v.area === "Camden");
    const far = all.find((v) => v.area === "Greenwich");
    expect(near).toBeDefined();
    expect(far).toBeDefined();
    expect(near!._distanceMiles).toBeLessThan(far!._distanceMiles);
  });

  it("still sorts by distance from that origin", () => {
    const d = getVenues({ origin: { lat: 51.539, lng: -0.143 } }).map(
      (v) => v._distanceMiles,
    );
    expect(d).toEqual([...d].sort((a, b) => a - b));
  });

  it("applies day and bounds together", () => {
    const bounds: Bounds = [-0.2, 51.4, 0.05, 51.6];
    const out = getVenues({ bounds, days: ["tue"] });
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((v) => v.day === "tue")).toBe(true);
  });

  it("still hides ended quizzes regardless of bounds", () => {
    const bounds: Bounds = [-1, 51, 1, 52];
    expect(getVenues({ bounds }).some((v) => v.status === "ended")).toBe(false);
  });
});

describe("coverageBounds", () => {
  // §6's third empty state ("we don't cover here") needs a box to test the
  // viewport against. Derived from the data rather than hard-coded so it
  // stays true as the dataset grows - these tests pin that against the real
  // dataset, not a synthetic fixture, so a change to venue coordinates that
  // shrinks coverage would fail here too.

  it("contains every venue in the dataset", () => {
    const bounds = coverageBounds();
    for (const v of allVenues()) {
      expect(boundsContain(bounds, v.lat, v.lng), v.slug).toBe(true);
    }
  });

  it("pads outward from the raw bounding box, on all four sides", () => {
    const lats = allVenues().map((v) => v.lat);
    const lngs = allVenues().map((v) => v.lng);
    const rawWest = Math.min(...lngs);
    const rawEast = Math.max(...lngs);
    const rawSouth = Math.min(...lats);
    const rawNorth = Math.max(...lats);

    const [west, south, east, north] = coverageBounds();
    expect(west).toBeLessThan(rawWest);
    expect(south).toBeLessThan(rawSouth);
    expect(east).toBeGreaterThan(rawEast);
    expect(north).toBeGreaterThan(rawNorth);
  });

  it("does not cover a different city entirely (New York)", () => {
    expect(boundsContain(coverageBounds(), 40.7, -74)).toBe(false);
  });

  it("still counts standing just past the outermost venue as covered", () => {
    // The padding's whole point: one street past the last mapped pub must
    // not flip straight to "we don't cover here".
    const rawNorth = Math.max(...allVenues().map((v) => v.lat));
    expect(boundsContain(coverageBounds(), rawNorth + 0.01, -0.09)).toBe(true);
  });
});

describe("ended quizzes", () => {
  it("are hidden from results", () => {
    // §7a: an ended quiz keeps its page but must not be offered as somewhere
    // to go tonight.
    expect(getVenues().some((v) => v.status === "ended")).toBe(false);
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

describe("mock data - recurrence fields", () => {
  it("gives every venue a frequencyKey and an anchorDate", () => {
    for (const v of getVenues()) {
      expect(v.frequencyKey).toBeDefined();
      expect(v.anchorDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("keeps anchorDate's weekday consistent with the `day` field", () => {
    for (const v of getVenues()) {
      expect(weekdayIndex(parseISODate(v.anchorDate))).toBe(DAY_INDEX[v.day]);
    }
  });

  it("gives every monthly venue a weekOfMonth", () => {
    for (const v of getVenues()) {
      if (v.frequencyKey === "monthly")
        expect(v.weekOfMonth).toBeGreaterThan(0);
    }
  });

  it("covers all three frequency patterns", () => {
    const keys = new Set(getVenues().map((v) => v.frequencyKey));
    expect(keys).toContain("weekly");
    expect(keys).toContain("fortnightly");
    expect(keys).toContain("monthly");
  });

  it("includes at least one venue with an occurrence", () => {
    const withOccurrence = getVenues().filter((v) => v.occurrences?.length);
    expect(withOccurrence.length).toBeGreaterThan(0);
  });

  it("resolves a next occurrence for every venue", () => {
    for (const v of getVenues()) {
      expect(nextOccurrence(v, new Date(2026, 6, 21))).not.toBeNull();
    }
  });
});

describe("mock data - variant coverage", () => {
  // allVenues(), not getVenues(): the latter filters out status !== 'live',
  // which dropped the ended listing's day/address/note invariants out of
  // this suite's coverage without changing the test count.
  const all = () => allVenues();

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

  it("covers both occurrence kinds", () => {
    const kinds = new Set(
      all()
        .flatMap((v) => v.occurrences ?? [])
        .map((e) => e.kind),
    );
    expect(kinds).toContain("cancelled");
    expect(kinds).toContain("moved");
  });

  it("covers occurrences both with and without a note", () => {
    const occurrences = all().flatMap((v) => v.occurrences ?? []);
    expect(occurrences.some((e) => e.note)).toBe(true);
    expect(occurrences.some((e) => !e.note)).toBe(true);
  });

  it("covers a moved occurrence with and without a newTime", () => {
    // Narrow inline with `&&` - EventOccurrence is a discriminated union, so a
    // bare .filter() would not narrow the element type for the .newTime access.
    const occurrences = all().flatMap((v) => v.occurrences ?? []);
    expect(occurrences.some((e) => e.kind === "moved" && !!e.newTime)).toBe(
      true,
    );
    expect(occurrences.some((e) => e.kind === "moved" && !e.newTime)).toBe(
      true,
    );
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
    expect(
      all().some((v) => v.entryFeeRaw !== null && /free/i.test(v.entryFeeRaw)),
    ).toBe(true);
    expect(
      all().some((v) => v.entryFeeRaw !== null && v.entryFeeRaw.includes("£")),
    ).toBe(true);
  });

  it("places every occurrence on a real date of its venue pattern", () => {
    // An occurrence on a date the pattern never produces is dead data.
    for (const v of all()) {
      for (const e of v.occurrences ?? []) {
        expect(weekdayIndex(parseISODate(e.date))).toBe(DAY_INDEX[v.day]);
      }
    }
  });
});

describe("getVenues - tonight filter", () => {
  // 21 Jul 2026 is a Tuesday; venues 1 and 8 are weekly Tuesday quizzes.
  const tuesday = new Date(2026, 6, 21, 9);

  it("returns only venues running today", () => {
    const results = getVenues({ tonight: true }, tuesday);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((v) => v.day === "tue")).toBe(true);
  });

  it("returns everything when tonight is off", () => {
    const all = getVenues({}, tuesday);
    const tonight = getVenues({ tonight: true }, tuesday);
    expect(tonight.length).toBeLessThan(all.length);
  });

  it("excludes a venue whose occurrence today is cancelled", () => {
    // Venue 8 is cancelled on 22 Dec 2026, a Tuesday
    const results = getVenues({ tonight: true }, new Date(2026, 11, 22, 9));
    expect(results.some((v) => v.slug === "wickham-tavern-bethnal-green")).toBe(
      false,
    );
  });
});

describe("venue slugs", () => {
  // allVenues(), not getVenues(): the latter now filters out status !==
  // 'live', which silently dropped the ended listing's slug from every
  // invariant below.
  it("includes the area in every slug, not only duplicates", () => {
    // Always, so a new duplicate never disturbs an existing URL and no venue
    // wins the clean slug by scrape order. `includes` rather than `endsWith`:
    // §7a's fallback for a name that collides *within* one area appends the
    // street after the area, so the area is not always the final segment.
    for (const v of allVenues()) {
      const areaSlug = v.area
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      expect(v.slug.includes(areaSlug)).toBe(true);
    }
  });

  it("gives same-named venues in different areas distinct slugs", () => {
    const reds = allVenues().filter((v) => v.name === "The Red Lion");
    expect(reds.length).toBeGreaterThanOrEqual(2);
    expect(new Set(reds.map((v) => v.slug)).size).toBe(reds.length);
  });

  it("gives same-named venues in the SAME area distinct slugs", () => {
    // The harder case: area alone cannot separate these, so the street does.
    const crowns = allVenues().filter(
      (v) => v.name === "The Crown" && v.area === "Hoxton",
    );
    expect(crowns.length).toBeGreaterThanOrEqual(2);
    expect(new Set(crowns.map((v) => v.slug)).size).toBe(crowns.length);
  });

  it("keeps one venue slug pinned to one pub", () => {
    // Two rows may share a venue slug (a pub with two quizzes), but only if
    // they are genuinely the same pub - otherwise the venue-level route would
    // list quizzes from two different places.
    const byVenueSlug = new Map<string, Set<string>>();
    for (const v of allVenues()) {
      if (!byVenueSlug.has(v.slug)) byVenueSlug.set(v.slug, new Set());
      byVenueSlug.get(v.slug)!.add(`${v.name}|${v.postcode}`);
    }
    for (const [slug, identities] of byVenueSlug) {
      expect(identities.size, `${slug} maps to more than one pub`).toBe(1);
    }
  });
});

describe("event slugs", () => {
  const all = () => allVenues();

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

  it("names the event slug after the day the quiz runs", () => {
    // The plan makes this an explicit invariant: a URL that names one day
    // while the row's `<title>` names another is a self-contradiction, and
    // eventSlug is generated data that nothing else re-derives or checks.
    for (const v of all())
      expect(v.eventSlug, v.slug).toContain(DAY_FULL[v.day].toLowerCase());
  });

  it("includes one pub running two quizzes", () => {
    const rows = all().filter((v) => v.slug === "the-brass-monkey-deptford");
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((v) => v.eventSlug)).size).toBe(2);
    // Same pub, so the address and coordinates must be identical - the
    // chooser page reads them from whichever row it happens to pick first.
    expect(
      new Set(rows.map((v) => `${v.lat},${v.lng},${v.postcode}`)).size,
    ).toBe(1);
  });
});

describe("mock data - §7a required edge cases", () => {
  const all = () => allVenues();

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

describe("mock data - §7 status and theme cases", () => {
  // allVenues(), not getVenues() - see the note above.
  const all = () => allVenues();

  it("covers ALL FOUR holiday states somewhere in the dataset", () => {
    // 7 wants these designed rather than assumed, and 'off'/'moved' are the
    // two that actually change whether you should set off. Probing several
    // dates because each state only surfaces near its own holiday.
    const seen = new Set<string>();
    for (const probe of [
      new Date(2026, 7, 25), // before the Aug bank holiday
      new Date(2026, 11, 20), // before Christmas
      new Date(2026, 11, 27), // before the Boxing Day substitute
    ]) {
      for (const v of all()) {
        const occ = nextOccurrence(v, probe);
        const s = occ ? holidayState(v, occ) : null;
        if (s) seen.add(s.kind);
      }
    }
    expect(seen).toEqual(new Set(["on", "off", "moved", "unconfirmed"]));
  });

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

  // These assert against `new Date()`, not a frozen reference, on purpose.
  // Every one of these fixtures is forward-dated, so pinning the clock lets the
  // data quietly expire while the suite stays green - which is exactly what
  // happened: the theme run decayed until ThemeSchedule rendered on no page in
  // the app, and the "only the next theme" case started passing for a different
  // venue than it was written for. Against the real clock they fail loudly and
  // the mock data gets re-dated, which is the intended maintenance.
  it("includes a venue with a published run of upcoming themes, today", () => {
    // ThemeSchedule renders nothing below two entries, so a decayed run
    // silently removes the feature from the entire app.
    const runs = all().filter((v) => upcomingThemes(v, new Date()).length >= 4);
    expect(
      runs.length,
      "no venue has a forward theme run - re-date lib/data.ts",
    ).toBeGreaterThanOrEqual(1);
  });

  it("includes a venue with only the next theme known, today", () => {
    const single = all().filter(
      (v) => upcomingThemes(v, new Date()).length === 1,
    );
    expect(single.length).toBeGreaterThanOrEqual(1);
  });

  it("includes a venue with no theme at all", () => {
    const none = all().filter(
      (v) => upcomingThemes(v, new Date()).length === 0,
    );
    expect(none.length).toBeGreaterThanOrEqual(1);
  });

  it("includes a NEAR-TERM special with a note and no theme", () => {
    // §9 asks for this specifically to drive §7's precedence rule, where a
    // one-night note outranks the standing headlineNote. Outside the 7-day
    // horizon in lib/headline.ts the rule is unexercisable through real data,
    // so merely existing somewhere in the dataset is not enough.
    const soon = all().filter((v) => {
      const occ = nextOccurrence(v, new Date());
      if (!occ?.overlay) return false;
      const o = occ.overlay;
      return o.kind === "special" && !!o.note && !o.theme;
    });
    expect(
      soon.length,
      "no near-term special - re-date lib/data.ts",
    ).toBeGreaterThanOrEqual(1);
  });

  it("actually overrides a standing headline note somewhere today", () => {
    // The end-to-end proof of the precedence rule against real data.
    const overridden = all().filter((v) => {
      if (!v.headlineNote) return false;
      const line = headlineFor(v, new Date());
      return line !== null && line !== v.headlineNote;
    });
    expect(
      overridden.length,
      "no card shows an occurrence note today",
    ).toBeGreaterThanOrEqual(1);
  });

  it("gives every venue a themeRotation or none, never an empty string", () => {
    for (const v of all()) {
      if (v.themeRotation !== undefined)
        expect(v.themeRotation.length).toBeGreaterThan(0);
    }
  });
});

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

describe("dataset coverage", () => {
  const all = () => allVenues();

  it("covers all seven nights", () => {
    const nights = new Set(
      all()
        .filter((v) => v.status === "live")
        .map((v) => v.day),
    );
    expect(nights.size).toBe(7);
  });

  it("is large enough to expose density problems", () => {
    // §9: ~50 venues, because pin clustering and list density are not real
    // problems at a handful.
    expect(all().length).toBeGreaterThanOrEqual(45);
  });

  it("spreads venues across many areas", () => {
    expect(new Set(all().map((v) => v.area)).size).toBeGreaterThanOrEqual(15);
  });

  it("gives no two venues identical coordinates", () => {
    // Stacked pins would make clustering untestable and hide listings behind
    // each other. Two quizzes at ONE pub legitimately share a point, so
    // compare venue slugs rather than rows.
    const points = new Map<string, string>();
    for (const v of all()) {
      const key = `${v.lat},${v.lng}`;
      const seen = points.get(key);
      expect(
        seen === undefined || seen === v.slug,
        `${key} shared by ${seen} and ${v.slug}`,
      ).toBe(true);
      points.set(key, v.slug);
    }
  });

  it("has both trust sources", () => {
    expect(new Set(all().map((v) => v.verification.source))).toEqual(
      new Set(["pub", "website"]),
    );
  });

  it("includes a fortnightly and a monthly quiz", () => {
    const keys = new Set(all().map((v) => v.frequencyKey));
    expect(keys.has("fortnightly")).toBe(true);
    expect(keys.has("monthly")).toBe(true);
  });
});

describe("verification integrity", () => {
  it("never claims a reply on a website-sourced listing", () => {
    // types.ts defines confirmedDate as "null when never confirmed by reply",
    // and source: 'pub' IS "confirmed by reply" - so the two together are a
    // state the model forbids. Two rows once held it, and because
    // lastCheckedDate did not check the source, the sitemap dated them from a
    // reply the page itself reported as still pending.
    for (const v of allVenues()) {
      if (v.verification.source === "website") {
        expect(
          v.verification.confirmedDate,
          `${v.slug} is website-sourced`,
        ).toBeNull();
      }
    }
  });

  it("dates a listing from the same fact its badge shows", () => {
    // lastCheckedDate feeds sitemap lastmod; confirmationState feeds the badge.
    // If they disagree, we tell a crawler one thing and the reader another.
    for (const v of allVenues()) {
      expect(lastCheckedDate(v.verification), v.slug).toBe(
        confirmationState(v.verification, new Date()).date,
      );
    }
  });

  it("gives every postcode a valid UK format", () => {
    // It reaches PostalAddress.postalCode in the JSON-LD, where a malformed
    // value is a claim about a place that does not exist.
    for (const v of allVenues()) {
      expect(v.postcode, `${v.slug}: ${v.postcode}`).toMatch(
        /^[A-Z]{1,2}\d[A-Z\d]? \d[ABD-HJLNP-UW-Z]{2}$/,
      );
    }
  });
});

describe("slugs and the reserved namespace", () => {
  it("never issues a venue slug that would collide with a landing page", () => {
    // §6a: /[city]/[segment] is reserved for the deferred landing pages, and
    // §7a forbids ever changing a slug once issued - so a collision here is
    // not a bug that can be patched, it is a URL that can never be fixed.
    for (const v of allVenues()) {
      expect(isReservedSlug(v.slug), v.slug).toBe(false);
    }
  });

  it("never issues a colliding area slug either", () => {
    // Areas become /london/shoreditch in the same namespace.
    for (const v of allVenues()) {
      expect(
        isReservedSlug(slugify(v.area)),
        `${v.area} -> ${slugify(v.area)}`,
      ).toBe(false);
    }
  });

  it("never issues a colliding city slug", () => {
    for (const v of allVenues()) {
      expect(isReservedSlug(slugify(v.city)), v.city).toBe(false);
    }
  });

  it("never issues an event slug that collides", () => {
    // eventSlug is the third segment today, but a bare day name there would
    // read as a landing page if the shapes ever converge.
    for (const v of allVenues()) {
      expect(isReservedSlug(v.eventSlug), v.eventSlug).toBe(false);
    }
  });
});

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
    expect(all().filter((v) => v.minAge === null).length).toBeGreaterThan(40);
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
