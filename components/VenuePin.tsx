"use client";

import { CheckCircle, Globe } from "lucide-react";
import type { TriviaVenue } from "@/lib/types";
import { DAY_LABELS } from "@/lib/days";

interface Props {
  venue: TriviaVenue;
  selected: boolean;
  onClick: () => void;
}

export default function VenuePin({ venue, selected, onClick }: Props) {
  const isConfirmed = venue.verification.source === "pub";
  // A status icon as well as colour, so the confirmed/website distinction
  // survives for colour-blind users and matches the list tiles' icon.
  const Icon = isConfirmed ? CheckCircle : Globe;

  return (
    <button
      onClick={onClick}
      aria-label={`${venue.name} - ${DAY_LABELS[venue.day]} ${venue.startTime}, ${isConfirmed ? "confirmed" : "from website"}`}
      className={[
        "rounded-[50%_50%_50%_0] -rotate-45 transition-all cursor-pointer border-0 flex items-center justify-center",
        isConfirmed ? "bg-confirmed" : "bg-website",
        selected
          ? "w-9 h-9 shadow-[0_0_0_4px_rgba(111,190,142,0.3),0_4px_12px_rgba(0,0,0,0.6)]"
          : "w-7 h-7 shadow-[0_2px_8px_rgba(0,0,0,0.5)] motion-safe:hover:scale-110",
      ].join(" ")}
    >
      {/* Counter-rotate so the glyph sits upright inside the tilted teardrop. */}
      <Icon
        size={selected ? 15 : 12}
        strokeWidth={2.5}
        className="rotate-45 text-ink"
        aria-hidden="true"
      />
    </button>
  );
}
