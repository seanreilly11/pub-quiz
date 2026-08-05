'use client';

import { useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import FilterRail from './FilterRail';
import FilterSheet from './FilterSheet';
import MobileViewToggle from './MobileViewToggle';
import MobileBottomSheet from './MobileBottomSheet';
import MapView from './MapView';
import ResultList from './ResultList';
import ListingDetail from './ListingDetail';
import { getVenues } from '@/lib/data';
import { useMounted } from '@/lib/useMounted';
import type { FilterState } from '@/lib/types';

type MobileView = 'map' | 'list';

interface Props {
  initialFilters: FilterState;
  /** ISO timestamp from the server render. See the `now` note below. */
  serverNow: string;
}

export default function HomeClient({ initialFilters, serverNow }: Props) {
  const router = useRouter();
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<MobileView>('map');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Before hydration, use the server's clock so the markup React hydrates
  // against is byte-identical to what the server sent. After mount, switch to
  // the live client clock so the tonight filter stays honest past midnight.
  const mounted = useMounted();
  const now = mounted ? new Date() : new Date(serverNow);
  const venues = getVenues(filters, now);
  const selectedVenue = venues.find(v => v.id === selectedId) ?? null;

  // Mirrors `filters`, but updates synchronously. Enforcing the tonight/day
  // exclusivity takes two calls from the same handler, and reading React state
  // there would give both the same pre-update value — the second URL would
  // overwrite the first with a stale field, silently dropping a filter from a
  // link that is the only way to share one.
  const filtersRef = useRef(filters);

  const updateFilter = useCallback(
    (patch: Partial<FilterState>) => {
      const next = { ...filtersRef.current, ...patch };
      filtersRef.current = next;
      setFilters(next);

      const params = new URLSearchParams();
      if (next.day !== 'any') params.set('day', next.day);
      if (next.within !== 3) params.set('within', String(next.within));
      if (next.q) params.set('q', next.q);
      if (next.tonight) params.set('tonight', '1');
      router.replace(`/?${params.toString()}`, { scroll: false });
    },
    [router]
  );

  const handleSelect = useCallback((id: string) => {
    setSelectedId(prev => (prev === id ? null : id));
  }, []);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Filter rail with mobile filter icon */}
      <div className="bg-bottle border-b border-line px-4 md:px-5 py-2.5 flex items-center gap-4 flex-shrink-0">
        <FilterRail
          day={filters.day}
          tonight={filters.tonight}
          within={filters.within}
          q={filters.q}
          onDayChange={day => updateFilter({ day })}
          onTonightChange={tonight => updateFilter({ tonight })}
          onWithinChange={within => updateFilter({ within })}
          onQChange={q => updateFilter({ q })}
        />
        <button
          onClick={() => setFilterSheetOpen(true)}
          aria-label="More filters"
          className="md:hidden ml-auto p-2 text-chalk-dim border border-line rounded-lg"
        >
          <SlidersHorizontal size={15} />
        </button>
      </div>

      {/* Mobile map/list toggle */}
      <MobileViewToggle value={mobileView} onChange={setMobileView} />

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Map — always rendered; hidden on mobile list view */}
        <div className={['flex-1 relative', mobileView === 'list' ? 'hidden md:flex' : 'flex'].join(' ')}>
          <MapView venues={venues} selectedId={selectedId} onSelect={handleSelect} />

          {/* Mobile bottom sheet (map view only) */}
          {mobileView === 'map' && (
            <MobileBottomSheet
              peekContent={
                <p className="text-[12px] text-chalk-dim py-1">
                  <strong className="text-chalk">{venues.length}</strong> quizzes nearby — drag up to see all
                </p>
              }
            >
              <ResultList venues={venues} selectedId={selectedId} onSelect={handleSelect} now={now} />
            </MobileBottomSheet>
          )}
        </div>

        {/* Mobile list view */}
        {mobileView === 'list' && (
          <div className="flex-1 overflow-hidden md:hidden">
            <ResultList venues={venues} selectedId={selectedId} onSelect={handleSelect} now={now} />
          </div>
        )}

        {/* Listing detail — full-screen sheet on mobile, side panel on desktop */}
        {selectedVenue && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedVenue.name} details`}
            className="fixed inset-0 z-40 motion-safe:animate-sheet-up md:static md:z-auto md:w-[400px] md:animate-none md:border-r md:border-line overflow-hidden"
          >
            <ListingDetail
              venue={selectedVenue}
              distanceMiles={selectedVenue._distanceMiles}
              onClose={() => setSelectedId(null)}
            />
          </div>
        )}

        {/* Desktop result list */}
        <div className="hidden md:flex">
          <ResultList venues={venues} selectedId={selectedId} onSelect={handleSelect} now={now} />
        </div>
      </div>

      {/* Mobile filter sheet (overlay) */}
      {filterSheetOpen && (
        <FilterSheet
          within={filters.within}
          q={filters.q}
          onWithinChange={within => updateFilter({ within })}
          onQChange={q => updateFilter({ q })}
          onClose={() => setFilterSheetOpen(false)}
        />
      )}
    </div>
  );
}
