import { describe, it, expect } from 'vitest';
import { eventJsonLd } from '../jsonld';
import { getEventBySlug } from '../data';
import { nextOccurrence } from '../occurrence';
import { SITE_URL } from '../site';

const NOW = new Date(2026, 6, 21); // Tue 21 Jul 2026

function ld(venueSlug: string, eventSlug: string, now = NOW) {
  const v = getEventBySlug('london', venueSlug, eventSlug)!;
  return eventJsonLd(v, nextOccurrence(v, now));
}

describe('eventJsonLd', () => {
  it('is a schema.org Event', () => {
    const j = ld('the-foxed-badger-shoreditch', 'tuesday-quiz');
    expect(j!['@context']).toBe('https://schema.org');
    expect(j!['@type']).toBe('Event');
  });

  it('names the event by day and pub', () => {
    expect(ld('the-foxed-badger-shoreditch', 'tuesday-quiz')!.name).toBe(
      'Tuesday Pub Quiz at The Foxed Badger'
    );
  });

  it('takes startDate from the computed next occurrence, with the real time', () => {
    // 21 Jul 2026 is a Tuesday and the venue runs weekly, so tonight is it.
    expect(ld('the-foxed-badger-shoreditch', 'tuesday-quiz')!.startDate).toBe('2026-07-21T20:00');
  });

  it('gives the location a full PostalAddress', () => {
    const j = ld('the-foxed-badger-shoreditch', 'tuesday-quiz')!;
    expect(j.location).toEqual({
      '@type': 'Place',
      name: 'The Foxed Badger',
      address: {
        '@type': 'PostalAddress',
        streetAddress: '62 Rivington St',
        addressLocality: 'Shoreditch',
        addressRegion: 'London',
        postalCode: 'EC2A 3AY',
        addressCountry: 'GB',
      },
      geo: { '@type': 'GeoCoordinates', latitude: 51.522, longitude: -0.078 },
    });
  });

  it('points url at the canonical absolute listing URL', () => {
    expect(ld('the-foxed-badger-shoreditch', 'tuesday-quiz')!.url).toBe(
      `${SITE_URL}/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz`
    );
  });

  it('prices a paid quiz in GBP', () => {
    expect(ld('the-foxed-badger-shoreditch', 'tuesday-quiz')!.offers).toMatchObject({
      '@type': 'Offer',
      price: '2',
      priceCurrency: 'GBP',
      availability: 'https://schema.org/InStock',
    });
  });

  it('prices a free quiz at zero', () => {
    expect(ld('anchor-compass-london-bridge', 'wednesday-quiz')!.offers).toMatchObject({ price: '0' });
  });

  it('omits offers entirely when the fee is unknown', () => {
    // §7a: an unknown fee is not free. Publishing price 0 would be a lie a
    // machine repeats.
    expect(ld('the-red-lion-hoxton', 'thursday-quiz')!.offers).toBeUndefined();
  });

  it('is EventScheduled by default', () => {
    expect(ld('the-foxed-badger-shoreditch', 'tuesday-quiz')!.eventStatus).toBe(
      'https://schema.org/EventScheduled'
    );
  });

  it('carries the theme in the description when the night is themed', () => {
    expect(ld('the-foxed-badger-shoreditch', 'tuesday-quiz')!.description).toContain('90s music');
  });

  it('returns null for an ended quiz', () => {
    // There is no next occurrence, so there is no Event to describe. The page
    // still exists and is still indexed — it just is not an event any more.
    const v = getEventBySlug('london', 'the-old-forge-peckham', 'tuesday-quiz')!;
    expect(eventJsonLd(v, nextOccurrence(v, NOW))).toBeNull();
  });
});
