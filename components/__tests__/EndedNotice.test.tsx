import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import EndedNotice from '../EndedNotice';
import { getVenueBySlug } from '@/lib/data';

const ended = getVenueBySlug('london', 'the-old-forge-peckham')!;

describe('EndedNotice', () => {
  it('states plainly that the quiz has ended', () => {
    render(<EndedNotice venue={ended} />);
    expect(screen.getByText(/this quiz has ended/i)).toBeInTheDocument();
  });

  it('names the pub and the night that stopped', () => {
    render(<EndedNotice venue={ended} />);
    expect(screen.getByText(/the old forge/i)).toBeInTheDocument();
  });

  it('offers nearby alternatives rather than a dead end', () => {
    render(<EndedNotice venue={ended} />);
    expect(screen.getByText(/here's what's nearby/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);
  });
});
