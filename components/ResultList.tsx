"use client";

import { useMemo, useState } from "react";
import VenueCard from "./VenueCard";
import { nextOccurrence } from "@/lib/occurrence";
import type { VenueWithDistance } from "@/lib/data";

interface Props {
  venues: VenueWithDistance[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The instant to resolve each card's headline against - passed through
   *  so every card and the map agree on what "tonight" means. */
  now: Date;
  /** Full-width List view (§6): fills the pane instead of the fixed 340px
   *  split-view rail, and cards grow an extra detail line. */
  wide?: boolean;
}

type SortKey = "nearest" | "soonest" | "startTime" | "cheapest" | "name";

const SORT_LABELS: Record<SortKey, string> = {
  nearest: "Nearest",
  soonest: "Soonest",
  startTime: "Start time",
  cheapest: "Cheapest",
  name: "A–Z",
};

/** Cheapest-first ordering value. Unknown fees sort last, "free" sorts first. */
function feeValue(raw: string | null): number {
  if (raw === null) return Number.POSITIVE_INFINITY;
  if (/free/i.test(raw)) return 0;
  const m = raw.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : Number.POSITIVE_INFINITY;
}

export default function ResultList({
  venues,
  selectedId,
  onSelect,
  now,
  wide = false,
}: Props) {
  const [sort, setSort] = useState<SortKey>("nearest");

  const sorted = useMemo(() => {
    const arr = [...venues];
    switch (sort) {
      case "soonest": {
        const at = (v: VenueWithDistance) => {
          const o = nextOccurrence(v, now);
          return o ? o.date.getTime() : Number.POSITIVE_INFINITY;
        };
        return arr.sort((a, b) => at(a) - at(b));
      }
      case "startTime":
        return arr.sort((a, b) => a.startTime.localeCompare(b.startTime));
      case "cheapest":
        return arr.sort((a, b) => feeValue(a.entryFeeRaw) - feeValue(b.entryFeeRaw));
      case "name":
        return arr.sort((a, b) => a.name.localeCompare(b.name));
      case "nearest":
      default:
        return arr.sort((a, b) => a._distanceMiles - b._distanceMiles);
    }
  }, [venues, sort, now]);

  // Area is shown on every card, which resolves most name collisions on its
  // own. Only escalate to the street when two identical names are both
  // actually visible in this rendered set - collisions elsewhere in the
  // dataset that never share a screen need no disambiguation.
  const duplicated = new Set(
    sorted.map((v) => v.name).filter((name, i, all) => all.indexOf(name) !== i),
  );

  return (
    <div
      className={[
        "w-full ground-panel md:border-l border-line flex flex-col overflow-hidden flex-shrink-0",
        wide ? "md:flex-1" : "md:w-[340px]",
      ].join(" ")}
    >
      <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-3 flex-shrink-0">
        <span className="text-[12px] text-chalk-dim">
          <strong className="text-chalk">{venues.length}</strong>{" "}
          {venues.length === 1 ? "quiz" : "quizzes"} found
        </span>
        <label className="flex items-center gap-1.5 text-[12px] text-chalk-dim">
          <span className="sr-only md:not-sr-only">Sort</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label="Sort quizzes"
            className="surface-raised border border-line rounded-md text-[12px] text-chalk px-2 py-1 cursor-pointer hover:border-brass focus:border-brass focus:outline-none"
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
              <option key={k} value={k}>
                {SORT_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5">
        {sorted.length === 0 ? (
          <div className="flex items-center justify-center h-full text-center px-6">
            <p className="text-chalk-dim text-sm leading-relaxed">
              No quizzes match. Try another night, or zoom out to search a wider
              area.
            </p>
          </div>
        ) : (
          sorted.map((v) => (
            <VenueCard
              key={v.id}
              venue={v}
              selected={v.id === selectedId}
              onClick={() => onSelect(v.id)}
              showStreet={duplicated.has(v.name)}
              now={now}
              wide={wide}
            />
          ))
        )}
      </div>
    </div>
  );
}
