import { describe, it, expect } from "vitest";
import { eventJsonLd } from "../jsonld";
import { getEventBySlug } from "../data";
import { nextOccurrence } from "../occurrence";
import { SITE_URL } from "../site";

const NOW = new Date(2026, 6, 21); // Tue 21 Jul 2026

function ld(venueSlug: string, eventSlug: string, now = NOW) {
  const v = getEventBySlug("london", venueSlug, eventSlug)!;
  return eventJsonLd(v, nextOccurrence(v, now));
}

describe("eventJsonLd", () => {
  it("is a schema.org Event", () => {
    const j = ld("the-foxed-badger-shoreditch", "tuesday-quiz");
    expect(j!["@context"]).toBe("https://schema.org");
    expect(j!["@type"]).toBe("Event");
  });

  it("names the event by day and pub", () => {
    expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.name).toBe(
      "Tuesday Pub Quiz at The Foxed Badger",
    );
  });

  it("takes startDate from the computed next occurrence, with the real time", () => {
    // 21 Jul 2026 is a Tuesday and the venue runs weekly, so tonight is it.
    expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.startDate).toBe(
      "2026-07-21T20:00",
    );
  });

  it("gives the location a full PostalAddress", () => {
    const j = ld("the-foxed-badger-shoreditch", "tuesday-quiz")!;
    expect(j.location).toEqual({
      "@type": "Place",
      name: "The Foxed Badger",
      address: {
        "@type": "PostalAddress",
        streetAddress: "62 Rivington St",
        addressLocality: "Shoreditch",
        addressRegion: "London",
        postalCode: "EC2A 3AY",
        addressCountry: "GB",
      },
      geo: { "@type": "GeoCoordinates", latitude: 51.522, longitude: -0.078 },
    });
  });

  it("points url at the canonical absolute listing URL", () => {
    expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.url).toBe(
      `${SITE_URL}/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz`,
    );
  });

  it("prices a paid quiz in GBP", () => {
    expect(
      ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.offers,
    ).toMatchObject({
      "@type": "Offer",
      price: "2",
      priceCurrency: "GBP",
      availability: "https://schema.org/InStock",
    });
  });

  it("prices a free quiz at zero", () => {
    expect(
      ld("anchor-compass-london-bridge", "wednesday-quiz")!.offers,
    ).toMatchObject({ price: "0" });
  });

  it("omits offers entirely when the fee is unknown", () => {
    // §7a: an unknown fee is not free. Publishing price 0 would be a lie a
    // machine repeats.
    expect(ld("the-red-lion-hoxton", "thursday-quiz")!.offers).toBeUndefined();
  });

  it("is EventScheduled by default", () => {
    expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")!.eventStatus).toBe(
      "https://schema.org/EventScheduled",
    );
  });

  it("carries the theme in the description when the night is themed", () => {
    // Derived from the data rather than pinned to a date: the themes are
    // forward-dated mock content and get re-dated as time passes, and a
    // hard-coded reference silently stops exercising this branch when they do.
    const venue = getEventBySlug(
      "london",
      "the-foxed-badger-shoreditch",
      "tuesday-quiz",
    )!;
    const themed = venue.occurrences!.find((o) => o.kind === "themed")!;
    const onTheNight = new Date(`${themed.date}T00:00:00Z`);

    const json = eventJsonLd(venue, nextOccurrence(venue, onTheNight))!;
    expect(json.description).toContain(themed.theme);
  });

  it("is EventRescheduled with previousStartDate when the occurrence engine moved the night", () => {
    // The Tipsy Vicar's Boxing Day substitute: the Mon 28 Dec 2026 quiz is
    // moved to Tue 29 Dec (lib/data.ts). Checked with a scratch run of
    // nextOccurrence before writing this - from 22 Dec, the engine returns
    // the moved date (29th) with the venue's ordinary 8:30pm start time.
    const j = ld(
      "the-tipsy-vicar-clerkenwell",
      "monday-quiz",
      new Date(2026, 11, 22),
    );
    expect(j!.eventStatus).toBe("https://schema.org/EventRescheduled");
    expect(j!.previousStartDate).toBe("2026-12-28");
    expect(j!.startDate).toBe("2026-12-29T20:30");
  });

  it("returns null for an ended quiz", () => {
    // There is no next occurrence, so there is no Event to describe. The page
    // still exists and is still indexed - it just is not an event any more.
    const v = getEventBySlug(
      "london",
      "the-old-forge-peckham",
      "tuesday-quiz",
    )!;
    expect(eventJsonLd(v, nextOccurrence(v, NOW))).toBeNull();
  });

  describe("§7a - unconfirmed holiday must not publish a definite Event", () => {
    // StatusStrip renders "Not confirmed for this date" for both of these
    // (holidayState kind 'unconfirmed'). Emitting EventScheduled + a definite
    // startDate here is the exact contradiction §7a forbids: a machine would
    // be told the quiz is definitely on while the page says we can't confirm it.
    it("emits nothing for a Summer bank holiday with no matching occurrence row", () => {
      const j = ld(
        "the-red-lion-bermondsey",
        "monday-quiz",
        new Date(2026, 7, 25),
      );
      expect(j).toBeNull();
    });

    it("emits nothing for a Boxing Day substitute with no matching occurrence row", () => {
      const j = ld(
        "the-brass-monkey-deptford",
        "monday-music-quiz",
        new Date(2026, 11, 24),
      );
      expect(j).toBeNull();
    });

    it("still emits an Event for a normal, holiday-free occurrence", () => {
      // Guards against the fix over-reaching and swallowing every listing.
      expect(ld("the-foxed-badger-shoreditch", "tuesday-quiz")).not.toBeNull();
    });

    it("still emits an Event when a holiday occurrence row confirms the night runs", () => {
      // The Crown, Shepherdess Walk: a 'special' row confirms Christmas Day
      // running as normal (holidayState kind 'on'), so this is not unconfirmed.
      const j = ld(
        "the-crown-hoxton-shepherdess-walk",
        "friday-quiz",
        new Date(2026, 11, 20),
      );
      expect(j).not.toBeNull();
    });
  });
});
