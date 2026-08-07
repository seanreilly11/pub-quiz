export type VerificationSource = 'pub' | 'website';
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type FrequencyKey = 'weekly' | 'fortnightly' | 'monthly';

export interface Verification {
  source: VerificationSource;
  /** ISO 'YYYY-MM-DD'. Maps to `last_scraped_at`. */
  foundDate: string;
  /** ISO 'YYYY-MM-DD'. Date the pub was emailed. */
  emailDate: string;
  /** ISO 'YYYY-MM-DD', or null when never confirmed by reply.
   *  Maps to `last_confirmed_at`. Stored as a date, never as a
   *  precomputed freshness flag — see lib/trust.ts. */
  confirmedDate: string | null;
}

/** A per-date overlay on the recurring pattern — mirrors `event_occurrences`.
 *  `cancelled` and `moved` change WHEN the quiz runs; `themed` and `special`
 *  only change what there is to say about it. */
export type EventOccurrence =
  | { date: string; kind: 'cancelled'; note?: string }
  | { date: string; kind: 'moved'; newDate: string; newTime?: string; note?: string }
  | { date: string; kind: 'themed'; theme: string; note?: string }
  | { date: string; kind: 'special'; note: string; theme?: string };

export interface TriviaVenue {
  id: string;
  slug: string;
  /** Slug for this specific quiz, unique within the venue — e.g.
   *  'thursday-quiz'. Separate from `slug` because one pub can run more than
   *  one quiz; the URL carries both. Generated once and stored, never derived
   *  at read time (§7a). */
  eventSlug: string;
  name: string;
  area: string;
  /** Street name only, e.g. 'Pitfield St'. The short form, used to separate
   *  two identical names colliding on screen (§7a). */
  street: string;
  /** House/building number. Kept apart from `street` rather than duplicating
   *  it, so the short card form and the postal line cannot drift. With
   *  `street` it composes `address_line1`. */
  houseNumber?: string;
  /** Maps to `venues.postcode`. The part people paste into a maps app, and
   *  what `PostalAddress.postalCode` needs for the §4 JSON-LD. */
  postcode?: string;
  city: string;
  lat: number;
  lng: number;
  day: DayKey;
  startTime: string;
  frequency: string;               // display only: 'Weekly' | 'Monthly · first Thu'
  frequencyKey: FrequencyKey;
  weekOfMonth?: number;            // 1–5. Only read for monthly patterns;
                                   // omitted for weekly and fortnightly.
  anchorDate: string;              // ISO 'YYYY-MM-DD' — a known past occurrence.
                                   // Authoritative for weekday AND cycle phase.
  occurrences?: EventOccurrence[];
  /** Published rotation, e.g. 'Rotates: music, film, general'. Maps to
   *  `trivia_events.theme_rotation`. Distinct from dated themes: this is the
   *  pattern, those are specific nights. */
  themeRotation?: string;
  entryFeeRaw: string | null;      // null = UNKNOWN. 'Free entry' is a known
                                    // value, not a null.
  bookingRequired: boolean | null; // null = unknown
  /** Largest team the pub allows. null = unknown. */
  maxTeamSize: number | null;
  /** 18 = over-18s only. null = **no stated limit**, which is the norm — so
   *  this renders as nothing rather than "not confirmed" (§7a: absence is not
   *  the same as missing data, the same rule themes follow). */
  minAge: number | null;
  /** Free text as captured: '£50 bar tab', 'rollover jackpot'. null = unknown. */
  prize: string | null;
  host: string | null;             // null = unknown
  generalNotes: string | null;     // null = unknown
  /** ONE short line for the card — the single most useful thing a stranger
   *  needs to know ('Booking essential on Fridays', 'Arrive by 7:45').
   *
   *  Optional: a pub with nothing notable to say gets no note rather than
   *  filler, and the card line collapses (§7a — never invent content). Distinct
   *  from `generalNotes`, which is standing detail shown only on the listing,
   *  and from an occurrence `note`, which is true for one night only. */
  headlineNote?: string;
  foodDrinkDeals?: string;
  websiteUrl: string;
  verification: Verification;
  /** 'ended' serves the ended-quiz page rather than a 404 — see §7a. */
  status: 'live' | 'ended';
}

export interface FilterState {
  day: DayKey | 'any';
  q: string;
  tonight: boolean;                // mutually exclusive with `day`
}
