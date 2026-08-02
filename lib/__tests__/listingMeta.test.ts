import { describe, it, expect } from 'vitest';
import { listingTitle, listingDescription } from '../listingMeta';
import { getEventBySlug } from '../data';

const foxed = getEventBySlug('london', 'the-foxed-badger-shoreditch', 'tuesday-quiz')!;
const free = getEventBySlug('london', 'anchor-compass-london-bridge', 'wednesday-quiz')!;
const unknownFee = getEventBySlug('london', 'the-red-lion-hoxton', 'thursday-quiz')!;
const ended = getEventBySlug('london', 'the-old-forge-peckham', 'tuesday-quiz')!;

describe('listingTitle', () => {
  it('leads with the day and the pub, the way the query is typed', () => {
    expect(listingTitle(foxed)).toBe(
      'Tuesday Pub Quiz at The Foxed Badger, Shoreditch | Round Two'
    );
  });

  it('marks an ended quiz in the title, so the SERP snippet is honest', () => {
    expect(listingTitle(ended)).toContain('(ended)');
  });
});

describe('listingDescription', () => {
  it('carries day, time and price', () => {
    expect(listingDescription(foxed)).toBe(
      'The Foxed Badger runs a pub quiz every Tuesday at 8:00pm in Shoreditch, London. £2 per person.'
    );
  });

  it('says free entry when entry is free', () => {
    expect(listingDescription(free)).toContain('Free entry.');
  });

  it('omits the price entirely when it is unknown', () => {
    // §7a: an unknown fact is never invented. A missing price is silence, not
    // an implied "free".
    const text = listingDescription(unknownFee);
    expect(text).not.toMatch(/free/i);
    expect(text).not.toContain('£');
    expect(text.endsWith('London.')).toBe(true);
  });

  it('describes an ended quiz in the past tense', () => {
    expect(listingDescription(ended)).toContain('no longer runs');
  });
});
