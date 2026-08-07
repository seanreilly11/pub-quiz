import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import StatusStrip from "../StatusStrip";
import { getEventBySlug } from "@/lib/data";
import { nextOccurrence } from "@/lib/occurrence";

const venue = getEventBySlug(
  "london",
  "the-foxed-badger-shoreditch",
  "tuesday-quiz",
)!;
const occ = (from: Date) => nextOccurrence(venue, from)!;

describe("StatusStrip", () => {
  it("leads with the next occurrence", () => {
    render(
      <StatusStrip venue={venue} occurrence={occ(new Date(2026, 6, 22))} />,
    );
    expect(screen.getByText(/next quiz:/i)).toBeInTheDocument();
  });

  it('says "On tonight" when it is tonight', () => {
    render(
      <StatusStrip venue={venue} occurrence={occ(new Date(2026, 6, 21))} />,
    );
    expect(screen.getByText(/on tonight/i)).toBeInTheDocument();
  });

  it("shows a booking flag only when booking is required", () => {
    const booking = { ...venue, bookingRequired: true };
    render(
      <StatusStrip venue={booking} occurrence={occ(new Date(2026, 6, 22))} />,
    );
    expect(screen.getByText(/booking required/i)).toBeInTheDocument();
  });

  it("shows no booking flag when booking is not required", () => {
    render(
      <StatusStrip
        venue={{ ...venue, bookingRequired: false }}
        occurrence={occ(new Date(2026, 6, 22))}
      />,
    );
    expect(screen.queryByText(/booking required/i)).not.toBeInTheDocument();
  });

  it("shows no booking flag when booking is unknown", () => {
    // Unknown is not "required" - §7a. The facts grid says "not confirmed";
    // the strip stays silent rather than implying either way.
    render(
      <StatusStrip
        venue={{ ...venue, bookingRequired: null }}
        occurrence={occ(new Date(2026, 6, 22))}
      />,
    );
    expect(screen.queryByText(/booking required/i)).not.toBeInTheDocument();
  });

  it("surfaces this week's theme", () => {
    const themed = {
      ...venue,
      occurrences: [
        { date: "2026-07-21", kind: "themed" as const, theme: "90s music" },
      ],
    };
    render(
      <StatusStrip
        venue={themed}
        occurrence={nextOccurrence(themed, new Date(2026, 6, 21))!}
      />,
    );
    expect(screen.getByText(/this week: 90s music/i)).toBeInTheDocument();
  });

  it("shows nothing about themes when there is none", () => {
    // A venue with no occurrences at all - the-foxed-badger-shoreditch (used
    // as `venue` above) picked up a themed run in §7's mock data, so it no
    // longer proves absence.
    const themeless = getEventBySlug(
      "london",
      "bell-whistle-hoxton",
      "friday-quiz",
    )!;
    render(
      <StatusStrip
        venue={themeless}
        occurrence={nextOccurrence(themeless, new Date(2026, 6, 22))!}
      />,
    );
    expect(screen.queryByText(/this week:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/not confirmed/i)).not.toBeInTheDocument();
  });
});
