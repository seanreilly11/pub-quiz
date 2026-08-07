# Round Two - Build Spec (Phase 1: UI)

_Hand-off brief for Claude Code · v1.0 · 28 June 2026_

> **Read this first.** Phase 1 builds the **consumer-facing UI only**, front-end, on **mock data** shaped to the real schema. No database, no scraping, no email, no auth in this phase. Later phases (§12) wire up Supabase, the verification bot, and the admin app. Build so those slot in later without rework - i.e. type your data to the schema and keep data access behind a thin module you can swap from "mock" to "Supabase" later.

---

## 1. Product in one paragraph

Round Two is a website for finding pub trivia (quiz) nights, launching in a single UK city (London). The one differentiator is **accuracy** - most listings elsewhere are stale, and turning up to a quiz that no longer runs is the core frustration we kill. Accuracy is maintained (in later phases) by a bot that scrapes pub websites for a baseline, then emails pubs to confirm, with every change passing human review. The UI's job in Phase 1 is to make that trustworthiness _visible_ and make finding a quiz fast.

---

## 2. Phase 1 scope

**In:** the consumer app - map-first discovery, filters, listing detail with the trust badge and verification trail, and the "meet in the middle" preview. Mock/sample data. Responsive (mobile + desktop). SEO-ready pages.

**Out (later phases):** any backend, Supabase, scraping, email, the admin app, user accounts, saved favourites, notifications, real geocoding. No `localStorage`/`sessionStorage`.

---

## 3. Tech stack (with reasons)

| Layer           | Choice                                                                                      | Why                                                                                                                                           | Phase |
| --------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Framework       | **Next.js (App Router) + React + TypeScript**                                               | SSR/SSG for the SEO a discovery site lives on; App Router for clean route-level rendering                                                     | 1     |
| Styling         | **Tailwind CSS** + design tokens (§5)                                                       | Fast, consistent; tokens keep the established look                                                                                            | 1     |
| Fonts           | **next/font** - Oswald (display) + Inter (body)                                             | Oswald reads like painted pub signage; Inter is clean for data                                                                                | 1     |
| Map             | **Mapbox GL JS** via `react-map-gl`                                                         | Custom dark styling fits the brand; cost-friendly on OSM data; same map serves meet-in-the-middle later. Token via `NEXT_PUBLIC_MAPBOX_TOKEN` | 1     |
| Icons           | **lucide-react**                                                                            | Clean, consistent line icons                                                                                                                  | 1     |
| State / filters | React state + **URL search params**                                                         | Encoding day/distance/search in the URL gives shareable filtered links - important since there are no accounts                                | 1     |
| Data access     | Thin **`lib/data.ts`** module returning typed data from a local mock                        | Lets us swap mock → Supabase later with no UI changes                                                                                         | 1     |
| Database        | **PostgreSQL + PostGIS** on **Supabase**                                                    | PostGIS powers "within X miles" now and the midpoint maths later; Supabase bundles managed Postgres + auth for when accounts arrive           | later |
| Hosting         | **Vercel**                                                                                  | First-class Next.js hosting                                                                                                                   | later |
| Bot pipeline    | **Playwright** (scrape) + **Claude API** (extract & parse replies) + cron (quarterly sweep) | Playwright handles JS-heavy pub sites; Claude parses messy pages and free-text email replies                                                  | later |
| Email           | **Postmark**                                                                                | Deliverability + inbound-parse webhook + built-in unsubscribe handling for compliance                                                         | later |
| Admin auth      | **Supabase Auth**, per-admin logins + roles                                                 | Per-person sign-in makes the audit trail attributable (a shared password can't)                                                               | later |

The full data model is in the companion `schema.sql` / `schema-design.md`. Phase-1 mock data must mirror those field names.

---

## 4. Routes (consumer)

- `/` - **map-first home**: map + filter rail + result list; listing detail opens as an overlay/drawer.
- `/quiz/[city]/[venue]` - **venue-level route.** If the venue has exactly one quiz, this **redirects to that quiz's page**. If it has more than one, it renders a small chooser listing them ("The Foxed Badger runs two quizzes - Monday music, Thursday general"). Useful because a pub's own site, a landlord's email, or a shared link will often point at the pub rather than a specific quiz.

  **Use a temporary redirect (307/302), not a 301.** A venue with one quiz today can add a second next month, at which point this URL must stop redirecting and start rendering the chooser - a cached permanent redirect would make that impossible to undo in browsers that already saw it. The event page carries the canonical tag either way.

- `/quiz/[city]/[venue]/[event]` - **server-rendered listing page** (same detail component) for SEO and direct/shareable links. Three segments because a venue can host more than one quiz (e.g. a music quiz Monday and a general quiz Thursday) - venue slug and event slug are separate in the schema, so the URL must carry both. Venue slugs always include the area (see §7a): `/quiz/london/the-hopful-stoke-newington/thursday-quiz`. Retired slugs 301 rather than 404.
- `/meet` - **meet in the middle** preview.
- `/admin` - placeholder only in Phase 1 (built later).
- `/privacy`, `/cookies`, `/terms` - stub pages. Mapbox plus any analytics triggers UK cookie-consent obligations, and the outreach loop needs a public privacy policy to point pubs at (UK GDPR). Cheaper to stub now than retrofit.

**SEO requirements.** Discovery carries this product, so treat these as first-class, not polish. Full page architecture in §6a.

- **JSON-LD `Event` structured data** on every listing page (name, startDate from the computed next occurrence, location, offers/price, url, eventStatus). This is the single highest-leverage cheap SEO win available and makes listings eligible for rich results.
- Per-page `<title>` and meta descriptions built from real data ("Tuesday pub quiz at The Foxed Badger, Shoreditch - 8pm, £2").
- `sitemap.xml` and `robots.txt` generated from the dataset.
- Canonical URLs; the overlay on `/` must not duplicate listing content at a second indexable URL.
- **Themed nights are searchable.** "Film quiz London" is a real query, and forward-dated themes let us answer it when nobody else can. Include upcoming themes in the listing page's indexable content.

Filters (`day`, `q`, `view`) and the map viewport (`lat`, `lng`, `zoom`) are reflected in the URL on `/`. None of them is canonical - see §6a.

---

## 6a. SEO landing pages - DEFERRED, do not build in Phase 1

City, day, area and theme landing pages (`/london/tuesday`, `/london/shoreditch`) are specified separately in **`seo-landing-pages-spec.md`** and are **not part of Phase 1**. They need real listing data behind them; built against mock data they'd be thin pages, which harm the whole domain.

Three things Phase 1 must do so they slot in cleanly later:

- **Keep listing routes under `/quiz/`.** This reserves the `/[city]/[segment]` namespace for landing pages, so areas and venues can never collide.
- **Reserve slug words.** Venue, area and city slugs must never take: the seven day names, `quiz`, `meet`, `admin`, `themes`, `hosts`, `privacy`, `cookies`, `terms`, `api`, `bank-holidays`, and all holiday slugs (`early-may-bank-holiday`, `boxing-day`, `easter-monday`, `christmas`, `new-years-eve`…). Enforce this in the slug generator rather than assuming it.
- **Treat the home map's filter state as non-canonical.** `?day=tuesday` on `/` is a filter; `/london/tuesday` will be the indexable version of that view.

---

## 6. Feature: discovery (home `/`)

A **map-first home** where browse, search, and map coexist (all three weighted equally - that was a deliberate decision):

**The map is viewport-driven, not city-driven.** It loads whatever venues fall inside the current bounding box, straight off the PostGIS index - it does not need to know which city it's looking at. Geo drops the user at their actual location rather than snapping to a city centre; panning anywhere is free. City remains the key route for landing pages (`/london/tuesday`), but that's a separate access pattern: **the map queries by geography, landing pages query by city.**

Three consequences to build:

- **Viewport in query params** - `?lat=&lng=&zoom=` so a view is shareable. Mark it **non-canonical**: it's a viewport, not a page, and infinite coordinate URLs must not be indexed.
- **Minimum zoom guard** - below a set zoom the bbox query would ask for every venue on Earth. Stop querying and show "zoom in to see quizzes".
- **Empty-area prompt** - panning somewhere with no coverage shows "No quizzes here yet - where should we cover next?" with the same email capture used on the 404 page (`seo-landing-pages-spec` §6). Turns a dead end into expansion demand data.

- **View modes - Map / List / Split.** The map answers _where_; the list answers _what_. **Split is the desktop default** (map + filter rail + results, as now), but **List must be a first-class full-width view**, not just a mobile fallback - it's the right tool when someone is comparing five pubs on detail rather than on location. Mobile keeps the Map/List toggle. The chosen mode persists in the URL.
- **Map** (Mapbox, dark style) with a pin per venue. Pins are colour/shape-coded by trust state. Selecting a pin or a list card cross-highlights the other and opens detail.
- **Filter rail:** night-of-week chips (Any + Mon–Sun) and a free-text search (pub or area). Filters update the map, the list, and the URL together. **There is no distance filter** - the viewport is the geographic filter, and distance appears on cards as information only. A slider alongside a bbox would fight it: zoom out past N miles and the map empties for no reason the user can see.
- **Result list:** venue cards (name, area, distance, night, time, fee, trust pill) **plus a single-line headline note** - the one thing a stranger most needs to know ("Booking essential on Fridays", "No quiz 26 Dec", "Arrive by 7:45, it fills up"). Always exactly one line, truncated with ellipsis if needed, so cards stay uniform and scannable however much a given pub has going on. In full List view cards are wider and may carry one extra line (deals or host).
- **Occurrence labels:** every card and pin tooltip shows a computed _actual next date_ - `On tonight`, `Tomorrow`, or `Next: Tue 21 Jul` - not just "Tuesdays". This is what makes fortnightly/monthly quizzes honest ("weekly on Tuesday" isn't a date). Powered by `lib/occurrence.ts` (§9); an `On tonight` filter chip sits first in the filter rail.
- **Empty states - three, and they are distinct.** Below `MIN_QUERY_ZOOM`: "Zoom in to see quizzes" (and stop querying, don't just stop drawing). Inside covered ground with filters excluding everything: "No quizzes match. Try another night, or zoom out to search a wider area." Outside coverage entirely: "No quizzes here yet - where should we cover next?" with the email capture. Coverage is derived from the dataset's own bounding box, not hard-coded to London.
- **Responsive:** on mobile, a Map/List toggle; detail becomes a full-screen sheet.

_Reason:_ discovery and SEO carry the product because there are no accounts, so the home must be fast, filterable, and shareable via URL.

---

## 7. Feature: listing detail

Opens as an overlay on `/` and is also the body of `/quiz/[city]/[venue]/[event]`.

**Content hierarchy - build in this fixed order.** Listing content varies enormously (one pub has a single note; another has a holiday closure _plus_ booking _plus_ a deal _plus_ a host). A fixed order with sections that simply don't render when empty is what stops variable content becoming a layout problem. Never reorder per listing.

**1. Header** - pub name, area, distance.

**2. Status strip** _(only renders if something applies)_ - the time-sensitive states that change whether you should go **tonight**, sitting above the facts because they must never be buried below the entry fee:

- Next occurrence: "Next quiz: Tue 21 Jul, 8:00pm" / "On tonight"
- **This week's theme**, if known: "This week: 90s music" - a themed quiz is a genuine draw, so surface it prominently
- Holiday state: _On as normal_ · _Off this week_ · _Moved to {day}_ · _Not confirmed for this date_
- Exception notice: "No quiz 24 Dec - back 7 Jan"
- Booking required flag

**Themes: show the schedule, not just this week.** Many pubs plan themes several weeks ahead, so where forward-dated occurrences exist, the listing shows an **upcoming themes list** ("14 Aug: film · 21 Aug: music · 28 Aug: general") below the status strip, with the next one also surfaced in the strip itself. This is a planning tool - people pick the night they're good at - so treat it as a feature, not a footnote. Where only the next theme is known, show that alone. Where none is known, show nothing.

**Three tiers of note, and their precedence.** `headlineNote` is event-level and always true; `generalNotes` is standing detail; an occurrence `note` applies to one specific night only ("Charity night - £5 entry"). The line is _always true_ vs _true once_.

On cards, the single headline line follows precedence: **a near-term occurrence note (tonight, or the next occurrence if within ~7 days) overrides the standing `headlineNote`.** If tonight is charity night at £5, that matters more than "arrive by 7:45". Fall back to `headlineNote` otherwise. In detail, both appear - the occurrence note in the status strip, the standing notes in their own section.

**Themes are content, not verification.** A missing theme renders as _nothing_ - never "not confirmed" - because absence of a theme isn't missing data. A theme must never affect the trust badge, and a stale theme must never make a listing look stale. Past-dated themes drop silently rather than showing yesterday's.

**3. Trust stamp** (§5) - solid seal or dashed outline.

**4. The facts** - night + frequency, start time, entry fee (raw string as captured), booking, max team size, age limit (only when one is stated), prize, host. Fixed rows, consistent every time; rows for null values render as "not confirmed" per §7a.

**5. Good to know** - `general_notes`, short and curated.

**6. Food & drink deals** - nice-to-have; hidden entirely when absent.

**7. "How we know" trail** - a 3-step timeline (Found on website → Emailed the pub → Confirmed / Reply pending) making the accuracy engine tangible. Phase 1 renders it from mock verification data.

**8. Website link** (prominent CTA) - doubles as transparency to the source.

**9. "Spot something wrong?"** - a small report link opening a lightweight form (not running / details wrong / venue closed / other + optional comment). **Phase 1: UI only, submission stubbed** with a thank-you state; later it posts a `user_report` to the review queue. This is the crowd signal that fills the gap between quarterly sweeps.

Mock data must include at least one listing with an exception and two different holiday states, so those layouts are actually designed rather than assumed. A site-wide **holiday banner** on `/` ("Bank holiday Monday - 6 of 9 Monday quizzes confirmed on") is the most visible proof of the accuracy claim; build it as a dismissible strip from mock data.

_Reason:_ the listing page is where the accuracy promise is felt; the badge + trail are the differentiator made visible.

---

## 7a. Accuracy rules (don't be confidently wrong)

This product's entire claim is that it doesn't state things it can't back up. These four rules exist because the natural implementation of each is subtly dishonest.

### Day rollover: midnight

The day rolls at **midnight local time**. A Tuesday 8pm quiz is "On tonight" from 00:00 Tuesday until 23:59 Tuesday, then becomes past. Simple, predictable, matches how people read a calendar.

_Consequence, accepted deliberately:_ at 11pm the label still reads "On tonight" for a quiz that started three hours ago. **This is intended - the label stays "On tonight" for the whole day and flips only at midnight.** A quiz night routinely runs well past its start, so "started" is not "over", and the calendar day is the unit people think in. The label therefore depends only on the date, never the clock, which keeps `lib/occurrence.ts` free of time-of-day logic and trivially testable.

Rejected alternative: switching to "Started 8:00pm" once the start time passes. It reads as more precise but is not more accurate - it discourages someone setting off at 8:15 to a quiz running until 10.

### Unknown ≠ absent ≠ free

Every optional field has **three** states, and they must render differently:

| State             | Meaning           | Renders as                                                          |
| ----------------- | ----------------- | ------------------------------------------------------------------- |
| Value present     | We know it        | The value: "£2 per person"                                          |
| Explicit negative | We know it's none | "Free entry", "No booking needed"                                   |
| Null / unknown    | **We don't know** | "Entry fee not confirmed" - never omitted silently, never defaulted |

Rendering a null fee as "Free entry" is precisely the confident-but-wrong data this product exists to eliminate - and it's the most likely accidental bug in the build. The same applies to booking, host, deals, and notes. Where a field is unknown, say so plainly; an honest gap is worth more than a confident guess.

### Confirmations go stale

A badge reading "Checked with the pub · 12 Jun" looks equally authoritative whether that was six weeks or sixteen months ago. It shouldn't. Confirmation strength **decays with age**:

| Age of last confirmation | State  | Treatment                                                                                      |
| ------------------------ | ------ | ---------------------------------------------------------------------------------------------- |
| < 3 months               | Fresh  | Full solid stamp - "Checked with the pub · {date}"                                             |
| 3–6 months               | Ageing | Same stamp, muted; date carries more emphasis                                                  |
| > 6 months               | Stale  | Visually demoted to roughly website-level trust: "Last confirmed {date} - checking again soon" |

Website-sourced listings age the same way from `last_scraped_at`. Derive the state in `lib/trust.ts` from the date - never store "fresh" as a field, or it'll rot. Mock at least one stale listing so the state is actually designed.

### Ended quizzes keep their page

When a quiz is archived, `/quiz/[city]/[venue]/[event]` must **not** 404. A 404 throws away accumulated SEO equity and gives someone searching the pub's quiz a dead end - the exact experience we exist to prevent. Serve a clear ended state instead:

> **This quiz has ended.** {Pub name} stopped running their {day} quiz. Last confirmed {date}.
> **Here's what's nearby:** [3–5 closest live quizzes, ordered by distance]

Keep the page indexed with the ended state visible, so search results that still point here convert into a useful onward journey rather than a bounce. Mock one ended listing to build this.

### Duplicate pub names

UK pub names repeat heavily - expect several Red Lions, Crowns and Albions per city. Handle it in three places:

- **Slugs - the area is always included, for every venue**, not only duplicates: `the-red-lion-peckham`, `the-hopful-stoke-newington`. Fallbacks if that still collides: `+street`, then `+street number`.

  _Why always, rather than only on collision:_ a first-come-first-served scheme makes the URL depend on scrape order - whichever Red Lion is found first arbitrarily wins the clean slug, and a duplicate appearing later either forces a rename (needing redirects) or leaves the asymmetry permanently. Always including the area means **a new duplicate never disturbs an existing URL**, no venue wins by accident, and the area is a genuine local-SEO signal ("red lion bedminster" is a real query). Slugs are generated once and stored - never derived at read time.

- **Cards and results:** area is always shown, which resolves most cases. When a _visible result set_ contains two identical names, escalate both to show street as well. Ambiguity only needs solving when the collision is actually on screen.
- **Detail and share links:** the full address always appears, so a shared link is never ambiguous.

**Never reuse a retired slug**, even for a closed pub - old links would silently resolve to a different venue. If a slug ever does change, the old value goes in `venue_slug_aliases` and the route 301s.

Include **two same-named venues in different areas** in the mock data (and ideally two in the _same_ area) so this is built rather than assumed.

---

## 8. Feature: meet in the middle (preview `/meet`)

Headline social feature, shipped as a clearly-labelled **preview** (it's a fast-follow that lands with geographic expansion):

- User drops a pin per mate on the map (up to ~4).
- Compute the centroid; show a "fair midpoint" marker; rank venues by distance to it; highlight the best as "fairest for everyone" plus runners-up.
- Works with no login (later: shareable links).

_Reason:_ meet-in-the-middle's value scales with distance, so it's a fast-follow, but a working preview demonstrates the vision and is a strong group hook.

---

## 9. Data shape (Phase-1 mock)

Type the mock to the schema so the swap to Supabase is mechanical. Field names map to `schema.sql` (`entry_fee_raw`, `booking_required`, `general_notes`, `food_drink_deals`, `website_url`, `verification_source`, `last_confirmed_at`, `last_scraped_at`, `day_of_week`, `start_time`, `frequency`).

```ts
type VerificationSource = "pub" | "website"; // 'pub' = confirmed by reply
type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

interface TriviaVenue {
  id: string;
  slug: string; // venue slug - ALWAYS includes area:
  // 'the-hopful-stoke-newington'
  eventSlug: string; // e.g. 'thursday-quiz' (unique per venue)
  name: string;
  area: string; // e.g. 'Shoreditch'
  city: string; // 'London'
  lat: number;
  lng: number;
  day: DayKey;
  startTime: string; // '8:00pm'
  frequency: string; // display: 'Weekly' | 'Fortnightly' | 'Monthly · first Thu'
  frequencyKey: "weekly" | "fortnightly" | "monthly";
  weekOfMonth?: number; // 1–5, for monthly patterns ('first Thu' = 1)
  anchorDate: string; // ISO date of a known past occurrence - lets
  // lib/occurrence.ts compute the next actual date
  // for fortnightly cycles
  themeRotation?: string; // published cycle, e.g. 'Rotates: music, film, general'
  occurrences?: {
    // per-date overlays: cancellations, moves, AND themes
    date: string; // ISO date of the specific night
    kind: "cancelled" | "moved" | "themed" | "special";
    theme?: string; // '90s music' - content, NOT a verification signal
    newDate?: string;
    newTime?: string;
    note?: string; // 'Closed for Christmas'
  }[];
  entryFeeRaw: string | null; // null = UNKNOWN, render "not confirmed".
  // 'Free entry' is a known value, not a null.
  bookingRequired: boolean | null; // null = unknown
  maxTeamSize: number | null;
  minAge: number | null; // 18 = over-18s only; null = no stated limit
  prize: string | null; // free-text: '£50 bar tab', 'rollover jackpot'
  host: string | null;
  headlineNote: string; // ONE short line for the card - the single most useful
  // thing a stranger should know. Keep under ~60 chars.
  generalNotes: string | null;
  foodDrinkDeals?: string;
  websiteUrl: string;
  status: "live" | "ended"; // 'ended' renders the ended-quiz page (§7a)
  verification: {
    source: VerificationSource;
    confirmedDate: string; // badge date, e.g. '12 Jun'
    foundDate: string; // scrape date, e.g. '2 Apr'
  };
}
```

**Sample dataset:** **~50 fictional London pubs** - enough to expose real density problems in the list and pin-clustering on the map, which a handful of venues won't reveal. Spread across all seven nights and both trust states. The table below is a starting seed; generate the rest in the same shape.

**Required edge cases in the mock data** (each exists so its layout gets designed rather than assumed):

- One venue hosting **two different quizzes** (proves the `/quiz/[city]/[venue]/[event]` route)
- **Two venues sharing a name** in different areas, and ideally two in the same area (slug + display disambiguation)
- At least two listings with **null** entry fee / booking / host (unknown-state rendering)
- One listing with a **holiday exception**, and two different **holiday states**
- One quiz with a **published run of upcoming themes** (4–6 forward-dated occurrences, to build the schedule list), one with only the **next** theme known, and one with **no theme at all** (proves absence renders as nothing, not "unknown")
- One occurrence with `kind: 'special'` and a note but no theme (charity night, jackpot rollover) - near-term, so it exercises the card precedence rule against a standing headline note
- One **stale** listing (confirmed >6 months ago)
- One **ended** listing (drives the ended-quiz page)
- One **fortnightly** and one **monthly** quiz (occurrence engine)

| Name               | Area            | lat, lng         | Night      | Source  |
| ------------------ | --------------- | ---------------- | ---------- | ------- |
| The Foxed Badger   | Shoreditch      | 51.5245, -0.0780 | Tue 8:00pm | pub     |
| Anchor & Compass   | Bermondsey      | 51.4980, -0.0810 | Wed 7:30pm | website |
| The Tipsy Vicar    | Islington       | 51.5360, -0.1030 | Mon 8:30pm | pub     |
| Brunel's Arms      | Peckham         | 51.4740, -0.0690 | Thu 8:00pm | pub     |
| The Hopful         | Stoke Newington | 51.5620, -0.0750 | Sun 7:00pm | website |
| Quill & Quaver     | Clerkenwell     | 51.5230, -0.1050 | Wed 8:00pm | pub     |
| The Salty Parrot   | Deptford        | 51.4790, -0.0260 | Thu 9:00pm | website |
| Wickham Tavern     | Hackney         | 51.5450, -0.0550 | Tue 7:45pm | pub     |
| The Bell & Whistle | Clapham         | 51.4620, -0.1380 | Fri 8:00pm | website |

(All fictional; for the demo only.) Spread the remaining ~40 across other recognisable areas - Camden, Brixton, Dalston, Walthamstow, Greenwich, Kentish Town, Wandsworth, Soho, Whitechapel, Crouch End - so the map has genuine spread rather than one dense cluster. Distance is computed from a fixed "you are here" point in central London (51.5145, -0.0980).

**Note on scale:** London is far larger than a typical launch city, so the distance filter does much more work here - a "within 2 miles" default is more sensible than showing everything, and pin clustering on the map is a real requirement rather than a nicety at 50+ venues.

**`lib/occurrence.ts`** is a pure module: `nextOccurrence(venue, from: Date)` → the next actual date after applying the pattern and any exceptions, plus a display label (`On tonight` / `Tomorrow` / `Next: Tue 21 Jul`). Keep it pure and unit-tested - it later runs against `trivia_events` + `event_occurrences` in the schema unchanged. Give at least one mock venue a fortnightly cycle and one an exception so both render.

---

## 10. Suggested components

`MapView`, `VenuePin`, `ViewModeToggle` (Map/List/Split), `FilterRail` (DayChips, DistanceSlider, SearchBox, TonightChip), `VenueCard`, `HeadlineNote`, `ResultList`, `StatusStrip`, `TrustPill`, `TrustStamp`, `VerificationTrail`, `OccurrenceLabel`, `ExceptionNotice`, `HolidayBanner`, `ReportIssueForm`, `ListingDetail`, `MeetMode` (FriendPins, MidpointMarker, RankedResults), `Header`, `MobileViewToggle`, `Legend`.

Keep `TrustPill` / `TrustStamp` / `VerificationTrail` reusable - they're the brand's signature and appear in cards, detail, and (later) admin.

---

## 11. Phase-1 acceptance criteria

- [x] Map-first home renders all sample venues as trust-coded pins; pin ↔ card cross-highlight works.
- [x] Night and search filters update map + list + URL together; the right one of the three empty states shows.
- [x] Map/List/Split view modes all work on desktop and persist in the URL; List is full-width and usable as a primary browse mode.
- [x] Every card shows exactly one headline-note line, truncated if long - cards stay uniform across listings with very different amounts of content.
- [x] Listing detail follows the fixed §7 order; empty sections don't render; status strip appears above the facts when it applies.
- [x] Listing detail shows all MVP fields, the trust stamp (correct state + copy), and the "how we know" trail.
- [x] Occurrence labels correct across weekly / fortnightly / monthly mocks; `On tonight` chip filters correctly; the exception mock displays its notice; `lib/occurrence.ts` unit-tested.
- [x] "Spot something wrong?" opens the report form and shows the stubbed thank-you state.
- [x] `/quiz/[city]/[venue]/[event]` is server-rendered and directly linkable; the two-quiz venue resolves correctly at both URLs.
- [x] `/quiz/[city]/[venue]` redirects (307) to the single quiz where there's one, and renders a chooser where there are two. Each page is canonical to itself: the one-quiz case never renders, and the chooser is a real destination listing both quizzes - pointing its canonical at one of them would tell search engines the other is a duplicate, and which one "wins" would be decided by dataset order.
- [x] Unknown fields render as "not confirmed", never as free/absent; null and "Free entry" are visibly different.
- [x] Trust staleness derives from date in `lib/trust.ts`: fresh / ageing / stale all render distinctly.
- [x] Ended listing serves the ended-quiz page with nearby alternatives, not a 404.
- [x] The label stays "On tonight" for the whole calendar day and flips only at midnight; it never depends on the time of day.
- [x] JSON-LD `Event` validates on listing pages; sitemap and robots generated; canonicals correct. (`ItemList`/`BreadcrumbList` belong to the deferred landing pages, not Phase 1.)
- [x] Listing routes sit under `/quiz/`; reserved words (day names, `quiz`, `meet`, `admin`, `themes`, `hosts`, `privacy`, `cookies`, `terms`, `api`, `bank-holidays`, and holiday slugs) are enforced by `lib/reservedSlugs.ts` and asserted against every venue, area and city slug in the dataset. Holiday slugs are derived from `lib/holidays.ts`, not copied. Phase 1 has no slug _generator_ - slugs are authored and stored (§7a) - so the guard ships ready for one.
- [x] The map's URL state (`?lat=&lng=&zoom=`, `?day=`, `?q=`, `?view=`) is not marked canonical, leaving `/london/tuesday` free to be the indexable version later.
- [x] Map loads by viewport (bbox), not by city; geo goes to the user's actual location via an explicit "Near me" control; below minimum zoom it stops querying and prompts to zoom in; panning to an uncovered area shows the "where should we cover next?" capture.
- [x] `/meet` preview: drop pins → midpoint + ranked nearest venues; labelled "preview".
- [x] Fully responsive; mobile Map/List toggle; detail as full-screen sheet on mobile.
- [x] Trust states distinguishable without colour; keyboard-navigable; `prefers-reduced-motion` respected; AA contrast.
- [x] No backend calls, no browser storage; all data from `lib/data.ts`.

---

## 12. Later phases (context, do not build now)

1. **Backend wiring** - Supabase (Postgres + PostGIS); swap `lib/data.ts` from mock to live queries; distance via `ST_DWithin`.
2. **Verification bot** - Playwright scrape → Claude extraction → listing goes live as `live_unverified`; Postmark email loop, **quarterly** re-confirmation, **2 follow-ups (3 emails)** before "no reply"; every change recorded with proof. Includes **quiz-company scraping**: companies running quizzes across many venues have a venues page - one scrape confirms many listings at once (`quiz_companies.venues_page_url`, company-level `scrape_snapshots`); high-leverage relative to pub-by-pub.
   2b. **User reports wired** - the report form posts to `user_reports`; reports surface in the admin review queue for triage into a `change_proposal` (source `user_report`, the report as proof) or dismissal. Rate-limit via hashed client fingerprint; a report can also trigger an off-cycle confirmation email to the pub.
   2c. **SEO landing pages** - city / day / area / theme / holiday pages per `seo-landing-pages-spec`, once London has real coverage.
3. **Admin app** (`/admin`) - per-admin auth + roles; review queue with field-diff + proof; **review mode per city** (calibration "review all" → "auto-approve majority", with closures and low-confidence parses always reviewed); city + radius → discover → approve list → scrape; full audit trail.
4. **Meet in the middle, full** - shareable links, no login.
5. **Accounts** - saved favourites, notifications.

---

## 13. Decisions & reasons (consolidated log)

| Decision                      | Choice                                                                                                                                                                                                                  | Reason                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Launch geography              | Single city (London, UK)                                                                                                                                                                                                | Dense local launch seeds a discovery product best                                                                                                                                                                                                                                                                                                                                                                                         |
| Accounts                      | None at MVP (open browse)                                                                                                                                                                                               | Lean; discovery + SEO carry it; filters shareable via URL instead                                                                                                                                                                                                                                                                                                                                                                         |
| Discovery model               | Map-first + night filter + distance, weighted equally                                                                                                                                                                   | One screen serves browse, search, and map                                                                                                                                                                                                                                                                                                                                                                                                 |
| Listing fields (core)         | Day, time, frequency, entry fee, booking required, website link, general notes                                                                                                                                          | The facts users act on; website link doubles as transparency                                                                                                                                                                                                                                                                                                                                                                              |
| Listing fields (nice-to-have) | Food & drink deals                                                                                                                                                                                                      | Changes often; lower priority                                                                                                                                                                                                                                                                                                                                                                                                             |
| Trust badge                   | Date **+ source label**; two states                                                                                                                                                                                     | Showcases when a real pub reply backs the data - the thing competitors can't show                                                                                                                                                                                                                                                                                                                                                         |
| Accuracy baseline             | Pub website scraped, listing goes live immediately                                                                                                                                                                      | Fast coverage, no cold-start gate                                                                                                                                                                                                                                                                                                                                                                                                         |
| Email loop                    | Reply-based; **quarterly**; **2 follow-ups** then flag                                                                                                                                                                  | Simpler to build than a portal; the reply itself is the proof                                                                                                                                                                                                                                                                                                                                                                             |
| Change review                 | Human reviews everything at first → **auto-approve majority** once trusted                                                                                                                                              | Earn trust during a calibration period, then cut review load                                                                                                                                                                                                                                                                                                                                                                              |
| Always-review (even in auto)  | Closures + low-confidence parses                                                                                                                                                                                        | Highest-risk signals stay in front of a person; low-confidence is the safety net for day/time/fee                                                                                                                                                                                                                                                                                                                                         |
| Audit trail                   | Every change logged with proof, auto or manual                                                                                                                                                                          | Provenance promise; powers a future public "verification history"                                                                                                                                                                                                                                                                                                                                                                         |
| New-city seeding              | City **+ radius** → discover → **approve the list** → scrape                                                                                                                                                            | Radius bounds cost/coverage; human approval keeps the quality bar                                                                                                                                                                                                                                                                                                                                                                         |
| Admin auth                    | Per-admin logins + roles                                                                                                                                                                                                | Attribution for the audit trail; GDPR accountability                                                                                                                                                                                                                                                                                                                                                                                      |
| Meet in the middle            | Fast-follow; preview now                                                                                                                                                                                                | Value scales with distance; preview shows the vision                                                                                                                                                                                                                                                                                                                                                                                      |
| Jurisdiction / compliance     | UK; PECR + UK GDPR; legitimate interest, opt-outs, suppression list                                                                                                                                                     | Confirming listings is data-accuracy, not marketing, but the rules still apply                                                                                                                                                                                                                                                                                                                                                            |
| Occurrence engine             | Compute actual next dates + exception overrides; show "On tonight / Next: date"                                                                                                                                         | "Weekly on Tuesday" isn't a date - fortnightly/monthly and holiday skips break accuracy exactly when users check                                                                                                                                                                                                                                                                                                                          |
| Content hierarchy             | Fixed section order + status strip above the facts; one headline note per card; Map/List/Split views                                                                                                                    | Listing content varies hugely per pub - a fixed order with empty sections hidden is what stops that becoming a layout problem. Time-sensitive states must sit above the entry fee. The map answers _where_, but not _what_, so List has to be first-class                                                                                                                                                                                 |
| Themed occurrences            | One `event_occurrences` table covers cancellations, moves and themes; show a **forward schedule** where pubs have planned ahead; themes auto-apply and never affect the trust badge                                     | All three are keyed on (event, date) - two tables would duplicate the access pattern. Pubs often plan themes weeks out, so a schedule is a planning tool and searchable content ("film quiz London"), while a wrong theme is still only a mild surprise, not a wasted journey                                                                                                                                                             |
| Map is viewport-driven        | `/` loads by bounding box; panning is unrestricted; city routing is for landing pages only. The distance slider retires and distance becomes card information; "Near me" is an explicit control, never a prompt on load | A map that snapped to cities would fight the fact that it's a map - and one that filtered by radius from a fixed point lies the moment you pan elsewhere. Two filters over one geography also fight each other: zoom out past the radius and the map empties inexplicably. Two access patterns over one dataset - geography for the map, city for the pages. Geo on load would cost a permission dialog before the user has seen anything |
| SEO landing pages             | Deferred to a later phase (`seo-landing-pages-spec`); Phase 1 only reserves the namespace and slug words                                                                                                                | They need real listings behind them - built against mock data they'd be thin pages, which harm the domain. But the `/quiz/` prefix and reserved slugs must be right from day one or retrofitting means changing every URL                                                                                                                                                                                                                 |
| Accuracy rules                | Midnight rollover (label stays "On tonight" all day); null = "not confirmed", never defaulted; confirmations decay after 3/6 months; ended quizzes keep their page with nearby alternatives                             | Each is a case where the natural implementation is quietly dishonest - a 16-month-old badge that looks fresh, or an unknown fee shown as free, undermines the one thing we sell                                                                                                                                                                                                                                                           |
| Listing route                 | `/quiz/[city]/[venue]/[event]`, with `/quiz/[city]/[venue]` redirecting (307) to the single quiz or rendering a chooser for multiple                                                                                    | A venue can host multiple quizzes; venue and event slugs are separate in the schema. The venue-level URL is what pubs and shared links naturally point at. The redirect is temporary because a one-quiz venue can gain a second - a cached 301 would be unfixable                                                                                                                                                                         |
| Venue slugs                   | Area always included, for every venue (`the-red-lion-peckham`); fallbacks street, then street number; retired slugs 301 and are never reused                                                                            | First-come-first-served would make URLs depend on scrape order - one pub arbitrarily wins the clean slug and later duplicates force renames. Always including area means a new duplicate never disturbs an existing URL, and area is a real local-SEO signal                                                                                                                                                                              |
| Holiday sweep                 | Pre-emptively email affected pubs 3–5 weeks before public holidays; show per-listing holiday states + a site banner                                                                                                     | UK bank holidays are mostly Mondays, so Monday quizzes are hit repeatedly. It's also the most useful email we send - obviously for the pub's benefit, not ours - so expect a better reply rate than routine checks                                                                                                                                                                                                                        |
| User reports                  | "Spot something wrong?" on every listing → admin triage queue                                                                                                                                                           | Cheapest, fastest accuracy signal; fills the gap between quarterly email sweeps; anonymous (no accounts)                                                                                                                                                                                                                                                                                                                                  |
| Quiz-company scraping         | Scrape company venues pages, not just pubs                                                                                                                                                                              | One scrape/relationship confirms many listings - far better leverage than pub-by-pub                                                                                                                                                                                                                                                                                                                                                      |
| GTM framing (pub-facing)      | Lead with quiz-night economics: fills a dead night, recurring/predictable, quizzers become weekend regulars                                                                                                             | Revenue framing, not admin framing - an accurate listing is the top of the pub's funnel. Claims stay qualitative until we have real data                                                                                                                                                                                                                                                                                                  |
| Monetization                  | Parked for MVP. When it comes: **sell prominence and presentation, never verification**                                                                                                                                 | Paid verification would destroy the differentiator - it creates an incentive not to verify non-payers, and makes the badge mean "paid" not "checked". Promoted placement is fine if clearly labelled and never overriding a relevance filter                                                                                                                                                                                              |
| Tech stack                    | Next.js/Vercel · Mapbox · Supabase Postgres+PostGIS · Playwright + Claude API · Postmark                                                                                                                                | SEO, geospatial, deliverability, and messy-data parsing each drove a choice (see §3)                                                                                                                                                                                                                                                                                                                                                      |

---

_Companion docs: `mvp-spec`, `schema.sql`, `schema-design`, `admin-app-spec`. This brief is self-contained for Phase 1; the companions add depth for later phases._
