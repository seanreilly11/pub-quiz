import type { MetadataRoute } from 'next';
import { allVenues } from '@/lib/data';
import { eventPath, venuePath, absoluteUrl } from '@/lib/urls';
import { parseISODate } from '@/lib/dates';

const STATIC_PATHS = ['/meet', '/privacy', '/cookies', '/terms'];

export default function sitemap(): MetadataRoute.Sitemap {
  const venues = allVenues();

  // A venue-level URL is only a destination when the pub runs more than one
  // quiz. With one quiz it 307s, and listing a redirect just spends crawl
  // budget rediscovering it.
  const quizCount = new Map<string, number>();
  for (const v of venues) quizCount.set(v.slug, (quizCount.get(v.slug) ?? 0) + 1);

  const choosers = [...new Set(venues.filter(v => quizCount.get(v.slug)! > 1).map(v => v.slug))]
    .map(slug => {
      const v = venues.find(x => x.slug === slug)!;
      return {
        url: absoluteUrl(venuePath(v)),
        lastModified: lastChecked(v.verification.confirmedDate ?? v.verification.foundDate),
        changeFrequency: 'monthly' as const,
        priority: 0.5,
      };
    });

  return [
    { url: absoluteUrl(''), lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    ...STATIC_PATHS.map(path => ({
      url: absoluteUrl(path),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
    ...choosers,
    // Ended listings included: §7a keeps them indexed so a search result that
    // still points here converts into an onward journey rather than a bounce.
    ...venues.map(v => ({
      url: absoluteUrl(eventPath(v)),
      lastModified: lastChecked(v.verification.confirmedDate ?? v.verification.foundDate),
      changeFrequency: 'weekly' as const,
      priority: v.status === 'live' ? 0.8 : 0.4,
    })),
  ];
}

/** `lastModified` is a claim about when the page's facts were last verified —
 *  the confirmation date, not the build time. Bumping every URL on every
 *  deploy trains crawlers to ignore the field. */
function lastChecked(iso: string): Date {
  return parseISODate(iso);
}
