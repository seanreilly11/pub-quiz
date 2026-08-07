import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import ResultList from "../ResultList";
import type { VenueWithDistance } from "@/lib/data";

const NOW = new Date(2026, 6, 21, 9);

const makeVenue = (id: string, name: string): VenueWithDistance => ({
  id,
  slug: id,
  eventSlug: "monday-quiz",
  name,
  area: "Area",
  street: "Test St",
  city: "London",
  lat: 51.516,
  lng: -0.093,
  day: "mon",
  startTime: "8pm",
  frequency: "Weekly",
  frequencyKey: "weekly",
  anchorDate: "2026-07-06",
  entryFeeRaw: "Free",
  bookingRequired: false,
  maxTeamSize: null,
  minAge: null,
  prize: null,
  host: "In-house",
  generalNotes: "",
  websiteUrl: "https://x.co",
  verification: {
    source: "pub",
    foundDate: "2026-01-01",
    emailDate: "2026-01-02",
    confirmedDate: "2026-01-03",
  },
  status: "live",
  _distanceMiles: 0.5,
});

describe("ResultList", () => {
  it("renders a card per venue", () => {
    const venues = [makeVenue("1", "Pub One"), makeVenue("2", "Pub Two")];
    render(
      <ResultList
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        now={NOW}
      />,
    );
    expect(screen.getByText("Pub One")).toBeInTheDocument();
    expect(screen.getByText("Pub Two")).toBeInTheDocument();
  });

  it("shows empty state when no venues", () => {
    render(
      <ResultList
        venues={[]}
        selectedId={null}
        onSelect={() => {}}
        now={NOW}
      />,
    );
    expect(screen.getByText(/no quizzes match/i)).toBeInTheDocument();
  });

  it("shows result count", () => {
    const venues = [makeVenue("1", "Pub One"), makeVenue("2", "Pub Two")];
    const { container } = render(
      <ResultList
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        now={NOW}
      />,
    );
    // count spans multiple elements (<strong> + text), match on container textContent
    const header = container.querySelector(".border-b") as HTMLElement;
    expect(header.textContent).toMatch(/2 quizzes found/i);
  });
});

describe("ResultList - duplicate names on screen", () => {
  const twin = (
    id: string,
    area: string,
    street: string,
  ): VenueWithDistance => ({
    ...makeVenue(id, "The Red Lion"),
    area,
    street,
    id,
    slug: `the-red-lion-${id}`,
  });

  it("shows the street when two identical names share the visible result set", () => {
    render(
      <ResultList
        venues={[
          twin("a", "Hoxton", "Pitfield St"),
          twin("b", "Hoxton", "Hoxton Sq"),
        ]}
        selectedId={null}
        onSelect={() => {}}
        now={NOW}
      />,
    );
    expect(screen.getByText(/pitfield st/i)).toBeInTheDocument();
    expect(screen.getByText(/hoxton sq/i)).toBeInTheDocument();
  });

  it("does not show the street when names are unique on screen", () => {
    render(
      <ResultList
        venues={[makeVenue("1", "Pub One"), makeVenue("2", "Pub Two")]}
        selectedId={null}
        onSelect={() => {}}
        now={NOW}
      />,
    );
    expect(screen.queryByText(/pitfield st/i)).not.toBeInTheDocument();
  });
});
