import { describe, it, expect } from "vitest";
import {
  DEFAULT_VIEWPORT,
  MIN_QUERY_ZOOM,
  parseViewport,
  serialiseViewport,
  boundsFromViewport,
  boundsContain,
} from "../viewport";

describe("parseViewport", () => {
  it("reads a full viewport from the query string", () => {
    expect(parseViewport({ lat: "51.52", lng: "-0.08", zoom: "14" })).toEqual({
      lat: 51.52,
      lng: -0.08,
      zoom: 14,
    });
  });

  it("falls back to the default when nothing is given", () => {
    expect(parseViewport({})).toEqual(DEFAULT_VIEWPORT);
  });

  it("falls back rather than trusting a hand-edited URL", () => {
    // A viewport is user-supplied and ends up in a bbox query. Out-of-range
    // coordinates must not reach it.
    expect(parseViewport({ lat: "999", lng: "-0.08", zoom: "14" })).toEqual(
      DEFAULT_VIEWPORT,
    );
    expect(parseViewport({ lat: "51.52", lng: "400", zoom: "14" })).toEqual(
      DEFAULT_VIEWPORT,
    );
    expect(parseViewport({ lat: "here", lng: "-0.08", zoom: "14" })).toEqual(
      DEFAULT_VIEWPORT,
    );
  });

  it("clamps an out-of-range zoom instead of discarding the position", () => {
    expect(parseViewport({ lat: "51.52", lng: "-0.08", zoom: "99" }).zoom).toBe(
      22,
    );
    expect(parseViewport({ lat: "51.52", lng: "-0.08", zoom: "-5" }).zoom).toBe(
      0,
    );
  });

  it("needs all three parts - a half-specified viewport is not a viewport", () => {
    expect(parseViewport({ lat: "51.52" })).toEqual(DEFAULT_VIEWPORT);
  });
});

describe("serialiseViewport", () => {
  it("round-trips through parse", () => {
    const v = { lat: 51.5231, lng: -0.0812, zoom: 15 };
    expect(parseViewport(serialiseViewport(v))).toEqual(v);
  });

  it("rounds coordinates to something a URL can carry sanely", () => {
    // Full float precision makes an unreadable, unshareable URL and says
    // nothing useful - 4dp is ~11 metres.
    const out = serialiseViewport({
      lat: 51.52311111,
      lng: -0.08122222,
      zoom: 15,
    });
    expect(out.lat).toBe("51.5231");
    expect(out.lng).toBe("-0.0812");
  });
});

describe("boundsFromViewport", () => {
  it("returns [west, south, east, north]", () => {
    const [w, s, e, n] = boundsFromViewport(
      { lat: 51.5, lng: -0.1, zoom: 13 },
      1280,
      800,
    );
    expect(w).toBeLessThan(e);
    expect(s).toBeLessThan(n);
    expect(w).toBeLessThan(-0.1);
    expect(e).toBeGreaterThan(-0.1);
  });

  it("covers less ground as it zooms in", () => {
    const wide = boundsFromViewport(
      { lat: 51.5, lng: -0.1, zoom: 10 },
      1280,
      800,
    );
    const tight = boundsFromViewport(
      { lat: 51.5, lng: -0.1, zoom: 15 },
      1280,
      800,
    );
    expect(tight[2] - tight[0]).toBeLessThan(wide[2] - wide[0]);
  });

  it("is wider than it is tall on a landscape viewport", () => {
    const [w, s, e, n] = boundsFromViewport(
      { lat: 51.5, lng: -0.1, zoom: 13 },
      1280,
      800,
    );
    expect(e - w).toBeGreaterThan(n - s);
  });

  it("puts the whole 50-venue dataset in view at the default London viewport zoomed out", () => {
    // A sanity check on the maths against real coordinates rather than only
    // against itself.
    const bounds = boundsFromViewport(
      { ...DEFAULT_VIEWPORT, zoom: 10 },
      1280,
      800,
    );
    expect(boundsContain(bounds, 51.592, -0.013)).toBe(true); // Walthamstow
    expect(boundsContain(bounds, 51.457, -0.192)).toBe(true); // Wandsworth
  });
});

describe("boundsContain", () => {
  it("includes a point inside", () => {
    expect(boundsContain([-1, 51, 1, 52], 51.5, 0)).toBe(true);
  });

  it("excludes a point outside", () => {
    expect(boundsContain([-1, 51, 1, 52], 53, 0)).toBe(false);
    expect(boundsContain([-1, 51, 1, 52], 51.5, 2)).toBe(false);
  });
});

describe("MIN_QUERY_ZOOM", () => {
  it("is low enough to see a whole city and high enough to bound the query", () => {
    expect(MIN_QUERY_ZOOM).toBeGreaterThan(0);
    expect(MIN_QUERY_ZOOM).toBeLessThan(DEFAULT_VIEWPORT.zoom);
  });
});
