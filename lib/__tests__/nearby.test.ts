import { describe, it, expect } from 'vitest';
import { nearestLive } from '../nearby';
import { getEventBySlug } from '../data';

describe('nearestLive', () => {
  it('returns the closest live venues to the given one', () => {
    const from = getEventBySlug('london', 'the-foxed-badger-shoreditch', 'tuesday-quiz')!;
    const results = nearestLive(from, 3);
    expect(results).toHaveLength(3);
    expect(results.every(v => v.status === 'live')).toBe(true);
  });

  it('never includes the venue itself', () => {
    const from = getEventBySlug('london', 'the-foxed-badger-shoreditch', 'tuesday-quiz')!;
    expect(nearestLive(from, 5).some(v => v.id === from.id)).toBe(false);
  });

  it('orders by ascending distance', () => {
    const from = getEventBySlug('london', 'the-foxed-badger-shoreditch', 'tuesday-quiz')!;
    const d = nearestLive(from, 5).map(v => v._distanceMiles);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1]!);
  });

  it('excludes ended venues from the alternatives', () => {
    const ended = getEventBySlug('london', 'the-old-forge-peckham', 'tuesday-quiz')!;
    expect(nearestLive(ended, 10).some(v => v.status === 'ended')).toBe(false);
  });
});
