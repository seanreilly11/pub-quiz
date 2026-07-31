import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import ListingDetail from '../ListingDetail';
import type { TriviaVenue } from '@/lib/types';

const venue: TriviaVenue = {
  id: '1', slug: 'the-foxed-badger-shoreditch', name: 'The Foxed Badger',
  area: 'Shoreditch', street: 'Rivington St', city: 'London', lat: 51.5220, lng: -0.0780,
  day: 'tue', startTime: '8:00pm',
  frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
  entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
  generalNotes: 'Great quiz. Tables of up to 6.',
  websiteUrl: 'https://foxedbadger.co.uk',
  verification: { source: 'pub', foundDate: '2026-04-02', emailDate: '2026-04-05', confirmedDate: '2026-06-12' },
  status: 'live',
};

describe('ListingDetail', () => {
  it('renders venue name', () => {
    render(<ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />);
    expect(screen.getByRole('heading', { name: 'The Foxed Badger' })).toBeInTheDocument();
  });

  it('renders all core fields', () => {
    render(<ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />);
    expect(screen.getByText('Tuesday')).toBeInTheDocument();
    expect(screen.getByText('8:00pm')).toBeInTheDocument();
    expect(screen.getByText('£2 per person')).toBeInTheDocument();
    expect(screen.getByText('Weekly')).toBeInTheDocument();
    expect(screen.getByText('In-house')).toBeInTheDocument();
    expect(screen.getByText('Not required')).toBeInTheDocument();
  });

  it('renders general notes', () => {
    render(<ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />);
    expect(screen.getByText(/great quiz/i)).toBeInTheDocument();
  });

  it('renders website CTA link', () => {
    render(<ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />);
    const link = screen.getByRole('link', { name: /visit their website/i });
    expect(link).toHaveAttribute('href', 'https://foxedbadger.co.uk');
  });

  it('calls onClose when close button clicked', async () => {
    const onClose = vi.fn();
    render(<ListingDetail venue={venue} distanceMiles={0.4} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('ListingDetail — occurrence', () => {
  it('shows the next quiz date prominently', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 22, 9));
    render(<ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />);
    expect(screen.getByText(/next quiz: tue 28 jul/i)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('shows an exception notice when one applies', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    const withOccurrence = {
      ...venue,
      occurrences: [
        { date: '2026-07-21', kind: 'cancelled' as const, note: 'Closed for a private party' },
      ],
    };
    render(<ListingDetail venue={withOccurrence} distanceMiles={0.4} onClose={() => {}} />);
    expect(screen.getByText(/closed for a private party/i)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('shows no exception notice when none applies', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(<ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />);
    expect(screen.queryByRole('img', { name: /schedule change/i })).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});
