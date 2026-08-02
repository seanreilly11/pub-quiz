import { describe, it, expect } from 'vitest';
import robots from '../robots';
import { SITE_URL } from '@/lib/site';

describe('robots', () => {
  it('allows everything by default', () => {
    const rules = robots().rules;
    expect(Array.isArray(rules) ? rules[0] : rules).toMatchObject({
      userAgent: '*',
      allow: '/',
    });
  });

  it('keeps crawlers out of /admin', () => {
    const rules = robots().rules;
    const first = Array.isArray(rules) ? rules[0] : rules;
    expect(first.disallow).toContain('/admin');
  });

  it('points at the sitemap', () => {
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });

  it('sets the canonical host', () => {
    expect(robots().host).toBe(SITE_URL);
  });
});
