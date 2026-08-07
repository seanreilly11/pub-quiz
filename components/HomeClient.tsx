'use client';

import { useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import FilterRail from './FilterRail';
import FilterSheet from './FilterSheet';
import MobileViewToggle from './MobileViewToggle';
import ViewModeToggle from './ViewModeToggle';
import MobileBottomSheet from './MobileBottomSheet';
import MapView from './MapView';
import ResultList from './ResultList';
import ListingDetail from './ListingDetail';
import HolidayBanner from './HolidayBanner';
import { getVenues } from '@/lib/data';
import { holidaySweep } from '@/lib/holidaySweep';
import { useMounted } from '@/lib/useMounted';
import type { FilterState } from '@/lib/types';
import { DEFAULT_VIEW, type ViewMode } from '@/lib/viewMode';

interface Props {
  initialFilters: FilterState;
  /** ISO timestamp from the server render. See the `now` note below. */
  serverNow: string;
  initialView: ViewMode;
}

export default function HomeClient({ initialFilters, serverNow, initialView }: Props) {
  const router = useRouter();
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>(initialView);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  // Distance retired as a filter — bounds decide what's on screen now (Task
  // 2). The slider itself is Task 3's removal; until then it's inert local
  // display state only, disconnected from both the query and the URL.
  const [within, setWithin] = useState(2);

  // Before hydration, use the server's clock so the markup React hydrates
  // against is byte-identical to what the server sent. After mount, switch to
  // the live client clock so the tonight filter stays honest past midnight.
  const mounted = useMounted();
  const now = mounted ? new Date() : new Date(serverNow);
  const venues = getVenues(filters, now);
  const sweep = holidaySweep(now);
  const selectedVenue = venues.find(v => v.id === selectedId) ?? null;

  // Mirror `filters` and `view`, but update synchronously. Enforcing the
  // tonight/day exclusivity takes two calls from the same handler, and
  // reading React state there would give both the same pre-update value —
  // the second URL would overwrite the first with a stale field, silently
  // dropping a filter from a link that is the only way to share one.
  const filtersRef = useRef(filters);
  const viewRef = useRef(view);

  // One writer for the whole query string. `view` and the filters are two
  // independent things updating the same URL, so each must serialise from the
  // other's current value — building params from only one of them is how a
  // shared link silently loses the other.
  const pushUrl = useCallback(() => {
    const f = filtersRef.current;
    const params = new URLSearchParams();
    if (f.day !== 'any') params.set('day', f.day);
    if (f.q) params.set('q', f.q);
    if (f.tonight) params.set('tonight', '1');
    if (viewRef.current !== DEFAULT_VIEW) params.set('view', viewRef.current);
    router.replace(params.toString() ? `/?${params}` : '/', { scroll: false });
  }, [router]);

  const updateFilter = useCallback(
    (patch: Partial<FilterState>) => {
      filtersRef.current = { ...filtersRef.current, ...patch };
      setFilters(filtersRef.current);
      pushUrl();
    },
    [pushUrl]
  );

  const updateView = useCallback(
    (next: ViewMode) => {
      viewRef.current = next;
      setView(next);
      pushUrl();
    },
    [pushUrl]
  );

  const handleSelect = useCallback((id: string) => {
    setSelectedId(prev => (prev === id ? null : id));
  }, []);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {sweep && <HolidayBanner sweep={sweep} />}

      {/* Filter rail with mobile filter icon */}
      <div className="bg-bottle border-b border-line px-4 md:px-5 py-2.5 flex items-center gap-4 flex-shrink-0">
        <FilterRail
          day={filters.day}
          tonight={filters.tonight}
          within={within}
          q={filters.q}
          onDayChange={day => updateFilter({ day })}
          onTonightChange={tonight => updateFilter({ tonight })}
          onWithinChange={setWithin}
          onQChange={q => updateFilter({ q })}
        />
        <ViewModeToggle value={view} onChange={updateView} />
        <button
          onClick={() => setFilterSheetOpen(true)}
          aria-label="More filters"
          className="md:hidden ml-auto p-2 text-chalk-dim border border-line rounded-lg"
        >
          <SlidersHorizontal size={15} />
        </button>
      </div>

      {/* Mobile map/list toggle. Mobile has no room for Split, so a `split`
          view reads as `map` there — the map pane plus its bottom sheet.
          Tapping the already-active Map tab while the real view is `split`
          must be a no-op: `updateView('map')` would otherwise overwrite a
          desktop split default with `?view=map` in a link that gets shared. */}
      <MobileViewToggle
        value={view === 'list' ? 'list' : 'map'}
        onChange={v => updateView(v === 'map' && view === 'split' ? 'split' : v)}
      />

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Map — always mounted, even off-screen: unmounting re-initialises
            the Mapbox GL context and loses pin state on every toggle. Hidden
            (not removed) whenever List is the active view, mobile or desktop. */}
        <div className={['flex-1 relative', view === 'list' ? 'hidden' : 'flex'].join(' ')}>
          <MapView venues={venues} selectedId={selectedId} onSelect={handleSelect} />

          {/* Mobile bottom sheet — only relevant while the map pane is showing */}
          {view !== 'list' && (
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

        {/* Mobile full-screen list view */}
        {view === 'list' && (
          <div className="flex-1 overflow-hidden md:hidden">
            <ResultList venues={venues} selectedId={selectedId} onSelect={handleSelect} now={now} wide />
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

        {/* Desktop result list — 340px rail in Split, full width in List, absent in Map */}
        {(view === 'split' || view === 'list') && (
          <div className={['hidden md:flex', view === 'list' ? 'flex-1' : ''].filter(Boolean).join(' ')}>
            <ResultList
              venues={venues}
              selectedId={selectedId}
              onSelect={handleSelect}
              now={now}
              wide={view === 'list'}
            />
          </div>
        )}
      </div>

      {/* Mobile filter sheet (overlay) */}
      {filterSheetOpen && (
        <FilterSheet
          within={within}
          q={filters.q}
          onWithinChange={setWithin}
          onQChange={q => updateFilter({ q })}
          onClose={() => setFilterSheetOpen(false)}
        />
      )}
    </div>
  );
}
