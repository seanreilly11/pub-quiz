# Round Two — MVP Specification

_Draft v1.2 · 29 June 2026 · working document_

> **Companion docs:** `round-two-build-spec` (Phase-1 UI hand-off for Claude Code) · `schema.sql` + `schema-design` (data model) · `admin-app-spec` (approvals, scraping, audit) · `agent-outreach-spec` (email loop + GTM) · `cowork-outreach-prompt` (running outreach manually).
> **Working name:** Round Two — a quiz round and a round of drinks. Not final.

---

## 1. Overview

A website for finding pub trivia (quiz) nights, launching in a single UK city (Bristol). The product's central differentiator is **accuracy**: most existing trivia listings are stale or wrong. We keep listings accurate with an AI-driven verification loop that scrapes pub websites for the baseline, then maintains freshness by emailing pubs to confirm details — with human review over every change, tightening to targeted review once the bot has proven itself.

The MVP exists to prove one thing: **that the accuracy loop works and that users in one city find a trustworthy listing genuinely useful.**

**Validate before you build.** The riskiest assumption is the _pub reply rate_ — everything downstream depends on it. Before committing to the full build, run a manual outreach test against ~40 pubs (see `cowork-outreach-prompt`). Above ~30% cumulative reply rate, the mechanic works. 10–30%, it needs a better pitch or a second channel. Below ~10%, email confirmation isn't the answer and the design needs rethinking before code.

---

## 2. Goals and non-goals

**Goals**

- Ship a fast, SEO-friendly discovery site for trivia nights in one city.
- Establish the verification loop (scrape → email-confirm → human-reviewed update).
- Make accuracy _visible_ to users so the differentiator is felt, not just claimed.

**Non-goals (explicitly out of scope for the MVP)**

- User accounts, saved favourites, notifications.
- Reviews, ratings, photos, user-generated content (beyond anonymous accuracy reports — see §5.2).
- The "meet in the middle" social feature (fast-follow — see §11).
- Multi-city coverage, native mobile apps.
- A pub-facing self-serve portal or magic-link editing (we are reply-based for now).
- Monetization of any kind (see §12).

Stating these keeps the build lean and prevents gold-plating.

---

## 3. Target users

People (and groups of friends) looking for a trivia night near them on a given evening, who are tired of turning up to a pub whose "Tuesday quiz" ended six months ago. No login required — the site is open to browse.

---

## 4. Discovery and core UX

A **map-first home** with filters layered on top, so browse, search, and map coexist in one screen rather than three separate modes:

- **Map view** — pins for trivia venues, the default landing experience.
- **Night-of-week filter** — "show me Tuesdays."
- **Location / distance** — "within X miles of here" (powered by PostGIS).
- **Occurrence labels** — every card shows a computed _actual next date_ ("On tonight", "Next: Tue 21 Jul"), plus an "On tonight" filter chip. "Weekly on Tuesday" isn't a date: fortnightly and monthly patterns, and one-off holiday skips, break the accuracy promise exactly when users check. See §5.1.

Because there are no accounts, discovery and SEO carry the product. Listing and area pages should be server-rendered and indexable (e.g. "trivia nights in [area]") to capture organic search.

---

## 5. Listing data model

| Field              | Tier         | Notes                                                                                                     |
| ------------------ | ------------ | --------------------------------------------------------------------------------------------------------- |
| Pub name + address | Core         | Includes geocoordinates for map/distance                                                                  |
| Day of week        | Core         |                                                                                                           |
| Start time         | Core         |                                                                                                           |
| Frequency          | Core         | Weekly, fortnightly, etc.                                                                                 |
| Entry fee          | Core         |                                                                                                           |
| Booking required   | Core         | Yes / no                                                                                                  |
| Link to website    | Core         | Doubles as transparency — users can check the source                                                      |
| General notes      | Core         | **Short, curated** field (host name, "arrive early", parking, accessibility) — not an open dumping ground |
| Food & drink deals | Nice-to-have | Changes more often than the quiz; may warrant separate freshness handling                                 |

### Trust badge

A single badge on every listing showing the **last-confirmed date plus a source label**:

- `Checked with the pub · 12 May` — a real reply from the pub backs this (the strong signal competitors can't show).
- `From the pub's site · 3 Apr` — sourced from the pub's own site, not yet pub-confirmed.

It reads as one simple element but quietly showcases when a human at the pub stands behind the data. In the UI this is rendered as a **verification stamp** (solid seal vs dashed outline) — the two states differ by shape as well as colour.

### 5.1 Occurrence engine

The recurring pattern (`Tuesdays, fortnightly`) is stored; the **next actual date is computed at read time**, then overridden by one-off exceptions (holiday closures, moved nights) held in `event_exceptions`. Surfaces as "On tonight" / "Next: Tue 21 Jul" and an exception notice ("No quiz 24 Dec — back 7 Jan"). Exceptions ride through the same proof/review path as any other change.

### 5.2 User reports

Every listing carries a **"Spot something wrong?"** link (not running / details wrong / venue closed / other). Anonymous — no accounts — rate-limited by hashed fingerprint. Reports land in the admin queue for human triage and can become a change proposal (with the report as proof) or trigger an off-cycle email to the pub. This is the crowd accuracy signal that fills the gap between quarterly sweeps, and it's the cheapest one we have.

---

## 6. The accuracy engine (the differentiator)

### 6.1 Seeding

The launch city's pub list is **manually curated**. Beyond the first city, new cities are seeded by **city + radius**: the bot discovers candidate pubs within the circle via a places API, and **a human approves which enter the scrape queue** before anything is scraped. Radius bounds coverage and cost predictably; administrative city boundaries don't.

**Quiz companies** are a high-leverage second source: companies running quizzes across many venues publish venue lists, so one scrape can back proposals across dozens of listings.

### 6.2 Baseline

Each pub's own website is scraped (details extracted via the Claude API). The listing **goes live immediately** from that scraped data as the source of truth, badged `From the pub's site · [date]`. No cold-start gate — coverage is fast.

_Known gap:_ pubs with no website (social-only) are not covered by this baseline. Needs a decision — manual entry, social handling, or a knowingly accepted coverage gap that skews toward chains.

### 6.3 The email loop (reply-based)

- The bot emails the pub to confirm the listing. **The pitch leads with the pub's economics** — a quiz fills a quiet weeknight and turns teams into weekend regulars — not with our need for a data check (see `agent-outreach-spec` §10).
- The pub **replies in free text**; the reply is parsed (Claude API) into structured proposed changes, each citing the phrase that supports it.
- **The reply email itself is the proof** attached to any resulting change.
- **Re-confirmation cadence: quarterly.**
- **Follow-ups: 2 follow-ups (3 emails total)**, at +7d and +21d, before a listing is flagged "no reply" at +35d.
- **Tracking:** one `outreach_cycles` row per confirmation attempt records each touch, the reply, and the outcome — so "who needs a follow-up" and "whose turn is next" are simple queries, and a venue can never be double-emailed.
- **Run model:** outreach runs **human-supervised in Claude Cowork first** (the agent drafts, a human approves every send and every parsed change), graduating to the automated Postmark pipeline once it has proven itself. Every new city starts supervised.

### 6.4 Review: calibration, then targeted

Review strictness is a **per-city review mode**:

- **Review all (calibration)** — the default for every new city. Every proposed change queues for a human. Nothing applies automatically. This is how we confirm the bot is parsing pubs correctly.
- **Auto-approve majority (steady state)** — once the bot has earned trust in that city, most changes apply automatically. **Closures and low-confidence parses always stay with a human.**

**In both modes, every change is recorded with its proof.** Auto-approve skips the human gate, never the audit trail. The public always shows the last approved state, and the full history — auto or human, applied or rejected — is retained permanently.

### 6.5 Negative signals

- Pub says trivia has **stopped**, or **no reply after 3 emails** → **flagged for human decision**, in any review mode. Never auto-removed; a person decides whether to mark stale, hide, or archive.

---

## 7. Listing lifecycle (state machine)

| State                  | Public?        | Badge                       | Trigger out                                                                                                                             |
| ---------------------- | -------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `seeded`               | No             | —                           | Scrape completes → `live_unverified`                                                                                                    |
| `live_unverified`      | Yes            | From the pub's site · date  | Confirmation email sent → `pending_confirmation`                                                                                        |
| `pending_confirmation` | Yes            | (unchanged)                 | Reply confirms → `confirmed`; reply changes → `change_in_review`; 3 emails no reply → `flagged_no_reply`; "stopped" → `flagged_stopped` |
| `confirmed`            | Yes            | Checked with the pub · date | Quarterly sweep re-enters `pending_confirmation`                                                                                        |
| `change_in_review`     | Yes (old data) | (unchanged until approved)  | Human approves → `confirmed` (new data); rejects → revert                                                                               |
| `flagged_no_reply`     | Yes            | (staleness indicated)       | Human decision                                                                                                                          |
| `flagged_stopped`      | Per human      | —                           | Human decision → archive / hide / keep                                                                                                  |
| `archived`             | No             | —                           | —                                                                                                                                       |

Key principle: **in calibration mode, changes are reviewed before they reach the public listing.** In steady state, auto-approved changes apply directly — but always with proof recorded, and never for closures or low-confidence parses.

---

## 8. Admin app

At `/admin`, behind **per-admin sign-in with roles** (admin / editor / viewer) — not a shared password, because an audit trail needs attribution. Full detail in `admin-app-spec`. Core surfaces:

- **Review queue** — pending changes with field-by-field diffs and the proof inline (reply email or scrape diff), plus approve / reject / edit-then-approve. User reports triage here too.
- **Listings** — everything, filterable, each with its full attributable history (auto vs human, applied vs rejected).
- **Cities & scraping** — launch city + radius jobs, approve discovered pubs, monitor progress; set each city's review mode.
- **Compliance** — opt-outs, suppression list, subscriber-type flags.
- **Audit log** — every action, attributed and timestamped.

---

## 9. Tech architecture

- **Frontend:** Next.js (React) on Vercel — SSR/SSG for the SEO that this discovery site depends on.
- **Map:** Mapbox GL JS (OpenStreetMap). _Build-time call:_ Google Maps is the alternative if we want Google Places for seed data too.
- **Database:** PostgreSQL + **PostGIS** via Supabase — geospatial distance queries now, and the midpoint/nearest-pub maths for meet-in-the-middle later, for free. Supabase auth can switch on when accounts arrive post-MVP.
- **Admin / review queue:** a minimal internal Next.js admin on the same Supabase DB.
- **Bot pipeline:** Playwright for scraping JS-heavy pub sites; Claude API for extracting details from pages and parsing free-text replies; a cron scheduler for the quarterly sweep. _Build-time call:_ Playwright is heavier than serverless prefers, so the worker may want a small dedicated host (Railway / Fly) rather than Vercel functions.
- **Email:** Postmark — deliverability, inbound-parse webhook (a pub's reply becomes a structured review-queue item), and built-in unsubscribe handling that supports the compliance side below.

---

## 10. UK compliance (PECR + UK GDPR)

_Not legal advice — orientation only. Confirm against ICO guidance and, ideally, a solicitor._

Confirming a pub's listing is closer to a factual data-accuracy contact than marketing, which is comfortable ground, but the rules still apply:

- **Lawful basis:** legitimate interest, with a short Legitimate Interests Assessment (LIA) on file.
- **Subscriber type:** limited companies / LLPs can be emailed without prior consent (with opt-out). **Sole-trader and some partnership pubs are "individual subscribers" — treat them more cautiously.**
- **Addresses:** prefer generic published addresses (info@, bookings@) over personal (firstname@), which is personal data.
- **Every email must:** identify the service, state the purpose (keeping their listing accurate), and offer an easy opt-out / removal — honoured promptly via a suppression list.
- **Required:** a privacy policy and a clear removal path. Note that stored replies contain personal data — apply a retention limit.

---

## 11. Fast-follow roadmap

**Meet in the middle** — input multiple friends' locations, find the best shared venue. Value scales with distance, so it's slated to land around **geographic expansion** beyond the launch city. Delivered via **shareable links (no login)**, using PostGIS for the midpoint and nearest-pub queries that the MVP database already supports.

---

## 12. Go-to-market and monetization

**The pub-facing pitch is economic, not administrative.** A quiz night is revenue on a night that would otherwise be quiet; it's recurring and predictable; and quizzers become weekend regulars — the quiz is customer acquisition disguised as an event. All of which depends on people finding the quiz and trusting it's on. That's our hinge. Claims stay qualitative until we have real data. Full argument in `agent-outreach-spec` §10.

**Monetization is parked for the MVP.** When it arrives, the rule is: **sell prominence and presentation, never verification.** Paid verification would destroy the differentiator — it would create an incentive not to verify non-payers and make the badge mean "paid" rather than "checked". A paid _claimed_ tier (photos, logo, booking link, editing rights, priority placement, clearly labelled promotion) captures the same revenue without touching the trust signal. Promoted placement must never override a relevance filter.

Most likely first revenue, given the outreach loop already puts us in conversation with every pub: claimed listings and quiz-company deals.

---

## 13. Open / parked items

- **Pubs without websites** — coverage gap in the scrape baseline; needs a decision.
- **Build-time calls:** final maps/places provider; scraper worker host; confidence threshold for "low-confidence parse"; whether review mode needs a global override as well as per-city.
- **Schema:** `auto_approved` flag on `change_proposals` to distinguish auto- from human-approved in history.
- **Scraper etiquette** — robots.txt, ToS, rate limits: low risk for pub sites but should be written down.
- **Accuracy metric** — define the public stat (e.g. % of listings pub-confirmed within 90 days) and instrument it.
- **Naming** — "Round Two" is the working name, not confirmed.

---

## 14. Suggested build order

**0. Validate first** — manual outreach test to ~40 pubs via Cowork; measure reply rate _and_ how accurate the pre-email scrape already was. Decide before building the bot, admin, or database. The Phase-1 UI can proceed in parallel.

1. Public UI on mock data (Phase 1 of `round-two-build-spec`): map-first home, filters, occurrence labels, listing pages, trust stamp, report form, SEO pages.
2. Data model + Supabase/PostGIS schema; seed the curated pub list; swap the UI's data module from mock to live.
3. Scraper + Claude extraction → listings go live (`From the pub's site`).
4. Email loop (Postmark send + inbound parse) + reply parsing + `outreach_cycles`.
5. Admin app: auth + roles, review queue with proof, report triage, audit log.
6. Quarterly scheduler + negative-signal flagging + review-mode ramp per city.
7. Compliance pass: privacy policy, opt-out, suppression list, LIA, retention limits.
8. Fast-follow: meet in the middle, quiz-company scraping, geographic expansion.

---

_End of draft. Flag any section to expand or revise._
