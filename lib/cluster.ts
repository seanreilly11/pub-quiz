import Supercluster from "supercluster";
import type { VenueWithDistance } from "./data";

/** One thing to draw on the map: either a single venue or a group of them. */
export type MapItem =
  | {
      kind: "venue";
      id: string;
      lat: number;
      lng: number;
      venue: VenueWithDistance;
    }
  | {
      kind: "cluster";
      id: string;
      lat: number;
      lng: number;
      count: number;
      expansionZoom: number;
    };

/** [west, south, east, north] - the order supercluster expects. */
export type Bounds = [number, number, number, number];

type ClusterProps = { venueIndex: number };

/**
 * Group venues for the current viewport.
 *
 * Kept out of the map component and pure so the grouping can be tested without
 * a WebGL context - §9 makes clustering "a real requirement rather than a
 * nicety at 50+ venues", which means it has to be provably correct, and a
 * component that only renders under a live Mapbox token is not.
 */
export function clusterVenues(
  venues: VenueWithDistance[],
  bounds: Bounds,
  zoom: number,
): MapItem[] {
  const index = new Supercluster<ClusterProps>({ radius: 60, maxZoom: 16 });

  index.load(
    venues.map((v, venueIndex) => ({
      type: "Feature",
      properties: { venueIndex },
      geometry: { type: "Point", coordinates: [v.lng, v.lat] },
    })),
  );

  return index.getClusters(bounds, Math.round(zoom)).map((feature) => {
    const [lng, lat] = feature.geometry.coordinates;
    const { properties } = feature;

    // supercluster discriminates cluster-vs-point at runtime via this flag,
    // but the return type is a bare union - narrow on it explicitly rather
    // than asserting, so a schema change here is a compile error, not a
    // silent mistype.
    if ("cluster" in properties && properties.cluster) {
      const clusterId = properties.cluster_id;
      return {
        kind: "cluster" as const,
        id: `cluster-${clusterId}`,
        lat,
        lng,
        count: properties.point_count,
        // What zoom this cluster breaks apart at, so tapping it can go straight
        // there rather than stepping in one level at a time.
        expansionZoom: Math.min(index.getClusterExpansionZoom(clusterId), 18),
      };
    }

    const venue = venues[properties.venueIndex];
    return { kind: "venue" as const, id: venue.id, lat, lng, venue };
  });
}

/** How far apart to nudge pins that would otherwise sit on the same point.
 *  ~11 metres - invisible at the zooms where they would cluster anyway, and
 *  roughly 18px apart at zoom 18, which is enough to hit either one. */
const COINCIDENT_OFFSET_DEG = 0.0001;

/**
 * Fan out leaves that share exact coordinates.
 *
 * One pub can run two quizzes, and those rows legitimately hold identical
 * lat/lng. Above supercluster's maxZoom nothing groups them, so both render as
 * separate pins at the same point and one sits permanently underneath the
 * other - unreachable, and its card's cross-highlight points at a pin nobody
 * can see.
 *
 * Applied as a rendering step rather than inside `clusterVenues` so the
 * grouping stays an honest statement about where venues are; this only decides
 * where to *draw* them once two would collide.
 */
export function spreadCoincident(items: MapItem[]): MapItem[] {
  const groups = new Map<string, MapItem[]>();
  for (const item of items) {
    const key = `${item.lat},${item.lng}`;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }

  return items.map((item) => {
    const group = groups.get(`${item.lat},${item.lng}`)!;
    if (group.length === 1) return item;

    // Arrange the colliding pins evenly around a small circle. Index within
    // the group rather than a running counter, so the same input always
    // produces the same output - a pin that jumped position between renders
    // would be worse than one hidden behind another.
    const i = group.indexOf(item);
    const angle = (2 * Math.PI * i) / group.length;
    return {
      ...item,
      lat: item.lat + COINCIDENT_OFFSET_DEG * Math.sin(angle),
      lng: item.lng + COINCIDENT_OFFSET_DEG * Math.cos(angle),
    };
  });
}
