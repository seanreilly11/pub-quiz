import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { getEventBySlug } from "@/lib/data";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import ListingDetail from "../ListingDetail";
import type { TriviaVenue } from "@/lib/types";

const venue: TriviaVenue = {
  id: "1",
  slug: "the-foxed-badger-shoreditch",
  eventSlug: "tuesday-quiz",
  name: "The Foxed Badger",
  area: "Shoreditch",
  street: "Rivington St",
  city: "London",
  lat: 51.522,
  lng: -0.078,
  day: "tue",
  startTime: "8:00pm",
  frequency: "Weekly",
  frequencyKey: "weekly",
  anchorDate: "2026-07-07",
  entryFeeRaw: "£2 per person",
  bookingRequired: false,
  host: "In-house",
  generalNotes: "Great quiz. Tables of up to 6.",
  maxTeamSize: 6,
  minAge: null,
  prize: "£50 bar tab",
  websiteUrl: "https://foxedbadger.co.uk",
  verification: {
    source: "pub",
    foundDate: "2026-04-02",
    emailDate: "2026-04-05",
    confirmedDate: "2026-06-12",
  },
  status: "live",
};

describe("ListingDetail", () => {
  it("renders venue name", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(
      screen.getByRole("heading", { name: "The Foxed Badger" }),
    ).toBeInTheDocument();
  });

  it("renders all core fields", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(screen.getByText("Tuesday")).toBeInTheDocument();
    expect(screen.getByText("8:00pm")).toBeInTheDocument();
    expect(screen.getByText("£2 per person")).toBeInTheDocument();
    expect(screen.getByText("Weekly")).toBeInTheDocument();
    expect(screen.getByText("In-house")).toBeInTheDocument();
    expect(screen.getByText("Not required")).toBeInTheDocument();
  });

  it("renders general notes", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(screen.getByText(/great quiz/i)).toBeInTheDocument();
  });

  it("renders website CTA link", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    const link = screen.getByRole("link", { name: /visit their website/i });
    expect(link).toHaveAttribute("href", "https://foxedbadger.co.uk");
  });

  it("calls onClose when close button clicked", async () => {
    const onClose = vi.fn();
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={onClose} />,
    );
    await userEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the close button when onClose is supplied", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(screen.getByRole("button", { name: /close/i })).toBeInTheDocument();
  });

  it("hides the close button when onClose is not supplied, since it would do nothing", () => {
    // The bug: ListingDetailStatic (the standalone /quiz/.../[event] page)
    // used to pass a no-op onClose, shipping a focusable but functionless
    // "Close" button on the canonical, sitemapped listing page - a
    // screen-reader user tabs to it and nothing happens.
    render(<ListingDetail venue={venue} distanceMiles={0.4} />);
    expect(
      screen.queryByRole("button", { name: /close/i }),
    ).not.toBeInTheDocument();
  });

  it("links to the listing page, so the overlay is not a dead end for crawlers", () => {
    // The overlay does not change the URL, so without this link the listing
    // page has no inbound internal link at all.
    render(
      <ListingDetail venue={venue} distanceMiles={1.2} onClose={() => {}} />,
    );
    expect(screen.getByRole("link", { name: /full listing/i })).toHaveAttribute(
      "href",
      `/quiz/london/${venue.slug}/${venue.eventSlug}`,
    );
  });

  it("hides the permalink when showPermalink is false, since the listing page is already there", () => {
    // ListingDetailStatic renders this on the listing page itself - a link
    // to the page you're already on is a self-link, not an internal link.
    render(
      <ListingDetail
        venue={venue}
        distanceMiles={1.2}
        onClose={() => {}}
        showPermalink={false}
      />,
    );
    expect(
      screen.queryByRole("link", { name: /full listing/i }),
    ).not.toBeInTheDocument();
  });
});

describe("ListingDetail - occurrence", () => {
  it("shows the next quiz date prominently", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 22, 9));
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(screen.getByText(/next quiz: tue 28 jul/i)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("shows an exception notice when one applies", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    const withOccurrence = {
      ...venue,
      occurrences: [
        {
          date: "2026-07-21",
          kind: "cancelled" as const,
          note: "Closed for a private party",
        },
      ],
    };
    render(
      <ListingDetail
        venue={withOccurrence}
        distanceMiles={0.4}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText(/closed for a private party/i)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("shows no exception notice when none applies", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(
      screen.queryByRole("img", { name: /schedule change/i }),
    ).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe("ListingDetail - staleness is in the SERVER html", () => {
  // The bug this guards: freshness used to be computed behind useMounted, so
  // the server fell back to 'fresh' and a sixteen-month-old confirmation was
  // served - and, on the statically generated listing page, indexed - looking
  // freshly checked. jsdom resolves useMounted to true immediately, so only a
  // real server render catches a regression here.
  const stale = getEventBySlug(
    "london",
    "the-red-lion-bermondsey",
    "monday-quiz",
  )!;

  it("demotes a stale confirmation without waiting for hydration", () => {
    const html = renderToString(
      <ListingDetail venue={stale} distanceMiles={1.2} onClose={() => {}} />,
    );
    expect(html).toContain("Last confirmed");
    expect(html).not.toContain("Confirmed by reply");
  });

  it("still shows a fresh confirmation as fully checked", () => {
    const fresh = getEventBySlug(
      "london",
      "the-foxed-badger-shoreditch",
      "tuesday-quiz",
    )!;
    const html = renderToString(
      <ListingDetail venue={fresh} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(html).toContain("Confirmed by reply");
    expect(html).not.toContain("Last confirmed");
  });

  it("derives the trust stamp age from the same instant as everything else on the page", () => {
    // The bug: the trust stamp used a fresh `new Date()` rather than `at`, so
    // it could disagree with the occurrence/status strip about what "today"
    // is. Faking the real clock to nearly a year after confirmedDate while
    // passing a `now` prop close to it: the fresh-vs-stale verdict flips
    // depending on which instant actually gets used.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 5, 1)); // ~1 year after confirmedDate: stale
    const fresh = getEventBySlug(
      "london",
      "the-foxed-badger-shoreditch",
      "tuesday-quiz",
    )!;
    const html = renderToString(
      <ListingDetail
        venue={fresh}
        distanceMiles={0.4}
        onClose={() => {}}
        now={new Date(2026, 6, 21)}
      />,
    );
    // `at` (the `now` prop, ~39 days after confirmedDate 2026-06-12) says fresh.
    expect(html).toContain("Confirmed by reply");
    expect(html).not.toContain("Last confirmed");
    vi.useRealTimers();
  });
});

describe("ListingDetail - §7 content hierarchy", () => {
  const venue = getEventBySlug(
    "london",
    "the-hopful-islington",
    "sunday-quiz",
  )!; // has foodDrinkDeals

  it("renders the food & drink deals section", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={1} onClose={() => {}} />,
    );
    expect(screen.getByText(/burger \+ pint/i)).toBeInTheDocument();
  });

  it("hides the deals section entirely when absent", () => {
    render(
      <ListingDetail
        venue={{ ...venue, foodDrinkDeals: undefined }}
        distanceMiles={1}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText(/food & drink/i)).not.toBeInTheDocument();
  });

  it("puts the trust stamp above the facts", () => {
    const { container } = render(
      <ListingDetail venue={venue} distanceMiles={1} onClose={() => {}} />,
    );
    const html = container.innerHTML;
    // §7 order: status strip -> trust stamp -> the facts.
    expect(html.indexOf("From their website")).toBeLessThan(
      html.indexOf("Frequency"),
    );
  });

  it("offers the report form", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={1} onClose={() => {}} />,
    );
    expect(
      screen.getByRole("button", { name: /spot something wrong/i }),
    ).toBeInTheDocument();
  });
});

describe("ListingDetail - client clock takes over after mount", () => {
  // The bug: `const at = now ?? (mounted ? new Date() : null)` short-circuits
  // on `now` whenever it is supplied, so a server-rendered instant stays
  // frozen forever - including after hydration. A page cached for up to an
  // hour (revalidate = 3600) would keep claiming a stale date past midnight.
  // jsdom resolves useMounted to true synchronously within render(), so this
  // is reachable without a real browser.
  it("discards a stale `now` once mounted and uses the real clock instead", () => {
    vi.useFakeTimers();
    // The real "today" is Tue 21 Jul 2026 - the venue's own quiz night, so a
    // correct render says "On tonight".
    vi.setSystemTime(new Date(2026, 6, 21, 9));
    render(
      <ListingDetail
        venue={venue}
        distanceMiles={0.4}
        onClose={() => {}}
        now={new Date(2020, 0, 1)}
      />,
    );
    // Buggy behaviour: `now` never lets go, so the occurrence is computed
    // from 1 Jan 2020 instead - "Next: Tue 7 Jul" (formatShort carries no
    // year), never "On tonight".
    expect(screen.getByText(/on tonight/i)).toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe("ListingDetail - §9 facts fields", () => {
  it("shows a known max team size and prize", () => {
    render(
      <ListingDetail venue={venue} distanceMiles={0.4} onClose={() => {}} />,
    );
    expect(screen.getByText("6")).toBeInTheDocument();
    expect(screen.getByText("£50 bar tab")).toBeInTheDocument();
  });

  it('says "not confirmed" for an unknown max team size', () => {
    render(
      <ListingDetail
        venue={{ ...venue, maxTeamSize: null }}
        distanceMiles={0.4}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("Max team size not confirmed")).toBeInTheDocument();
  });

  it('says "not confirmed" for an unknown prize', () => {
    render(
      <ListingDetail
        venue={{ ...venue, prize: null }}
        distanceMiles={0.4}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("Prize not confirmed")).toBeInTheDocument();
  });

  it("shows an age limit when one is stated", () => {
    render(
      <ListingDetail
        venue={{ ...venue, minAge: 18 }}
        distanceMiles={0.4}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText(/18\+/)).toBeInTheDocument();
  });

  it("renders NO age-limit row when there is no stated limit", () => {
    // §7a's theme rule applied to age: absence is a fact, not a gap. Most pubs
    // have no limit, so "Age limit: not confirmed" would invent one. Assert the
    // LABEL is absent, not merely that some value is missing - a test that only
    // checked for a missing number would still pass if the row rendered
    // "Age limit not confirmed".
    render(
      <ListingDetail
        venue={{ ...venue, minAge: null }}
        distanceMiles={0.4}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText(/age limit/i)).not.toBeInTheDocument();
  });
});

describe("ListingDetail - themes are in the SERVER html", () => {
  // §4: forward-dated themes are the thing we can answer that nobody else can
  // ("film quiz london" is a real query). A crawler only ever sees the server
  // HTML, so a client-only render makes them worthless for search. jsdom
  // resolves useMounted to true immediately, so only a real server render
  // catches a regression here.
  const foxed = getEventBySlug(
    "london",
    "the-foxed-badger-shoreditch",
    "tuesday-quiz",
  )!;
  const NOW = new Date(2026, 6, 21); // Tue 21 Jul 2026

  it("renders the theme schedule server-side when given a date", () => {
    const html = renderToString(
      <ListingDetail
        venue={foxed}
        distanceMiles={1.2}
        onClose={() => {}}
        now={NOW}
      />,
    );
    expect(html).toContain("Coming up");
    expect(html).toContain("90s music");
  });

  it("renders the status strip server-side when given a date", () => {
    const html = renderToString(
      <ListingDetail
        venue={foxed}
        distanceMiles={1.2}
        onClose={() => {}}
        now={NOW}
      />,
    );
    expect(html).toContain("On tonight");
  });

  it("omits the occurrence when no date is given", () => {
    // The overlay on `/` has no server-safe date to work from, so this stays
    // behind useMounted - a server/client disagreement about what day it is
    // would be a hydration hazard.
    const html = renderToString(
      <ListingDetail venue={foxed} distanceMiles={1.2} onClose={() => {}} />,
    );
    expect(html).not.toContain("Coming up");
  });
});
