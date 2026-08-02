import type { Metadata } from 'next';
import { redirect, permanentRedirect, notFound } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import QuizChooser from '@/components/QuizChooser';
import { getVenueQuizzes } from '@/lib/data';
import { eventPath, venuePath } from '@/lib/urls';
import { resolveVenueAlias } from '@/lib/aliases';

interface Params { city: string; venue: string }

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { city, venue } = await params;
  const quizzes = getVenueQuizzes(city, venue);
  if (quizzes.length === 0) return {};

  const pub = quizzes[0];
  // Only ever rendered for a multi-quiz venue — the single-quiz case redirects
  // before this page renders, and the event page carries the canonical there.
  return {
    title: `Pub Quizzes at ${pub.name}, ${pub.area} | Round Two`,
    description: `${pub.name} in ${pub.area}, ${pub.city} runs ${quizzes.length} pub quizzes a week.`,
    alternates: { canonical: venuePath(pub) },
  };
}

export default async function VenuePage({ params }: { params: Promise<Params> }) {
  const { city, venue } = await params;
  const quizzes = getVenueQuizzes(city, venue);
  if (quizzes.length === 0) {
    // §7a: a retired slug redirects permanently rather than 404ing, so links
    // and accumulated SEO equity survive a rename. Next's permanentRedirect
    // emits 308 — the modern equivalent of the spec's 301.
    const current = resolveVenueAlias(city, venue);
    if (current) permanentRedirect(venuePath({ city, slug: current }));
    notFound();
  }

  // 307, not 308. §4: a venue with one quiz today can add a second next month,
  // at which point this URL must stop redirecting and start rendering the
  // chooser — a cached permanent redirect would be unfixable in browsers that
  // had already seen it. `redirect()` is 307 outside Server Actions.
  if (quizzes.length === 1) redirect(eventPath(quizzes[0]));

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        <Link href="/" className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors">
          ← All quizzes
        </Link>
        <QuizChooser quizzes={quizzes} />
      </main>
    </div>
  );
}
