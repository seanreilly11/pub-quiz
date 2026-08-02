import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import ListingDetailStatic from '@/components/ListingDetailStatic';
import EndedNotice from '@/components/EndedNotice';
import { getEventBySlug, allVenues } from '@/lib/data';
import { distanceMilesFromUser } from '@/lib/geo';
import { eventPath } from '@/lib/urls';
import { resolveVenueAlias } from '@/lib/aliases';
import { listingTitle, listingDescription } from '@/lib/listingMeta';

interface Params { city: string; venue: string; event: string }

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
    const current = resolveVenueAlias(city, venueSlug);
    if (current) permanentRedirect(eventPath({ city, slug: current, eventSlug: event }));
    notFound();
  }

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        <Link href="/" className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors">
          ← All quizzes
        </Link>
        {venue.status === 'ended' ? (
          <EndedNotice venue={venue} />
        ) : (
          <ListingDetailStatic venue={venue} distanceMiles={distanceMilesFromUser(venue.lat, venue.lng)} />
        )}
      </main>
    </div>
  );
}
