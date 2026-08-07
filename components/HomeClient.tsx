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
import { DEFAULT_VIEWPORT, boundsFromViewport, serialiseViewport, type Viewport } from '@/lib/viewport';
import type { Bounds } from '@/lib/cluster';

interface Props {
  initialFilters: FilterState;
  /** ISO timestamp from the server render. See the `now` note below. */
  serverNow: string;
  initialView: ViewMode;
  initialViewport: Viewport;
}

/** Compared field-by-field, not by reference: `initialViewport` is a fresh
 *  object built from parsed query params, never the `DEFAULT_VIEWPORT`
 *  constant itself. */
function isDefaultViewport(v: Viewport): boolean {
  return v.lat === DEFAULT_VIEWPORT.lat && v.lng === DEFAULT_VIEWPORT.lng && v.zoom === DEFAULT_VIEWPORT.zoom;
}

export default function HomeClient({ initialFilters, serverNow, initialView, initialViewport }: Props) {
  const router = useRouter();
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>(initialView);
  const [viewport, setViewport] = useState<Viewport>(initialViewport);
  // The map hasn't reported its own bounds until its first onLoad. Null here
  // means "no real bounds yet", not "empty bounds" — see the fallback below.
  const [mapBounds, setMapBounds] = useState<Bounds | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Before hydration, use the server's clock so the markup React hydrates
  // against is byte-identical to what the server sent. After mount, switch to
  // the live client clock so the tonight filter stays honest past midnight.
  const mounted = useMounted();
  const now = mounted ? new Date() : new Date(serverNow);
  // The server has no window to measure a real bbox with, and the client's
  // first paint happens before Mapbox has loaded — in both cases `mapBounds`
  // is still null. Falling back to the Mercator approximation there (rather
  // than an empty bounds) is what keeps a crawler and the first paint from
  // seeing zero venues; MapView overwrites it with the map's real
  // `getBounds()` on its first onLoad. Nominal 1280x800 mirrors the values
  // baked into `boundsFromViewport`'s own doc example.
  const bounds = mapBounds ?? boundsFromViewport(viewport, 1280, 800);
  const venues = getVenues({ ...filters, bounds, origin: viewport }, now);
  const sweep = holidaySweep(now);
  const selectedVenue = venues.find(v => v.id === selectedId) ?? null;

  // Mirror `filters`, `view` and `viewport`, but update synchronously.
  // Enforcing the tonight/day exclusivity takes two calls from the same
  // handler, and reading React state there would give both the same
  // pre-update value — the second URL would overwrite the first with a stale
  // field, silently dropping a filter from a link that is the only way to
  // share one. The viewport is a third independent writer of the same query
  // string, so it needs the same treatment.
  const filtersRef = useRef(filters);
  const viewRef = useRef(view);
  const viewportRef = useRef(viewport);

  // One writer for the whole query string. Filters, view and viewport are
  // three independent things updating the same URL, so each must serialise
  // from the others' current values — building params from only one is how a
  // shared link silently loses the rest.
  const pushUrl = useCallback(() => {
    const f = filtersRef.current;
    const params = new URLSearchParams();
    if (f.day !== 'any') params.set('day', f.day);
    if (f.q) params.set('q', f.q);
    if (f.tonight) params.set('tonight', '1');
    if (viewRef.current !== DEFAULT_VIEW) params.set('view', viewRef.current);
    // `?lat=51.514&lng=-0.09&zoom=13` on every first load makes every shared
    // link longer and says nothing, so the default viewport stays out of it.
    if (!isDefaultViewport(viewportRef.current)) {
      const { lat, lng, zoom } = serialiseViewport(viewportRef.current);
      params.set('lat', lat);
      params.set('lng', lng);
      params.set('zoom', zoom);
    }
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

  // The map's own report of where it is. `onMoveEnd` already only fires once
  // movement has stopped (not on every intermediate frame of a drag or a
  // fly-to), so this needs no extra throttling on top.
  const handleViewportChange = useCallback(
    (v: Viewport, b: Bounds) => {
      viewportRef.current = v;
      setViewport(v);
      setMapBounds(b);
      pushUrl();
    },
    [pushUrl]
  );

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {sweep && <HolidayBanner sweep={sweep} />}

      {/* Filter rail with mobile filter icon */}
      <div className="bg-bottle border-b border-line px-4 md:px-5 py-2.5 flex items-center gap-4 flex-shrink-0">
        <FilterRail
          day={filters.day}
          tonight={filters.tonight}
          q={filters.q}
          onDayChange={day => updateFilter({ day })}
          onTonightChange={tonight => updateFilter({ tonight })}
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
          <MapView
            venues={venues}
            selectedId={selectedId}
            onSelect={handleSelect}
            onViewportChange={handleViewportChange}
          />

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
          q={filters.q}
          onQChange={q => updateFilter({ q })}
          onClose={() => setFilterSheetOpen(false)}
        />
      )}
    </div>
  );
}
