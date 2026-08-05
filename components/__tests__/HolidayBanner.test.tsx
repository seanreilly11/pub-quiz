import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import HolidayBanner from '../HolidayBanner';
import type { HolidaySweep } from '@/lib/holidaySweep';

const gapSweep: HolidaySweep = {
  holidayName: 'Summer bank holiday',
  date: '2026-08-31',
  affected: 3,
  on: 1,
  off: 0,
  unconfirmed: 2,
};

describe('HolidayBanner', () => {
  it('states the holiday name and the on count', () => {
    render(<HolidayBanner sweep={gapSweep} />);
    expect(screen.getByText(/summer bank holiday/i)).toBeInTheDocument();
    expect(screen.getByText(/1 on/)).toBeInTheDocument();
  });

  it('shows the holiday date, not just its name', () => {
    // §7a: the lookahead can return a holiday that isn't today (e.g. the 28
    // Dec substitute found while browsing on 26 Dec) — without the date the
    // strip reads as if the count were about today.
    render(<HolidayBanner sweep={gapSweep} />);
    expect(screen.getByText(/31 Aug/)).toBeInTheDocument();
  });

  it('disappears when dismissed', async () => {
    render(<HolidayBanner sweep={gapSweep} />);
    await userEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(screen.queryByText(/summer bank holiday/i)).not.toBeInTheDocument();
  });

  it('never reads as if everything were confirmed on when it is not', () => {
    // §7a: the whole point of the banner is the honest gap. A sweep where
    // on < affected must not render copy that could be read as "all on" —
    // the non-on remainder has to be visible in the text.
    render(<HolidayBanner sweep={gapSweep} />);
    const paragraph = screen.getByText(/1 on/).closest('p')!;
    expect(paragraph.textContent).toMatch(/summer bank holiday/i);
    expect(paragraph.textContent).not.toMatch(/\b3 on\b/);
    expect(paragraph.textContent).toMatch(/\b1 on\b/);
  });

  it('does not say "on" for a sweep that is entirely cancelled', () => {
    // The direction the original bug got wrong: an all-off affected set must
    // never render as if those quizzes were running.
    const allOff: HolidaySweep = {
      holidayName: 'Christmas Day',
      date: '2026-12-25',
      affected: 2,
      on: 0,
      off: 2,
      unconfirmed: 0,
    };
    render(<HolidayBanner sweep={allOff} />);
    const paragraph = screen.getByText(/christmas day/i).closest('p')!;
    expect(paragraph.textContent).not.toMatch(/\b[1-9]\d*\s+on\b/);
    expect(paragraph.textContent).toMatch(/\b2 off\b/);
  });

  it('does not overstate a mixed on/off sweep — the exact review repro (Christmas Day 2026)', () => {
    // The review's reproduction: Bell & Whistle is off, The Crown
    // (Shepherdess Walk) is on, both Christmas Day Friday quizzes. The old
    // banner read "2 of 2 affected quizzes confirmed" here, implying both
    // were running when one was shut.
    const christmas: HolidaySweep = {
      holidayName: 'Christmas Day',
      date: '2026-12-25',
      affected: 2,
      on: 1,
      off: 1,
      unconfirmed: 0,
    };
    render(<HolidayBanner sweep={christmas} />);
    const paragraph = screen.getByText(/christmas day/i).closest('p')!;
    expect(paragraph.textContent).not.toMatch(/\b2 on\b/);
    expect(paragraph.textContent).toMatch(/\b1 on\b/);
    expect(paragraph.textContent).toMatch(/\b1 off\b/);
  });

  it('surfaces the unconfirmed count when part of the affected set is unsettled', () => {
    const unconfirmedHeavy: HolidaySweep = {
      holidayName: "New Year's Day",
      date: '2027-01-01',
      affected: 2,
      on: 0,
      off: 0,
      unconfirmed: 2,
    };
    render(<HolidayBanner sweep={unconfirmedHeavy} />);
    expect(screen.getByText(/2 unconfirmed/)).toBeInTheDocument();
  });
});
