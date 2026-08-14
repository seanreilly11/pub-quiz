"use client";

import Link from "next/link";
import { X, Globe, MapPin, TrainFront } from "lucide-react";
import MapEmbed from "./MapEmbed";
import TrustStamp from "./TrustStamp";
import VerificationTrail from "./VerificationTrail";
import FactValue from "./FactValue";
import StatusStrip from "./StatusStrip";
import ThemeSchedule from "./ThemeSchedule";
import ReportIssueForm from "./ReportIssueForm";
import { nextOccurrence } from "@/lib/occurrence";
import { useMounted } from "@/lib/useMounted";
import { formatAddress } from "@/lib/address";
import { confirmationState } from "@/lib/trust";
import { upcomingThemes } from "@/lib/status";
import { eventPath } from "@/lib/urls";
import type { TriviaVenue } from "@/lib/types";
import type { NearestStation } from "@/lib/tubeStations";
import { DAY_FULL } from "@/lib/days";

interface Field {
  label: string;
  value: string | null;
  accent?: boolean;
}

interface Props {
  venue: TriviaVenue;
  distanceMiles: number;
  /** Renders the close button when supplied - the overlay on `/` passes a
   *  real handler; the standalone listing page has nothing to close, so it
   *  omits this rather than passing a no-op that leaves a focusable but
   *  functionless "Close" button in the page. */
  onClose?: () => void;
  /** Whether to show the "View full listing" permalink. Defaults to true for
   *  the overlay; the listing page itself passes false since a link to the
   *  page you're already on is a self-link, not an internal link. */
  showPermalink?: boolean;
  /** The date to resolve the next occurrence against. Supplied only by the
   *  server-rendered listing page - see below. */
  now?: Date;
  /** Full-listing extras that set the standalone page apart from the quick-view
   *  modal: an embedded locator map and the nearest tube. The modal is a quick
   *  glance and passes neither; the page is the full record and passes both.
   *  See docs review callout ("make it the richer view"). */
  fullPage?: boolean;
  nearestTube?: NearestStation | null;
}

export default function ListingDetail({
  venue,
  distanceMiles,
  onClose,
  showPermalink = true,
  now,
  fullPage = false,
  nearestTube = null,
}: Props) {
  // Server render and first client render both use `now` - identical, so no
  // hydration mismatch, and the themes and status strip still land in the
  // indexable HTML. After mount the client switches to its own clock, because a
  // page cached for up to an hour must not keep claiming "on tonight" past
  // midnight.
  const mounted = useMounted();
  const at = mounted ? new Date() : (now ?? null);
  const occurrence = at ? nextOccurrence(venue, at) : null;

  // Freshness does not defer to `mounted` - a build-time value stays right
  // far longer than the rebuild cadence, and deferring it meant the server
  // HTML fell back to 'fresh', serving - and indexing - a sixteen-month-old
  // confirmation as freshly checked. But it must still use the same instant
  // as the rest of the page (`at`, not a fresh `new Date()`): this component's
  // whole premise is that its parts never disagree about what day it is.
  const trust = confirmationState(venue.verification, at ?? new Date());

  const domain = new URL(venue.websiteUrl).hostname.replace("www.", "");

  const fields: Field[] = [
    { label: "Night", value: DAY_FULL[venue.day] },
    { label: "Frequency", value: venue.frequency },
    { label: "Starts", value: venue.startTime },
    { label: "Entry", value: venue.entryFeeRaw, accent: true },
    {
      label: "Booking",
      value:
        venue.bookingRequired === null
          ? null
          : venue.bookingRequired
            ? "Required"
            : "Not required",
    },
    {
      label: "Max team size",
      value: venue.maxTeamSize === null ? null : String(venue.maxTeamSize),
    },
    // Unlike the other rows, null here means no limit exists rather than an
    // unknown - so the row is dropped entirely rather than passed to
    // FactValue, the same treatment §7a gives a missing theme.
    ...(venue.minAge === null
      ? []
      : [{ label: "Age limit", value: `${venue.minAge}+` }]),
    { label: "Prize", value: venue.prize },
    { label: "Host", value: venue.host },
  ];

  // Panels in the action rail, but only on the page. The overlay is a narrow
  // sheet where a raised box inside a raised sheet just adds noise; the page
  // has the width for the rail to read as its own column.
  const railGroup = fullPage
    ? "surface-raised border border-line rounded-xl p-3.5 mb-4"
    : "mb-4";

  return (
    // The page is the ground, so on `fullPage` this paints nothing and adds no
    // scroll container: the component fills the page column it was given.
    // `ground-panel` in the overlay is what makes the same surface classes
    // below step up from `bottle` there and from `ink` here.
    <div
      className={
        fullPage ? "relative" : "relative flex flex-col h-full ground-panel"
      }
    >
      <div className={fullPage ? "" : "flex-1 overflow-y-auto scrollbar-green"}>
        {/* Sticky banner: the pub name and close button stay visible while the
            rest of the detail scrolls under them. Overlay only - the page has
            the site header above it, and a second bar in the same green read
            as one chrome element split in half. The page states the name in
            its own title block below instead. */}
        {!fullPage && (
          <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-bottle/95 px-5 py-3 backdrop-blur-sm">
            <h1 className="font-display text-[17px] font-semibold text-chalk truncate">
              {venue.name}
            </h1>
            {onClose && (
              <button
                onClick={onClose}
                aria-label="Close"
                className="shrink-0 w-7 h-7 rounded-full surface-pressable border border-line flex items-center justify-center text-chalk-dim hover:text-chalk transition-colors"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

        <div className={fullPage ? "" : "p-5"}>
        {/* The page's own title block, replacing the overlay's sticky bar. It
            sits above the split so both columns start level, and it keeps the
            h1 the page needs for its outline and its search result. */}
        {fullPage && (
          <div className="mb-4 pb-4 border-b border-line">
            <h1 className="font-display text-[22px] font-semibold text-chalk">
              {venue.name}
            </h1>
            {/* Full address, not street + area: §7a requires a shared link to
                be unambiguous, and two same-named pubs in one area are only
                really separated by the postcode. */}
            <p className="text-[12px] text-chalk-dim mt-1.5">
              {formatAddress(venue)} · {distanceMiles.toFixed(1)} miles away
            </p>
          </div>
        )}

        {/* On the full-listing page the body splits into a record column and an
            action rail at lg, so the standalone page fills desktop width instead
            of leaving the modal's narrow column stranded in white space. Below
            lg (and in the modal, where fullPage is false) it's a plain block and
            the children stack in the same order as before. */}
        <div
          className={
            fullPage
              ? "lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-x-6 lg:items-start"
              : ""
          }
        >
        {/* RECORD COLUMN - the facts and how we know them. */}
        <div className={fullPage ? "min-w-0" : ""}>
        {/* Full address, not street + area: §7a requires a shared link to be
            unambiguous, and two same-named pubs in one area are only really
            separated by the postcode. On the page this lives in the title block
            above instead, beside the name it qualifies. */}
        {!fullPage && (
          <p className="text-[12px] text-chalk-dim mb-4">
            {formatAddress(venue)} · {distanceMiles.toFixed(1)} miles away
          </p>
        )}

        {/* 2. Status strip - only when there is an occurrence to describe */}
        {occurrence && <StatusStrip venue={venue} occurrence={occurrence} />}

        {/* Forward theme schedule sits directly below the strip */}
        {/* `at`, not a fresh Date: the strip and the schedule must never
            disagree about which day they are describing. */}
        {occurrence && at && (
          <ThemeSchedule themes={upcomingThemes(venue, at)} />
        )}

        {/* 3. Trust stamp - above the facts, never buried below the fee */}
        <div className="mb-4">
          <TrustStamp verification={venue.verification} age={trust.age} />
        </div>

        {/* 4. The facts */}
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          {fields.map((f) => (
            <div key={f.label} className="surface-raised rounded-lg px-3 py-2.5">
              <p className="font-display text-[9px] tracking-[1.5px] uppercase text-chalk-dim mb-1">
                {f.label}
              </p>
              <FactValue label={f.label} value={f.value} accent={f.accent} />
            </div>
          ))}
        </div>

        {/* 5. Good to know */}
        {venue.generalNotes !== null && (
          <div className="border-l-2 border-brass surface-raised rounded-r-lg px-3 py-2.5 mb-4 text-[12px] text-chalk-dim leading-relaxed">
            {venue.generalNotes}
          </div>
        )}

        {/* 6. Food & drink deals - hidden entirely when absent */}
        {venue.foodDrinkDeals && (
          <div className="mb-4">
            <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-1.5">
              Food &amp; drink
            </p>
            <p className="text-[12px] text-chalk-dim leading-relaxed">
              {venue.foodDrinkDeals}
            </p>
          </div>
        )}

        </div>
        {/* ACTION RAIL - where to go next: map, tube, directions, website.
            Becomes the right rail that fills the extra desktop width; stacks
            under the record below lg. */}
        <aside className={fullPage ? "lg:sticky lg:top-4" : ""}>
        {/* Getting there - open the exact location in the user's own maps app.
            On the full-listing page this leads with an embedded locator map and
            the nearest tube; the quick-view modal shows just the links. */}
        <div className={railGroup}>
          <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-1.5">
            Getting there
          </p>
          {fullPage && (
            <div className="mb-2">
              <MapEmbed venue={venue} />
            </div>
          )}
          {nearestTube && (
            <p className="flex items-center gap-1.5 text-[12px] text-chalk-dim mb-2">
              <TrainFront size={13} className="text-brass shrink-0" />
              Nearest tube:{" "}
              <span className="text-chalk">{nearestTube.name}</span>
              <span className="text-chalk-dim">
                · {nearestTube.miles.toFixed(1)} mi
              </span>
            </p>
          )}
          <div className="flex gap-2">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${venue.lat},${venue.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-center gap-1.5 py-2 text-[12px] text-chalk-dim surface-pressable border border-line rounded-lg hover:border-brass hover:text-brass transition-colors"
            >
              <MapPin size={13} /> Google Maps
            </a>
            <a
              href={`https://maps.apple.com/?ll=${venue.lat},${venue.lng}&q=${encodeURIComponent(venue.name)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-center gap-1.5 py-2 text-[12px] text-chalk-dim surface-pressable border border-line rounded-lg hover:border-brass hover:text-brass transition-colors"
            >
              <MapPin size={13} /> Apple Maps
            </a>
          </div>
        </div>

        {/* How we know - the provenance sits under the map here in the rail,
            rather than up in the record column, so the desktop rail carries the
            "locate → get there → trust → visit" flow top to bottom. */}
        <div className={railGroup}>
          <VerificationTrail
            verification={venue.verification}
            domain={domain}
          />
        </div>

        {/* 8. Website CTA - paired with the permalink so the two read as a
            single "where to go next" group rather than one floating loose. */}
        <div className="flex flex-col items-center gap-2">
          <a
            href={venue.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full py-3 bg-brass text-ink font-semibold text-[14px] rounded-lg hover:bg-brass-soft transition-colors"
          >
            <Globe size={14} />
            Visit their website
          </a>
          {showPermalink && (
            <Link
              href={eventPath(venue)}
              className="text-[12px] text-chalk-dim hover:text-chalk transition-colors"
            >
              View full listing →
            </Link>
          )}
        </div>
        </aside>
        </div>

        {/* 9. Spot something wrong? - full width beneath both columns. */}
        <ReportIssueForm venueName={venue.name} />
        </div>
      </div>
    </div>
  );
}
