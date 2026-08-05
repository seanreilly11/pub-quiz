import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import HolidayBanner from '../HolidayBanner';
import type { HolidaySweep } from '@/lib/holidaySweep';

const gapSweep: HolidaySweep = {
  holidayName: 'Summer bank holiday',
  affected: 3,
  confirmed: 1,
};

describe('HolidayBanner', () => {
  it('states both the holiday name and both counts', () => {
    render(<HolidayBanner sweep={gapSweep} />);
    expect(screen.getByText(/summer bank holiday/i)).toBeInTheDocument();
    expect(screen.getByText(/1 of 3/)).toBeInTheDocument();
  });

  it('disappears when dismissed', async () => {
    render(<HolidayBanner sweep={gapSweep} />);
    await userEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(screen.queryByText(/summer bank holiday/i)).not.toBeInTheDocument();
  });

  it('never reads as if everything were confirmed when it is not', () => {
    // §7a: the whole point of the banner is the honest gap. A sweep where
    // confirmed < affected must not render copy that could be read as "all
    // confirmed" — the unconfirmed remainder has to be visible in the text.
    render(<HolidayBanner sweep={gapSweep} />);
    // Query the whole paragraph rather than the <strong> alone — the holiday
    // name and the counts live in separate text nodes of the same <p>.
    const paragraph = screen.getByText(/1 of 3/).closest('p')!;
    expect(paragraph.textContent).toMatch(/summer bank holiday/i);
    expect(paragraph.textContent).not.toMatch(/\b3 of 3\b/);
    expect(paragraph.textContent).toMatch(/\b1 of 3\b/);
  });

  it('does not claim a gap when everything actually is confirmed', () => {
    const allConfirmed: HolidaySweep = { holidayName: 'Christmas Day', affected: 2, confirmed: 2 };
    render(<HolidayBanner sweep={allConfirmed} />);
    expect(screen.getByText(/2 of 2/)).toBeInTheDocument();
  });
});
