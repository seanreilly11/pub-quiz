import { CalendarX } from "lucide-react";
import type { EventOccurrence } from "@/lib/types";

interface Props {
  occurrence: EventOccurrence;
}

const FALLBACK: Record<Exclude<EventOccurrence["kind"], "themed">, string> = {
  cancelled: "Not running on its usual date.",
  moved: "Moved this week - check the date above.",
  special: "Something different tonight.",
};

export default function ExceptionNotice({ occurrence }: Props) {
  // Themes are content, surfaced elsewhere; this component is for schedule
  // changes. Rendering nothing is correct, not a missing state.
  if (occurrence.kind === "themed") return null;

  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-dashed border-website/40 bg-website/8 px-3 py-2.5">
      <CalendarX
        size={15}
        className="text-website flex-shrink-0 mt-px"
        role="img"
        aria-label="Schedule change"
      />
      <p className="text-[12px] text-chalk leading-relaxed">
        {occurrence.note ?? FALLBACK[occurrence.kind]}
      </p>
    </div>
  );
}
