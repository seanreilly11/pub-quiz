import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import ResultList from '../ResultList';
import type { VenueWithDistance } from '@/lib/data';

const makeVenue = (id: string, name: string): VenueWithDistance => ({
  id, slug: id, name, area: 'Area', city: 'London',
  lat: 51.5160, lng: -0.0930, day: 'mon', startTime: '8pm',
  frequency: 'Weekly', frequencyKey: 'weekly', anchorDate: '2026-07-06',
  entryFeeRaw: 'Free', bookingRequired: false,
  host: 'In-house', generalNotes: '', websiteUrl: 'https://x.co',
  verification: { source: 'pub', foundDate: '2026-01-01', emailDate: '2026-01-02', confirmedDate: '2026-01-03' },
  status: 'live',
  _distanceMiles: 0.5,
});

describe('ResultList', () => {
  it('renders a card per venue', () => {
    const venues = [makeVenue('1', 'Pub One'), makeVenue('2', 'Pub Two')];
    render(<ResultList venues={venues} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByText('Pub One')).toBeInTheDocument();
    expect(screen.getByText('Pub Two')).toBeInTheDocument();
  });

  it('shows empty state when no venues', () => {
    render(<ResultList venues={[]} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByText(/no quizzes match/i)).toBeInTheDocument();
  });

  it('shows result count', () => {
    const venues = [makeVenue('1', 'Pub One'), makeVenue('2', 'Pub Two')];
    const { container } = render(<ResultList venues={venues} selectedId={null} onSelect={() => {}} />);
    // count spans multiple elements (<strong> + text), match on container textContent
    const header = container.querySelector('.border-b') as HTMLElement;
    expect(header.textContent).toMatch(/2 quizzes found/i);
  });
});
