'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Map, { Marker, type MapRef } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import VenuePin from './VenuePin';
import ClusterPin from './ClusterPin';
import Legend from './Legend';
import { DEFAULT_VIEWPORT, type Viewport } from '@/lib/viewport';
import { clusterVenues, spreadCoincident, type Bounds, type MapItem } from '@/lib/cluster';
import type { VenueWithDistance } from '@/lib/data';

const LONDON_CENTER = { longitude: DEFAULT_VIEWPORT.lng, latitude: DEFAULT_VIEWPORT.lat };

interface Props {
  venues: VenueWithDistance[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Fires on load and on every onMoveEnd with the map's own centre/zoom and
   *  its real bounds (not the Mercator approximation — the map can measure
   *  itself once it's live). The parent uses this to keep the URL and the
   *  venue query in sync with where the map actually is. */
  onViewportChange?: (viewport: Viewport, bounds: Bounds) => void;
}

/** The clustering source of truth — kept distinct from the lib `Viewport`
 *  (lat/lng/zoom) because supercluster wants a bbox, not a centre point. */
type ClusterViewport = { bounds: Bounds; zoom: number };

/**
 * The rest of the codebase leans on Tailwind's `motion-safe:` variant (see
 * VenuePin, globals.css) because everything it animates is a CSS transition.
 * A cluster tap drives the camera through mapbox-gl's imperative
 * easeTo/jumpTo instead, so there's no CSS transition to gate — this reads
 * the same `prefers-reduced-motion` media feature directly.
 */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function MapView({ venues, selectedId, onSelect, onViewportChange }: Props) {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const mapRef = useRef<MapRef>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<ClusterViewport | null>(null);

  // The map stays mounted across Map/Split/List so pin state survives view
  // changes, but that means this pane's *width* is no longer fixed — Split
  // has a 340px rail beside it, Map doesn't. Neither mapbox-gl nor
  // react-map-gl resizes the GL canvas when its container resizes (both only
  // wire `window`'s resize event), so without this the canvas keeps its old
  // pixel size: a blank strip after the rail disappears, a clipped,
  // off-centre map after it reappears. A ResizeObserver on the container
  // (rather than an effect keyed on the view prop in HomeClient) catches any
  // width change this pane is subjected to, not only the one that exposed
  // the bug, and keeps the fix local to the component that owns the map.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      mapRef.current?.resize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Supercluster needs to know what's on screen before it can group
  // anything; seeded on the map's first onLoad and kept current on every
  // onMoveEnd (pan, zoom, or programmatic jump) so clusters recompute for
  // the new viewport.
  const updateViewport = useCallback(() => {
    const map = mapRef.current?.getMap();
    const bounds = map?.getBounds();
    if (!map || !bounds) return;
    // LngLatBounds#toArray() is [[west, south], [east, north]] (checked
    // against mapbox-gl's own type declarations and doc examples, not
    // assumed) — .flat() gives exactly the [w, s, e, n] clusterVenues wants.
    const boundsArr = bounds.toArray().flat() as Bounds;
    const zoom = map.getZoom();
    setViewport({ bounds: boundsArr, zoom });

    // The map's own getCenter()/getBounds() are authoritative once it's
    // live — boundsFromViewport's Mercator approximation exists only for
    // the server, which has no window to measure against.
    if (onViewportChange) {
      const center = map.getCenter();
      onViewportChange({ lat: center.lat, lng: center.lng, zoom }, boundsArr);
    }
  }, [onViewportChange]);

  const handleClusterClick = useCallback((cluster: Extract<MapItem, { kind: 'cluster' }>) => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const target = { center: [cluster.lng, cluster.lat] as [number, number], zoom: cluster.expansionZoom };
    if (prefersReducedMotion()) {
      map.jumpTo(target);
    } else {
      map.easeTo(target);
    }
  }, []);

  // Before the first onLoad there's no viewport to cluster against. Showing
  // every venue unclustered for that first moment beats showing nothing —
  // a blank map reads as broken, a momentarily busy one doesn't.
  // Memoised on the two things it actually depends on: clusterVenues builds a
  // fresh supercluster index every call, and without this a selection change —
  // which touches no venue and no viewport — would rebuild it.
  const items: MapItem[] = useMemo(() => {
    const grouped = viewport
      ? clusterVenues(venues, viewport.bounds, viewport.zoom)
      : venues.map(v => ({ kind: 'venue' as const, id: v.id, lat: v.lat, lng: v.lng, venue: v }));
    // Above supercluster's maxZoom nothing groups, so a pub running two
    // quizzes would draw both pins on the same point with one unreachable
    // underneath the other.
    return spreadCoincident(grouped);
  }, [venues, viewport]);

  // A selected venue's neighbours can pull it into a cluster. clusterVenues
  // stays pure and ignorant of selection (it's tested standalone, see
  // lib/cluster.ts), so rather than teaching it about UI state, overlay the
  // selected venue's own pin whenever it isn't already rendered as a leaf.
  // The cluster keeps its honest count; the extra pin just gives the card's
  // cross-highlight something to land on.
  const selectedVenue = selectedId ? (venues.find(v => v.id === selectedId) ?? null) : null;
  const selectedIsLeaf = items.some(item => item.kind === 'venue' && item.id === selectedId);

  return (
    <div ref={containerRef} className="relative flex-1 overflow-hidden">
      <Map
        ref={mapRef}
        mapboxAccessToken={token}
        initialViewState={{ ...LONDON_CENTER, zoom: 13 }}
        style={{ width: '100%', height: '100%' }}
        mapStyle="mapbox://styles/mapbox/dark-v11"
        onLoad={updateViewport}
        onMoveEnd={updateViewport}
      >
        {items.map(item =>
          item.kind === 'venue' ? (
            <Marker key={item.id} longitude={item.lng} latitude={item.lat} anchor="bottom">
              <VenuePin
                venue={item.venue}
                selected={item.id === selectedId}
                onClick={() => onSelect(item.id)}
              />
            </Marker>
          ) : (
            <Marker key={item.id} longitude={item.lng} latitude={item.lat} anchor="bottom">
              <ClusterPin count={item.count} onClick={() => handleClusterClick(item)} />
            </Marker>
          )
        )}
        {selectedVenue && !selectedIsLeaf && (
          <Marker
            key={`selected-${selectedVenue.id}`}
            longitude={selectedVenue.lng}
            latitude={selectedVenue.lat}
            anchor="bottom"
          >
            <VenuePin venue={selectedVenue} selected={true} onClick={() => onSelect(selectedVenue.id)} />
          </Marker>
        )}
      </Map>
      <Legend />
    </div>
  );
}
