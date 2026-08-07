'use client';

// The distance filter retired in favour of the map viewport (Task 2) — this
// slider no longer drives a query and MAX_WITHIN went with it. Task 3 removes
// the slider itself; until then this local constant just keeps its old range.
const MAX_MILES = 8;

interface Props {
  value: number;
  onChange: (miles: number) => void;
}

export default function DistanceSlider({ value, onChange }: Props) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={0.5}
        max={MAX_MILES}
        step={0.5}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        aria-label="Distance in miles"
        className="w-20 accent-brass"
      />
      <span className="text-xs text-brass font-semibold min-w-[50px]">{value} miles</span>
    </div>
  );
}
