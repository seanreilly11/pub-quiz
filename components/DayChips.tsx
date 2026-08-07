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
  value: DayKey | "any";
  tonight: boolean;
  onChange: (day: DayKey | "any") => void;
  onTonightChange: (tonight: boolean) => void;
}

export default function DayChips({
  value,
  tonight,
  onChange,
  onTonightChange,
}: Props) {
  // Tonight and a specific day are mutually exclusive - selecting either clears
  // the other, so the row always shows exactly one active chip.
  const selectDay = (day: DayKey | "any") => {
    onChange(day);
    if (tonight) onTonightChange(false);
  };

  const selectTonight = (next: boolean) => {
    onTonightChange(next);
    if (next && value !== "any") onChange("any");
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
        className={chipCls(!tonight && value === "any")}
        onClick={() => selectDay("any")}
      >
        Any
      </button>
      {DAYS.map(({ key, label }) => (
        <button
          key={key}
          className={chipCls(!tonight && value === key)}
          onClick={() => selectDay(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
