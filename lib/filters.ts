import type { FilterState, DayKey } from './types';
import { DEFAULT_WITHIN, MAX_WITHIN } from './geo';

/** The query-string shape `/` accepts. Every field optional and untrusted. */
export interface SearchParams {
  day?: string;
  within?: string;
  q?: string;
  tonight?: string;
  view?: string;
}

const VALID_DAYS = new Set<string>(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);

/**
 * Turn an untrusted query string into filters.
 *
 * Lives in `lib/` rather than inside the route so it can be tested directly.
 * It previously sat module-private in `app/page.tsx`, where nothing covered it
 * — which is how it came to hold a different default radius from `getVenues`,
 * making the result set depend on whether you arrived via the URL.
 *
 * Never throws on a hand-edited URL: an out-of-range radius clamps and an
 * unknown day falls back to 'any', because a link someone shares is the only
 * way to share a filter and it must not be able to break the page.
 */
export function parseFilters(params: SearchParams): FilterState {
  const tonight = params.tonight === '1';
  // Tonight and a day filter are mutually exclusive; tonight wins if both appear.
  const day = !tonight && VALID_DAYS.has(params.day ?? '') ? (params.day as DayKey) : 'any';
  // `Number(x) || DEFAULT` would treat '0' as absent, because 0 is falsy — so
  // `?within=0` fell back to the default while `?within=-4` clamped to the
  // floor. Distinguishing "no number given" from "a number out of range" makes
  // every out-of-range value behave the same way.
  const raw = params.within ? Number(params.within) : NaN;
  const within = Number.isFinite(raw)
    ? Math.min(MAX_WITHIN, Math.max(0.5, raw))
    : DEFAULT_WITHIN;
  const q = typeof params.q === 'string' ? params.q : '';
  return { day, within, q, tonight };
}
