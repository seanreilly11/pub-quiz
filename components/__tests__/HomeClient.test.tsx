import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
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
// 21 Jul 2026 is a Tuesday — pinned so the venue list is deterministic.
const SERVER_NOW = new Date(2026, 6, 21, 9).toISOString();

describe('HomeClient — listing detail', () => {
  it('renders no detail dialog until a venue is selected', () => {
    render(<HomeClient initialFilters={filters} serverNow={SERVER_NOW} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the detail dialog when a venue card is clicked', async () => {
    render(<HomeClient initialFilters={filters} serverNow={SERVER_NOW} />);
    await userEvent.click(screen.getAllByText('The Foxed Badger')[0]!);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName(/foxed badger/i);
  });

  it('renders the detail full-screen on mobile and as a side panel on desktop', async () => {
    render(<HomeClient initialFilters={filters} serverNow={SERVER_NOW} />);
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
    render(<HomeClient initialFilters={filters} serverNow={SERVER_NOW} />);
    await userEvent.click(screen.getAllByText('The Foxed Badger')[0]!);
    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('HomeClient — server render honours the tonight filter', () => {
  // In jsdom, useMounted resolves true immediately, so the tests above always
  // exercise the client path. Only a real server render exercises serverNow —
  // and the server HTML is what a shared ?tonight=1 link shows before it
  // hydrates. If this regresses, such a link loads showing every venue and
  // then visibly snaps to the filtered set.
  const tonightFilters: FilterState = { ...filters, tonight: true };

  it('renders only tonight\'s venues, not all of them', () => {
    const html = renderToString(
      <HomeClient initialFilters={tonightFilters} serverNow={SERVER_NOW} />
    );
    // 21 Jul 2026 is a Tuesday: The Foxed Badger and Wickham Tavern run then.
    expect(html).toContain('The Foxed Badger');
    expect(html).toContain('Wickham Tavern');
    // A Friday venue must not appear.
    expect(html).not.toContain('The Bell &amp; Whistle');
  });

  it('renders every venue when the tonight filter is off', () => {
    const html = renderToString(
      <HomeClient initialFilters={filters} serverNow={SERVER_NOW} />
    );
    expect(html).toContain('The Foxed Badger');
    expect(html).toContain('The Bell &amp; Whistle');
  });
});
