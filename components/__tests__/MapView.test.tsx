import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import MapView from "../MapView";
import { clusterVenues, type Bounds, type MapItem } from "@/lib/cluster";
import type { VenueWithDistance } from "@/lib/data";
import type { Viewport } from "@/lib/viewport";

// The real Map component needs a WebGL canvas mapbox-gl can't get in jsdom
// (see HomeClient.test.tsx's own note on this). MapView only touches a
// narrow slice of the mapbox-gl API through the ref - resize, getBounds/
// getZoom to seed clustering, easeTo/jumpTo for cluster taps - so a
// stand-in exposing just that slice through the same ref shape is enough to
// test it in isolation.
const resizeMock = vi.fn();
const easeToMock = vi.fn();
const jumpToMock = vi.fn();

// The mock map's "current viewport" - tests set these before firing
// onLoad/onMoveEnd, standing in for the user loading, panning, or zooming a
// real map.
let mockBounds: Bounds = [-0.3, 51.4, 0.1, 51.6];
let mockZoom = 13;
let mockCenter = { lat: 51.5, lng: -0.1 };

let capturedOnLoad: (() => void) | undefined;
let capturedOnMoveEnd: (() => void) | undefined;

type MockMapRef = {
  resize: () => void;
  getMap: () => {
    getBounds: () => { toArray: () => [[number, number], [number, number]] };
    getZoom: () => number;
    getCenter: () => { lat: number; lng: number };
    easeTo: (opts: { center: [number, number]; zoom: number }) => void;
    jumpTo: (opts: { center: [number, number]; zoom: number }) => void;
  };
};

vi.mock("react-map-gl/mapbox", () => {
  const Map = React.forwardRef(function MockMap(
    props: {
      children?: React.ReactNode;
      onLoad?: () => void;
      onMoveEnd?: () => void;
    },
    ref: React.Ref<MockMapRef>,
  ) {
    capturedOnLoad = props.onLoad;
    capturedOnMoveEnd = props.onMoveEnd;
    React.useImperativeHandle(ref, () => ({
      resize: resizeMock,
      getMap: () => ({
        getBounds: () => ({
          toArray: () => [
            [mockBounds[0], mockBounds[1]],
            [mockBounds[2], mockBounds[3]],
          ],
        }),
        getZoom: () => mockZoom,
        getCenter: () => mockCenter,
        easeTo: easeToMock,
        jumpTo: jumpToMock,
      }),
    }));
    return React.createElement(
      "div",
      { "data-testid": "mock-map" },
      props.children,
    );
  });
  const Marker = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children);
  return { __esModule: true, default: Map, Map, Marker };
});

// jsdom has no ResizeObserver. This stand-in captures the callback MapView
// registers so a test can fire it directly, standing in for a real container
// resize.
let roCallback: ResizeObserverCallback | null = null;
class MockResizeObserver {
  constructor(cb: ResizeObserverCallback) {
    roCallback = cb;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

function stubMatchMedia(reducedMotion: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: reducedMotion,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

beforeEach(() => {
  roCallback = null;
  resizeMock.mockClear();
  easeToMock.mockClear();
  jumpToMock.mockClear();
  capturedOnLoad = undefined;
  capturedOnMoveEnd = undefined;
  mockBounds = [-0.3, 51.4, 0.1, 51.6];
  mockZoom = 13;
  mockCenter = { lat: 51.5, lng: -0.1 };
  vi.stubGlobal("ResizeObserver", MockResizeObserver);
  stubMatchMedia(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function makeVenue(id: string, lat: number, lng: number): VenueWithDistance {
  return {
    id,
    slug: id,
    eventSlug: `${id}-quiz`,
    name: `Venue ${id.slice(1)}`,
    area: "Test Area",
    street: "Test St",
    city: "London",
    lat,
    lng,
    day: "mon",
    startTime: "19:00",
    frequency: "Weekly",
    frequencyKey: "weekly",
    anchorDate: "2026-01-05",
    entryFeeRaw: null,
    bookingRequired: null,
    maxTeamSize: null,
    minAge: null,
    prize: null,
    host: null,
    generalNotes: null,
    websiteUrl: "https://example.com",
    verification: {
      source: "pub",
      foundDate: "2026-01-01",
      emailDate: "2026-01-01",
      confirmedDate: null,
    },
    status: "live",
    _distanceMiles: 0,
  };
}

describe("MapView - resize on container change", () => {
  const venues: VenueWithDistance[] = [];

  it("resizes the underlying map when its container is observed to change size", () => {
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    expect(roCallback).not.toBeNull();

    roCallback!([] as unknown as ResizeObserverEntry[], {} as ResizeObserver);

    expect(resizeMock).toHaveBeenCalled();
  });

  it("does not call resize before any container change is observed", () => {
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    expect(resizeMock).not.toHaveBeenCalled();
  });
});

describe("MapView - clustering", () => {
  // Tightly packed so they merge into one cluster well below supercluster's
  // maxZoom (16, set in lib/cluster.ts) and fall back out to individual
  // leaves above it - confirmed against the real clusterVenues() in a
  // throwaway check before writing these zoom numbers into the test.
  const BOUNDS: Bounds = [-0.3, 51.4, 0.1, 51.6];
  const venues: VenueWithDistance[] = Array.from({ length: 6 }, (_, i) =>
    makeVenue(`v${i}`, 51.5074 + i * 0.0005, -0.1278 + i * 0.0005),
  );

  function fireLoad(zoom: number) {
    mockBounds = BOUNDS;
    mockZoom = zoom;
    act(() => capturedOnLoad?.());
  }

  function findCluster(zoom: number) {
    const cluster = clusterVenues(venues, BOUNDS, zoom).find(
      (item): item is Extract<MapItem, { kind: "cluster" }> =>
        item.kind === "cluster",
    );
    if (!cluster)
      throw new Error(
        "expected a cluster at this zoom - fixture or zoom picked wrong",
      );
    return cluster;
  }

  it("renders fewer markers than venues at a low zoom", () => {
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    fireLoad(9);
    expect(screen.getAllByRole("button").length).toBeLessThan(venues.length);
  });

  it("renders one marker per venue at a high zoom", () => {
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    fireLoad(18);
    expect(screen.getAllByRole("button")).toHaveLength(venues.length);
  });

  it("renders the selected venue's pin even when its neighbours are clustered", () => {
    render(
      <MapView venues={venues} selectedId={venues[2].id} onSelect={() => {}} />,
    );
    fireLoad(9);

    // The selected venue still has its own pin...
    expect(
      screen.getByRole("button", { name: new RegExp(venues[2].name) }),
    ).toBeInTheDocument();
    // ...and the rest of the group is still one cluster, not blown apart.
    expect(
      screen.getByRole("button", { name: /quizzes - zoom in/i }),
    ).toBeInTheDocument();
  });

  it("calls the map's easeTo with the cluster's expansion zoom when clicked", async () => {
    const user = userEvent.setup();
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    fireLoad(9);
    const cluster = findCluster(9);

    await user.click(
      screen.getByRole("button", { name: /quizzes - zoom in/i }),
    );

    expect(easeToMock).toHaveBeenCalledWith({
      center: [cluster.lng, cluster.lat],
      zoom: cluster.expansionZoom,
    });
    expect(jumpToMock).not.toHaveBeenCalled();
  });

  it("calls jumpTo instead of easeTo under prefers-reduced-motion", async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    fireLoad(9);
    const cluster = findCluster(9);

    await user.click(
      screen.getByRole("button", { name: /quizzes - zoom in/i }),
    );

    expect(jumpToMock).toHaveBeenCalledWith({
      center: [cluster.lng, cluster.lat],
      zoom: cluster.expansionZoom,
    });
    expect(easeToMock).not.toHaveBeenCalled();
  });

  it("recomputes clusters when the map reports a moved viewport (onMoveEnd)", () => {
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    fireLoad(9);
    expect(screen.getAllByRole("button")).toHaveLength(1); // one cluster

    act(() => {
      mockBounds = BOUNDS;
      mockZoom = 18;
      capturedOnMoveEnd?.();
    });

    expect(screen.getAllByRole("button")).toHaveLength(venues.length);
  });
});

describe("MapView - reporting the viewport to its parent", () => {
  const venues: VenueWithDistance[] = [];

  it("calls onViewportChange on load with the map's centre, zoom and real bounds", () => {
    const onViewportChange = vi.fn();
    mockCenter = { lat: 51.55, lng: -0.12 };
    mockZoom = 14;
    mockBounds = [-0.2, 51.45, 0.0, 51.65];

    render(
      <MapView
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        onViewportChange={onViewportChange}
      />,
    );
    act(() => capturedOnLoad?.());

    const expectedViewport: Viewport = { lat: 51.55, lng: -0.12, zoom: 14 };
    expect(onViewportChange).toHaveBeenCalledWith(
      expectedViewport,
      [-0.2, 51.45, 0.0, 51.65],
    );
  });

  it("calls it again on onMoveEnd, with the updated values", () => {
    const onViewportChange = vi.fn();
    render(
      <MapView
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        onViewportChange={onViewportChange}
      />,
    );
    act(() => capturedOnLoad?.());
    onViewportChange.mockClear();

    mockCenter = { lat: 51.6, lng: -0.05 };
    mockZoom = 16;
    mockBounds = [-0.1, 51.55, 0.0, 51.65];
    act(() => capturedOnMoveEnd?.());

    const expectedViewport: Viewport = { lat: 51.6, lng: -0.05, zoom: 16 };
    expect(onViewportChange).toHaveBeenCalledWith(
      expectedViewport,
      [-0.1, 51.55, 0.0, 51.65],
    );
  });

  it("does not call onViewportChange on an unrelated re-render (e.g. a selectedId change)", () => {
    const onViewportChange = vi.fn();
    const { rerender } = render(
      <MapView
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        onViewportChange={onViewportChange}
      />,
    );
    act(() => capturedOnLoad?.());
    onViewportChange.mockClear();

    rerender(
      <MapView
        venues={venues}
        selectedId="some-id"
        onSelect={() => {}}
        onViewportChange={onViewportChange}
      />,
    );

    expect(onViewportChange).not.toHaveBeenCalled();
  });
});

// §6/§7: Near Me needs the camera to actually move to a position HomeClient
// decides on (the user's real location), not just one the map itself
// reached by panning. Mirrors the existing cluster-tap camera control
// (handleClusterClick) one level up: a prop rather than a ref, consistent
// with how `onViewportChange` already crosses this boundary as data.
describe("MapView - flyTo (programmatic recentring)", () => {
  const venues: VenueWithDistance[] = [];

  it("eases the camera to the given position, keeping the map's current zoom", () => {
    mockZoom = 15;
    render(
      <MapView
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        flyTo={{ lat: 51.6, lng: -0.05 }}
      />,
    );

    expect(easeToMock).toHaveBeenCalledWith({
      center: [-0.05, 51.6],
      zoom: 15,
    });
    expect(jumpToMock).not.toHaveBeenCalled();
  });

  it("jumps instead of easing under prefers-reduced-motion", () => {
    stubMatchMedia(true);
    mockZoom = 12;
    render(
      <MapView
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        flyTo={{ lat: 51.6, lng: -0.05 }}
      />,
    );

    expect(jumpToMock).toHaveBeenCalledWith({
      center: [-0.05, 51.6],
      zoom: 12,
    });
    expect(easeToMock).not.toHaveBeenCalled();
  });

  it("does not move the camera when flyTo is absent", () => {
    render(<MapView venues={venues} selectedId={null} onSelect={() => {}} />);
    expect(easeToMock).not.toHaveBeenCalled();
    expect(jumpToMock).not.toHaveBeenCalled();
  });

  it("does not re-fire on an unrelated re-render - only a new flyTo value moves the camera", () => {
    const target = { lat: 51.6, lng: -0.05 };
    const { rerender } = render(
      <MapView
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        flyTo={target}
      />,
    );
    expect(easeToMock).toHaveBeenCalledTimes(1);

    rerender(
      <MapView
        venues={venues}
        selectedId="some-id"
        onSelect={() => {}}
        flyTo={target}
      />,
    );
    expect(easeToMock).toHaveBeenCalledTimes(1);
  });

  it("fires again for a genuinely new flyTo value, even a repeated click to the same spot", () => {
    const { rerender } = render(
      <MapView
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        flyTo={{ lat: 51.6, lng: -0.05 }}
      />,
    );
    expect(easeToMock).toHaveBeenCalledTimes(1);

    rerender(
      <MapView
        venues={venues}
        selectedId={null}
        onSelect={() => {}}
        flyTo={{ lat: 51.6, lng: -0.05 }}
      />,
    );
    expect(easeToMock).toHaveBeenCalledTimes(2);
  });
});
