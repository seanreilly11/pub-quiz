-- =============================================================
-- Pub Trivia Finder - Database Schema
-- PostgreSQL 15+ / PostGIS  (target: Supabase)
-- Draft v1.0 · 27 June 2026
--
-- Design intent: capture as much provenance as reasonably possible
-- now (scrapes, emails, every proposed change + its proof) so we
-- never lose recoverable data. Later-generated features (favourites,
-- reviews, meetups) are clean additive extensions - see schema-design.md.
-- =============================================================

-- ---------- Extensions ----------
create extension if not exists "pgcrypto";   -- gen_random_uuid()
create extension if not exists "postgis";    -- geospatial types + indexes
create extension if not exists "citext";     -- case-insensitive email/slug

-- ---------- Enumerated types (controlled vocab) ----------
create type day_of_week as enum ('mon','tue','wed','thu','fri','sat','sun');

create type quiz_frequency as enum
  ('weekly','fortnightly','monthly','irregular','one_off','other');

create type fee_basis as enum ('per_person','per_team','free','other');

create type listing_state as enum (
  'seeded',               -- on curated list, not yet scraped
  'live_unverified',      -- scraped + published, source = website
  'pending_confirmation', -- confirmation email sent, awaiting reply
  'confirmed',            -- pub confirmed via reply
  'change_in_review',     -- proposed change held for human approval
  'flagged_no_reply',     -- 3 emails, no reply
  'flagged_stopped',      -- pub says trivia ended
  'archived'
);

-- drives the public trust badge label + the source of any change
create type verification_source as enum
  ('website','pub_confirmed','human','user_report');

create type message_direction as enum ('outbound','inbound');
create type message_kind      as enum ('initial','follow_up','reply','other');

create type cycle_kind as enum (
  'quarterly',   -- routine re-confirmation
  'holiday',     -- pre-emptive check ahead of a public holiday / special day
  'off_cycle'    -- triggered by a user report or admin
);

create type cycle_status as enum (
  'scheduled',          -- due, not yet started
  'awaiting_reply',     -- initial sent
  'followed_up_1',      -- follow-up 1 sent
  'followed_up_2',      -- final follow-up sent
  'paused_ooo',         -- out-of-office; resume later
  'replied',            -- reply received, being processed
  'completed',          -- outcome recorded, next cycle scheduled
  'exhausted'           -- 3 emails, no reply -> flagged_no_reply
);

create type proposal_kind as enum
  ('initial_scrape','confirmation','change','cessation','manual');
create type proposal_status as enum
  ('pending','approved','rejected','superseded');

-- Per-occurrence overlays: what's different (or notable) about ONE date
create type occurrence_kind as enum (
  'cancelled',  -- no quiz that night
  'moved',      -- different date/time that week
  'themed',     -- runs as normal, but with a specific theme
  'special'     -- runs as normal, other one-off note (charity night, finals)
);
create type report_kind    as enum ('confirmed_running','not_running','details_wrong','venue_closed','other');
create type report_status  as enum ('new','linked_to_proposal','dismissed');

create type area_kind as enum ('neighbourhood','borough','district','postcode_district');

create type contact_kind    as enum ('generic','personal','phone','social','other');
-- PECR distinction: corporate subscribers vs individual (sole trader/partnership)
create type subscriber_type as enum ('corporate','individual','unknown');

create type user_role as enum ('admin','editor','viewer','member'); -- member = future public user
create type tag_kind  as enum ('quiz_format','venue_amenity','theme','other');

-- ---------- Shared updated_at trigger ----------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- =============================================================
-- Reference / top-level entities
-- =============================================================

-- Cities: single city at launch, but multi-city ready from day one.
create table cities (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,
  name          text not null,
  region        text,                         -- county / state
  country_code  char(2) not null default 'GB',
  timezone      text   not null default 'Europe/London',
  centroid      geography(Point,4326),
  bounds        geography(Polygon,4326),
  is_live       boolean not null default false, -- has this city launched?
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Users: admins/reviewers now; extensible to public members later.
-- In Supabase, map id -> auth.users(id) (treat this as the profile table).
create table users (
  id            uuid primary key default gen_random_uuid(),
  email         citext unique,
  display_name  text,
  role          user_role not null default 'viewer',
  created_at    timestamptz not null default now()
);

-- Quiz companies: hosts/brands that run quizzes across many venues.
create table quiz_companies (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique,
  name          text not null,
  website_url   text,
  venues_page_url text,   -- page listing all their venues - one scrape confirms many listings
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- =============================================================
-- Venues + contacts
-- =============================================================

-- Areas: a CONTROLLED taxonomy (Shoreditch, Peckham, Hackney...), not free text.
-- Area slugs become public URLs (/london/shoreditch), so they must be stable
-- and deliberate. venues.locality keeps whatever the places API returned;
-- area_id is the curated value a human assigns or confirms.
-- Areas are FLAT: boroughs and neighbourhoods are siblings in one namespace,
-- both one URL segment deep (/london/hackney AND /london/shoreditch). People
-- search at both granularities and don't think hierarchically; parentage is
-- also genuinely contested (Shoreditch straddles Hackney and Tower Hamlets).
--
-- Membership is GEOGRAPHIC, not by foreign key: an area page selects venues
-- whose location falls inside `bounds` (or within `radius_m` of `centroid`).
-- So one pub legitimately appears on both its neighbourhood and its borough
-- page. venues.area_id records only the most specific area, for display and
-- breadcrumbs - never for page membership.
create table areas (
  id            uuid primary key default gen_random_uuid(),
  city_id       uuid not null references cities(id),
  slug          text not null,        -- 'shoreditch' - becomes a URL segment
  name          text not null,        -- 'Shoreditch'
  kind          area_kind not null default 'neighbourhood',
  centroid      geography(Point,4326),
  bounds        geography(Polygon,4326),  -- preferred membership test
  radius_m      int,                  -- fallback where no polygon is available
  parent_area_id uuid references areas(id),  -- BREADCRUMBS/NAV ONLY.
                                      -- Never used to decide page membership.
  aliases       text[],               -- {'old-street','shoreditch-high-street'}
  search_priority int default 0,      -- tiebreak when overlapping areas collide
  created_at    timestamptz not null default now(),
  unique (city_id, slug)
);
create index areas_city_idx on areas(city_id);
create index areas_bounds_gix on areas using gist (bounds);

create table venues (
  id            uuid primary key default gen_random_uuid(),
  city_id       uuid not null references cities(id),
  -- Slug must be unique per city. UK pub names collide constantly (multiple
  -- Red Lions / Crowns / Albions per city), so the AREA IS ALWAYS INCLUDED -
  -- for every venue, not just duplicates: 'the-red-lion-peckham',
  -- 'the-hopful-stoke-newington'. This means a new duplicate never forces a
  -- rename of an existing venue, no pub arbitrarily "wins" the clean URL by
  -- being scraped first, and the area is a real local-SEO signal.
  -- Collision fallbacks: +street, then +street number.
  -- Generate ONCE and store. Never reuse a retired slug (see venue_slug_aliases).
  slug          text not null,
  name          text not null,

  -- address (kept granular for filtering + SEO area pages)
  -- Sourced from the places API at DISCOVERY time, never geocoded from a
  -- scraped address string - a partial string ("The Red Lion, London")
  -- geocodes to a plausible-looking wrong pin.
  address_line1 text,
  address_line2 text,
  locality      text,            -- town / neighbourhood (free text; see areas below)
  area_id       uuid,            -- FK to areas added below - the controlled
                                 -- taxonomy that becomes SEO page slugs
  postcode      text,
  country_code  char(2) not null default 'GB',
  location      geography(Point,4326),   -- GIST indexed below

  -- provenance + quality of the location itself
  location_source     text,      -- 'osm' | 'google' | 'manual'
  location_verified_at timestamptz,      -- a human confirmed the pin on a map
  postcode_check_m    int,       -- metres between location and the postcode
                                 -- centroid (postcodes.io). >200 => flag.

  -- web / identity
  website_url     text,
  phone           text,
  osm_id          text,          -- external IDs for dedup + future enrichment
  google_place_id text,

  -- compliance helper: treat individual subscribers more cautiously (PECR)
  subscriber_type subscriber_type not null default 'unknown',

  notes         text,            -- internal only, never public
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (city_id, slug)
);
create index venues_location_gix on venues using gist (location);
create index venues_city_idx     on venues (city_id);

-- One venue may have several contact points; opt-outs tracked per contact.
create table venue_contacts (
  id          uuid primary key default gen_random_uuid(),
  venue_id    uuid not null references venues(id) on delete cascade,
  kind        contact_kind not null default 'generic',
  email       citext,
  phone       text,
  name        text,              -- contact person, if known
  role        text,              -- "landlord", "events manager"
  is_primary  boolean not null default false,
  opt_out_at  timestamptz,       -- this contact asked us to stop
  source      verification_source,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index venue_contacts_venue_idx on venue_contacts(venue_id);
create unique index venue_contacts_email_uq
  on venue_contacts(venue_id, email) where email is not null;

-- Retired slugs. Slugs are generated once and shouldn't change, but if one
-- ever does (a correction, a rename, a merged duplicate), the old value lives
-- here so the route can 301 instead of 404. A retired slug is NEVER reused
-- for a different venue - that would silently send old links to the wrong pub.
create table venue_slug_aliases (
  slug       text primary key,          -- unique across the city namespace
  city_id    uuid not null references cities(id),
  venue_id   uuid not null references venues(id) on delete cascade,
  retired_at timestamptz not null default now(),
  reason     text
);
create index venue_slug_aliases_venue_idx on venue_slug_aliases(venue_id);

-- Global opt-out / suppression list, honoured across ALL venues (compliance).
create table email_suppressions (
  email         citext primary key,
  reason        text,            -- 'opt_out' | 'bounce' | 'complaint' | 'manual'
  suppressed_at timestamptz not null default now(),
  notes         text
);

-- =============================================================
-- Trivia events (the heart) - a venue can have more than one
-- =============================================================

create table trivia_events (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references venues(id) on delete cascade,
  slug          text not null,

  -- schedule
  day_of_week       day_of_week,
  start_time        time,             -- local to the venue/city timezone
  duration_minutes  int,
  frequency         quiz_frequency not null default 'weekly',
  frequency_detail  text,             -- "first Tuesday of the month" etc.
  week_of_month     smallint,         -- 1..5 (or null) for monthly patterns
  starts_on         date,             -- known start of the series
  ends_on           date,             -- if known to end

  -- commercials (real-world pub data is messy - keep structured + raw)
  -- NULL MEANS UNKNOWN, NOT FREE/NONE. A pub with no entry fee has
  -- entry_fee_amount = 0 and entry_fee_basis = 'free'; a pub we haven't
  -- confirmed has NULL. The UI must render these differently - treating
  -- unknown as free is exactly the confident-but-wrong data we exist to avoid.
  entry_fee_amount   numeric(8,2),
  entry_fee_currency char(3) default 'GBP',
  entry_fee_basis    fee_basis,
  entry_fee_raw      text,            -- original e.g. "£2pp / £5 a team"
  booking_required   boolean,
  max_team_size      int,
  min_age            int,              -- 18 for over-18s only; null = no stated limit
                                       -- (competitors surface this; it's a real
                                       -- filter for anyone bringing under-18s)
  prize_description  text,            -- prizes are free-text by nature

  -- host
  host_company_id  uuid references quiz_companies(id),
  host_name        text,             -- free-text quizmaster / one-off host

  -- public content fields
  theme_rotation   text,              -- for pubs running a PUBLISHED cycle, e.g.
                                      -- 'Rotates: music, film, general, sport'.
                                      -- Per-date themes live in event_occurrences.
  headline_note    text,             -- ONE short line: the single most useful thing
                                     -- a stranger should know. Surfaces on the card.
                                     -- Keep under ~60 chars so cards stay uniform.
  general_notes    text,             -- SHORT, curated (host, arrive early, parking)
  food_drink_deals text,             -- nice-to-have; changes often

  -- lifecycle + verification badge (denormalised for cheap reads)
  lifecycle_state         listing_state not null default 'seeded',
  verification_source     verification_source,   -- 'website' | 'pub_confirmed' -> badge label
  last_scraped_at         timestamptz,
  last_confirmed_at       timestamptz,           -- last pub confirmation -> badge date
  last_verified_at        timestamptz,           -- any verification touch
  next_confirmation_due_at timestamptz,          -- quarterly scheduler target

  is_published  boolean not null default false,
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (venue_id, slug)
);
create index trivia_events_venue_idx on trivia_events(venue_id);
create index trivia_events_day_idx   on trivia_events(day_of_week) where is_published;
create index trivia_events_state_idx on trivia_events(lifecycle_state);
create index trivia_events_due_idx   on trivia_events(next_confirmation_due_at)
  where lifecycle_state in ('confirmed','live_unverified');

-- =============================================================
-- Flexible tagging (quiz formats, themes, venue amenities)
-- =============================================================

create table tags (
  id     uuid primary key default gen_random_uuid(),
  kind   tag_kind not null,
  slug   text not null,
  label  text not null,
  unique (kind, slug)
);

create table event_tags (
  event_id uuid not null references trivia_events(id) on delete cascade,
  tag_id   uuid not null references tags(id) on delete cascade,
  primary key (event_id, tag_id)
);

create table venue_tags (
  venue_id uuid not null references venues(id) on delete cascade,
  tag_id   uuid not null references tags(id) on delete cascade,
  primary key (venue_id, tag_id)
);

-- =============================================================
-- Occurrence engine: per-date overlays
-- The recurring pattern lives on trivia_events (frequency, week_of_month,
-- starts_on). "Next actual date" is COMPUTED at read time from that
-- pattern, then overlaid with rows here - one optional row per specific
-- date answering "is there anything to say about this particular night?"
-- Covers cancellations, moves, AND rotating themes.
--
-- IMPORTANT: a theme is low-stakes content, not a verification signal.
-- A wrong theme is a mild surprise; a wrong date is a wasted journey.
-- Themed rows must never decay the trust badge, trigger a confirmation
-- cycle, or make a listing look stale. Absence of a theme is not "unknown".
-- =============================================================

create table event_occurrences (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references trivia_events(id) on delete cascade,
  occurrence_date date not null,         -- the specific night
  kind           occurrence_kind not null,
  theme          text,                   -- '90s music', 'Christmas special'
  new_start_time time,                   -- for 'moved'
  new_date       date,                   -- for 'moved'
  note           text,                   -- 'Closed for Christmas', 'charity night'
  source         verification_source,
  proposal_id    uuid,                   -- FK to change_proposals added below (defined later)
  created_at     timestamptz not null default now(),
  unique (event_id, occurrence_date)
);
create index event_occurrences_upcoming_idx
  on event_occurrences(event_id, occurrence_date);

-- =============================================================
-- User reports: the crowd accuracy signal between email sweeps.
-- No accounts, so reports are anonymous; triage links them to a
-- change_proposal (source = 'user_report') or dismisses them.
-- =============================================================

create table user_reports (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid references trivia_events(id) on delete cascade,
  venue_id     uuid references venues(id) on delete cascade,
  kind         report_kind not null,
  comment      text,
  reported_at  timestamptz not null default now(),
  client_hash  text,                     -- hashed fingerprint for rate-limiting/dedup (no PII)
  status       report_status not null default 'new',
  proposal_id  uuid,                     -- FK to change_proposals added below (defined later)
  reviewed_by  uuid references users(id),
  reviewed_at  timestamptz
);
create index user_reports_new_idx on user_reports(status) where status = 'new';
create index user_reports_event_idx on user_reports(event_id, reported_at desc);

-- =============================================================
-- Provenance: raw scrapes + the full email comms log
-- =============================================================

-- Every scrape is kept (raw + extracted) so we can diff and prove.
-- A snapshot belongs to a venue OR a quiz company (whose venues page
-- can confirm many listings in one scrape) - exactly one must be set.
create table scrape_snapshots (
  id              uuid primary key default gen_random_uuid(),
  venue_id        uuid references venues(id) on delete cascade,
  company_id      uuid references quiz_companies(id) on delete cascade,
  source_url      text not null,
  fetched_at      timestamptz not null default now(),
  http_status     int,
  raw_content     text,           -- full HTML/text (or pointer to blob storage)
  content_hash    text,           -- fast change detection
  extracted       jsonb,          -- AI-extracted structured fields
  extractor_version text,
  created_at      timestamptz not null default now(),
  check (num_nonnulls(venue_id, company_id) = 1)
);
create index scrape_snapshots_venue_idx
  on scrape_snapshots(venue_id, fetched_at desc) where venue_id is not null;
create index scrape_snapshots_company_idx
  on scrape_snapshots(company_id, fetched_at desc) where company_id is not null;

-- Every email in/out. Inbound replies carry a parsed structured form.
create table messages (
  id                uuid primary key default gen_random_uuid(),
  venue_id          uuid references venues(id) on delete set null,
  event_id          uuid references trivia_events(id) on delete set null,
  contact_id        uuid references venue_contacts(id) on delete set null,
  direction         message_direction not null,
  kind              message_kind not null default 'other',
  provider          text default 'postmark',
  provider_message_id text,
  in_reply_to       text,         -- threading
  to_email          citext,
  from_email        citext,
  subject           text,
  body_text         text,
  body_html         text,
  parsed            jsonb,        -- structured extraction of an inbound reply
  parse_status      text,         -- 'unparsed' | 'parsed' | 'needs_human'
  sent_at           timestamptz,
  received_at       timestamptz,
  created_at        timestamptz not null default now()
);
create index messages_venue_idx on messages(venue_id, created_at desc);
create index messages_event_idx on messages(event_id, created_at desc);

-- =============================================================
-- Public holidays & special days.
-- UK bank holidays are overwhelmingly MONDAYS (Easter Monday, early
-- May, late May, August), so Monday quizzes are disproportionately
-- disrupted - plus Christmas/New Year hits every day of the week.
-- Drives the pre-emptive holiday sweep (see agent-outreach-spec).
-- =============================================================

create table public_holidays (
  id            uuid primary key default gen_random_uuid(),
  holiday_date  date not null,
  name          text not null,               -- 'Early May bank holiday'
  slug          text not null,               -- 'early-may-bank-holiday' - the
                                             -- canonical URL segment for the
                                             -- holiday landing page
  aliases       text[],                      -- {'may-day','labour-day'} - 301 to slug
  country_code  char(2) not null default 'GB',
  region        text,                        -- 'England and Wales' | 'Scotland' | null
  -- how likely is this to disrupt a pub's normal schedule?
  disruption    text not null default 'medium',  -- 'high' | 'medium' | 'low'
  notes         text,
  created_at    timestamptz not null default now(),
  unique (holiday_date, name, country_code, region)
);
create index public_holidays_date_idx on public_holidays(holiday_date);

-- =============================================================
-- Outreach cycles: one row per confirmation attempt per event.
-- This is the follow-up engine's source of truth - "who needs a
-- nudge" and "whose turn is next" are simple indexed queries, not
-- derivations from the message log. Messages remain the raw record;
-- the cycle is the workflow state over them.
-- =============================================================

create table outreach_cycles (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references trivia_events(id) on delete cascade,
  contact_id        uuid references venue_contacts(id),
  kind              cycle_kind not null default 'quarterly',
  holiday_id        uuid references public_holidays(id),  -- set when kind='holiday'
  target_date       date,                                 -- the occurrence in question
  status            cycle_status not null default 'scheduled',

  -- the three touches
  initial_message_id   uuid references messages(id),
  initial_sent_at      timestamptz,
  followup1_message_id uuid references messages(id),
  followup1_sent_at    timestamptz,
  followup2_message_id uuid references messages(id),
  followup2_sent_at    timestamptz,
  next_action_at       timestamptz,   -- when the next send/check is due
                                      -- (+7d, +21d, +35d exhaustion, or OOO resume)

  -- the outcome
  reply_message_id  uuid references messages(id),
  replied_at        timestamptz,
  proposal_id       uuid,             -- FK to change_proposals added below (defined later)
  outcome           text,             -- 'confirmed' | 'changed' | 'ceased' |
                                      -- 'opted_out' | 'no_reply' | 'bounced'
  completed_at      timestamptz,

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
-- the worker's two queries:
create index outreach_cycles_due_idx
  on outreach_cycles(next_action_at)
  where status in ('scheduled','awaiting_reply','followed_up_1','followed_up_2','paused_ooo');
create index outreach_cycles_event_idx
  on outreach_cycles(event_id, created_at desc);
-- One live cycle per event PER KIND: a holiday check can run alongside a
-- quarterly cycle, but the sender must still never send two emails in a
-- day - if a quarterly cycle is already open, fold the holiday question
-- into it instead of opening a second one (see agent-outreach-spec §4a).
create unique index outreach_cycles_one_active_uq
  on outreach_cycles(event_id, kind)
  where status not in ('completed','exhausted');
-- never ask the same venue about the same holiday twice
create unique index outreach_cycles_holiday_uq
  on outreach_cycles(event_id, holiday_id)
  where holiday_id is not null;

create trigger trg_outreach_cycles_updated before update on outreach_cycles
  for each row execute function set_updated_at();

-- =============================================================
-- Change proposals = the human-review queue AND the permanent
-- verification history. NOTHING auto-publishes; approval applies it.
-- A 'confirmation' with zero change_items = "pub confirmed, no change".
-- =============================================================

create table change_proposals (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid references trivia_events(id) on delete cascade,
  venue_id      uuid references venues(id) on delete cascade, -- venue-level edits
  kind          proposal_kind not null,
  source        verification_source not null,
  status        proposal_status not null default 'pending',

  -- proof links (at least one expected for non-manual proposals)
  proof_message_id  uuid references messages(id),          -- the reply email
  proof_snapshot_id uuid references scrape_snapshots(id),  -- the scrape diff
  proof_report_id   uuid references user_reports(id),      -- a crowd report
  proof_note        text,

  proposed_at   timestamptz not null default now(),
  reviewed_by   uuid references users(id),
  reviewed_at   timestamptz,
  review_note   text,
  created_at    timestamptz not null default now()
);
create index change_proposals_pending_idx
  on change_proposals(status) where status = 'pending';
create index change_proposals_event_idx
  on change_proposals(event_id, created_at desc);

-- One row per field changed; values as jsonb so any field type fits.
create table change_items (
  id          uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references change_proposals(id) on delete cascade,
  field_name  text not null,      -- e.g. 'start_time', 'entry_fee_amount'
  old_value   jsonb,
  new_value   jsonb
);
create index change_items_proposal_idx on change_items(proposal_id);

-- Deferred FKs (change_proposals is defined above these tables' creators)
alter table event_occurrences
  add constraint event_occurrences_proposal_fk
  foreign key (proposal_id) references change_proposals(id);
alter table user_reports
  add constraint user_reports_proposal_fk
  foreign key (proposal_id) references change_proposals(id);
alter table outreach_cycles
  add constraint outreach_cycles_proposal_fk
  foreign key (proposal_id) references change_proposals(id);
alter table venues
  add constraint venues_area_fk
  foreign key (area_id) references areas(id);

-- ---------- Attach updated_at triggers ----------
create trigger trg_cities_updated      before update on cities         for each row execute function set_updated_at();
create trigger trg_quiz_companies_updated before update on quiz_companies for each row execute function set_updated_at();
create trigger trg_venues_updated      before update on venues         for each row execute function set_updated_at();
create trigger trg_venue_contacts_updated before update on venue_contacts for each row execute function set_updated_at();
create trigger trg_trivia_events_updated before update on trivia_events for each row execute function set_updated_at();

-- =============================================================
-- Notes
-- * Distance search: SELECT ... FROM trivia_events e JOIN venues v ON v.id=e.venue_id
--     WHERE e.is_published AND e.day_of_week='tue'
--       AND ST_DWithin(v.location, ST_MakePoint(:lng,:lat)::geography, :metres);
-- * Badge: verification_source + COALESCE(last_confirmed_at, last_scraped_at).
-- * RLS (Supabase): public read on published venues/events/tags; lock down
--     messages, scrape_snapshots, change_* , users, suppressions to staff.
-- =============================================================