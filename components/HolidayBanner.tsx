'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import type { HolidaySweep } from '@/lib/holidaySweep';

interface Props {
  sweep: HolidaySweep;
}

/**
 * §7a's most visible accuracy claim: on a bank holiday, how many of the
 * affected quizzes we have actually confirmed.
 *
 * Dismissal is in-memory only — a Phase-1 acceptance criterion is no browser
 * storage at all, so this deliberately returns on reload rather than
 * persisting a preference.
 */
export default function HolidayBanner({ sweep }: Props) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="flex items-center gap-3 border-b border-line bg-brass/10 px-4 md:px-5 py-2 text-[12px] text-chalk">
      <p className="flex-1">
        <strong className="font-semibold">{sweep.holidayName}</strong>
        {' — '}
        {sweep.confirmed} of {sweep.affected} affected {sweep.affected === 1 ? 'quiz' : 'quizzes'} confirmed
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
