import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import Header from '@/components/Header';
import ListingDetailStatic from '@/components/ListingDetailStatic';
import EndedNotice from '@/components/EndedNotice';
import { getVenueQuizzes, allVenues } from '@/lib/data';
import { distanceMilesFromUser } from '@/lib/geo';

interface Params { city: string; slug: string }

// This two-segment route can no longer identify a single quiz — a venue
// slug may now cover more than one. It picks the first as a stopgap; a
// later task replaces this route with the three-segment /quiz/[city]/[venue]/[event].
function firstQuizAt(city: string, slug: string) {
  return getVenueQuizzes(city, slug)[0];
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { city, slug } = await params;
  const venue = firstQuizAt(city, slug);
  if (!venue) return {};
  return {
    title: `${venue.name} — Quiz Night in ${venue.area}, ${venue.city} | Round Two`,
    description: `${venue.name} runs a pub quiz every ${venue.day} at ${venue.startTime} in ${venue.area}. ${venue.generalNotes}`,
  };
}

export function generateStaticParams(): Params[] {
  // allVenues, not getVenues: an ended quiz keeps its page (§7a), so it must
  // still get a static route even though it's excluded from results.
  return allVenues().map(v => ({ city: v.city.toLowerCase(), slug: v.slug }));
}

export default async function ListingPage({ params }: { params: Promise<Params> }) {
  const { city, slug } = await params;
  const venue = firstQuizAt(city, slug);
  if (!venue) notFound();

  if (venue.status === 'ended') {
    return (
      <div className="flex flex-col min-h-screen">
        <Header />
        <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
          <Link href="/" className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors">
            ← All quizzes
          </Link>
          <EndedNotice venue={venue} />
        </main>
      </div>
    );
  }

  const distanceMiles = distanceMilesFromUser(venue.lat, venue.lng);

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        <Link href="/" className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors">
          ← All quizzes
        </Link>
        <ListingDetailStatic venue={venue} distanceMiles={distanceMiles} />
      </main>
    </div>
  );
}
