"use client";

import TonightChip from "./TonightChip";
import type { DayKey } from "@/lib/types";

const DAYS: { key: DayKey; label: string }[] = [
  { key: "mon", label: "Mon" },
  { key: "tue", label: "Tue" },
  { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" },
  { key: "fri", label: "Fri" },
  { key: "sat", label: "Sat" },
  { key: "sun", label: "Sun" },
];

interface Props {
  days: DayKey[];
  tonight: boolean;
  onDaysChange: (days: DayKey[]) => void;
  onTonightChange: (tonight: boolean) => void;
}

export default function DayChips({
  days,
  tonight,
  onDaysChange,
  onTonightChange,
}: Props) {
  // Days and Tonight are mutually exclusive; choosing either clears the other.
  // Days themselves multi-select - tap to add, tap again to remove.
  const toggleDay = (day: DayKey) => {
    if (tonight) onTonightChange(false);
    onDaysChange(
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day],
    );
  };

  const selectAny = () => {
    if (tonight) onTonightChange(false);
    onDaysChange([]);
  };

  const selectTonight = (next: boolean) => {
    onTonightChange(next);
    if (next && days.length) onDaysChange([]);
  };

  const chipCls = (active: boolean) =>
    [
      "px-2.5 py-1 rounded-full border text-xs transition-colors cursor-pointer whitespace-nowrap",
      active
        ? "bg-brass border-brass text-ink font-semibold"
        : "border-line text-chalk-dim hover:border-brass hover:text-brass",
    ].join(" ");

  return (
    <div className="flex gap-1 overflow-x-auto scrollbar-hide">
      <TonightChip active={tonight} onChange={selectTonight} />
      <button
        className={chipCls(!tonight && days.length === 0)}
        onClick={selectAny}
      >
        Any
      </button>
      {DAYS.map(({ key, label }) => (
        <button
          key={key}
          className={chipCls(!tonight && days.includes(key))}
          onClick={() => toggleDay(key)}
          aria-pressed={!tonight && days.includes(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
