import { describe, it, expect } from 'vitest';
import { clusterVenues } from '../cluster';
import { getVenues } from '../data';

/** A bbox comfortably containing all of London. */
const WORLD: [number, number, number, number] = [-1, 51, 1, 52];
const venues = () => getVenues({ within: 100 });

describe('clusterVenues', () => {
  it('returns every venue as its own leaf when fully zoomed in', () => {
    const out = clusterVenues(venues(), WORLD, 20);
    expect(out.every(c => c.kind === 'venue')).toBe(true);
    expect(out).toHaveLength(venues().length);
  });

  it('groups venues into clusters when zoomed out', () => {
    const out = clusterVenues(venues(), WORLD, 9);
    expect(out.length).toBeLessThan(venues().length);
    expect(out.some(c => c.kind === 'cluster')).toBe(true);
  });

  it('never loses a venue', () => {
    // Every venue is either a leaf or inside exactly one cluster. A venue that
    // vanishes at some zoom is a listing nobody can find on the map.
    for (const zoom of [9, 11, 13, 15, 18]) {
      const out = clusterVenues(venues(), WORLD, zoom);
      const total = out.reduce((n, c) => n + (c.kind === 'cluster' ? c.count : 1), 0);
      expect(total, `zoom ${zoom}`).toBe(venues().length);
    }
  });

  it('gives every cluster a count above one', () => {
    // A "cluster" of 1 is just a pin wearing a disguise — it would hide the
    // trust coding for no benefit.
    const out = clusterVenues(venues(), WORLD, 10);
    for (const c of out) if (c.kind === 'cluster') expect(c.count).toBeGreaterThan(1);
  });

  it('returns stable unique ids so React can key on them', () => {
    const out = clusterVenues(venues(), WORLD, 11);
    expect(new Set(out.map(c => c.id)).size).toBe(out.length);
  });

  it('excludes venues outside the viewport', () => {
    expect(clusterVenues(venues(), [-1, 60, 1, 61], 12)).toHaveLength(0);
  });

  it('carries the venue through on a leaf, so the pin can be trust-coded', () => {
    const out = clusterVenues(venues(), WORLD, 20);
    const leaf = out.find(c => c.kind === 'venue');
    expect(leaf).toBeDefined();
    if (leaf?.kind === 'venue') {
      expect(leaf.venue.verification.source).toMatch(/^(pub|website)$/);
      expect(leaf.id).toBe(leaf.venue.id);
    }
  });

  it('gives a cluster an expansion zoom that actually breaks it apart', () => {
    // Tapping a cluster should land somewhere useful in one step rather than
    // zooming in a level at a time.
    const out = clusterVenues(venues(), WORLD, 10);
    const cluster = out.find(c => c.kind === 'cluster');
    expect(cluster).toBeDefined();
    if (cluster?.kind === 'cluster') {
      expect(cluster.expansionZoom).toBeGreaterThan(10);
      expect(cluster.expansionZoom).toBeLessThanOrEqual(18);
    }
  });
});
