import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';
import { absoluteUrl } from '@/lib/urls';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // /admin is a placeholder in Phase 1 and an operator tool after that —
        // never a search result.
        disallow: ['/admin'],
      },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
    host: SITE_URL,
  };
}
