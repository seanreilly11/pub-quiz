'use client';

import ListingDetail from './ListingDetail';
import type { TriviaVenue } from '@/lib/types';

interface Props {
  venue: TriviaVenue;
  distanceMiles: number;
  /** The same instant the page used for its JSON-LD, so the visible page and
   *  the structured data can never name different dates. */
  now: Date;
}

/** Server-page wrapper around ListingDetail — supplies a no-op onClose so
 *  the server component never passes a function prop across the boundary.
 *  showPermalink is off here: on the listing page itself, a link to the
 *  page you're already on is a self-link, not an internal link. */
export default function ListingDetailStatic({ venue, distanceMiles, now }: Props) {
  return (
    <ListingDetail
      venue={venue}
      distanceMiles={distanceMiles}
      onClose={() => {}}
      showPermalink={false}
      now={now}
    />
  );
}
