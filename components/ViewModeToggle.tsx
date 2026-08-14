"use client";

import type { KeyboardEvent } from "react";
import { Map, List, Columns2 } from "lucide-react";
import type { ViewMode } from "@/lib/viewMode";

interface Props {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
}

const MODES: { mode: ViewMode; label: string; Icon: typeof Map }[] = [
  { mode: "map", label: "Map", Icon: Map },
  { mode: "list", label: "List", Icon: List },
  { mode: "split", label: "Split", Icon: Columns2 },
];

const ARROW_NEXT = new Set(["ArrowRight", "ArrowDown"]);
const ARROW_PREV = new Set(["ArrowLeft", "ArrowUp"]);

/** Desktop only - mobile keeps its own Map/List toggle (§6), because split has
 *  nowhere to go on a phone. */
export default function ViewModeToggle({ value, onChange }: Props) {
  // role="radiogroup"/"radio" promises real radio-button keyboard behaviour:
  // exactly one radio in the tab order (roving tabindex), and arrow keys that
  // move *and* select - not just a set of independently-tabbable buttons.
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const isNext = ARROW_NEXT.has(event.key);
    const isPrev = ARROW_PREV.has(event.key);
    if (!isNext && !isPrev) return;

    event.preventDefault();
    const currentIndex = MODES.findIndex((m) => m.mode === value);
    const delta = isNext ? 1 : -1;
    const nextIndex = (currentIndex + delta + MODES.length) % MODES.length;
    const next = MODES[nextIndex].mode;
    onChange(next);
    // Move focus with selection - the newly-selected radio is the only one
    // left in the tab order, so focus must follow it or Tab would escape the
    // group without ever landing where the arrow keys took you.
    document.getElementById(`view-mode-${next}`)?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="View mode"
      className="hidden md:flex items-center gap-0.5 rounded-lg border border-line surface-raised p-0.5"
    >
      {MODES.map(({ mode, label, Icon }) => (
        <button
          key={mode}
          id={`view-mode-${mode}`}
          role="radio"
          aria-checked={value === mode}
          tabIndex={value === mode ? 0 : -1}
          onClick={() => onChange(mode)}
          onKeyDown={handleKeyDown}
          className={[
            "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors",
            value === mode
              ? "surface-pressable text-chalk"
              : "text-chalk-dim hover:text-chalk",
          ].join(" ")}
        >
          <Icon size={13} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
