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

/** A one-off override to the recurrence pattern. `date` is the ISO date of the
 *  occurrence being overridden, not the replacement. Modelled as a discriminated
 *  union so a 'moved' exception cannot exist without somewhere to move to. */
export type EventException =
  | {
      date: string;                // ISO 'YYYY-MM-DD'
      kind: 'cancelled';
      note?: string;               // 'Closed for Christmas'
    }
  | {
      date: string;                // ISO 'YYYY-MM-DD'
      kind: 'moved';
      newDate: string;             // ISO 'YYYY-MM-DD' — required for a move
      newTime?: string;            // '9:00pm'; omit to keep the venue's own time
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
  frequency: string;               // display only: 'Weekly' | 'Monthly · first Thu'
  frequencyKey: FrequencyKey;
  weekOfMonth?: number;            // 1–5. Only read for monthly patterns;
                                   // omitted for weekly and fortnightly.
  anchorDate: string;              // ISO 'YYYY-MM-DD' — a known past occurrence.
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
  day: DayKey | 'any';
  within: number;
  q: string;
  tonight: boolean;                // mutually exclusive with `day`
}
