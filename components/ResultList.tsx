"use client";

import VenueCard from "./VenueCard";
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

export default function ResultList({
  venues,
  selectedId,
  onSelect,
  now,
  wide = false,
}: Props) {
  // Area is shown on every card, which resolves most name collisions on its
  // own. Only escalate to the street when two identical names are both
  // actually visible in this rendered set - collisions elsewhere in the
  // dataset that never share a screen need no disambiguation.
  const duplicated = new Set(
    venues.map((v) => v.name).filter((name, i, all) => all.indexOf(name) !== i),
  );

  return (
    <div
      className={[
        "w-full bg-bottle md:border-l border-line flex flex-col overflow-hidden flex-shrink-0",
        wide ? "md:flex-1" : "md:w-[340px]",
      ].join(" ")}
    >
      <div className="px-4 py-3 border-b border-line text-[12px] text-chalk-dim flex-shrink-0">
        <strong className="text-chalk">{venues.length}</strong>{" "}
        {venues.length === 1 ? "quiz" : "quizzes"} found
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5">
        {venues.length === 0 ? (
          <div className="flex items-center justify-center h-full text-center px-6">
            <p className="text-chalk-dim text-sm leading-relaxed">
              No quizzes match. Try another night, or zoom out to search a wider
              area.
            </p>
          </div>
        ) : (
          venues.map((v) => (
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
