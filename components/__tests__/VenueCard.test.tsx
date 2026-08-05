import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import VenueCard from '../VenueCard';
import type { VenueWithDistance } from '@/lib/data';

const mockVenue: VenueWithDistance = {
  id: '1', slug: 'the-foxed-badger-shoreditch', eventSlug: 'tuesday-quiz', name: 'The Foxed Badger',
  area: 'Shoreditch', street: 'Rivington St', city: 'London', lat: 51.5220, lng: -0.0780,
  day: 'tue', startTime: '8:00pm',
  frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-07',
  entryFeeRaw: '£2 per person', bookingRequired: false, host: 'In-house',
  generalNotes: 'Great quiz.', websiteUrl: 'https://foxedbadger.co.uk',
  verification: { source: 'pub', foundDate: '2026-04-02', emailDate: '2026-04-05', confirmedDate: '2026-06-12' },
  status: 'live',
  _distanceMiles: 0.4,
};

// Fixed reference instant, well clear of every occurrence note in the mock
// data below, so headline resolution always falls through to the standing
// `headlineNote` (or null) rather than a near-term occurrence note.
const NOW = new Date(2026, 6, 21, 9);

describe('VenueCard', () => {
  it('renders name, area, day, time, distance, and entry fee', () => {
    render(<VenueCard venue={mockVenue} selected={false} onClick={() => {}} now={NOW} />);
    expect(screen.getByText('The Foxed Badger')).toBeInTheDocument();
    expect(screen.getByText('Shoreditch')).toBeInTheDocument();
    expect(screen.getByText('Tue 8:00pm')).toBeInTheDocument();
    expect(screen.getByText(/0\.4 mi/)).toBeInTheDocument();
    expect(screen.getByText('£2 per person')).toBeInTheDocument();
  });

  it('calls onClick when clicked', async () => {
    const onClick = vi.fn();
    render(<VenueCard venue={mockVenue} selected={false} onClick={onClick} now={NOW} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('applies selected styling when selected=true', () => {
    const { container } = render(
      <VenueCard venue={mockVenue} selected={true} onClick={() => {}} now={NOW} />
    );
    expect(container.firstChild as HTMLElement).toHaveClass('border-confirmed');
  });
});

describe('VenueCard — occurrence', () => {
  it('shows the next-date label', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(<VenueCard venue={mockVenue} selected={false} onClick={() => {}} now={NOW} />);
    expect(screen.getByText('On tonight')).toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe('VenueCard — headline note', () => {
  it('shows the headline note', () => {
    // mockVenue has no headlineNote of its own; give it one for this test.
    const venue = { ...mockVenue, headlineNote: 'Arrive by 7:45' };
    render(<VenueCard venue={venue} selected={false} onClick={() => {}} now={NOW} />);
    expect(screen.getByText('Arrive by 7:45')).toBeInTheDocument();
  });

  it('shows no note line when the venue has none', () => {
    // mockVenue carries no headlineNote and NOW sits well clear of any
    // occurrence note, so headlineFor resolves to null — nothing to render.
    const { container } = render(
      <VenueCard venue={mockVenue} selected={false} onClick={() => {}} now={NOW} />
    );
    expect(container.querySelectorAll('p.truncate')).toHaveLength(0);
  });

  it('adds an extra line only in wide mode', () => {
    const venue = { ...mockVenue, foodDrinkDeals: 'Burger + pint deal' };
    const { container, rerender } = render(
      <VenueCard venue={venue} selected={false} onClick={() => {}} now={NOW} />
    );
    expect(screen.queryByText('Burger + pint deal')).not.toBeInTheDocument();

    rerender(<VenueCard venue={venue} selected={false} onClick={() => {}} now={NOW} wide />);
    expect(screen.getByText('Burger + pint deal')).toBeInTheDocument();
    expect(container.querySelectorAll('p.truncate')).toHaveLength(1);
  });
});
