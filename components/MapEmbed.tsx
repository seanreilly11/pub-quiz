"use client";

import Map, { Marker } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";
import { CheckCircle, Globe } from "lucide-react";
import type { TriviaVenue } from "@/lib/types";

interface Props {
  venue: TriviaVenue;
}

/**
 * A small, static locator map for the full-listing page - one of the things
 * that sets the standalone page apart from the quick-view modal (which only
 * carries the "open in maps" links). Deliberately non-interactive
 * (`interactive={false}`): it's a picture with a pin, so on mobile it never
 * hijacks the page scroll the way a live pan/zoom map does. The real
 * interaction lives in the "Getting there" links directly below it.
 *
 * Reuses the same Mapbox token and dark style as the main map, so there is no
 * second provider, key, or bill.
 */
export default function MapEmbed({ venue }: Props) {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  // No token, no map - the "open in maps" links below still work, so degrade
  // to nothing rather than a broken grey box.
  if (!token) return null;

  const isConfirmed = venue.verification.source === "pub";
  const Icon = isConfirmed ? CheckCircle : Globe;

  return (
    <div className="h-40 lg:h-52 rounded-lg overflow-hidden border border-line">
      <Map
        mapboxAccessToken={token}
        initialViewState={{
          longitude: venue.lng,
          latitude: venue.lat,
          zoom: 14.5,
        }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="mapbox://styles/mapbox/dark-v11"
        interactive={false}
        attributionControl={false}
      >
        <Marker longitude={venue.lng} latitude={venue.lat} anchor="bottom">
          {/* Static twin of VenuePin - same teardrop, no button, since nothing
              here is clickable. */}
          <span
            className={[
              "flex items-center justify-center w-7 h-7 rounded-[50%_50%_50%_0] -rotate-45 border-0",
              isConfirmed ? "bg-confirmed" : "bg-website",
              "shadow-[0_2px_8px_rgba(0,0,0,0.5)]",
            ].join(" ")}
            aria-hidden="true"
          >
            <Icon size={12} strokeWidth={2.5} className="rotate-45 text-ink" />
          </span>
        </Marker>
      </Map>
    </div>
  );
}
