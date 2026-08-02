import { notFound } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import ListingDetailStatic from '@/components/ListingDetailStatic';
import EndedNotice from '@/components/EndedNotice';
import { getEventBySlug, allVenues } from '@/lib/data';
import { distanceMilesFromUser } from '@/lib/geo';

interface Params { city: string; venue: string; event: string }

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
  if (!venue) notFound();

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
