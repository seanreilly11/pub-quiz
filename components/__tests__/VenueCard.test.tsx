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

describe('VenueCard', () => {
  it('renders name, area, day, time, distance, and entry fee', () => {
    render(<VenueCard venue={mockVenue} selected={false} onClick={() => {}} />);
    expect(screen.getByText('The Foxed Badger')).toBeInTheDocument();
    expect(screen.getByText('Shoreditch')).toBeInTheDocument();
    expect(screen.getByText('Tue 8:00pm')).toBeInTheDocument();
    expect(screen.getByText(/0\.4 mi/)).toBeInTheDocument();
    expect(screen.getByText('£2 per person')).toBeInTheDocument();
  });

  it('calls onClick when clicked', async () => {
    const onClick = vi.fn();
    render(<VenueCard venue={mockVenue} selected={false} onClick={onClick} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('applies selected styling when selected=true', () => {
    const { container } = render(
      <VenueCard venue={mockVenue} selected={true} onClick={() => {}} />
    );
    expect(container.firstChild as HTMLElement).toHaveClass('border-confirmed');
  });
});

describe('VenueCard — occurrence', () => {
  it('shows the next-date label', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(<VenueCard venue={mockVenue} selected={false} onClick={() => {}} />);
    expect(screen.getByText('On tonight')).toBeInTheDocument();
    vi.useRealTimers();
  });
});
