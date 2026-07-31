import { describe, it, expect } from 'vitest';
import { formatBadgeDate } from '../trust';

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
