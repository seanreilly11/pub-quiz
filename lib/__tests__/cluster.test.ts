import { describe, it, expect } from "vitest";
import { clusterVenues, spreadCoincident, type MapItem } from "../cluster";
import { getVenues } from "../data";

/** A bbox comfortably containing all of London. */
const WORLD: [number, number, number, number] = [-1, 51, 1, 52];
const venues = () => getVenues();

describe("clusterVenues", () => {
  it("returns every venue as its own leaf when fully zoomed in", () => {
    const out = clusterVenues(venues(), WORLD, 20);
    expect(out.every((c) => c.kind === "venue")).toBe(true);
    expect(out).toHaveLength(venues().length);
  });

  it("groups venues into clusters when zoomed out", () => {
    const out = clusterVenues(venues(), WORLD, 9);
    expect(out.length).toBeLessThan(venues().length);
    expect(out.some((c) => c.kind === "cluster")).toBe(true);
  });

  it("never loses a venue", () => {
    // Every venue is either a leaf or inside exactly one cluster. A venue that
    // vanishes at some zoom is a listing nobody can find on the map.
    for (const zoom of [9, 11, 13, 15, 18]) {
      const out = clusterVenues(venues(), WORLD, zoom);
      const total = out.reduce(
        (n, c) => n + (c.kind === "cluster" ? c.count : 1),
        0,
      );
      expect(total, `zoom ${zoom}`).toBe(venues().length);
    }
  });

  it("gives every cluster a count above one", () => {
    // A "cluster" of 1 is just a pin wearing a disguise - it would hide the
    // trust coding for no benefit.
    const out = clusterVenues(venues(), WORLD, 10);
    for (const c of out)
      if (c.kind === "cluster") expect(c.count).toBeGreaterThan(1);
  });

  it("returns stable unique ids so React can key on them", () => {
    const out = clusterVenues(venues(), WORLD, 11);
    expect(new Set(out.map((c) => c.id)).size).toBe(out.length);
  });

  it("excludes venues outside the viewport", () => {
    expect(clusterVenues(venues(), [-1, 60, 1, 61], 12)).toHaveLength(0);
  });

  it("carries the venue through on a leaf, so the pin can be trust-coded", () => {
    const out = clusterVenues(venues(), WORLD, 20);
    const leaf = out.find((c) => c.kind === "venue");
    expect(leaf).toBeDefined();
    if (leaf?.kind === "venue") {
      expect(leaf.venue.verification.source).toMatch(/^(pub|website)$/);
      expect(leaf.id).toBe(leaf.venue.id);
    }
  });

  it("gives a cluster an expansion zoom that actually breaks it apart", () => {
    // Tapping a cluster should land somewhere useful in one step rather than
    // zooming in a level at a time.
    const out = clusterVenues(venues(), WORLD, 10);
    const cluster = out.find((c) => c.kind === "cluster");
    expect(cluster).toBeDefined();
    if (cluster?.kind === "cluster") {
      expect(cluster.expansionZoom).toBeGreaterThan(10);
      expect(cluster.expansionZoom).toBeLessThanOrEqual(18);
    }
  });
});

describe("spreadCoincident", () => {
  const at = (id: string, lat: number, lng: number): MapItem => ({
    kind: "venue",
    id,
    lat,
    lng,
    venue: { id } as never,
  });

  it("leaves a lone pin exactly where it is", () => {
    // Only collisions get moved - everything else must stay truthful about
    // where the venue actually is.
    const [only] = spreadCoincident([at("a", 51.5, -0.1)]);
    expect(only.lat).toBe(51.5);
    expect(only.lng).toBe(-0.1);
  });

  it("separates two pins that share a point", () => {
    // One pub, two quizzes: both rows hold identical coordinates, so without
    // this one pin sits permanently under the other and cannot be clicked.
    const out = spreadCoincident([at("a", 51.5, -0.1), at("b", 51.5, -0.1)]);
    expect(out[0].lat === out[1].lat && out[0].lng === out[1].lng).toBe(false);
  });

  it("keeps them close enough to still read as the same place", () => {
    const out = spreadCoincident([at("a", 51.5, -0.1), at("b", 51.5, -0.1)]);
    for (const item of out) {
      expect(Math.abs(item.lat - 51.5)).toBeLessThan(0.0002);
      expect(Math.abs(item.lng - -0.1)).toBeLessThan(0.0002);
    }
  });

  it("is stable across calls, so a pin never jumps between renders", () => {
    const input = [at("a", 51.5, -0.1), at("b", 51.5, -0.1)];
    expect(spreadCoincident(input)).toEqual(spreadCoincident(input));
  });

  it("loses nothing and changes no ids", () => {
    const input = [
      at("a", 51.5, -0.1),
      at("b", 51.5, -0.1),
      at("c", 51.6, -0.2),
    ];
    const out = spreadCoincident(input);
    expect(out).toHaveLength(3);
    expect(out.map((i) => i.id).sort()).toEqual(["a", "b", "c"]);
  });

  it("separates the real two-quiz pub in the dataset", () => {
    // the-brass-monkey-deptford runs a Monday and a Thursday quiz at one
    // address, which is exactly the case this exists for.
    const out = spreadCoincident(clusterVenues(venues(), WORLD, 20));
    const brass = out.filter(
      (i) => i.kind === "venue" && i.venue.slug === "the-brass-monkey-deptford",
    );
    expect(brass).toHaveLength(2);
    expect(`${brass[0].lat},${brass[0].lng}`).not.toBe(
      `${brass[1].lat},${brass[1].lng}`,
    );
  });
});
