'use client';

import { useEffect, useRef } from 'react';
import Map, { Marker, type MapRef } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import VenuePin from './VenuePin';
import Legend from './Legend';
import { USER_LAT, USER_LNG } from '@/lib/geo';
import type { VenueWithDistance } from '@/lib/data';

const LONDON_CENTER = { longitude: USER_LNG, latitude: USER_LAT };

interface Props {
  venues: VenueWithDistance[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function MapView({ venues, selectedId, onSelect }: Props) {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const mapRef = useRef<MapRef>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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

  return (
    <div ref={containerRef} className="relative flex-1 overflow-hidden">
      <Map
        ref={mapRef}
        mapboxAccessToken={token}
        initialViewState={{ ...LONDON_CENTER, zoom: 13 }}
        style={{ width: '100%', height: '100%' }}
        mapStyle="mapbox://styles/mapbox/dark-v11"
      >
        {venues.map(venue => (
          <Marker
            key={venue.id}
            longitude={venue.lng}
            latitude={venue.lat}
            anchor="bottom"
          >
            <VenuePin
              venue={venue}
              selected={venue.id === selectedId}
              onClick={() => onSelect(venue.id)}
            />
          </Marker>
        ))}
      </Map>
      <Legend />
    </div>
  );
}
