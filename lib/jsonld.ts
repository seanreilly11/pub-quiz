import type { TriviaVenue } from "./types";
import type { Occurrence } from "./occurrence";
import { DAY_FULL } from "./days";
import { addressLine1 } from "./address";
import { toISODate, to24Hour } from "./dates";
import { eventPath, absoluteUrl } from "./urls";
import { holidayState } from "./status";

export interface EventLd {
  "@context": "https://schema.org";
  "@type": "Event";
  name: string;
  url: string;
  eventStatus: string;
  eventAttendanceMode: string;
  startDate?: string;
  previousStartDate?: string;
  description?: string;
  location: {
    "@type": "Place";
    name: string;
    address: {
      "@type": "PostalAddress";
      streetAddress: string;
      addressLocality: string;
      addressRegion: string;
      postalCode?: string;
      addressCountry: "GB";
    };
    geo: { "@type": "GeoCoordinates"; latitude: number; longitude: number };
  };
  offers?: {
    "@type": "Offer";
    price: string;
    priceCurrency: "GBP";
    availability: string;
    url: string;
  };
}

/**
 * A price in pounds parsed out of the free-text fee, or null when we hold no
 * price at all.
 *
 * 'Free entry' is a known value and becomes 0; a null `entryFeeRaw` is an
 * unknown and produces no offer (§7a) - publishing 0 for it would be a claim
 * we cannot support, repeated by machines.
 */
function priceFrom(raw: string | null): string | null {
  if (raw === null) return null;
  if (/free/i.test(raw)) return "0";
  const m = /£\s*(\d+(?:\.\d{1,2})?)/.exec(raw);
  return m ? m[1] : null;
}

/**
 * `Event` structured data for one listing.
 *
 * Null when there is no next occurrence - an ended quiz keeps its page but is
 * not an event, and a fabricated startDate would be worse than no markup.
 */
export function eventJsonLd(
  venue: TriviaVenue,
  occ: Occurrence | null,
): EventLd | null {
  if (!occ || venue.status !== "live") return null;
  // §7a: if we cannot confirm the night runs, we must not tell a machine it does.
  // A schema.org Event without a startDate is not rich-result eligible anyway,
  // so there is nothing to salvage by emitting a partial record.
  if (holidayState(venue, occ)?.kind === "unconfirmed") return null;

  const time = to24Hour(occ.time);
  const price = priceFrom(venue.entryFeeRaw);
  const moved =
    occ.overlay?.kind === "moved" && occ.overlay.newDate === toISODate(occ.date)
      ? occ.overlay
      : undefined;

  const theme =
    occ.overlay && "theme" in occ.overlay && occ.overlay.theme && !moved
      ? occ.overlay.theme
      : undefined;

  const description = [
    venue.generalNotes,
    theme ? `This week's theme: ${theme}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: `${DAY_FULL[venue.day]} Pub Quiz at ${venue.name}`,
    url: absoluteUrl(eventPath(venue)),
    eventStatus: moved
      ? "https://schema.org/EventRescheduled"
      : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    ...(time ? { startDate: `${toISODate(occ.date)}T${time}` } : {}),
    ...(moved ? { previousStartDate: moved.date } : {}),
    ...(description ? { description } : {}),
    location: {
      "@type": "Place",
      name: venue.name,
      address: {
        "@type": "PostalAddress",
        streetAddress: addressLine1(venue),
        addressLocality: venue.area,
        addressRegion: venue.city,
        ...(venue.postcode ? { postalCode: venue.postcode } : {}),
        addressCountry: "GB",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: venue.lat,
        longitude: venue.lng,
      },
    },
    ...(price !== null
      ? {
          offers: {
            "@type": "Offer" as const,
            price,
            priceCurrency: "GBP" as const,
            availability: "https://schema.org/InStock",
            url: absoluteUrl(eventPath(venue)),
          },
        }
      : {}),
  };
}
