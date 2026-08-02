import { describe, it, expect } from 'vitest';
import { generateStaticParams, generateMetadata } from '../page';
import { allVenues } from '@/lib/data';

describe('generateStaticParams', () => {
  it('emits one entry per listing, ended included', () => {
    const params = generateStaticParams();
    expect(params).toHaveLength(allVenues().length);
  });

  it('emits all three segments', () => {
    const params = generateStaticParams();
    expect(params).toContainEqual({
      city: 'london',
      venue: 'the-brass-monkey-deptford',
      event: 'thursday-quiz',
    });
  });

  it('includes the ended listing, so its page is still built', () => {
    expect(generateStaticParams()).toContainEqual({
      city: 'london',
      venue: 'the-old-forge-peckham',
      event: 'tuesday-quiz',
    });
  });
});

describe('generateMetadata', () => {
  it('canonicalises to the page itself', async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({
        city: 'london',
        venue: 'the-foxed-badger-shoreditch',
        event: 'tuesday-quiz',
      }),
    });
    expect(meta.alternates?.canonical).toBe('/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz');
  });

  it('returns empty metadata for an unknown listing rather than throwing', async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ city: 'london', venue: 'nope', event: 'nope' }),
    });
    expect(meta).toEqual({});
  });
});
