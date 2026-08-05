'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import type { HolidaySweep } from '@/lib/holidaySweep';
import { formatShort, parseISODate } from '@/lib/dates';

interface Props {
  sweep: HolidaySweep;
}

/**
 * §7a's most visible accuracy claim: on a bank holiday, exactly how many of
 * the affected quizzes are on, how many are off, and how many nobody has
 * settled either way.
 *
 * The three-way split (rather than "N of M confirmed") is deliberate: it was
 * exactly this kind of collapsed number — cancelled quizzes counted as
 * "confirmed" alongside running ones — that made the old copy false. Every
 * number here means exactly one thing, so it cannot be misread as a claim
 * this component doesn't hold.
 *
 * Dismissal is in-memory only — a Phase-1 acceptance criterion is no browser
 * storage at all, so this deliberately returns on reload rather than
 * persisting a preference.
 */
export default function HolidayBanner({ sweep }: Props) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  const dateLabel = formatShort(parseISODate(sweep.date));

  return (
    <div className="flex items-center gap-3 border-b border-line bg-brass/10 px-4 md:px-5 py-2 text-[12px] text-chalk">
      <p className="flex-1">
        <strong className="font-semibold">{sweep.holidayName}</strong>
        {`, ${dateLabel} — ${sweep.on} on, ${sweep.off} off`}
        {sweep.unconfirmed > 0 && `, ${sweep.unconfirmed} unconfirmed`}
      </p>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss holiday notice"
        className="text-chalk-dim hover:text-chalk transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  );
}
