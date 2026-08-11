import { render, screen, within, act } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import HomeClient from "../HomeClient";
import type { FilterState } from "@/lib/types";
import {
  DEFAULT_VIEWPORT,
  MIN_QUERY_ZOOM,
  type Viewport,
} from "@/lib/viewport";
import type { Bounds } from "@/lib/cluster";
import * as dataModule from "@/lib/data";

const replaceMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

// MapView pulls in mapbox-gl, which needs a real WebGL canvas. This stand-in
// captures onViewportChange so a test can fire it directly, standing in for
// the map reporting a real pan/zoom (see MapView.test.tsx's own mock for the
// same idea one level down). It also captures the `flyTo` prop, so a test
// can assert Near Me actually told the map where to go, without needing
// MapView's own real camera logic (covered separately in MapView.test.tsx).
let capturedOnViewportChange:
  | ((viewport: Viewport, bounds: Bounds) => void)
  | undefined;
let capturedFlyTo: { lat: number; lng: number } | null | undefined;
let capturedInitialViewport: Viewport | undefined;
vi.mock("../MapView", () => ({
  default: (props: {
    initialViewport?: Viewport;
    onViewportChange?: (viewport: Viewport, bounds: Bounds) => void;
    flyTo?: { lat: number; lng: number } | null;
  }) => {
    capturedOnViewportChange = props.onViewportChange;
    capturedFlyTo = props.flyTo;
    capturedInitialViewport = props.initialViewport;
    return <div data-testid="map" />;
  },
}));

const filters: FilterState = { days: [], q: "", tonight: false };
// 21 Jul 2026 is a Tuesday - pinned so the venue list is deterministic.
const SERVER_NOW = new Date(2026, 6, 21, 9).toISOString();

describe("HomeClient - listing detail", () => {
  it("renders no detail dialog until a venue is selected", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens the detail dialog when a venue card is clicked", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getAllByText("The Foxed Badger")[0]!);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName(/foxed badger/i);
  });

  it("renders the detail full-screen on mobile and as a side panel on desktop", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getAllByText("The Foxed Badger")[0]!);

    const dialog = screen.getByRole("dialog");
    // mobile: fixed full-screen overlay, not hidden
    expect(dialog.className).toMatch(/fixed inset-0/);
    expect(dialog.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    // desktop: reverts to an in-flow 400px panel
    expect(dialog.className).toMatch(/md:static/);
    expect(dialog.className).toMatch(/md:w-\[400px\]/);
  });

  it("closes the detail dialog via the close button", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getAllByText("The Foxed Badger")[0]!);
    // Scoped to the dialog: an unrelated card's accessible name can legitimately
    // contain "close" (e.g. a headline note about kitchen closing times), so a
    // page-wide /close/i query is not reliably the dialog's own close button.
    const dialog = screen.getByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: /close/i }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("HomeClient - server render honours the tonight filter", () => {
  // In jsdom, useMounted resolves true immediately, so the tests above always
  // exercise the client path. Only a real server render exercises serverNow -
  // and the server HTML is what a shared ?tonight=1 link shows before it
  // hydrates. If this regresses, such a link loads showing every venue and
  // then visibly snaps to the filtered set.
  const tonightFilters: FilterState = { ...filters, tonight: true };

  it("renders only tonight's venues, not all of them", () => {
    const html = renderToString(
      <HomeClient
        initialFilters={tonightFilters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    // 21 Jul 2026 is a Tuesday: The Foxed Badger and Wickham Tavern run then.
    expect(html).toContain("The Foxed Badger");
    expect(html).toContain("Wickham Tavern");
    // A Friday venue must not appear.
    expect(html).not.toContain("The Bell &amp; Whistle");
  });

  it("renders every venue when the tonight filter is off", () => {
    const html = renderToString(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(html).toContain("The Foxed Badger");
    expect(html).toContain("The Bell &amp; Whistle");
  });
});

describe("HomeClient - holiday banner", () => {
  // Server-rendered (renderToString, not jsdom-mounted) because the banner's
  // own presence depends on `now`, and `now` is only ever `serverNow` before
  // hydration - this is the path a real page load actually takes. 25 Aug 2026
  // is verified (see lib/__tests__/holidaySweep.test.ts) to sit inside the
  // 10-day lookahead of the Summer bank holiday (Mon 31 Aug 2026), where 1 of
  // 5 affected Monday quizzes is confirmed.
  const BANK_HOLIDAY_ADJACENT_NOW = new Date(2026, 7, 25, 9).toISOString();

  it("renders the banner when a holiday is within the lookahead window", () => {
    const html = renderToString(
      <HomeClient
        initialFilters={filters}
        serverNow={BANK_HOLIDAY_ADJACENT_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(html).toContain("Summer bank holiday");
    // Shape, not a hard-coded tally (see lib/__tests__/holidaySweep.test.ts
    // for why): the exact counts move every time the dataset grows, but the
    // banner must always state both an "on" and an "off" number together.
    expect(html).toMatch(/[1-9]\d*\s*on,\s*\d+\s*off/);
    // §7a's whole point: this holiday genuinely leaves quizzes unsettled, so
    // the unconfirmed clause must actually be present, not silently dropped.
    expect(html).toMatch(/[1-9]\d*\s*unconfirmed/);
  });

  it("omits the banner when no holiday is near", () => {
    // SERVER_NOW (21 Jul 2026) is more than 10 days from every mock holiday.
    const html = renderToString(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(html).not.toContain("bank holiday");
  });
});

describe("HomeClient - URL sync across the exclusivity switch", () => {
  // Tonight and the day chips are mutually exclusive, so DayChips fires two
  // updates in one handler. Both must land in a single coherent URL: filters
  // are shareable only via the URL, since the product has no accounts.
  beforeEach(() => replaceMock.mockClear());

  it("keeps tonight=1 in the URL when switching from a day to Tonight", async () => {
    render(
      <HomeClient
        initialFilters={{ ...filters, days: ["wed"], tonight: false }}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "On tonight" }));

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("tonight=1");
    expect(url).not.toContain("day=wed");
  });

  it("keeps the day in the URL when switching from Tonight to a day", async () => {
    render(
      <HomeClient
        initialFilters={{ ...filters, days: [], tonight: true }}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thu" }));

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("day=thu");
    expect(url).not.toContain("tonight=1");
  });
});

describe("HomeClient - view mode URL sync", () => {
  // `view` and the filters are two independent writers of the same query
  // string. Each must serialise from the other's current value, or a shared
  // link silently loses whichever one updated last.
  beforeEach(() => replaceMock.mockClear());

  it("puts a non-default view in the URL", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("radio", { name: "List" }));

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("view=list");
  });

  it("keeps the filters when the view changes", async () => {
    render(
      <HomeClient
        initialFilters={{ ...filters, days: ["tue"] }}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("radio", { name: "List" }));

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("day=tue");
    expect(url).toContain("view=list");
  });

  it("keeps the view when a filter changes", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="list"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thu" }));

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("day=thu");
    expect(url).toContain("view=list");
  });

  it("omits the default view from the URL", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="list"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("radio", { name: "Split" }));

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).not.toContain("view=");
  });
});

describe("HomeClient - mobile Map tab", () => {
  // In split view the mobile toggle renders Map as the active tab (mobile
  // has no room for split, so split reads as map there), but the *real*
  // view state is still 'split'. Tapping that already-active tab must be a
  // no-op - otherwise it appends ?view=map to a link that was shared as the
  // desktop split default, and whoever opens it on desktop loses split.
  beforeEach(() => replaceMock.mockClear());

  it("does not append ?view=map when the already-active Map tab is tapped in split view", async () => {
    // The bug: tapping Map while the real view is 'split' called
    // updateView('map'), which appended ?view=map - so a link shared as the
    // desktop split default silently lost split for whoever opened it.
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Map" }));
    const lastUrl = replaceMock.mock.calls.at(-1)?.[0] as string | undefined;
    expect(lastUrl ?? "").not.toContain("view=map");
  });

  it("still switches to List when the List tab is tapped from split view", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "List" }));
    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("view=list");
  });

  it("still switches back to Map from an actual list view", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="list"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Map" }));
    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).not.toContain("view=list");
  });
});

// §11: "List is full-width and usable as a primary browse mode." The desktop
// result rail lives in a wrapper one level above ResultList itself - the
// wrapper needs its own grow class or ResultList's internal md:flex-1 has
// nothing to grow inside, and the pane just sizes to content.
describe("HomeClient - desktop list layout", () => {
  // Scoped by the 'md:flex' token rather than a testid: the desktop rail is
  // the only ResultList wrapper carrying that exact class (the mobile
  // full-screen wrapper is 'md:hidden'; the bottom-sheet wrapper has neither).
  function desktopResultWrapper(): HTMLElement {
    const headers = screen.getAllByText(/quizzes? found/);
    for (const header of headers) {
      // Climb from the "N quizzes found" strip to ResultList's own root div
      // (the one carrying md:border-l) - robust to the header's internal
      // markup - then the root's parent is the wrapper HomeClient controls.
      let resultRoot: HTMLElement | null = header;
      while (
        resultRoot &&
        !resultRoot.className.split(" ").includes("md:border-l")
      ) {
        resultRoot = resultRoot.parentElement;
      }
      const wrapper = resultRoot?.parentElement ?? null;
      if (wrapper && wrapper.className.split(" ").includes("md:flex")) {
        return wrapper;
      }
    }
    throw new Error("desktop ResultList wrapper not found");
  }

  it("gives the desktop wrapper a grow class in list view, so it fills the row", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="list"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    const wrapper = desktopResultWrapper();
    expect(wrapper.className.split(" ")).toContain("flex-1");
  });

  it("leaves the split-mode wrapper markup unchanged - no grow class, fixed 340px rail", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    const wrapper = desktopResultWrapper();
    expect(wrapper.className.split(" ")).not.toContain("flex-1");
    expect(wrapper.className).toBe("hidden md:flex");
  });

  it("does not render the desktop result rail at all in map view", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="map"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(() => desktopResultWrapper()).toThrow();
  });

  it("passes wide to ResultList in list view but not in split view", async () => {
    // The Crooked Anchor carries foodDrinkDeals, which VenueCard only renders
    // as its extra line when wide=true. Absence/presence of that text is a
    // direct, user-visible proxy for whether `wide` actually reached
    // ResultList. Picked over The Hopful (which also has foodDrinkDeals)
    // because The Hopful's Islington coordinates sit just outside the default
    // viewport's bbox at zoom 13 - since Task 5 the list is geography-filtered
    // like the map, so a borderline venue would make this assertion depend on
    // Mercator rounding rather than the `wide` prop it's meant to test.
    const dealsText = "Two-for-one on house pints until the first round.";

    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(screen.queryByText(dealsText)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "List" }));
    expect(screen.getAllByText(dealsText).length).toBeGreaterThan(0);
  });
});

// §10's "never unmount the map" requirement - losing the mounted Map/Marker
// tree re-initialises the Mapbox GL context and drops pin state on every
// view toggle, which is why it's kept mounted (and merely hidden) in the
// first place. Nothing previously asserted that identity actually holds
// across a full cycle.
describe("HomeClient - map identity across view changes", () => {
  it("keeps the same map DOM node across a Split → List → Split cycle", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    const before = screen.getByTestId("map");

    await userEvent.click(screen.getByRole("radio", { name: "List" }));
    await userEvent.click(screen.getByRole("radio", { name: "Split" }));

    const after = screen.getByTestId("map");
    expect(after).toBe(before);
  });
});

// The viewport is a THIRD writer of the one query string, alongside filters
// and view mode. `pushUrl` exists because two writers each serialised from
// stale state and the second clobbered the first, silently dropping a filter
// from a shared link - see its comment in HomeClient.tsx. These tests guard
// the same failure mode in the new direction: moving the map wiping a filter,
// or a filter change teleporting the map back to its last-known position.
describe("HomeClient - viewport URL sync", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    capturedOnViewportChange = undefined;
  });

  const CAMDEN: Viewport = { lat: 51.539, lng: -0.143, zoom: 14 };
  const CAMDEN_BOUNDS: Bounds = [-0.2, 51.5, -0.08, 51.58];

  function moveMap(viewport: Viewport, bounds: Bounds = CAMDEN_BOUNDS) {
    act(() => capturedOnViewportChange?.(viewport, bounds));
  }

  it("puts the viewport in the URL after the map moves", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    moveMap(CAMDEN);

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("lat=51.539");
    expect(url).toContain("lng=-0.143");
    expect(url).toContain("zoom=14");
  });

  it("keeps the filters when the viewport changes", () => {
    render(
      <HomeClient
        initialFilters={{ ...filters, days: ["tue"] }}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    moveMap(CAMDEN);

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("day=tue");
    expect(url).toContain("lat=51.539");
  });

  it("keeps the viewport when a filter changes", async () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={CAMDEN}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Thu" }));

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("day=thu");
    expect(url).toContain("lat=51.539");
  });

  it("keeps the view mode when the viewport changes", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="list"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    moveMap(CAMDEN);

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("view=list");
    expect(url).toContain("lat=51.539");
  });

  it("omits the default viewport from the URL", async () => {
    // `?lat=51.514&lng=-0.09&zoom=13` on every first load makes every shared
    // link longer and says nothing.
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thu" }));

    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).not.toContain("lat=");
    expect(url).not.toContain("lng=");
    expect(url).not.toContain("zoom=");
  });
});

// §6's minimum-zoom guard: below MIN_QUERY_ZOOM the bbox would ask for every
// venue on Earth, so the point is to stop QUERYING, not merely stop drawing.
// Asserting on a spy over getVenues (rather than only on the prompt's
// presence) is what actually proves the query never ran.
describe("HomeClient - minimum zoom guard", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    capturedOnViewportChange = undefined;
  });

  it("does not call getVenues when the viewport is below MIN_QUERY_ZOOM", () => {
    const spy = vi.spyOn(dataModule, "getVenues");
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={{ ...DEFAULT_VIEWPORT, zoom: MIN_QUERY_ZOOM - 1 }}
      />,
    );
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("shows the zoom prompt instead of a venue list", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={{ ...DEFAULT_VIEWPORT, zoom: MIN_QUERY_ZOOM - 1 }}
      />,
    );
    expect(screen.getByText(/zoom in to see quizzes/i)).toBeInTheDocument();
    expect(screen.queryByText(/quizzes found/i)).not.toBeInTheDocument();
  });

  it("shows the same prompt over the map itself in pure Map view, which has no result rail", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="map"
        initialViewport={{ ...DEFAULT_VIEWPORT, zoom: MIN_QUERY_ZOOM - 1 }}
      />,
    );
    expect(screen.getByText(/zoom in to see quizzes/i)).toBeInTheDocument();
  });

  it("resumes querying and shows the ordinary list once zoomed back in", () => {
    const spy = vi.spyOn(dataModule, "getVenues");
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={{ ...DEFAULT_VIEWPORT, zoom: MIN_QUERY_ZOOM - 1 }}
      />,
    );
    expect(spy).not.toHaveBeenCalled();

    act(() =>
      capturedOnViewportChange?.(DEFAULT_VIEWPORT, [-0.3, 51.4, 0.1, 51.6]),
    );

    expect(spy).toHaveBeenCalled();
    expect(
      screen.queryByText(/zoom in to see quizzes/i),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("The Foxed Badger").length).toBeGreaterThan(0);
    spy.mockRestore();
  });
});

// §6's third empty state: a viewport outside the dataset's own (padded)
// footprint means "we don't cover here", which must show the capture - not
// ResultList's ordinary "no quizzes match" copy, which means something
// different (in-coverage, but the filters exclude everything).
describe("HomeClient - coverage capture", () => {
  const NEW_YORK: Viewport = { lat: 40.7, lng: -74, zoom: 13 };

  beforeEach(() => {
    replaceMock.mockClear();
    capturedOnViewportChange = undefined;
  });

  it('shows the capture, not "no quizzes match", for a viewport outside dataset coverage', () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={NEW_YORK}
      />,
    );
    expect(screen.getByText(/no quizzes here yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/no quizzes match/i)).not.toBeInTheDocument();
  });

  it("shows the ordinary empty state, not the capture, when filters exclude everything inside covered London", () => {
    render(
      <HomeClient
        initialFilters={{ ...filters, q: "zzznomatch" }}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(screen.getByText(/no quizzes match/i)).toBeInTheDocument();
    expect(screen.queryByText(/no quizzes here yet/i)).not.toBeInTheDocument();
  });

  it("still queries getVenues for an uncovered viewport - this is a bounded query, not the min-zoom guard", () => {
    const spy = vi.spyOn(dataModule, "getVenues");
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={NEW_YORK}
      />,
    );
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("shows the normal filtered list for the default London viewport - not the capture", () => {
    render(
      <HomeClient
        initialFilters={{ ...filters, days: ["mon"] }}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(screen.queryByText(/no quizzes here yet/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("The Tipsy Vicar").length).toBeGreaterThan(0);
  });
});

// §6/§7's "near me": HomeClient owns `origin` (what cards measure distance
// from) as something separate from `viewport` (where the map is centred) -
// see the comment on `handleNearMe` in HomeClient.tsx for why a later pan
// must not silently swap it back.
describe("HomeClient - near me", () => {
  const USER_LOCATION = { lat: 51.55, lng: -0.05 };

  function stubGeolocationSuccess(coords: { lat: number; lng: number }) {
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: (
          success: (p: {
            coords: { latitude: number; longitude: number };
          }) => void,
        ) =>
          success({ coords: { latitude: coords.lat, longitude: coords.lng } }),
      },
      configurable: true,
      writable: true,
    });
  }

  beforeEach(() => {
    replaceMock.mockClear();
    capturedOnViewportChange = undefined;
    capturedFlyTo = undefined;
  });

  afterEach(() => {
    delete (navigator as unknown as { geolocation?: unknown }).geolocation;
  });

  it("pans the map and puts the resolved position in the URL on a successful click", async () => {
    stubGeolocationSuccess(USER_LOCATION);
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /near me/i }));

    expect(capturedFlyTo).toEqual(USER_LOCATION);
    const url = replaceMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain(`lat=${USER_LOCATION.lat}`);
    expect(url).toContain(`lng=${USER_LOCATION.lng}`);
  });

  it("sets getVenues' origin to the resolved position after a successful click", async () => {
    stubGeolocationSuccess(USER_LOCATION);
    const spy = vi.spyOn(dataModule, "getVenues");
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    spy.mockClear();

    await userEvent.click(screen.getByRole("button", { name: /near me/i }));

    const lastCall = spy.mock.calls.at(-1)!;
    expect(lastCall[0]?.origin).toEqual(USER_LOCATION);
    spy.mockRestore();
  });

  it("keeps the resolved origin after a later manual pan elsewhere - it persists for the session", async () => {
    stubGeolocationSuccess(USER_LOCATION);
    const spy = vi.spyOn(dataModule, "getVenues");
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /near me/i }));
    spy.mockClear();

    act(() =>
      capturedOnViewportChange?.(
        { lat: 51.6, lng: -0.2, zoom: 14 },
        [-0.3, 51.5, -0.1, 51.7],
      ),
    );

    const lastCall = spy.mock.calls.at(-1)!;
    expect(lastCall[0]?.origin).toEqual(USER_LOCATION);
    spy.mockRestore();
  });

  it("leaves the map exactly where it was and explains why on denial", async () => {
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: (
          _success: unknown,
          error: (e: { code: number; message: string }) => void,
        ) => error({ code: 1, message: "denied" }),
      },
      configurable: true,
      writable: true,
    });
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    replaceMock.mockClear();

    await userEvent.click(screen.getByRole("button", { name: /near me/i }));

    // flyTo starts and stays null - a denial never calls handleNearMe, so
    // nothing ever asks the map to move.
    expect(capturedFlyTo).toBeNull();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(screen.getByText(/location access was denied/i)).toBeInTheDocument();
  });

  it("does not render the control at all without a Geolocation API, and the page works unchanged", () => {
    delete (navigator as unknown as { geolocation?: unknown }).geolocation;
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    expect(
      screen.queryByRole("button", { name: /near me/i }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("The Foxed Badger").length).toBeGreaterThan(0);
  });
});

describe("HomeClient - the shared link actually reaches the map", () => {
  const camden: Viewport = { lat: 51.539, lng: -0.143, zoom: 14 };

  it("hands the URL viewport to the map as its opening camera", () => {
    // The defect this guards: MapView hard-coded initialViewState to London,
    // so a shared link rendered correctly on the server and then, the moment
    // the map loaded, jumped to Shoreditch and stripped lat/lng/zoom back out
    // of the URL. SSR honoured the link; the client destroyed it.
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={camden}
      />,
    );
    expect(capturedInitialViewport).toEqual(camden);
  });
});

describe("HomeClient - bounds reported while the map is hidden", () => {
  it("ignores them in list view, where the pane is display:none", () => {
    // A 0x0 container makes mapbox-gl substitute a hard-coded 400x300 box
    // rather than degenerating, and reporting that upward cut list view from
    // 17 venues to 3. Map#resize() fires moveend too, so the Split->List
    // toggle hit the same path.
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="list"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );
    const before = screen.getAllByRole("button", { name: /quiz|·/i }).length;

    act(() => {
      // A phantom 400x300 bbox around the default centre.
      capturedOnViewportChange?.(DEFAULT_VIEWPORT, [-0.1, 51.5, -0.08, 51.53]);
    });

    expect(screen.getAllByRole("button", { name: /quiz|·/i }).length).toBe(
      before,
    );
  });

  it("accepts them in split view, where the map is really on screen", () => {
    render(
      <HomeClient
        initialFilters={filters}
        serverNow={SERVER_NOW}
        initialView="split"
        initialViewport={DEFAULT_VIEWPORT}
      />,
    );

    act(() => {
      capturedOnViewportChange?.(
        DEFAULT_VIEWPORT,
        [-0.095, 51.512, -0.085, 51.516],
      );
    });

    // A genuinely tiny visible viewport SHOULD narrow the list.
    expect(screen.queryByText("The Foxed Badger")).not.toBeInTheDocument();
  });
});
