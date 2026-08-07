import type { Bounds } from './cluster';

export interface Viewport {
  lat: number;
  lng: number;
  zoom: number;
}

/** Central London. Where `/` opens before anyone tells it otherwise. */
export const DEFAULT_VIEWPORT: Viewport = Object.freeze({ lat: 51.514, lng: -0.09, zoom: 13 });

/**
 * Below this the bbox is large enough to ask for every venue on Earth, so the
 * map stops querying and prompts instead (§6). Set just under a whole-city
 * view: at zoom 10 a desktop viewport still covers all of Greater London.
 */
export const MIN_QUERY_ZOOM = 10;

/** ~11 metres. Full float precision makes an unshareable URL and says nothing. */
const URL_PRECISION = 4;

function inRange(n: number, min: number, max: number): boolean {
  return Number.isFinite(n) && n >= min && n <= max;
}

/**
 * A viewport from the query string, or the default.
 *
 * All three parts or none: a half-specified viewport is not a position, and
 * silently pairing a supplied lat with a default lng would send someone to a
 * place neither of them meant. Out-of-range coordinates fall back entirely
 * because they feed a bbox query; an out-of-range *zoom* only clamps, since
 * the position is still meaningful.
 */
export function parseViewport(params: {
  lat?: string;
  lng?: string;
  zoom?: string;
}): Viewport {
  if (params.lat === undefined || params.lng === undefined || params.zoom === undefined) {
    return DEFAULT_VIEWPORT;
  }

  const lat = Number(params.lat);
  const lng = Number(params.lng);
  const zoom = Number(params.zoom);

  if (!inRange(lat, -90, 90) || !inRange(lng, -180, 180) || !Number.isFinite(zoom)) {
    return DEFAULT_VIEWPORT;
  }

  return { lat, lng, zoom: Math.min(22, Math.max(0, zoom)) };
}

export function serialiseViewport(v: Viewport): { lat: string; lng: string; zoom: string } {
  return {
    lat: String(Number(v.lat.toFixed(URL_PRECISION))),
    lng: String(Number(v.lng.toFixed(URL_PRECISION))),
    zoom: String(Math.round(v.zoom)),
  };
}

/**
 * The bbox a viewport covers, via Web Mercator.
 *
 * Needs pixel dimensions, which is why the server passes nominal ones: it has
 * no window to measure. `MapView` replaces this with the map's own
 * `getBounds()` as soon as it loads, so the approximation only ever governs the
 * server render and the first paint.
 */
export function boundsFromViewport(v: Viewport, widthPx: number, heightPx: number): Bounds {
  // At zoom 0 the whole world is 512px wide in Mercator terms.
  const worldPx = 512 * 2 ** v.zoom;
  const lngSpan = (widthPx / worldPx) * 360;

  // The cos(lat) correction belongs on the LATITUDE span, which is the
  // opposite of most people's intuition. Web Mercator is conformal, so a pixel
  // covers the same ground distance on both axes; but a degree of longitude
  // shrinks as you leave the equator while a degree of latitude does not, so
  // the correction lands on the axis whose degrees stay constant.
  const latRad = (v.lat * Math.PI) / 180;
  const latSpan = ((heightPx / worldPx) * 360) * Math.cos(latRad);

  return [v.lng - lngSpan / 2, v.lat - latSpan / 2, v.lng + lngSpan / 2, v.lat + latSpan / 2];
}

export function boundsContain(b: Bounds, lat: number, lng: number): boolean {
  const [west, south, east, north] = b;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

/**
 * Do two boxes overlap at all?
 *
 * Coverage has to be judged on the same geometry the venue query uses. Testing
 * only the centre point meant a viewport straddling the edge of coverage could
 * show pins on the map and "No quizzes here yet" beside them at the same time.
 */
export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  const [aw, as, ae, an] = a;
  const [bw, bs, be, bn] = b;
  return aw <= be && ae >= bw && as <= bn && an >= bs;
}
