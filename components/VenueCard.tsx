"use client";

import TrustPill from "./TrustPill";
import OccurrenceLabel from "./OccurrenceLabel";
import HeadlineNote from "./HeadlineNote";
import type { VenueWithDistance } from "@/lib/data";
import { DAY_LABELS } from "@/lib/days";
import { formatBadgeDate, confirmationState } from "@/lib/trust";
import { headlineFor } from "@/lib/headline";

interface Props {
  venue: VenueWithDistance;
  selected: boolean;
  onClick: () => void;
  /** Escalate to street + area when this venue's name collides with another
   *  name visible in the same result set - see ResultList. */
  showStreet?: boolean;
  /** The instant to resolve the headline against. Supplied by the list so
   *  every card on screen agrees about what "tonight" means. */
  now: Date;
  /** Full-width List view has room for one more line (§6). */
  wide?: boolean;
}

export default function VenueCard({
  venue,
  selected,
  onClick,
  showStreet = false,
  now,
  wide = false,
}: Props) {
  // Computed during render, unlike the occurrence label. Deferring it to after
  // mount meant the server HTML always fell back to 'fresh', so a sixteen-month
  // -old confirmation was served - and indexed - looking freshly checked, which
  // is the precise failure §7a exists to prevent. Freshness only needs
  // month-level accuracy, so a build-time value is right for far longer than
  // the rebuild cadence; an occurrence date needs day-level and does not.
  const trust = confirmationState(venue.verification, new Date());

  const headline = headlineFor(venue, now);
  // §6: in full List view cards are wider and may carry one extra line -
  // whichever of deals or host we actually hold. Never both, and never a
  // placeholder for one we do not have (§7a).
  const extraLine = wide
    ? (venue.foodDrinkDeals ?? (venue.host ? `Host: ${venue.host}` : null))
    : null;

  return (
    <button
      onClick={onClick}
      className={[
        "w-full text-left surface-raised rounded-xl p-3 border transition-all cursor-pointer",
        selected
          ? "border-confirmed bg-confirmed/5"
          : "border-line hover:border-brass/30 hover:surface-pressable",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="text-sm font-semibold text-chalk leading-snug">
            {venue.name}
          </div>
          <div className="text-[11px] text-chalk-dim mt-0.5">
            {showStreet ? `${venue.street}, ${venue.area}` : venue.area}
          </div>
        </div>
        <TrustPill
          compact
          source={venue.verification.source}
          date={
            formatBadgeDate(
              venue.verification.source === "pub"
                ? venue.verification.confirmedDate
                : venue.verification.foundDate,
            )!
          }
          age={trust.age}
        />
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-chalk-dim flex-wrap">
        <OccurrenceLabel venue={venue} />
        <span className="text-line">·</span>
        <span>
          {DAY_LABELS[venue.day]} {venue.startTime}
        </span>
        <span className="text-line">·</span>
        <span>{venue._distanceMiles.toFixed(1)} mi</span>
        <span className="text-line">·</span>
        {/* §7a: an unknown fee says so. Rendering `null` here left a dangling
            separator and an empty span - silently absent, which reads as free.
            Matches FactValue's dim italic treatment for unknowns. */}
        {venue.entryFeeRaw === null ? (
          <span data-unknown="true" className="text-chalk-dim italic">
            Fee not confirmed
          </span>
        ) : (
          <span className="text-brass font-medium">{venue.entryFeeRaw}</span>
        )}
      </div>
      <HeadlineNote note={headline} />
      {extraLine && (
        <p
          className="truncate text-[11px] text-chalk-dim/70 mt-1"
          title={extraLine}
        >
          {extraLine}
        </p>
      )}
    </button>
  );
}
