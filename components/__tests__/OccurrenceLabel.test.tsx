import { render, screen } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import OccurrenceLabel from '../OccurrenceLabel';
import type { TriviaVenue } from '@/lib/types';

const venue: TriviaVenue = {
  id: '1', slug: 'the-foxed-badger-shoreditch', eventSlug: 'tuesday-quiz', name: 'The Foxed Badger',
  area: 'Shoreditch', street: 'Rivington St', city: 'London', lat: 51.5220, lng: -0.0780,
  day: 'tue', startTime: '8:00pm',
  frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
  entryFeeRaw: '£2 per person', bookingRequired: false, maxTeamSize: null, minAge: null, prize: null, host: 'In-house',
  generalNotes: '', websiteUrl: 'https://foxedbadger.co.uk',
  verification: { source: 'pub', foundDate: '2 Apr', emailDate: '5 Apr', confirmedDate: '12 Jun' },
  status: 'live',
};

describe('OccurrenceLabel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows "On tonight" on the quiz day', () => {
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(<OccurrenceLabel venue={venue} />);
    expect(screen.getByText('On tonight')).toBeInTheDocument();
  });

  it('shows the next date when the quiz is further out', () => {
    vi.setSystemTime(new Date(2026, 6, 22, 9));
    render(<OccurrenceLabel venue={venue} />);
    expect(screen.getByText('Next: Tue 28 Jul')).toBeInTheDocument();
  });

  it('emphasises the tonight state for screen readers and sighted users alike', () => {
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    const { container } = render(<OccurrenceLabel venue={venue} />);
    const el = container.firstChild as HTMLElement;
    expect(el.className).toMatch(/text-brass/);
  });

  it('does not emphasise a non-tonight label', () => {
    vi.setSystemTime(new Date(2026, 6, 22, 9));
    const { container } = render(<OccurrenceLabel venue={venue} />);
    const el = container.firstChild as HTMLElement;
    expect(el.className).not.toMatch(/text-brass/);
  });
});
