export type VerificationSource = 'pub' | 'website';
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type FrequencyKey = 'weekly' | 'fortnightly' | 'monthly';

export interface Verification {
  source: VerificationSource;
  foundDate: string;
  emailDate: string;
  confirmedDate: string;
}

/** A one-off override to the recurrence pattern. `date` is the ISO date of the
 *  occurrence being overridden, not the replacement. */
export interface EventException {
  date: string;                    // ISO 'YYYY-MM-DD'
  kind: 'cancelled' | 'moved';
  newDate?: string;                // ISO 'YYYY-MM-DD', when kind === 'moved'
  newTime?: string;                // '9:00pm', when kind === 'moved'
  note?: string;                   // 'Closed for Christmas'
}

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
  weekOfMonth?: number;            // 1–5, required when frequencyKey === 'monthly'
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
