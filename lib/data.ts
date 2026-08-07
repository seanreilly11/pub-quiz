import type { TriviaVenue, FilterState } from './types';
import type { Bounds } from './cluster';
import { distanceMiles, type LatLng } from './geo';
import { boundsContain, DEFAULT_VIEWPORT } from './viewport';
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
      // §9's "published run of upcoming themes". Kept ahead of the present on
      // purpose: ThemeSchedule renders nothing below two upcoming entries, so
      // a run that slips into the past silently removes the feature from the
      // whole app. lib/__tests__/data.test.ts asserts this against `new Date()`
      // so it fails loudly rather than rotting.
      { date: '2026-09-01', kind: 'themed', theme: '90s music' },
      { date: '2026-09-08', kind: 'themed', theme: 'Film' },
      { date: '2026-09-15', kind: 'themed', theme: 'General knowledge' },
      { date: '2026-09-22', kind: 'themed', theme: 'Sport' },
      { date: '2026-09-29', kind: 'themed', theme: 'Geography' },
    ],
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    // maxTeamSize/prize agree with the prose below: "Tables of up to 6" and
    // "Prize is a tab".
    maxTeamSize: 6, minAge: null, prize: 'Bar tab',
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
    // §9's "only the next theme known" case — one dated theme and no run, so
    // the status strip names it but ThemeSchedule stays silent.
    occurrences: [{ date: '2026-09-02', kind: 'themed', theme: 'Christmas in September' }],
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    // maxTeamSize agrees with "team of up to 8" below.
    maxTeamSize: 8, minAge: null, prize: 'Bottle of wine',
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
    // prize agrees with "Cash prizes; bar tab for the runners-up" below.
    maxTeamSize: 6, minAge: null, prize: 'Cash prize; bar tab for runners-up',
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
    // §9's near-term `special` with a note and no theme. It has to stay inside
    // lib/headline.ts's 7-day horizon or the §7 precedence rule — a one-night
    // note outranking the standing headlineNote — is unexercisable through
    // real data. This venue carries a headlineNote too, so the override is
    // actually observable on the card.
    occurrences: [{ date: '2026-08-13', kind: 'special', note: 'Charity night — £5 entry' }],
    entryFeeRaw: '£1 per person', bookingRequired: false, host: 'In-house',
    maxTeamSize: 8, minAge: null, prize: '£20 bar tab',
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
    maxTeamSize: null, minAge: null, prize: null,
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
    maxTeamSize: 6, minAge: null, prize: 'Bottle of house wine',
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
    // maxTeamSize agrees with "Teams of 4 max" below.
    maxTeamSize: 4, minAge: null, prize: null,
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
    maxTeamSize: 8, minAge: null, prize: 'Rollover jackpot',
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
    // maxTeamSize agrees with "Teams of up to 6" below.
    maxTeamSize: 6, minAge: null, prize: '£30 bar tab',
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
    // maxTeamSize/prize agree with "eight rounds and a cash prize. Teams of
    // up to 6." below. Late licence -> one of the handful of venues that
    // states an over-18s policy.
    maxTeamSize: 6, minAge: 18, prize: 'Cash prize',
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
    // maxTeamSize agrees with "Teams of up to 5" below.
    maxTeamSize: 5, minAge: null, prize: 'Vinyl record voucher',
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
    maxTeamSize: 6, minAge: null, prize: null,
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
    maxTeamSize: 6, minAge: null, prize: null,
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
    maxTeamSize: null,
    minAge: null,
    prize: null,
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
    // "Twelve tables at most" is the room's own capacity, not a per-team cap,
    // so it does not set maxTeamSize.
    bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: 'Round of drinks',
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
    // prize agrees with "cash prize" below.
    maxTeamSize: 6, minAge: null, prize: 'Cash prize',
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
    maxTeamSize: null, minAge: null, prize: 'Bar tab for the winners',
    generalNotes: null,
    websiteUrl: 'https://crownshepherdess.co.uk',
    status: 'live',
    verification: { source: 'pub', foundDate: '2026-05-02', emailDate: '2026-05-04', confirmedDate: '2026-06-20' },
  },
  {
    id: '18', slug: 'the-gilded-sparrow-whitechapel', eventSlug: 'saturday-quiz', name: 'The Gilded Sparrow',
    area: 'Whitechapel', street: 'Cavell Street', houseNumber: '56', postcode: 'E1 5JN', city: 'London', lat: 51.5250, lng: -0.0640,
    day: 'sat', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-18',
    // Fee unknown — the scrape never turned one up.
    entryFeeRaw: null, bookingRequired: false, host: 'In-house',
    maxTeamSize: 8, minAge: null, prize: 'Free round of drinks',
    generalNotes: 'Whitechapel local with a strong pub-quiz following. Six rounds, general knowledge.',
    headlineNote: 'Arrive early — standing room only after 7',
    websiteUrl: 'https://gildedsparrowe1.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-01', emailDate: '2026-04-03', confirmedDate: '2026-06-25' },
    status: 'live',
  },
  {
    id: '19', slug: 'the-ragged-crow-whitechapel', eventSlug: 'sunday-quiz', name: 'The Ragged Crow',
    area: 'Whitechapel', street: 'Fieldgate Street', houseNumber: '23', postcode: 'E1 4XG', city: 'London', lat: 51.5140, lng: -0.0530,
    day: 'sun', startTime: '7:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-05',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Relaxed Sunday quiz to close out the weekend.',
    headlineNote: 'Dogs welcome in the quiz room',
    websiteUrl: 'https://raggedcrowe1.co.uk',
    verification: { source: 'website', foundDate: '2026-04-10', emailDate: '2026-04-12', confirmedDate: null },
    status: 'live',
  },
  {
    id: '20', slug: 'the-painted-wren-soho', eventSlug: 'friday-quiz', name: 'The Painted Wren',
    area: 'Soho', street: 'Berwick Street', houseNumber: '34', postcode: 'W1D 5PQ', city: 'London', lat: 51.5180, lng: -0.1400,
    day: 'fri', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-03',
    entryFeeRaw: '£3 per team', bookingRequired: true, host: 'QuizMasters Co.',
    // Soho late-night venue — states an over-18s policy.
    maxTeamSize: 6, minAge: 18, prize: 'Free cocktail pitcher',
    generalNotes: 'West End crowd, gets busy — book ahead on Fridays.',
    headlineNote: 'Booking essential — table held for 15 mins only',
    foodDrinkDeals: '2-4-1 cocktails during the quiz',
    websiteUrl: 'https://paintedwrensoho.co.uk',
    verification: { source: 'pub', foundDate: '2026-03-20', emailDate: '2026-03-22', confirmedDate: '2026-06-10' },
    status: 'live',
  },
  {
    id: '21', slug: 'the-velvet-ferret-soho', eventSlug: 'saturday-quiz', name: 'The Velvet Ferret',
    area: 'Soho', street: 'Rupert Street', houseNumber: '12', postcode: 'W1F 0JX', city: 'London', lat: 51.5080, lng: -0.1290,
    day: 'sat', startTime: '8:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-11',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    // Soho late-night venue — states an over-18s policy.
    maxTeamSize: null, minAge: 18, prize: null,
    generalNotes: 'Late Saturday slot, popular with theatre crowds after curtain.',
    headlineNote: 'Starts late — doors for the quiz open at 8',
    websiteUrl: 'https://velvetferretsoho.co.uk',
    verification: { source: 'website', foundDate: '2026-03-25', emailDate: '2026-03-27', confirmedDate: null },
    status: 'live',
  },
  {
    id: '22', slug: 'the-copper-kestrel-dalston', eventSlug: 'sunday-quiz', name: 'The Copper Kestrel',
    area: 'Dalston', street: 'Kingsland Road', houseNumber: '212', postcode: 'E8 3RT', city: 'London', lat: 51.5530, lng: -0.0710,
    day: 'sun', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-12',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    maxTeamSize: 6, minAge: null, prize: 'Bottle of wine',
    generalNotes: 'Dalston favourite with a strong local following on quiet Sundays.',
    headlineNote: 'Small venue — get there for 7 to grab a table',
    websiteUrl: 'https://copperkestreldalston.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-05', emailDate: '2026-04-07', confirmedDate: '2026-05-28' },
    status: 'live',
  },
  {
    id: '23', slug: 'the-tangled-kite-dalston', eventSlug: 'monday-quiz', name: 'The Tangled Kite',
    area: 'Dalston', street: 'Gillett Street', houseNumber: '9', postcode: 'E8 2NR', city: 'London', lat: 51.5420, lng: -0.0830,
    day: 'mon', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
    entryFeeRaw: '£2 per person',
    // bookingRequired never confirmed either way — the three-way unknown.
    bookingRequired: null, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Monday night quiz to start the week — casual format.',
    // No headlineNote: nothing notable enough to say.
    websiteUrl: 'https://tangledkitedalston.co.uk',
    // Website-sourced and still awaiting a reply, so confirmedDate stays null —
    // a scrape is not a confirmation. Ageing from the scrape date.
    verification: { source: 'website', foundDate: '2026-04-09', emailDate: '2026-04-11', confirmedDate: null },
    status: 'live',
  },
  {
    id: '24', slug: 'the-laughing-magpie-camden', eventSlug: 'tuesday-quiz', name: 'The Laughing Magpie',
    area: 'Camden', street: 'Chalk Farm Road', houseNumber: '88', postcode: 'NW1 8AF', city: 'London', lat: 51.5440, lng: -0.1370,
    day: 'tue', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
    themeRotation: 'Rotates: general knowledge, music, pop culture',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    maxTeamSize: 8, minAge: null, prize: 'Free entry to the next quiz',
    generalNotes: 'Camden market crowd on Tuesdays — eclectic mix of teams.',
    headlineNote: 'Live band plays after the quiz wraps up',
    websiteUrl: 'https://laughingmagpiecamden.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-20', emailDate: '2026-04-22', confirmedDate: '2026-07-01' },
    status: 'live',
  },
  {
    id: '25', slug: 'the-iron-griffin-camden', eventSlug: 'friday-quiz', name: 'The Iron Griffin',
    area: 'Camden', street: 'Parkway', houseNumber: '45', postcode: 'NW1 0DU', city: 'London', lat: 51.5320, lng: -0.1480,
    day: 'fri', startTime: '9:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-10',
    entryFeeRaw: '£1 per person', bookingRequired: true, host: 'QuizMasters Co.',
    // maxTeamSize/prize agree with "Teams of up to 8, prize is bar credit" below.
    maxTeamSize: 8, minAge: null, prize: 'Bar credit',
    generalNotes: 'Later Friday slot — quiz kicks off after the dinner rush.',
    headlineNote: 'Teams of up to 8, prize is bar credit',
    websiteUrl: 'https://irongriffincamden.co.uk',
    // Website-sourced and still awaiting a reply, so confirmedDate stays null.
    verification: { source: 'website', foundDate: '2026-04-10', emailDate: '2026-04-12', confirmedDate: null },
    status: 'live',
  },
  {
    id: '26', slug: 'the-crooked-spire-kentish-town', eventSlug: 'wednesday-quiz', name: 'The Crooked Spire',
    area: 'Kentish Town', street: 'Fortess Road', houseNumber: '67', postcode: 'NW5 2TL', city: 'London', lat: 51.5560, lng: -0.1470,
    day: 'wed', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-01',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Wednesday night regulars, mostly locals from the estate nearby.',
    headlineNote: 'Quiz sheet handed out, no app needed',
    websiteUrl: 'https://crookedspirekt.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-25', emailDate: '2026-04-27', confirmedDate: '2026-06-15' },
    status: 'live',
  },
  {
    id: '27', slug: 'the-whistling-otter-kentish-town', eventSlug: 'saturday-quiz', name: 'The Whistling Otter',
    area: 'Kentish Town', street: 'Kentish Town Road', houseNumber: '301', postcode: 'NW5 1LL', city: 'London', lat: 51.5450, lng: -0.1320,
    day: 'sat', startTime: '7:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-04',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    maxTeamSize: 6, minAge: null, prize: 'Family meal voucher',
    generalNotes: 'Early Saturday slot, family-friendly until 9.',
    // No headlineNote: nothing notable enough to say.
    websiteUrl: 'https://whistlingotterkt.co.uk',
    verification: { source: 'website', foundDate: '2026-05-01', emailDate: '2026-05-03', confirmedDate: null },
    status: 'live',
  },
  {
    id: '28', slug: 'the-amber-heron-stoke-newington', eventSlug: 'sunday-quiz', name: 'The Amber Heron',
    area: 'Stoke Newington', street: 'Church Street', houseNumber: '118', postcode: 'N16 7XJ', city: 'London', lat: 51.5700, lng: -0.0700,
    day: 'sun', startTime: '7:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-19',
    entryFeeRaw: 'Free entry', bookingRequired: false,
    // Host never confirmed — the scrape didn't say who runs it.
    host: null,
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Sunday evening wind-down quiz, low-key format.',
    headlineNote: 'Bring cash — card machine is temperamental',
    websiteUrl: 'https://amberheronn16.co.uk',
    verification: { source: 'pub', foundDate: '2026-03-15', emailDate: '2026-03-17', confirmedDate: '2026-05-05' },
    status: 'live',
  },
  {
    id: '29', slug: 'the-wandering-stoat-stoke-newington', eventSlug: 'thursday-quiz', name: 'The Wandering Stoat',
    area: 'Stoke Newington', street: 'Stoke Newington High Street', houseNumber: '77', postcode: 'N16 8BS', city: 'London', lat: 51.5560, lng: -0.0810,
    day: 'thu', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-02',
    entryFeeRaw: '£2.50 per person', bookingRequired: false, host: 'In-house',
    maxTeamSize: 6, minAge: null, prize: 'Music voucher',
    generalNotes: 'Thursday quiz with a strong music round.',
    headlineNote: 'Music round is half the quiz — come prepared',
    websiteUrl: 'https://wanderingstoatn16.co.uk',
    verification: { source: 'website', foundDate: '2026-04-08', emailDate: '2026-04-10', confirmedDate: null },
    status: 'live',
  },
  {
    id: '30', slug: 'the-foggy-lantern-crouch-end', eventSlug: 'monday-quiz', name: 'The Foggy Lantern',
    area: 'Crouch End', street: 'Crouch End Hill', houseNumber: '14', postcode: 'N8 8PR', city: 'London', lat: 51.5850, lng: -0.1300,
    day: 'mon', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-13',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Monday quiz in a quiet corner of Crouch End.',
    headlineNote: 'Quiz runs in the snug at the back',
    websiteUrl: 'https://foggylanternn8.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-18', emailDate: '2026-04-20', confirmedDate: '2026-06-30' },
    status: 'live',
  },
  {
    id: '31', slug: 'the-speckled-finch-crouch-end', eventSlug: 'wednesday-quiz', name: 'The Speckled Finch',
    area: 'Crouch End', street: 'Tottenham Lane', houseNumber: '150', postcode: 'N8 9DX', city: 'London', lat: 51.5730, lng: -0.1160,
    day: 'wed', startTime: '8:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-08',
    // Every optional field unknown — the scrape found the listing but nothing more.
    entryFeeRaw: null,
    bookingRequired: null, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: null,
    // No headlineNote: nothing notable enough to say.
    websiteUrl: 'https://speckledfinchn8.co.uk',
    verification: { source: 'website', foundDate: '2026-05-10', emailDate: '2026-05-12', confirmedDate: null },
    status: 'live',
  },
  {
    id: '32', slug: 'the-drifting-swan-walthamstow', eventSlug: 'friday-quiz', name: 'The Drifting Swan',
    area: 'Walthamstow', street: 'Hoe Street', houseNumber: '203', postcode: 'E17 7HB', city: 'London', lat: 51.5920, lng: -0.0130,
    day: 'fri', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-17',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    // prize agrees with "Free chips for the winning team" below.
    maxTeamSize: 6, minAge: null, prize: 'Free chips',
    generalNotes: 'Walthamstow local, walking distance from the Wetlands.',
    headlineNote: 'Free chips for the winning team',
    foodDrinkDeals: 'Free chip butty with a team booking',
    websiteUrl: 'https://driftingswane17.co.uk',
    verification: { source: 'pub', foundDate: '2026-03-05', emailDate: '2026-03-07', confirmedDate: '2026-04-20' },
    status: 'live',
  },
  {
    id: '33', slug: 'the-copper-wagtail-walthamstow', eventSlug: 'tuesday-quiz', name: 'The Copper Wagtail',
    area: 'Walthamstow', street: 'Wood Street', houseNumber: '58', postcode: 'E17 9JX', city: 'London', lat: 51.5810, lng: -0.0260,
    day: 'tue', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-14',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'QuizMasters Co.',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Tuesday quiz, popular with the Wood Street market traders.',
    headlineNote: 'Popular with the market traders next door',
    websiteUrl: 'https://copperwagtaile17.co.uk',
    verification: { source: 'website', foundDate: '2026-04-22', emailDate: '2026-04-24', confirmedDate: null },
    status: 'live',
  },
  {
    id: '34', slug: 'the-rusty-kettle-peckham', eventSlug: 'saturday-quiz', name: 'The Rusty Kettle',
    area: 'Peckham', street: 'Bellenden Road', houseNumber: '22', postcode: 'SE15 4DJ', city: 'London', lat: 51.4715, lng: -0.0645,
    day: 'sat', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-04',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    maxTeamSize: 6, minAge: null, prize: 'Cream tea for the table',
    generalNotes: 'Cosy Peckham backstreet pub, quiz in the front bar.',
    headlineNote: 'Quiz sheets in large print on request',
    websiteUrl: 'https://rustykettlepeckham.co.uk',
    verification: { source: 'pub', foundDate: '2026-05-01', emailDate: '2026-05-03', confirmedDate: '2026-06-18' },
    status: 'live',
  },
  {
    id: '35', slug: 'the-silver-otter-peckham', eventSlug: 'sunday-quiz', name: 'The Silver Otter',
    area: 'Peckham', street: 'Choumert Road', houseNumber: '9', postcode: 'SE15 4RA', city: 'London', lat: 51.4765, lng: -0.0722,
    day: 'sun', startTime: '7:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-05',
    // Host never confirmed — the scrape didn't say who runs it.
    entryFeeRaw: 'Free entry', bookingRequired: false, host: null,
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Relaxed Sunday quiz with a strong community following.',
    headlineNote: 'Kids welcome until 8pm',
    websiteUrl: 'https://silverotterpeckham.co.uk',
    verification: { source: 'website', foundDate: '2026-05-10', emailDate: '2026-05-12', confirmedDate: null },
    status: 'live',
  },
  {
    id: '36', slug: 'the-copper-stag-peckham', eventSlug: 'wednesday-quiz', name: 'The Copper Stag',
    area: 'Peckham', street: 'Peckham High Street', houseNumber: '133', postcode: 'SE15 5RS', city: 'London', lat: 51.4738, lng: -0.0668,
    day: 'wed', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-01',
    // bookingRequired never confirmed either way.
    entryFeeRaw: '£2 per person', bookingRequired: null, host: 'In-house',
    // prize agrees with "cheese board for the winners" below.
    maxTeamSize: 6, minAge: null, prize: 'Cheese board',
    generalNotes: null,
    headlineNote: 'Six rounds, cheese board for the winners',
    websiteUrl: 'https://copperstagpeckham.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-15', emailDate: '2026-04-17', confirmedDate: '2026-06-22' },
    status: 'live',
  },
  {
    id: '37', slug: 'the-roaming-wolf-brixton', eventSlug: 'saturday-quiz', name: 'The Roaming Wolf',
    area: 'Brixton', street: 'Coldharbour Lane', houseNumber: '210', postcode: 'SW9 8QE', city: 'London', lat: 51.4635, lng: -0.1105,
    day: 'sat', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-11',
    entryFeeRaw: '£3 per team', bookingRequired: true, host: 'QuizMasters Co.',
    maxTeamSize: 8, minAge: null, prize: '£25 bar tab',
    generalNotes: 'Late Saturday quiz, popular after the market closes.',
    headlineNote: 'Arrive early — the market crowd fills it fast',
    websiteUrl: 'https://roamingwolfbrixton.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-20', emailDate: '2026-04-22', confirmedDate: '2026-07-02' },
    status: 'live',
  },
  {
    id: '38', slug: 'the-tin-whistle-brixton', eventSlug: 'sunday-quiz', name: 'The Tin Whistle',
    area: 'Brixton', street: 'Atlantic Road', houseNumber: '45', postcode: 'SW9 8HX', city: 'London', lat: 51.4592, lng: -0.1187,
    day: 'sun', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-12',
    // Fee unknown — the scrape never turned one up.
    entryFeeRaw: null, bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Under the railway arches, live music some Sundays.',
    headlineNote: 'Quiz moves upstairs on gig nights',
    websiteUrl: 'https://tinwhistlebrixton.co.uk',
    verification: { source: 'website', foundDate: '2026-05-05', emailDate: '2026-05-07', confirmedDate: null },
    status: 'live',
  },
  {
    id: '39', slug: 'the-velvet-crow-brixton', eventSlug: 'monday-quiz', name: 'The Velvet Crow',
    area: 'Brixton', street: 'Effra Road', houseNumber: '88', postcode: 'SW2 1PS', city: 'London', lat: 51.4622, lng: -0.1122,
    day: 'mon', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
    // Confirmed on for the summer bank holiday. UK bank holidays are mostly
    // Mondays, so §7a's site banner ("N of M Monday quizzes confirmed on") only
    // demonstrates the accuracy claim if some Monday venues actually settle it.
    occurrences: [{ date: '2026-08-31', kind: 'special', note: 'Bank holiday — running as usual' }],
    entryFeeRaw: '£1 per person', bookingRequired: false, host: 'In-house',
    maxTeamSize: 6, minAge: null, prize: 'Round of shots',
    generalNotes: 'Monday night regulars, friendly and low-key.',
    headlineNote: 'Free bar snacks during the first round',
    websiteUrl: 'https://velvetcrowbrixton.co.uk',
    verification: { source: 'pub', foundDate: '2026-03-28', emailDate: '2026-03-30', confirmedDate: '2026-05-30' },
    status: 'live',
  },
  {
    id: '40', slug: 'the-painted-hare-clapham', eventSlug: 'saturday-quiz', name: 'The Painted Hare',
    area: 'Clapham', street: 'Clapham High Street', houseNumber: '155', postcode: 'SW4 7SS', city: 'London', lat: 51.4635, lng: -0.1355,
    day: 'sat', startTime: '7:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-18',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Early Saturday slot, families welcome until 9.',
    headlineNote: 'Under-12s quiz sheet available at the bar',
    websiteUrl: 'https://paintedhareclapham.co.uk',
    verification: { source: 'website', foundDate: '2026-04-01', emailDate: '2026-04-03', confirmedDate: null },
    status: 'live',
  },
  {
    id: '41', slug: 'the-iron-lark-clapham', eventSlug: 'sunday-quiz', name: 'The Iron Lark',
    area: 'Clapham', street: 'Clapham Manor Street', houseNumber: '12', postcode: 'SW4 6DZ', city: 'London', lat: 51.4648, lng: -0.1417,
    day: 'sun', startTime: '7:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-19',
    // Host never confirmed — the scrape didn't say who runs it.
    entryFeeRaw: '£2 per person', bookingRequired: false, host: null,
    maxTeamSize: 6, minAge: null, prize: null,
    generalNotes: 'Sunday evening wind-down, general knowledge only.',
    headlineNote: 'Last quiz of the weekend circuit, no theme rounds',
    websiteUrl: 'https://ironlarkclapham.co.uk',
    verification: { source: 'pub', foundDate: '2026-04-25', emailDate: '2026-04-27', confirmedDate: '2026-06-05' },
    status: 'live',
  },
  {
    id: '42', slug: 'the-whistling-newt-clapham', eventSlug: 'tuesday-quiz', name: 'The Whistling Newt',
    area: 'Clapham', street: 'Old Town', houseNumber: '5', postcode: 'SW4 0JT', city: 'London', lat: 51.4605, lng: -0.1362,
    day: 'tue', startTime: '8:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
    entryFeeRaw: '£2 per person', bookingRequired: true, host: 'QuizMasters Co.',
    // maxTeamSize agrees with "Teams capped at 5" / "teams over 4" below.
    maxTeamSize: 5, minAge: null, prize: 'Bottle of prosecco',
    generalNotes: 'Small venue, booking recommended for teams over 4.',
    headlineNote: 'Teams capped at 5 — book ahead',
    websiteUrl: 'https://whistlingnewtclapham.co.uk',
    verification: { source: 'pub', foundDate: '2026-05-15', emailDate: '2026-05-17', confirmedDate: '2026-07-05' },
    status: 'live',
  },
  {
    id: '43', slug: 'the-crooked-compass-greenwich', eventSlug: 'saturday-quiz', name: 'The Crooked Compass',
    area: 'Greenwich', street: 'Greenwich High Road', houseNumber: '67', postcode: 'SE10 8JL', city: 'London', lat: 51.4805, lng: -0.0102,
    day: 'sat', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-25',
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Popular with the market crowd on quiz nights.',
    headlineNote: 'Riverside beer garden open before the quiz',
    websiteUrl: 'https://crookedcompassgreenwich.co.uk',
    verification: { source: 'website', foundDate: '2026-05-20', emailDate: '2026-05-22', confirmedDate: null },
    status: 'live',
  },
  {
    id: '44', slug: 'the-gilded-falcon-greenwich', eventSlug: 'thursday-quiz', name: 'The Gilded Falcon',
    area: 'Greenwich', street: 'Trafalgar Road', houseNumber: '30', postcode: 'SE10 9TU', city: 'London', lat: 51.4842, lng: -0.0028,
    day: 'thu', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-02',
    // Every optional field unknown: the scrape found the listing but nothing more.
    entryFeeRaw: null, bookingRequired: null, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: null,
    // No headlineNote: nothing notable enough to say. Also the ageing listing
    // in this batch — confirmed ~100 days before the 21 Jul 2026 reference.
    websiteUrl: 'https://gildedfalcongreenwich.co.uk',
    verification: { source: 'pub', foundDate: '2026-03-05', emailDate: '2026-03-07', confirmedDate: '2026-04-10' },
    status: 'live',
  },
  {
    id: '45', slug: 'the-faded-robin-wandsworth', eventSlug: 'sunday-quiz', name: 'The Faded Robin',
    area: 'Wandsworth', street: 'Wandsworth High Street', houseNumber: '77', postcode: 'SW18 4JQ', city: 'London', lat: 51.4558, lng: -0.1965,
    day: 'sun', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-26',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    maxTeamSize: 6, minAge: null, prize: null,
    generalNotes: 'Furthest west in the dataset, worth the trip.',
    headlineNote: 'Free parking in the pub car park',
    websiteUrl: 'https://fadedrobinwandsworth.co.uk',
    verification: { source: 'pub', foundDate: '2026-05-25', emailDate: '2026-05-27', confirmedDate: '2026-07-08' },
    status: 'live',
  },
  {
    id: '46', slug: 'the-speckled-owl-wandsworth', eventSlug: 'friday-quiz', name: 'The Speckled Owl',
    area: 'Wandsworth', street: 'East Hill', houseNumber: '14', postcode: 'SW18 2QG', city: 'London', lat: 51.4592, lng: -0.1878,
    day: 'fri', startTime: '8:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-03',
    // Host never confirmed — the scrape didn't say who runs it.
    entryFeeRaw: '£1 per person', bookingRequired: false, host: null,
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Friday crowd spills onto the terrace in summer.',
    // No headlineNote: nothing notable enough to say.
    websiteUrl: 'https://speckledowlwandsworth.co.uk',
    verification: { source: 'website', foundDate: '2026-05-01', emailDate: '2026-05-03', confirmedDate: null },
    status: 'live',
  },
  {
    id: '47', slug: 'the-amber-ram-kennington', eventSlug: 'monday-quiz', name: 'The Amber Ram',
    area: 'Kennington', street: 'Kennington Road', houseNumber: '210', postcode: 'SE11 6QX', city: 'London', lat: 51.4899, lng: -0.1105,
    day: 'mon', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-13',
    // Confirmed OFF for the bank holiday — the other half of the banner. A
    // sweep where nothing is ever cancelled would not prove we asked.
    occurrences: [{ date: '2026-08-31', kind: 'cancelled', note: 'Closed for the bank holiday' }],
    entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
    // Not reconciled to `prize`: the headline note is a booby consolation for
    // LAST place, not the pub's stated prize for winning, so folding it into
    // `prize` would misstate what it is.
    maxTeamSize: 8, minAge: null, prize: null,
    generalNotes: 'Monday quiz to start the week, general knowledge.',
    headlineNote: 'Free chip butty for the last-place team',
    websiteUrl: 'https://amberramkennington.co.uk',
    verification: { source: 'pub', foundDate: '2026-06-01', emailDate: '2026-06-03', confirmedDate: '2026-07-10' },
    status: 'live',
  },
  {
    id: '48', slug: 'the-wandering-deer-kennington', eventSlug: 'tuesday-quiz', name: 'The Wandering Deer',
    area: 'Kennington', street: 'Kennington Park Road', houseNumber: '58', postcode: 'SE11 4AS', city: 'London', lat: 51.4855, lng: -0.1058,
    day: 'tue', startTime: '7:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-14',
    entryFeeRaw: 'Free entry', bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Quiet Tuesday quiz, mostly locals.',
    headlineNote: 'Doors open early for the quiz regulars',
    websiteUrl: 'https://wanderingdeerkennington.co.uk',
    verification: { source: 'website', foundDate: '2026-06-05', emailDate: '2026-06-07', confirmedDate: null },
    status: 'live',
  },
  {
    id: '49', slug: 'the-copper-wren-vauxhall', eventSlug: 'wednesday-quiz', name: 'The Copper Wren',
    area: 'Vauxhall', street: 'Wandsworth Road', houseNumber: '190', postcode: 'SW8 2LG', city: 'London', lat: 51.4835, lng: -0.1215,
    day: 'wed', startTime: '8:00pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-15',
    entryFeeRaw: '£2 per person', bookingRequired: true, host: 'QuizMasters Co.',
    maxTeamSize: 6, minAge: null, prize: null,
    generalNotes: 'Vauxhall crowd, gets busy after work.',
    headlineNote: 'Booking essential — office teams fill it early',
    websiteUrl: 'https://copperwrenvauxhall.co.uk',
    verification: { source: 'pub', foundDate: '2026-06-10', emailDate: '2026-06-12', confirmedDate: '2026-07-12' },
    status: 'live',
  },
  {
    id: '50', slug: 'the-tangled-fox-vauxhall', eventSlug: 'thursday-quiz', name: 'The Tangled Fox',
    area: 'Vauxhall', street: 'South Lambeth Road', houseNumber: '102', postcode: 'SW8 1RJ', city: 'London', lat: 51.4863, lng: -0.1258,
    day: 'thu', startTime: '7:30pm',
    frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-16',
    // Fee unknown — the scrape never turned one up.
    entryFeeRaw: null, bookingRequired: false, host: 'In-house',
    maxTeamSize: null, minAge: null, prize: null,
    generalNotes: 'Thursday night quiz, popular with students nearby.',
    // Not a note about the fee: entryFeeRaw is null here, so a line about a
    // discount would describe a price we have not confirmed exists.
    headlineNote: 'Big student crowd — get there early in term time',
    websiteUrl: 'https://tangledfoxvauxhall.co.uk',
    verification: { source: 'website', foundDate: '2026-06-15', emailDate: '2026-06-17', confirmedDate: null },
    status: 'live',
  },
];

function withDistance(venues: TriviaVenue[], origin: LatLng): VenueWithDistance[] {
  return venues
    .map(v => ({ ...v, _distanceMiles: distanceMiles(origin, v) }))
    .sort((a, b) => a._distanceMiles - b._distanceMiles);
}

/**
 * Every listing, ended included, sorted by distance from the London viewport
 * centre.
 *
 * Callers that render *choices* want `getVenues`; callers that render *the
 * record* — the listing page, the sitemap, the dataset assertions — want this.
 */
export function allVenues(): VenueWithDistance[] {
  return withDistance(RAW_VENUES, DEFAULT_VIEWPORT);
}

/**
 * The dataset's own geographic footprint (over every listing, ended
 * included — coverage is about where we operate, not what's live today),
 * padded outward.
 *
 * §6 needs to tell "somewhere we cover, but filters exclude everything" (the
 * ordinary empty-list state) apart from "somewhere we don't cover at all"
 * (the capture) — two states an empty venue array alone can't distinguish.
 * Deriving it from the data beats a hard-coded London box only while coverage
 * is one contiguous blob.
 *
 * **This does not survive a second city, and must be replaced before one.** A
 * single box around London + Manchester spans `[-2.80, 50.95, 0.56, 53.99]`,
 * which swallows Birmingham, Leeds, Bristol, Oxford, Nottingham and the Peak
 * District — every one of them reported as covered. Someone in Leeds would get
 * "no quizzes match, try another night" instead of the capture, losing exactly
 * the expansion-demand signal this exists to collect. A disjoint dataset needs
 * per-cluster boxes, a convex hull, or an explicit city list.
 *
 * Padding is a FRACTION of each axis's own span, not a fixed number of
 * degrees, so it scales with coverage rather than becoming vanishingly small
 * once the dataset spans several cities. 25% is enough that standing a
 * street or two past the outermost mapped pub — still recognisably London —
 * doesn't flip straight to "we don't cover here". The floor exists for a
 * geographically tiny early dataset, where 25% of a small span would pad by
 * almost nothing.
 */
const COVERAGE_PADDING_FACTOR = 0.25;
const MIN_COVERAGE_PADDING_DEG = 0.03; // ~2 miles at London's latitude

export function coverageBounds(): Bounds {
  const venues = allVenues();
  const lats = venues.map(v => v.lat);
  const lngs = venues.map(v => v.lng);
  const west = Math.min(...lngs);
  const east = Math.max(...lngs);
  const south = Math.min(...lats);
  const north = Math.max(...lats);

  const latPad = Math.max((north - south) * COVERAGE_PADDING_FACTOR, MIN_COVERAGE_PADDING_DEG);
  const lngPad = Math.max((east - west) * COVERAGE_PADDING_FACTOR, MIN_COVERAGE_PADDING_DEG);

  return [west - lngPad, south - latPad, east + lngPad, north + latPad];
}

export interface VenueQuery extends Partial<FilterState> {
  /** The visible map area. Omitted means "no geographic filter" — /meet and
   *  the dataset assertions want everything. */
  bounds?: Bounds;
  /** What `_distanceMiles` is measured from. Defaults to the London viewport
   *  centre so a server render with no map still produces sensible numbers. */
  origin?: LatLng;
}

export function getVenues(
  query: VenueQuery = {},
  now: Date = new Date()
): VenueWithDistance[] {
  const { day = 'any', q = '', tonight = false, bounds, origin = DEFAULT_VIEWPORT } = query;
  const lower = q.toLowerCase();

  return withDistance(
    RAW_VENUES.filter(v => {
      // An ended quiz keeps its page (§7a) but is never somewhere to go.
      if (v.status !== 'live') return false;
      if (bounds && !boundsContain(bounds, v.lat, v.lng)) return false;
      if (tonight && !nextOccurrence(v, now)?.isTonight) return false;
      if (!tonight && day !== 'any' && v.day !== day) return false;
      if (q && !v.name.toLowerCase().includes(lower) && !v.area.toLowerCase().includes(lower))
        return false;
      return true;
    }),
    origin
  );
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
