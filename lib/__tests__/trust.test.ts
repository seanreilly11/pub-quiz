import { describe, it, expect } from 'vitest';
import { formatBadgeDate, lastCheckedDate } from '../trust';

describe('formatBadgeDate', () => {
  it('formats an ISO date as a short badge date', () => {
    expect(formatBadgeDate('2026-06-12')).toBe('12 Jun');
  });

  it('does not zero-pad the day', () => {
    expect(formatBadgeDate('2026-04-02')).toBe('2 Apr');
  });

  it('returns null for a missing date', () => {
    expect(formatBadgeDate(null)).toBeNull();
  });
});

import { confirmationState } from '../trust';
import type { Verification } from '../types';

const pub = (confirmedDate: string | null): Verification => ({
  source: 'pub', foundDate: '2026-01-05', emailDate: '2026-01-07', confirmedDate,
});
const web = (foundDate: string): Verification => ({
  source: 'website', foundDate, emailDate: foundDate, confirmedDate: null,
});
const now = new Date(2026, 6, 21); // 21 Jul 2026

describe('confirmationState', () => {
  it('is fresh under 3 months', () => {
    expect(confirmationState(pub('2026-06-12'), now).age).toBe('fresh');
  });

  it('is ageing between 3 and 6 months', () => {
    expect(confirmationState(pub('2026-03-01'), now).age).toBe('ageing');
  });

  it('is stale beyond 6 months', () => {
    expect(confirmationState(pub('2025-09-01'), now).age).toBe('stale');
  });

  it('ages a website listing from its scrape date', () => {
    expect(confirmationState(web('2025-08-01'), now).age).toBe('stale');
  });

  it('reports the date it derived the age from', () => {
    expect(confirmationState(pub('2026-06-12'), now).date).toBe('2026-06-12');
    expect(confirmationState(web('2026-06-12'), now).date).toBe('2026-06-12');
  });

  it('treats an unconfirmed pub listing as website-sourced for ageing', () => {
    // No reply yet, so the only date we have is the scrape.
    const v: Verification = { ...pub(null), foundDate: '2025-08-01' };
    expect(confirmationState(v, now).date).toBe('2025-08-01');
  });

  it('is exactly on the boundary at 3 months', () => {
    expect(confirmationState(pub('2026-04-21'), now).age).toBe('ageing');
  });
});

describe('lastCheckedDate', () => {
  it('prefers the pub-confirmed date when one exists', () => {
    expect(lastCheckedDate(pub('2026-06-12'))).toBe('2026-06-12');
  });

  it('falls back to the scrape date when there is no confirmation', () => {
    // A website-sourced listing, or a pub row still awaiting reply, has only
    // ever been "checked" by way of the scrape that found it.
    expect(lastCheckedDate(web('2026-05-01'))).toBe('2026-05-01');
    expect(lastCheckedDate(pub(null))).toBe('2026-01-05');
  });
});
