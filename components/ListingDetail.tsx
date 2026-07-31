'use client';

import { X, Globe } from 'lucide-react';
import TrustStamp from './TrustStamp';
import VerificationTrail from './VerificationTrail';
import ExceptionNotice from './ExceptionNotice';
import FactValue from './FactValue';
import { nextOccurrence } from '@/lib/occurrence';
import { useMounted } from '@/lib/useMounted';
import { formatShort } from '@/lib/dates';
import { formatAddress } from '@/lib/address';
import { confirmationState } from '@/lib/trust';
import type { TriviaVenue } from '@/lib/types';
import { DAY_FULL } from '@/lib/days';

interface Field { label: string; value: string | null; accent?: boolean }

interface Props {
  venue: TriviaVenue;
  distanceMiles: number;
  onClose: () => void;
}

export default function ListingDetail({ venue, distanceMiles, onClose }: Props) {
  // The occurrence stays behind useMounted: a static page must not bake in a
  // date, and "On tonight" is wrong within a day of being written.
  const mounted = useMounted();
  const occurrence = mounted ? nextOccurrence(venue, new Date()) : null;

  // Freshness does not. Deferring it meant the server HTML fell back to
  // 'fresh', serving — and indexing — a sixteen-month-old confirmation as
  // freshly checked. It only needs month-level accuracy, so a build-time
  // value stays right far longer than the rebuild cadence.
  const trust = confirmationState(venue.verification, new Date());

  const domain = new URL(venue.websiteUrl).hostname.replace('www.', '');

  const fields: Field[] = [
    { label: 'Night', value: DAY_FULL[venue.day] },
    { label: 'Starts', value: venue.startTime },
    { label: 'Entry', value: venue.entryFeeRaw, accent: true },
    { label: 'Frequency', value: venue.frequency },
    { label: 'Host', value: venue.host },
    { label: 'Booking', value:
        venue.bookingRequired === null ? null
        : venue.bookingRequired ? 'Required' : 'Not required' },
  ];

  return (
    <div className="relative flex flex-col h-full bg-bottle">
      <div className="flex-1 overflow-y-auto p-5 scrollbar-green">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 w-7 h-7 rounded-full bg-bottle2 border border-line flex items-center justify-center text-chalk-dim hover:text-chalk transition-colors"
        >
          <X size={12} />
        </button>

        <h1 className="font-display text-[22px] font-semibold text-chalk pr-8 mb-1">
          {venue.name}
        </h1>
        {/* Full address, not street + area: §7a requires a shared link to be
            unambiguous, and two same-named pubs in one area are only really
            separated by the postcode. */}
        <p className="text-[12px] text-chalk-dim mb-4">
          {formatAddress(venue)} · {distanceMiles.toFixed(1)} miles away
        </p>

        {occurrence && (
          <div className="mb-4 flex flex-col gap-2">
            <p className="text-[13px] font-semibold text-brass">
              {occurrence.isTonight
                ? `On tonight · ${occurrence.time}`
                : `Next quiz: ${formatShort(occurrence.date)}, ${occurrence.time}`}
            </p>
            {occurrence.overlay && <ExceptionNotice occurrence={occurrence.overlay} />}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 mb-4">
          {fields.map(f => (
            <div key={f.label} className="bg-ink rounded-lg px-3 py-2.5">
              <p className="font-display text-[9px] tracking-[1.5px] uppercase text-chalk-dim mb-1">
                {f.label}
              </p>
              <FactValue label={f.label} value={f.value} accent={f.accent} />
            </div>
          ))}
        </div>

        {venue.generalNotes !== null && (
          <div className="border-l-2 border-brass bg-ink rounded-r-lg px-3 py-2.5 mb-4 text-[12px] text-chalk-dim leading-relaxed">
            {venue.generalNotes}
          </div>
        )}

        <TrustStamp verification={venue.verification} age={trust.age} />

        <div className="mt-5 mb-4">
          <VerificationTrail verification={venue.verification} domain={domain} />
        </div>

        <a
          href={venue.websiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 w-full py-3 bg-brass text-ink font-semibold text-[14px] rounded-lg hover:bg-brass-soft transition-colors"
        >
          <Globe size={14} />
          Visit their website
        </a>
      </div>
    </div>
  );
}
