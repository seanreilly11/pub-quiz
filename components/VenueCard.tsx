'use client';

import TrustPill from './TrustPill';
import OccurrenceLabel from './OccurrenceLabel';
import type { VenueWithDistance } from '@/lib/data';
import { DAY_LABELS } from '@/lib/days';
import { formatBadgeDate, confirmationState } from '@/lib/trust';
import { useMounted } from '@/lib/useMounted';

interface Props {
  venue: VenueWithDistance;
  selected: boolean;
  onClick: () => void;
  /** Escalate to street + area when this venue's name collides with another
   *  name visible in the same result set — see ResultList. */
  showStreet?: boolean;
}

export default function VenueCard({ venue, selected, onClick, showStreet = false }: Props) {
  // Freshness is time-dependent, exactly like OccurrenceLabel's occurrence —
  // compute it only after mount so a static render never bakes in an age.
  const mounted = useMounted();
  const trust = mounted ? confirmationState(venue.verification, new Date()) : null;

  return (
    <button
      onClick={onClick}
      className={[
        'w-full text-left bg-ink rounded-xl p-3 border transition-all cursor-pointer',
        selected
          ? 'border-confirmed bg-confirmed/5'
          : 'border-line hover:border-brass/30 hover:bg-[#162018]',
      ].join(' ')}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="text-sm font-semibold text-chalk leading-snug">{venue.name}</div>
          <div className="text-[11px] text-chalk-dim mt-0.5">
            {showStreet ? `${venue.street}, ${venue.area}` : venue.area}
          </div>
        </div>
        <TrustPill
          source={venue.verification.source}
          date={
            formatBadgeDate(
              venue.verification.source === 'pub'
                ? venue.verification.confirmedDate
                : venue.verification.foundDate
            )!
          }
          age={trust?.age}
        />
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-chalk-dim flex-wrap">
        <OccurrenceLabel venue={venue} />
        <span className="text-line">·</span>
        <span>{DAY_LABELS[venue.day]} {venue.startTime}</span>
        <span className="text-line">·</span>
        <span>{venue._distanceMiles.toFixed(1)} mi</span>
        <span className="text-line">·</span>
        <span className="text-brass font-medium">{venue.entryFeeRaw}</span>
      </div>
    </button>
  );
}
