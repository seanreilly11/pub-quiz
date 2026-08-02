import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import ListingDetailStatic from '@/components/ListingDetailStatic';
import EndedNotice from '@/components/EndedNotice';
import JsonLd from '@/components/JsonLd';
import { getEventBySlug, allVenues } from '@/lib/data';
import { distanceMilesFromUser } from '@/lib/geo';
import { eventPath } from '@/lib/urls';
import { resolveVenueAlias } from '@/lib/aliases';
import { listingTitle, listingDescription } from '@/lib/listingMeta';
import { eventJsonLd } from '@/lib/jsonld';
import { nextOccurrence } from '@/lib/occurrence';

interface Params { city: string; venue: string; event: string }

// nextOccurrence(venue, new Date()) is read during render, so without a
// revalidation window Next would prerender once at build time and bake in that
// day's date — the JSON-LD startDate would go stale the next morning.
//
// An hour, not force-dynamic: these are the pages we most want a crawler to get
// from cache, and the value only moves when a calendar day turns over, so
// per-request rendering would buy nothing. generateStaticParams still governs
// which paths exist.
export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { city, venue: venueSlug, event } = await params;
  const venue = getEventBySlug(city, venueSlug, event);
  if (!venue) return {};

  const title = listingTitle(venue);
  const description = listingDescription(venue);

  return {
    title,
    description,
    alternates: { canonical: eventPath(venue) },
    openGraph: { title, description, type: 'website', url: eventPath(venue) },
  };
}

export function generateStaticParams(): Params[] {
  // Ended listings included on purpose: §7a keeps their page rather than
  // 404ing it, which only works if the page is actually built.
  return allVenues().map(v => ({
    city: v.city.toLowerCase(),
    venue: v.slug,
    event: v.eventSlug,
  }));
}

export default async function ListingPage({ params }: { params: Promise<Params> }) {
  const { city, venue: venueSlug, event } = await params;
  const venue = getEventBySlug(city, venueSlug, event);
  if (!venue) {
    // Only redirect when the destination actually resolves — a retired venue
    // slug paired with an event slug that was never real (or lived on a
    // different venue) must not 308 to a page that itself 404s. A 308 is
    // cached near-permanently, so that would be a permanent redirect to a
    // dead end.
    const current = resolveVenueAlias(city, venueSlug);
    if (current && getEventBySlug(city, current, event)) {
      permanentRedirect(eventPath({ city, slug: current, eventSlug: event }));
    }
    notFound();
  }

  // One instant for both the structured data and the visible page, so the
  // JSON-LD startDate and the rendered "on tonight" line can never disagree.
  const now = new Date();
  const ld = eventJsonLd(venue, nextOccurrence(venue, now));

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        {ld && <JsonLd data={ld} />}
        <Link href="/" className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors">
          ← All quizzes
        </Link>
        {venue.status === 'ended' ? (
          <EndedNotice venue={venue} />
        ) : (
          <ListingDetailStatic
            venue={venue}
            distanceMiles={distanceMilesFromUser(venue.lat, venue.lng)}
            now={now}
          />
        )}
      </main>
    </div>
  );
}
