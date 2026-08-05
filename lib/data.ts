import type { TriviaVenue, FilterState } from './types';
import { distanceMilesFromUser, DEFAULT_WITHIN } from './geo';
import { nextOccurrence } from './occurrence';

export type VenueWithDistance = TriviaVenue & { _distanceMiles: number };

const RAW_VENUES: TriviaVenue[] = [
  {
    id: '1', slug: 'the-foxed-badger-shoreditch', eventSlug: 'tuesday-quiz', name: 'The Foxed Badger',
    area: 'Shoreditch', street: 'Rivington St', houseNumber: '62', postcode: 'EC2A 3AY', city: 'London', lat: 51.5220, lng: -0.0780,
    day: 'tue', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
    themeRotation: 'Rotates: music, film, general',
    occurrences: [
      { date: '2026-07-21', kind: 'themed', theme: '90s music' },
      { date: '2026-07-28', kind: 'themed', theme: 'Film' },
      { date: '2026-08-04', kind: 'themed', theme: 'General knowledge' },
      { date: '2026-08-11', kind: 'themed', theme: 'Sport' },
    ],
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    generalNotes: 'Classic 6-round format — picture, music, general knowledge. Prize is a tab. Tables of up to 6.',
    headlineNote: 'Tables of 6 max — arrive by 7:45, it fills up',
    websiteUrl: 'https://foxedbadger.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-02', emailDate: '2026-04-05', confirmedDate: '2026-06-12' },
    status: 'live',
  },
  {
    id: '2', slug: 'anchor-compass-london-bridge', eventSlug: 'wednesday-quiz', name: 'Anchor & Compass',
    area: 'London Bridge', street: 'Tooley St', houseNumber: '114', postcode: 'SE1 2TF', city: 'London', lat: 51.5045, lng: -0.0865,
    day: 'wed', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-01',
    occurrences: [{ date: '2026-07-22', kind: 'themed', theme: 'Christmas in July' }],
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    generalNotes: 'Waterfront quiz with Thames views. 5 rounds, team of up to 8.',
    headlineNote: 'Thames-side terrace open in summer',
    websiteUrl: 'https://anchorcompass.co.uk',
    verification: { source: 'website', foundDate: '2026-04-02', emailDate: '2026-04-05', confirmedDate: null },
    status: 'live',
  },
  {
    id: '3', slug: 'the-tipsy-vicar-clerkenwell', eventSlug: 'monday-quiz', name: 'The Tipsy Vicar',
    area: 'Clerkenwell', street: 'Exmouth Market', houseNumber: '28', postcode: 'EC1R 4QE', city: 'London', lat: 51.5220, lng: -0.1050,
    day: 'mon', startTime: '8:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
    occurrences: [
      // Confirmed running on the summer bank holiday — 'special' is exactly
      // "runs as normal, other one-off note".
      { date: '2026-08-31', kind: 'special', note: 'Bank holiday — on as normal' },
      // Boxing Day substitute falls on this Monday quiz, shunted a day later.
      // Gives the 'moved' holiday state a home in real data.
      { date: '2026-12-28', kind: 'moved', newDate: '2026-12-29', note: 'Moved for the bank holiday' },
    ],
    entryFeeRaw: 'Free entry', bookingRequired: true, host: 'QuizMasters Co.',
    generalNotes: 'Clerkenwell institution. Booking recommended — fills fast.',
    headlineNote: 'Cash prizes; bar tab for the runners-up',
    websiteUrl: 'https://tipsyvicar.co.uk',
    verification: { source: 'pub', foundDate: '2026-03-10', emailDate: '2026-03-12', confirmedDate: '2026-06-01' },
    status: 'live',
  },
  {
    id: '4', slug: 'brunels-arms-bermondsey', eventSlug: 'thursday-quiz', name: "Brunel's Arms",
    area: 'Bermondsey', street: 'Bermondsey St', houseNumber: '77', postcode: 'SE1 3XB', city: 'London', lat: 51.4985, lng: -0.0807,
    day: 'thu', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-02',
    occurrences: [{ date: '2026-07-23', kind: 'special', note: 'Charity night — £5 entry' }],
    entryFeeRaw: '£1 per person', bookingRequired: false, host: 'In-house',
    generalNotes: 'South London staple. 7 rounds, picture round included.',
    headlineNote: 'Dog-friendly — the quiz runs in the back room',
    websiteUrl: 'https://brunelsarms.co.uk',
    verification: { source: 'pub', foundDate: '2026-03-01', emailDate: '2026-03-03', confirmedDate: '2026-05-15' },
    status: 'live',
  },
  {
    id: '5', slug: 'the-hopful-islington', eventSlug: 'sunday-quiz', name: 'The Hopful',
    area: 'Islington', street: 'Upper St', houseNumber: '203', postcode: 'N1 1RQ', city: 'London', lat: 51.5362, lng: -0.1033,
    day: 'sun', startTime: '7:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-05',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    generalNotes: 'Sunday session on Upper Street. Craft beer and tough questions.',
    headlineNote: 'Sunday roast served until the quiz starts',
    foodDrinkDeals: 'Burger + pint deal available before the quiz.',
    websiteUrl: 'https://thehopful.co.uk',
    verification: { source: 'website', foundDate: '2026-03-10', emailDate: '2026-03-12', confirmedDate: null },
    status: 'live',
  },
  {
    id: '6', slug: 'quill-quaver-city-of-london', eventSlug: 'wednesday-quiz', name: 'Quill & Quaver',
    area: 'City of London', street: 'Cheapside', houseNumber: '9', postcode: 'EC2V 6AA', city: 'London', lat: 51.5160, lng: -0.0930,
    day: 'wed', startTime: '8:00pm',
    frequency: 'Monthly · first Wed', frequencyKey: 'monthly',
    weekOfMonth: 1, anchorDate: '2026-07-01',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    generalNotes: 'Historic City pub. Music round is legendary.',
    headlineNote: 'City crowd — quieter in August',
    websiteUrl: 'https://quillandquaver.co.uk',
    verification: { source: 'pub', foundDate: '2026-03-15', emailDate: '2026-03-17', confirmedDate: '2026-06-08' },
    status: 'live',
  },
  {
    id: '7', slug: 'salty-parrot-southwark', eventSlug: 'thursday-quiz', name: 'The Salty Parrot',
    area: 'Southwark', street: 'Borough High St', houseNumber: '146', postcode: 'SE1 1LB', city: 'London', lat: 51.5025, lng: -0.1020,
    day: 'thu', startTime: '9:00pm',
    frequency: 'Fortnightly', frequencyKey: 'fortnightly', anchorDate: '2026-07-02',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'QuizMasters Co.',
    generalNotes: 'Late-night fortnightly in Southwark.',
    headlineNote: 'Teams of 4 max, strictly enforced',
    websiteUrl: 'https://saltypubs.co.uk/parrot',
    verification: { source: 'website', foundDate: '2026-03-20', emailDate: '2026-03-22', confirmedDate: null },
    status: 'live',
  },
  {
    id: '8', slug: 'wickham-tavern-bethnal-green', eventSlug: 'tuesday-quiz', name: 'Wickham Tavern',
    area: 'Bethnal Green', street: 'Cambridge Heath Rd', houseNumber: '310', postcode: 'E2 9DA', city: 'London', lat: 51.5268, lng: -0.0563,
    day: 'tue', startTime: '7:45pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
    occurrences: [
      // Both Tuesdays of the Christmas run are off, so "back 5 Jan" is literally
      // true: 5 Jan 2027 is the next Tuesday the quiz actually happens.
      { date: '2026-12-22', kind: 'cancelled', note: 'Closed for Christmas — back 5 Jan' },
      { date: '2026-12-29', kind: 'cancelled' },
      { date: '2026-08-04', kind: 'moved', newDate: '2026-08-05', newTime: '8:30pm',
        note: 'Moved for the bank holiday' },
    ],
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    generalNotes: 'East London community quiz. Great atmosphere.',
    headlineNote: 'Book ahead in December — it sells out',
    websiteUrl: 'https://wickhamtavern.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-05', emailDate: '2026-04-07', confirmedDate: '2026-05-20' },
    status: 'live',
  },
  {
    id: '9', slug: 'bell-whistle-hoxton', eventSlug: 'friday-quiz', name: 'The Bell & Whistle',
    area: 'Hoxton', street: 'Hoxton St', houseNumber: '55', postcode: 'N1 6SH', city: 'London', lat: 51.5311, lng: -0.0817,
    day: 'fri', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-03',
    occurrences: [
      // Christmas Day 2026 falls on this Friday quiz. Closed — the 'off'
      // holiday state. No theme here, so this venue still covers the
      // "absence renders as nothing" case.
      { date: '2026-12-25', kind: 'cancelled', note: 'Closed Christmas Day — back 1 Jan' },
    ],
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    generalNotes: 'Friday night favourite in Hoxton. Teams of up to 6.',
    headlineNote: 'Wheelchair accessible; step-free from the street',
    websiteUrl: 'https://bellandwhistle.co.uk',
    verification: { source: 'website', foundDate: '2026-04-12', emailDate: '2026-04-14', confirmedDate: null },
    status: 'live',
  },
  {
    id: '10', slug: 'crooked-anchor-whitechapel', eventSlug: 'saturday-quiz', name: 'The Crooked Anchor',
    area: 'Whitechapel', street: 'Whitechapel Rd', houseNumber: '188', postcode: 'E1 1DB', city: 'London', lat: 51.5190, lng: -0.0590,
    day: 'sat', startTime: '7:30pm',
    frequency: 'Monthly · third Sat', frequencyKey: 'monthly',
    weekOfMonth: 3, anchorDate: '2026-07-18',
    occurrences: [
      // No note — exercises ExceptionNotice's fallback copy.
      { date: '2026-09-19', kind: 'cancelled' },
      // No newTime — the occurrence keeps the venue's own 7:30pm.
      { date: '2026-10-17', kind: 'moved', newDate: '2026-10-24' },
    ],
    entryFeeRaw: '£3 per team', bookingRequired: true, host: 'QuizMasters Co.',
    generalNotes: 'Monthly big-format quiz — eight rounds and a cash prize. Teams of up to 6.',
    headlineNote: 'Late licence — the quiz starts after the football',
    foodDrinkDeals: 'Two-for-one on house pints until the first round.',
    websiteUrl: 'https://crookedanchor.co.uk',
    verification: { source: 'website', foundDate: '2026-04-18', emailDate: '2026-04-20', confirmedDate: null },
    status: 'live',
  },
  {
    id: '16', slug: 'the-brass-monkey-deptford', eventSlug: 'monday-music-quiz', name: 'The Brass Monkey',
    area: 'Deptford', street: 'Deptford High St', houseNumber: '91', postcode: 'SE8 4NS', city: 'London', lat: 51.4785, lng: -0.0265,
    day: 'mon', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    generalNotes: 'Music-only quiz — intros, lyrics, one-hit wonders. Teams of up to 5.',
    headlineNote: 'Vinyl rounds — bring someone who knows their B-sides',
    foodDrinkDeals: '£4 pints during the quiz',
    websiteUrl: 'https://brassmonkeydeptford.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-10', emailDate: '2026-04-12', confirmedDate: '2026-06-20' },
    status: 'live',
  },
  {
    id: '17', slug: 'the-brass-monkey-deptford', eventSlug: 'thursday-quiz', name: 'The Brass Monkey',
    area: 'Deptford', street: 'Deptford High St', houseNumber: '91', postcode: 'SE8 4NS', city: 'London', lat: 51.4785, lng: -0.0265,
    day: 'thu', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-02',
    entryFeeRaw: '£2 per person', bookingRequired: true, host: 'Quizmaster Dev',
    generalNotes: 'General knowledge, 6 rounds. Book a table — it fills up.',
    headlineNote: 'Book a table, it fills up by 7',
    websiteUrl: 'https://brassmonkeydeptford.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-10', emailDate: '2026-04-12', confirmedDate: '2026-06-20' },
    status: 'live',
  },
  {
    id: '15', slug: 'the-old-forge-peckham', eventSlug: 'tuesday-quiz', name: 'The Old Forge',
    area: 'Peckham', street: 'Rye Lane', houseNumber: '41', postcode: 'SE15 4ST', city: 'London',
    lat: 51.4700, lng: -0.0690,
    day: 'tue', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    generalNotes: 'Ran for eleven years.',
    websiteUrl: 'https://theoldforgepeckham.co.uk',
    status: 'ended',
    verification: { source: 'pub', foundDate: '2025-10-01', emailDate: '2025-10-03', confirmedDate: '2025-11-12' },
  },
  {
    id: '11', slug: 'the-red-lion-hoxton', eventSlug: 'thursday-quiz', name: 'The Red Lion',
    area: 'Hoxton', street: 'Pitfield Street', houseNumber: '124', postcode: 'N1 6EY', city: 'London',
    lat: 51.5295, lng: -0.0845,
    day: 'thu', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-02',
    // Every optional field unknown: this venue exists to prove the
    // "not confirmed" rendering, which must never be mistaken for free.
    entryFeeRaw: null,
    bookingRequired: null,
    host: null,
    generalNotes: null,
    headlineNote: 'Two rooms; the quiz is upstairs',
    websiteUrl: 'https://redlionhoxton.co.uk',
    status: 'live',
    verification: { source: 'website', foundDate: '2026-04-18', emailDate: '2026-04-20', confirmedDate: null },
  },
  {
    id: '12', slug: 'the-red-lion-bermondsey', eventSlug: 'monday-quiz', name: 'The Red Lion',
    area: 'Bermondsey', street: 'Tower Bridge Road', houseNumber: '86', postcode: 'SE1 3LX', city: 'London',
    lat: 51.4972, lng: -0.0812,
    day: 'mon', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
    // 'Free entry' is a KNOWN value, not a null. Paired with venue 11 above,
    // the two prove that unknown and free render differently.
    entryFeeRaw: 'Free entry',
    bookingRequired: false, host: 'In-house',
    generalNotes: 'Small back room — twelve tables at most.',
    headlineNote: 'Quiz moves to the garden in summer',
    websiteUrl: 'https://redlionbermondsey.co.uk',
    status: 'live',
    // Stale: confirmed well over six months before the 21 Jul 2026 reference.
    verification: { source: 'pub', foundDate: '2025-11-03', emailDate: '2025-11-05', confirmedDate: '2025-12-01' },
  },
  {
    id: '13', slug: 'the-crown-hoxton-pitfield-street', eventSlug: 'wednesday-quiz', name: 'The Crown',
    area: 'Hoxton', street: 'Pitfield Street', houseNumber: '47', postcode: 'N1 6HD', city: 'London',
    lat: 51.5301, lng: -0.0851,
    day: 'wed', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-01',
    // bookingRequired null, not false: the scrape never said either way.
    // Exercises the boolean three-way — unknown must not render "Not required".
    entryFeeRaw: '£2 per person', bookingRequired: null, host: 'In-house',
    generalNotes: 'Six rounds, cash prize.',
    headlineNote: 'Kitchen closes at 9, order before you start',
    websiteUrl: 'https://crownhoxton.co.uk',
    status: 'live',
    // Ageing: three to six months before the 21 Jul 2026 reference.
    verification: { source: 'pub', foundDate: '2026-02-10', emailDate: '2026-02-12', confirmedDate: '2026-03-05' },
  },
  {
    id: '14', slug: 'the-crown-hoxton-shepherdess-walk', eventSlug: 'friday-quiz', name: 'The Crown',
    area: 'Hoxton', street: 'Shepherdess Walk', houseNumber: '12', postcode: 'N1 7QX', city: 'London',
    lat: 51.5324, lng: -0.0903,
    day: 'fri', startTime: '8:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-03',
    // Confirmed running on Christmas Day — a second holiday-state kind ('on')
    // alongside the Bell & Whistle / this pub's own Pitfield Street sibling's
    // 'unconfirmed' on the same date. Added because wickham-tavern's Christmas
    // cancellations (22/29 Dec) land the week BEFORE Christmas, not ON a
    // listed public holiday, so they never actually produce an 'off' state —
    // see the final task report for detail.
    occurrences: [
      { date: '2026-12-25', kind: 'special', note: 'Running over Christmas — quiz as normal' },
    ],
    entryFeeRaw: '£1 per person', bookingRequired: true, host: 'QuizMasters Co.',
    generalNotes: null,
    websiteUrl: 'https://crownshepherdess.co.uk',
    status: 'live',
    verification: { source: 'pub', foundDate: '2026-05-02', emailDate: '2026-05-04', confirmedDate: '2026-06-20' },
  },
];

function withDistance(venues: TriviaVenue[]): VenueWithDistance[] {
  return venues
    .map(v => ({ ...v, _distanceMiles: distanceMilesFromUser(v.lat, v.lng) }))
    .sort((a, b) => a._distanceMiles - b._distanceMiles);
}

/**
 * Every listing, ended included, sorted by distance.
 *
 * Callers that render *choices* want `getVenues`; callers that render *the
 * record* — the listing page, the sitemap, the dataset assertions — want this.
 */
export function allVenues(): VenueWithDistance[] {
  return withDistance(RAW_VENUES);
}

export function getVenues(
  filters: Partial<FilterState> = {},
  now: Date = new Date()
): VenueWithDistance[] {
  const { day = 'any', within = DEFAULT_WITHIN, q = '', tonight = false } = filters;
  const lower = q.toLowerCase();

  return withDistance(
    RAW_VENUES.filter(v => {
      // An ended quiz keeps its page (§7a) but is never somewhere to go.
      if (v.status !== 'live') return false;
      if (tonight && !nextOccurrence(v, now)?.isTonight) return false;
      if (!tonight && day !== 'any' && v.day !== day) return false;
      if (q && !v.name.toLowerCase().includes(lower) && !v.area.toLowerCase().includes(lower))
        return false;
      return true;
    })
  ).filter(v => v._distanceMiles <= within);
}

/** One quiz, resolved from a full three-segment URL. Ended quizzes resolve. */
export function getEventBySlug(
  city: string,
  venueSlug: string,
  eventSlug: string
): TriviaVenue | undefined {
  return RAW_VENUES.find(
    v =>
      v.city.toLowerCase() === city.toLowerCase() &&
      v.slug === venueSlug &&
      v.eventSlug === eventSlug
  );
}

/** Every quiz at one pub. Empty when the venue slug is unknown. */
export function getVenueQuizzes(city: string, venueSlug: string): TriviaVenue[] {
  return RAW_VENUES.filter(
    v => v.city.toLowerCase() === city.toLowerCase() && v.slug === venueSlug
  );
}
