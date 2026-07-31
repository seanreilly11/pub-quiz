'use client';

import { nextOccurrence } from '@/lib/occurrence';
import { useMounted } from '@/lib/useMounted';
import { DAY_FULL } from '@/lib/days';
import type { TriviaVenue } from '@/lib/types';

interface Props {
  venue: TriviaVenue;
}

/** Renders the venue's next actual date. The label depends on "now", so it is
 *  computed after mount — this keeps statically generated listing pages from
 *  freezing a label at build time, and avoids a hydration mismatch when a page
 *  load straddles midnight. */
export default function OccurrenceLabel({ venue }: Props) {
  const mounted = useMounted();
  const occurrence = mounted ? nextOccurrence(venue, new Date()) : null;

  // Pre-mount fallback: the pattern, which is true regardless of the date.
  if (!occurrence) {
    return (
      <span className="text-[11px] text-chalk-dim">
        {DAY_FULL[venue.day]}s · {venue.frequency}
      </span>
    );
  }

  return (
    <span
      className={[
        'text-[11px] font-medium',
        occurrence.isTonight ? 'text-brass' : 'text-chalk-dim',
      ].join(' ')}
    >
      {occurrence.label}
    </span>
  );
}
