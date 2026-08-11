'use client';

import DayChips from './DayChips';
import SearchBox from './SearchBox';
import type { DayKey } from '@/lib/types';

interface Props {
  day: DayKey | 'any';
  tonight: boolean;
  q: string;
  onDayChange: (day: DayKey | 'any') => void;
  onTonightChange: (tonight: boolean) => void;
  onQChange: (q: string) => void;
  onLocate: (lat: number, lng: number) => void;
}

export default function FilterRail({
  day,
  tonight,
  q,
  onDayChange,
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
          value={day}
          tonight={tonight}
          onChange={onDayChange}
          onTonightChange={onTonightChange}
        />
      </div>

      <div className="hidden md:flex border-l border-line pl-5">
        <SearchBox value={q} onChange={onQChange} onLocate={onLocate} />
      </div>
    </div>
  );
}
