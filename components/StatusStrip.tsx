import { CalendarCheck, Sparkles, Ticket } from "lucide-react";
import ExceptionNotice from "./ExceptionNotice";
import { formatShort } from "@/lib/dates";
import { holidayState, themeFor } from "@/lib/status";
import type { Occurrence } from "@/lib/occurrence";
import type { TriviaVenue } from "@/lib/types";

interface Props {
  venue: TriviaVenue;
  occurrence: Occurrence;
}

/**
 * §7 section 2 - the time-sensitive states that change whether you should go
 * tonight. Sits above the facts deliberately: they must never be buried below
 * the entry fee. Renders nothing at all when nothing applies.
 */
export default function StatusStrip({ venue, occurrence }: Props) {
  const theme = themeFor(occurrence);
  const holiday = holidayState(venue, occurrence);
  // Booking shows only when definitely required. Unknown stays silent here -
  // the facts grid is where "not confirmed" belongs.
  const booking = venue.bookingRequired === true;

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-xl border border-line surface-raised px-3.5 py-3">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-brass">
        <CalendarCheck size={14} aria-hidden="true" />
        {occurrence.isTonight
          ? `On tonight · ${occurrence.time}`
          : `Next quiz: ${formatShort(occurrence.date)}, ${occurrence.time}`}
      </p>

      {theme && (
        <p className="flex items-center gap-2 text-[12px] text-chalk">
          <Sparkles size={13} className="text-brass-soft" aria-hidden="true" />
          This week: {theme}
        </p>
      )}

      {holiday && (
        <p className="text-[12px] text-chalk-dim">
          <span className="text-chalk">{holiday.label}</span> ·{" "}
          {holiday.holidayName}
        </p>
      )}

      {occurrence.overlay && (
        <ExceptionNotice occurrence={occurrence.overlay} />
      )}

      {booking && (
        <p className="flex items-center gap-2 text-[12px] text-website">
          <Ticket size={13} aria-hidden="true" />
          Booking required
        </p>
      )}
    </div>
  );
}
