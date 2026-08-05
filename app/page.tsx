import { Suspense } from 'react';
import type { Metadata } from 'next';
import Header from '@/components/Header';
import HomeClient from '@/components/HomeClient';
import type { FilterState, DayKey } from '@/lib/types';
import { parseViewMode, type ViewMode } from '@/lib/viewMode';
import { DEFAULT_WITHIN, MAX_WITHIN } from '@/lib/geo';

interface SearchParams {
  day?: string;
  within?: string;
  q?: string;
  tonight?: string;
  view?: string;
}

export const metadata: Metadata = {
  // Filters are query parameters and the detail overlay does not change the
  // URL, so every permutation of `/` is the same document. §4 requires the
  // overlay never to become a second indexable copy of a listing.
  alternates: { canonical: '/' },
};

const VALID_DAYS = new Set(['mon','tue','wed','thu','fri','sat','sun']);

function parseFilters(params: SearchParams): FilterState {
  const tonight = params.tonight === '1';
  // Tonight and a day filter are mutually exclusive; tonight wins if both appear.
  const day = !tonight && VALID_DAYS.has(params.day ?? '') ? (params.day as DayKey) : 'any';
  const within = Math.min(MAX_WITHIN, Math.max(0.5, Number(params.within) || DEFAULT_WITHIN));
  const q = typeof params.q === 'string' ? params.q : '';
  return { day, within, q, tonight };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const initialFilters = parseFilters(params);
  const initialView: ViewMode = parseViewMode(params.view);

  // This route is dynamic, so server time is current. Handing it to the client
  // lets `?tonight=1` be filtered correctly in the server HTML — a shared link
  // must not load showing every venue and then snap to the filtered set — while
  // still giving the first client render an identical value to hydrate against.
  const serverNow = new Date().toISOString();

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <Header />
      <Suspense>
        <HomeClient initialFilters={initialFilters} serverNow={serverNow} initialView={initialView} />
      </Suspense>
    </div>
  );
}
