import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import HomeClient from '../HomeClient';
import type { FilterState } from '@/lib/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

// MapView pulls in mapbox-gl, which needs a real WebGL canvas.
vi.mock('../MapView', () => ({
  default: () => <div data-testid="map" />,
}));

const filters: FilterState = { day: 'any', within: 5, q: '', tonight: false };

describe('HomeClient — listing detail', () => {
  it('renders no detail dialog until a venue is selected', () => {
    render(<HomeClient initialFilters={filters} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the detail dialog when a venue card is clicked', async () => {
    render(<HomeClient initialFilters={filters} />);
    await userEvent.click(screen.getAllByText('The Foxed Badger')[0]!);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName(/foxed badger/i);
  });

  it('renders the detail full-screen on mobile and as a side panel on desktop', async () => {
    render(<HomeClient initialFilters={filters} />);
    await userEvent.click(screen.getAllByText('The Foxed Badger')[0]!);

    const dialog = screen.getByRole('dialog');
    // mobile: fixed full-screen overlay, not hidden
    expect(dialog.className).toMatch(/fixed inset-0/);
    expect(dialog.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    // desktop: reverts to an in-flow 400px panel
    expect(dialog.className).toMatch(/md:static/);
    expect(dialog.className).toMatch(/md:w-\[400px\]/);
  });

  it('closes the detail dialog via the close button', async () => {
    render(<HomeClient initialFilters={filters} />);
    await userEvent.click(screen.getAllByText('The Foxed Badger')[0]!);
    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
