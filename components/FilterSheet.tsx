'use client';

import SearchBox from './SearchBox';

interface Props {
  q: string;
  onQChange: (q: string) => void;
  onLocate: (lat: number, lng: number) => void;
  onClose: () => void;
}

export default function FilterSheet({ q, onQChange, onLocate, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:hidden" role="dialog" aria-modal="true" aria-label="Filters">
      <div className="absolute inset-0 bg-ink/60" onClick={onClose} />
      <div className="relative ground-panel border-t border-line rounded-t-2xl p-5 flex flex-col gap-5">
        <div className="w-8 h-1 bg-line rounded-full mx-auto" />
        <div>
          <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-2">
            Search
          </p>
          <SearchBox value={q} onChange={onQChange} onLocate={onLocate} />
        </div>
        <button
          onClick={onClose}
          className="w-full py-3 bg-brass text-ink font-semibold rounded-lg"
        >
          Apply
        </button>
      </div>
    </div>
  );
}
