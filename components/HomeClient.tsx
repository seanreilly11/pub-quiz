"use client";

import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import FilterRail from "./FilterRail";
import FilterSheet from "./FilterSheet";
import MobileViewToggle from "./MobileViewToggle";
import ViewModeToggle from "./ViewModeToggle";
import MobileBottomSheet from "./MobileBottomSheet";
import MapView from "./MapView";
import ResultList from "./ResultList";
import ListingDetail from "./ListingDetail";
import HolidayBanner from "./HolidayBanner";
import ZoomPrompt from "./ZoomPrompt";
import CoverageRequest from "./CoverageRequest";
import NearMeButton from "./NearMeButton";
import PostcodeSearch from "./PostcodeSearch";
import { getVenues, coverageBounds } from "@/lib/data";
import { holidaySweep } from "@/lib/holidaySweep";
import { useMounted } from "@/lib/useMounted";
import type { FilterState } from "@/lib/types";
import { DEFAULT_VIEW, type ViewMode } from "@/lib/viewMode";
import {
  DEFAULT_VIEWPORT,
  MIN_QUERY_ZOOM,
  boundsFromViewport,
  boundsIntersect,
  serialiseViewport,
  type Viewport,
} from "@/lib/viewport";
import type { Bounds } from "@/lib/cluster";

interface Props {
  initialFilters: FilterState;
  /** ISO timestamp from the server render. See the `now` note below. */
  serverNow: string;
  initialView: ViewMode;
  initialViewport: Viewport;
}

/** Compared on the *serialised* form, not on raw floats.
 *
 *  What goes in the URL is rounded to 4dp, so a camera sitting at
 *  51.51400001 is byte-identical to the default once written - but a raw
 *  float comparison calls it different and writes it out anyway, putting the
 *  default viewport in the URL, which is the one thing this check exists to
 *  prevent. Compare what actually gets serialised. */
function isDefaultViewport(v: Viewport): boolean {
  const a = serialiseViewport(v);
  const b = serialiseViewport(DEFAULT_VIEWPORT);
  return a.lat === b.lat && a.lng === b.lng && a.zoom === b.zoom;
}

/** §6's two guard states, distinct from the ordinary "in coverage, filters
 *  exclude everything" case ResultList already handles on its own. */
type EmptyReason = "zoomedOut" | "uncovered" | null;

/** Mirrors ResultList's own outer shell (width, border, background) so
 *  ZoomPrompt/CoverageRequest can drop into the same rail/full-list slot
 *  ResultList normally occupies. Kept out of ResultList itself: which pane
 *  to show is HomeClient's call (it owns the viewport and the query), not
 *  something a card-list renderer should need to know about. */
function ResultsFrame({
  wide,
  children,
}: {
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={[
        "w-full bg-bottle md:border-l border-line flex flex-col overflow-hidden flex-shrink-0",
        wide ? "md:flex-1" : "md:w-[340px]",
      ].join(" ")}
    >
      <div className="flex-1 overflow-y-auto p-2 flex flex-col">{children}</div>
    </div>
  );
}

export default function HomeClient({
  initialFilters,
  serverNow,
  initialView,
  initialViewport,
}: Props) {
  const router = useRouter();
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>(initialView);
  const [viewport, setViewport] = useState<Viewport>(initialViewport);
  // The map hasn't reported its own bounds until its first onLoad. Null here
  // means "no real bounds yet", not "empty bounds" - see the fallback below.
  const [mapBounds, setMapBounds] = useState<Bounds | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  // §7's "near me": the user's real location once Near Me resolves, kept
  // separate from `viewport` because a later pan must not silently swap
  // distances back to reading from the map centre - see `handleNearMe`.
  // Null until then, so `origin` below falls back to the map centre exactly
  // as it always did. §11 forbids browser storage, so this lives in memory
  // only: a fresh load asks again rather than remembering the grant - that
  // is expected, not a bug to "fix" with localStorage.
  const [userOrigin, setUserOrigin] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  // A fresh object per Near Me click (never mutated) so MapView's flyTo
  // effect, keyed on this reference, fires again even for a repeated click
  // to the same resolved position.
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number } | null>(null);

  // Before hydration, use the server's clock so the markup React hydrates
  // against is byte-identical to what the server sent. After mount, switch to
  // the live client clock so the tonight filter stays honest past midnight.
  const mounted = useMounted();
  const now = mounted ? new Date() : new Date(serverNow);
  // The server has no window to measure a real bbox with, and the client's
  // first paint happens before Mapbox has loaded - in both cases `mapBounds`
  // is still null. Falling back to the Mercator approximation there (rather
  // than an empty bounds) is what keeps a crawler and the first paint from
  // seeing zero venues; MapView overwrites it with the map's real
  // `getBounds()` on its first onLoad. Nominal 1280x800 mirrors the values
  // baked into `boundsFromViewport`'s own doc example.
  const bounds = mapBounds ?? boundsFromViewport(viewport, 1280, 800);

  // §6's two guard states. Below MIN_QUERY_ZOOM the bbox would ask for every
  // venue on Earth, so the query is skipped outright - not run and then
  // discarded - which is why `venues` short-circuits to `[]` rather than
  // gating only the render. At or above it, a viewport outside the dataset's
  // own (padded) footprint means "we don't cover here" rather than "nothing
  // matches the filters": two states an empty venue array can't tell apart
  // on its own, so `emptyReason` carries which one applies, if either.
  const belowMinZoom = viewport.zoom < MIN_QUERY_ZOOM;
  // Judged on the bbox, not the centre point. A viewport straddling the edge
  // of coverage has venues in view, and testing only its centre showed pins on
  // the map with "No quizzes here yet" printed beside them - 147 such centres
  // exist over London at zoom 13 alone.
  const withinCoverage = boundsIntersect(bounds, coverageBounds());
  const emptyReason: EmptyReason = belowMinZoom
    ? "zoomedOut"
    : withinCoverage
      ? null
      : "uncovered";

  // Near Me's whole point: once resolved, cards read distance from where the
  // user actually is, not from wherever the map happens to be centred.
  const origin = userOrigin ?? viewport;
  const venues = belowMinZoom
    ? []
    : getVenues({ ...filters, bounds, origin }, now);
  const sweep = holidaySweep(now);
  const selectedVenue = venues.find((v) => v.id === selectedId) ?? null;
  const resultsContent =
    emptyReason === "zoomedOut" ? (
      <ZoomPrompt />
    ) : emptyReason === "uncovered" ? (
      <CoverageRequest />
    ) : null;

  // Mirror `filters`, `view` and `viewport`, but update synchronously.
  // Enforcing the tonight/day exclusivity takes two calls from the same
  // handler, and reading React state there would give both the same
  // pre-update value - the second URL would overwrite the first with a stale
  // field, silently dropping a filter from a link that is the only way to
  // share one. The viewport is a third independent writer of the same query
  // string, so it needs the same treatment.
  const filtersRef = useRef(filters);
  const viewRef = useRef(view);
  const viewportRef = useRef(viewport);

  // One writer for the whole query string. Filters, view and viewport are
  // three independent things updating the same URL, so each must serialise
  // from the others' current values - building params from only one is how a
  // shared link silently loses the rest.
  const pushUrl = useCallback(() => {
    const f = filtersRef.current;
    const params = new URLSearchParams();
    if (f.day !== "any") params.set("day", f.day);
    if (f.q) params.set("q", f.q);
    if (f.tonight) params.set("tonight", "1");
    if (viewRef.current !== DEFAULT_VIEW) params.set("view", viewRef.current);
    // `?lat=51.514&lng=-0.09&zoom=13` on every first load makes every shared
    // link longer and says nothing, so the default viewport stays out of it.
    if (!isDefaultViewport(viewportRef.current)) {
      const { lat, lng, zoom } = serialiseViewport(viewportRef.current);
      params.set("lat", lat);
      params.set("lng", lng);
      params.set("zoom", zoom);
    }
    router.replace(params.toString() ? `/?${params}` : "/", { scroll: false });
  }, [router]);

  const updateFilter = useCallback(
    (patch: Partial<FilterState>) => {
      filtersRef.current = { ...filtersRef.current, ...patch };
      setFilters(filtersRef.current);
      pushUrl();
    },
    [pushUrl],
  );

  const updateView = useCallback(
    (next: ViewMode) => {
      viewRef.current = next;
      setView(next);
      pushUrl();
    },
    [pushUrl],
  );

  const handleSelect = useCallback((id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  // The map's own report of where it is. `onMoveEnd` already only fires once
  // movement has stopped (not on every intermediate frame of a drag or a
  // fly-to), so this needs no extra throttling on top.
  const handleViewportChange = useCallback(
    (v: Viewport, b: Bounds) => {
      viewportRef.current = v;
      setViewport(v);
      // Bounds reported while the map pane is `display:none` (List view) are
      // a lie: a 0x0 container makes mapbox-gl fall back to a hard-coded
      // 400x300 box rather than degenerating, and reporting that upward cut
      // List view from 17 venues to 3. Map#resize() also fires `moveend`, so
      // the Split->List toggle hit the same path. The centre and zoom are
      // still true - only the extent is meaningless - so keep those and let
      // `bounds` fall back to the Mercator approximation, which at least
      // describes a viewport someone could actually be looking at.
      if (viewRef.current !== "list") setMapBounds(b);
      pushUrl();
    },
    [pushUrl],
  );

  // NearMeButton only ever calls this once geolocation has actually
  // resolved - see its own doc comment for why the button itself never
  // touches the viewport on a denial. Sets the viewport AND the distance
  // origin together (§7): reading `viewportRef.current.zoom` rather than
  // the `zoom` from render scope keeps this correct even though the
  // callback is memoised once, the same reasoning as `filtersRef` etc. above.
  // `origin`, unlike `viewport`, is never reset by a later pan - that
  // persistence for the rest of the session is the point of keeping it in
  // its own state rather than folding it into `viewport`.
  const handleNearMe = useCallback(
    (lat: number, lng: number) => {
      const next: Viewport = { lat, lng, zoom: viewportRef.current.zoom };
      viewportRef.current = next;
      setViewport(next);
      // Real bounds for this position aren't known until the map's own
      // onMoveEnd fires (triggered by MapView's flyTo effect settling) and
      // reports them - same fallback-to-Mercator-approximation gap as the
      // very first paint, closed the same way.
      setMapBounds(null);
      setUserOrigin({ lat, lng });
      setFlyTo({ lat, lng });
      pushUrl();
    },
    [pushUrl],
  );

  // The rail (Split), the full-width panel (List) and the mobile bottom
  // sheet all show the same thing: the venue list, unless a guard state
  // pre-empts it. Centralised here so all three slots agree, rather than
  // repeating the same three-way branch at each call site.
  function renderResultsArea(wide: boolean) {
    if (resultsContent)
      return <ResultsFrame wide={wide}>{resultsContent}</ResultsFrame>;
    return (
      <ResultList
        venues={venues}
        selectedId={selectedId}
        onSelect={handleSelect}
        now={now}
        wide={wide}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {sweep && <HolidayBanner sweep={sweep} />}

      {/* Filter rail with mobile filter icon */}
      <div className="bg-bottle border-b border-line px-4 md:px-5 py-2.5 flex items-center gap-4 flex-shrink-0">
        <FilterRail
          day={filters.day}
          tonight={filters.tonight}
          q={filters.q}
          onDayChange={(day) => updateFilter({ day })}
          onTonightChange={(tonight) => updateFilter({ tonight })}
          onQChange={(q) => updateFilter({ q })}
        />
        <PostcodeSearch onLocate={handleNearMe} />
        <NearMeButton onLocate={handleNearMe} />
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
          view reads as `map` there - the map pane plus its bottom sheet.
          Tapping the already-active Map tab while the real view is `split`
          must be a no-op: `updateView('map')` would otherwise overwrite a
          desktop split default with `?view=map` in a link that gets shared. */}
      <MobileViewToggle
        value={view === "list" ? "list" : "map"}
        onChange={(v) =>
          updateView(v === "map" && view === "split" ? "split" : v)
        }
      />

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Map - always mounted, even off-screen: unmounting re-initialises
            the Mapbox GL context and loses pin state on every toggle. Hidden
            (not removed) whenever List is the active view, mobile or desktop. */}
        <div
          className={[
            "flex-1 relative",
            view === "list" ? "hidden" : "flex",
          ].join(" ")}
        >
          <MapView
            venues={venues}
            selectedId={selectedId}
            onSelect={handleSelect}
            initialViewport={initialViewport}
            onViewportChange={handleViewportChange}
            flyTo={flyTo}
          />

          {/* Pure Map view has no result rail to carry the zoom/coverage
              message, so it needs its own overlay. Desktop only: mobile's
              Map view already surfaces the same message through the bottom
              sheet's peek line just below. */}
          {view === "map" && resultsContent && (
            <div className="hidden md:flex absolute inset-0 z-10 items-center justify-center p-6">
              <div className="max-w-xs w-full bg-bottle/95 backdrop-blur-sm border border-line rounded-lg p-4">
                {resultsContent}
              </div>
            </div>
          )}

          {/* Mobile bottom sheet - only relevant while the map pane is showing */}
          {view !== "list" && (
            <MobileBottomSheet
              peekContent={
                emptyReason === "zoomedOut" ? (
                  <p className="text-[12px] text-chalk-dim py-1">
                    Too zoomed out for quizzes - zoom in on the map
                  </p>
                ) : emptyReason === "uncovered" ? (
                  <p className="text-[12px] text-chalk-dim py-1">
                    We don&apos;t cover this area yet - drag up to let us know
                  </p>
                ) : (
                  <p className="text-[12px] text-chalk-dim py-1">
                    <strong className="text-chalk">{venues.length}</strong>{" "}
                    quizzes nearby - drag up to see all
                  </p>
                )
              }
            >
              {resultsContent ?? (
                <ResultList
                  venues={venues}
                  selectedId={selectedId}
                  onSelect={handleSelect}
                  now={now}
                />
              )}
            </MobileBottomSheet>
          )}
        </div>

        {/* Mobile full-screen list view */}
        {view === "list" && (
          <div className="flex-1 overflow-hidden md:hidden">
            {renderResultsArea(true)}
          </div>
        )}

        {/* Listing detail - full-screen sheet on mobile, side panel on desktop */}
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

        {/* Desktop result list - 340px rail in Split, full width in List, absent in Map */}
        {(view === "split" || view === "list") && (
          <div
            className={["hidden md:flex", view === "list" ? "flex-1" : ""]
              .filter(Boolean)
              .join(" ")}
          >
            {renderResultsArea(view === "list")}
          </div>
        )}
      </div>

      {/* Mobile filter sheet (overlay) */}
      {filterSheetOpen && (
        <FilterSheet
          q={filters.q}
          onQChange={(q) => updateFilter({ q })}
          onClose={() => setFilterSheetOpen(false)}
        />
      )}
    </div>
  );
}
