# Data Schema Design - Round Two

_Companion to `schema.sql` · Draft v1.3 · 29 June 2026_

This explains _why_ the schema looks the way it does, and where it's deliberately left open so future features don't force a migration of existing data.

---

## Guiding principle

The costly kind of backtracking is **losing data you never captured** - a scrape you didn't store, an email reply you parsed and threw away, a change you applied without recording why. So the schema is maximal on **provenance** (scrapes, messages, every proposed change + its proof) and relaxed about features whose data is _generated later_ (favourites, reviews, meetups). Those are clean additive tables with no impact on existing rows - see "Future extensions" below.

---

## Entity map

```
cities ──< venues ──< trivia_events >── quiz_companies
   │          │             │
   │          │             ├──< event_tags >── tags >──< venue_tags
   │          │             ├──< event_occurrences   (holiday skips, moves)
   │          │             ├──< outreach_cycles    (one per confirmation attempt)
   │          │             └──< user_reports       (crowd signal)
   │          ├──< venue_contacts
   │          ├──< venue_slug_aliases  (retired slugs -> 301)
   │          │
   │          ├──< scrape_snapshots ┐
   │          └──< messages ────────┤   (proof sources)
   │                user_reports ───┤
   │                                ▼
   │                   change_proposals ──< change_items
   │                    (review queue + permanent history)
   │   users ──(review proposals)──┘
   │
   public_holidays ──(drives holiday cycles)──> outreach_cycles
   email_suppressions  (global opt-out, keyed by address)
```

- A **venue** can host **multiple trivia events** (e.g. a music quiz Monday and a general quiz Thursday) - events are separate rows, not a column on the venue.
- A **trivia event** optionally points at a **quiz company** (a brand running quizzes across many venues) _and/or_ a free-text `host_name` for one-offs.
- **Three things can serve as proof** on a change proposal: an email (`messages`), a scrape (`scrape_snapshots`), or a crowd report (`user_reports`).

---

## Key design decisions

**1. Provenance is first-class.** `scrape_snapshots` keeps the raw page plus the AI-extracted JSON and a content hash, so we can diff over time and prove where a value came from. `messages` logs every email in and out, with inbound replies carrying a `parsed` JSONB. Together they're the evidence the review step attaches to changes.

**2. Every change is recorded with its proof - but not every change waits for a human.** `change_proposals` is both the **review queue** (`status = 'pending'`) and the **permanent verification history** (approved, rejected, and auto-applied rows are kept forever). Each proposal links to its proof (`proof_message_id` / `proof_snapshot_id` / `proof_report_id`). Whether a proposal auto-applies or queues depends on the **city's review mode**: in calibration everything queues; in steady state most changes apply automatically, except closures and low-confidence parses, which always wait for a person. **Auto-approve skips the human gate, never the audit trail** - so the history stays complete either way, and it's what later powers a public "verification history" for free.

_Schema note:_ add `auto_approved boolean default false` (and optionally a confidence column) to `change_proposals` so auto-applied changes are distinguishable from human decisions in the history.

**3. The badge is cheap to read, and decays.** Rather than recompute trust from history on every page load, `trivia_events` denormalises `verification_source` + `last_confirmed_at` / `last_scraped_at`. That's all the badge needs (`Checked with the pub · date` vs `From the pub's site · date`), while the full field-level story stays reconstructable from `change_items`. **Freshness is derived from the date at read time, never stored** - a stored "fresh" flag would rot silently. Under 3 months reads fresh, 3–6 months muted, over 6 months demoted to roughly website-level trust.

**4. NULL means unknown - never absent, never free.** This is the most consequential convention in the schema. A pub with no entry fee has `entry_fee_amount = 0` and `entry_fee_basis = 'free'`; a pub we simply haven't confirmed has `NULL`. The UI must render these differently ("Free entry" vs "Entry fee not confirmed"). Collapsing the two is exactly the confident-but-wrong data this product exists to eliminate, and it's the most likely accidental bug in any implementation. Same for `booking_required`, `host_name`, `max_team_size`, `min_age` (null = no stated age limit, not "all ages"), `prize_description`, notes and deals.

**5. Messy real-world data is captured twice.** Pub fees and prizes don't fit clean columns ("£2pp, £5 a team"). So fees are stored _both_ structured (`entry_fee_amount`, `entry_fee_currency`, `entry_fee_basis`) _and_ raw (`entry_fee_raw`). You never lose the original, and you still get sortable/filterable structured values.

**6. Compliance is modelled, not bolted on.** `venue_contacts.opt_out_at` tracks per-contact opt-outs; `email_suppressions` is a global, address-keyed suppression list honoured across every venue; `venues.subscriber_type` flags individual subscribers (sole traders/partnerships) that PECR treats more cautiously. This makes "never email an opted-out address" a query, not a hope.

**7. Multi-city and multi-currency from day one.** `cities` (with timezone, centroid, bounds) and `country_code` / currency columns mean geographic expansion adds rows, not migrations. Timezone lives on the city so event `start_time` stays a clean local `time`.

**8. Flexible tagging.** `tags` + `event_tags` / `venue_tags` cover quiz formats (music, picture, general), themes, and venue amenities (dog-friendly, step-free, food served) without schema changes as new categories appear.

**9. Occurrence engine + crowd signal.** The recurring pattern on `trivia_events` only says "Tuesdays, fortnightly" - the _next actual date_ is computed at read time, then overlaid with `event_occurrences`: one optional row per specific date answering "is there anything to say about this particular night?" **One table, not two**, because cancellations, moves and rotating themes are all keyed on `(event_id, date)` - splitting them would duplicate the same access pattern. A pub with a published cycle also gets `trivia_events.theme_rotation`.

_Themes are content, not verification._ A wrong theme is a mild surprise; a wrong date is a wasted journey. So themed rows never decay the trust badge, never trigger a confirmation cycle, and auto-apply even in calibration mode - while cancellations and moves on the same table follow the normal proof-and-review rules. Absence of a theme renders as nothing, not "unknown". Themes are also the one field the quarterly email loop can't keep up with (announced days ahead, usually on socials), so scraping is their primary source.

`user_reports` captures anonymous "this quiz isn't running" signals between email sweeps; triage links a report to a `change_proposal` (it can serve as the proposal's proof via `proof_report_id`). `scrape_snapshots` also supports **company-level** scrapes (`company_id`) so one quiz-company venues page can back proposals across many listings.

**10. Outreach is a state machine, not a derivation.** `outreach_cycles` holds one row per confirmation attempt per event: which contact, when each of the three touches went out (each linked to its `messages` row), the reply, the resulting proposal, and the outcome. This exists because deriving "does this pub need follow-up 2?" by counting messages is fiddly and subtly wrong once out-of-office pauses and restarted threads with new contacts are involved. Two indexed queries run the whole loop - _what's due now_ (`next_action_at <= now`) and _whose turn is next_ (`next_confirmation_due_at`). A partial unique index enforces **one live cycle per event per kind**, so a venue can never be double-emailed by overlapping threads. The raw `messages` log stays the permanent record underneath; the cycle is the workflow over it. Reply rates, time-to-reply and outcome breakdowns all fall out of this table as simple aggregations.

**11. Holidays are sought, not awaited.** `public_holidays` (date, region, `disruption` rating) drives a pre-emptive sweep: any quiz whose next occurrence lands on or beside a holiday gets a `holiday` outreach cycle weeks ahead. This matters disproportionately because **UK bank holidays are overwhelmingly Mondays**, so Monday quizzes are disrupted several times a year. Answers write into `event_occurrences`, so a landlord's one-line reply becomes "No quiz 26 Dec - back 2 Jan" on the listing automatically. `holiday_id` + a unique index guarantee we never ask the same venue about the same holiday twice.

**12. Slugs always include the area.** `the-red-lion-peckham`, for every venue rather than only duplicates. UK pub names collide constantly, and a first-come-first-served scheme would make URLs depend on scrape order - whichever Red Lion was found first arbitrarily wins the clean slug, and a later duplicate forces a rename. Always including the area means **a new duplicate never disturbs an existing URL**, and the area is a genuine local-SEO signal. Slugs are generated once and stored; `venue_slug_aliases` keeps retired values so any change 301s rather than 404s, and a retired slug is **never** reissued to a different venue - old links would silently resolve to the wrong pub.

**13. One headline note per event.** `headline_note` is a single short line (~60 chars) holding the most useful thing a stranger should know, separate from `general_notes`. It exists because listing content varies enormously between pubs; giving cards exactly one line keeps them uniform and scannable regardless of how much a given venue has going on.

**14. Location comes from discovery, not from scraping.** Address, postcode and coordinates are taken from the places API call that finds the pub - never geocoded from an address string scraped off a pub website, which produces confident-looking wrong pins. `location_source` records the provider (OSM primary, Google fallback - OSM's open licence lets us store and republish permanently, which Google's terms restrict). `postcode_check_m` stores the distance between the stored point and the postcode centroid from postcodes.io; over ~200m flags for human review. `location_verified_at` records a human confirming the pin on a map during discovery approval. This matters because the distance filter, the miles slider and meet-in-the-middle all run off these coordinates - a pub pinned 400m out makes the whole filter quietly wrong.

**15. Areas are a flat, controlled taxonomy with geographic membership.** `areas` exists because **area slugs become public URLs** (`/london/shoreditch`) and free text can't safely become a URL segment - `venues.locality` keeps whatever the API returned, while `venues.area_id` is the curated value a human assigns at approval.

Boroughs and neighbourhoods are **siblings in one flat namespace**, not a hierarchy: people search at both granularities without thinking hierarchically, and parentage is contested (Shoreditch straddles two boroughs). `parent_area_id` exists for breadcrumbs and navigation only and is **never** used to decide membership.

Membership is resolved **geographically** - a venue belongs to any area whose `bounds` polygon contains its point (or within `radius_m` of `centroid` where no polygon exists). That's why one pub legitimately appears on both its neighbourhood and its borough page, and why `area_id` is display-only. The GIST index on `bounds` makes the containment query cheap. `search_priority` breaks ties when two overlapping areas would otherwise generate near-duplicate pages.

**16. Geospatial-ready.** `venues.location` is a PostGIS `geography(Point)` with a GIST index, so "Tuesday quizzes within 2 miles" is a fast `ST_DWithin`. The same index serves the fast-follow **meet-in-the-middle** midpoint/nearest-venue queries - no new structures needed.

---

## Listing lifecycle, in data terms

`trivia_events.lifecycle_state` moves `seeded → live_unverified → pending_confirmation → confirmed`, with branches to `change_in_review`, `flagged_no_reply`, and `flagged_stopped`. The quarterly sweep is driven off `next_confirmation_due_at`; **"no reply after 3 emails" is read directly off the `outreach_cycles` row** (`status = 'exhausted'`) rather than derived by counting messages. State transitions are applied by the app/worker, and any data change rides through a `change_proposal`.

Note that a _holiday_ cycle reaching no-reply does **not** flag the listing as stale - it just leaves that one occurrence unconfirmed. Listing-level staleness belongs to the quarterly cycle alone.

---

## Indexing & performance notes

- GIST on `venues.location` for distance queries.
- Partial index on `trivia_events(day_of_week) where is_published` - the common public filter.
- Partial index on `next_confirmation_due_at` for the scheduler's "due now" scan.
- Partial index on `change_proposals(status) where status='pending'` - the review queue stays fast as history grows.
- Partial index on `outreach_cycles(next_action_at)` over live statuses - the send worker's main query.
- Partial index on `user_reports(status) where status='new'` - the triage queue.
- `public_holidays(holiday_date)` for the look-ahead sweep.
- Unique partial indexes enforcing one live cycle per event per kind, and one ask per venue per holiday.

## Row-Level Security (Supabase)

- **Public read:** `venues` (not archived), published `trivia_events`, `tags`, `quiz_companies`, `event_occurrences` (they're shown on listings), `venue_slug_aliases` (needed to resolve redirects).
- **Public insert only:** `user_reports` - anonymous reports are the one thing the public writes. Rate-limit by `client_hash`; never allow read or update.
- **Staff only:** `messages`, `scrape_snapshots`, `change_proposals`, `change_items`, `outreach_cycles`, `venue_contacts`, `email_suppressions`, `public_holidays`, `users`.
- When public accounts arrive, `users.role = 'member'` rows get their own narrow policies (e.g. read/write only their own favourites).

---

## Future extensions (additive - no backtracking)

These need no data we should be collecting today, so they're documented rather than built:

- **Favourites / notifications:** `user_favourites(user_id, event_id, created_at)` once accounts ship.
- **Reviews / ratings:** `reviews(user_id, venue_id, event_id, rating, body, created_at)` - moderation can reuse the proposal/review pattern.
- **Meet-in-the-middle:** `meetup_sessions(id, share_token, created_at)` + `meetup_participants(session_id, label, location geography(Point))`. Computation uses existing PostGIS; only the session/participant capture is new, and only if you choose to persist sessions at all (they can be ephemeral).
- **Pub self-serve portal:** if you later move off reply-based confirmation, a magic-link edit flow writes proposals through the _same_ `change_proposals` path - the review model already supports it.
- **Claimed listings (monetization):** a paid tier sells _prominence and presentation_ - photos, logo, booking link, editing rights, promoted placement - never verification. Needs only a `venues.claimed_by` / plan column plus a media table. The trust badge stays free and universal, so it never becomes purchasable.
- **Import provenance:** if the curated seed list grows, an `import_batches` table can record where each venue came from; `venues.notes` covers it until then.

---

## Open questions for the schema specifically

- **Raw scrape storage size:** `raw_content` as TEXT in-row is simplest, but if pages are large or numerous, move the raw HTML to blob storage (Supabase Storage) and keep only `content_hash` + `extracted` in the row. Flagged as a build-time call.
- **Field-level badges:** currently the badge is per-listing. If you ever want per-field "confirmed" indicators, the data already supports it via `change_items` - it'd be a read-model/UI change, not a schema change.
- **`auto_approved` column** on `change_proposals` - noted in decision 2, not yet written into `schema.sql`. Add before the bot phase.
- **Holiday calendar source** - populated manually, or synced from a bank-holiday API (the UK government publishes one). Manual is fine for one city.
- **Venues with no website** - the scrape baseline assumes one exists. Social-only pubs need either a manual-entry path or a knowingly accepted coverage gap; no schema change either way, but it affects `venues.website_url` nullability expectations.
