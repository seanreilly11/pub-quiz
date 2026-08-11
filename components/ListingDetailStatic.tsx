"use client";

import ListingDetail from "./ListingDetail";
import type { TriviaVenue } from "@/lib/types";
import type { NearestStation } from "@/lib/tubeStations";

interface Props {
  venue: TriviaVenue;
  distanceMiles: number;
  /** The same instant the page used for its JSON-LD, so the visible page and
   *  the structured data can never name different dates. */
  now: Date;
  /** Nearest tube, resolved on the server so the station table never ships to
   *  the client bundle. */
  nearestTube: NearestStation | null;
}

/** Server-page wrapper around ListingDetail. `onClose` is omitted - there is
 *  nothing to close on a standalone page, and a no-op handler used to leave a
 *  focusable but functionless "Close" button in the page. showPermalink is
 *  off here too: on the listing page itself, a link to the page you're
 *  already on is a self-link, not an internal link. */
export default function ListingDetailStatic({
  venue,
  distanceMiles,
  now,
  nearestTube,
}: Props) {
  return (
    <ListingDetail
      venue={venue}
      distanceMiles={distanceMiles}
      showPermalink={false}
      now={now}
      fullPage
      nearestTube={nearestTube}
    />
  );
}
