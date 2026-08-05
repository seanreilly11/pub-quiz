'use client';

import { Map, List, Columns2 } from 'lucide-react';
import type { ViewMode } from '@/lib/viewMode';

interface Props {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
}

const MODES: { mode: ViewMode; label: string; Icon: typeof Map }[] = [
  { mode: 'map', label: 'Map', Icon: Map },
  { mode: 'list', label: 'List', Icon: List },
  { mode: 'split', label: 'Split', Icon: Columns2 },
];

/** Desktop only — mobile keeps its own Map/List toggle (§6), because split has
 *  nowhere to go on a phone. */
export default function ViewModeToggle({ value, onChange }: Props) {
  return (
    <div
      role="radiogroup"
      aria-label="View mode"
      className="hidden md:flex items-center gap-0.5 rounded-lg border border-line bg-ink p-0.5"
    >
      {MODES.map(({ mode, label, Icon }) => (
        <button
          key={mode}
          role="radio"
          aria-checked={value === mode}
          onClick={() => onChange(mode)}
          className={[
            'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors',
            value === mode ? 'bg-bottle2 text-chalk' : 'text-chalk-dim hover:text-chalk',
          ].join(' ')}
        >
          <Icon size={13} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
