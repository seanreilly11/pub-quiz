'use client';

import DayChips from './DayChips';
import SearchBox from './SearchBox';
import type { DayKey } from '@/lib/types';

interface Props {
  days: DayKey[];
  tonight: boolean;
  q: string;
  onDaysChange: (days: DayKey[]) => void;
  onTonightChange: (tonight: boolean) => void;
  onQChange: (q: string) => void;
  onLocate: (lat: number, lng: number) => void;
}

export default function FilterRail({
  days,
  tonight,
  q,
  onDaysChange,
  onTonightChange,
  onQChange,
  onLocate,
}: Props) {
  return (
    <div className="flex items-center gap-5 flex-1">
      <div className="flex items-center gap-2">
        <span className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim">
          Night
        </span>
        <DayChips
          days={days}
          tonight={tonight}
          onDaysChange={onDaysChange}
          onTonightChange={onTonightChange}
        />
      </div>

      <div className="hidden md:flex border-l border-line pl-5">
        <SearchBox value={q} onChange={onQChange} onLocate={onLocate} />
      </div>
    </div>
  );
}
