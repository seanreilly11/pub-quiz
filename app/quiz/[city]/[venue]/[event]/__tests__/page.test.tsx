import { describe, it, expect } from 'vitest';
import { generateStaticParams } from '../page';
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
