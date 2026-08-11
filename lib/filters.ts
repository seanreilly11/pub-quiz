import type { FilterState, DayKey } from "./types";

/** The query-string shape `/` accepts. Every field optional and untrusted. */
export interface SearchParams {
  day?: string;
  q?: string;
  tonight?: string;
  view?: string;
  /** Parsed by `parseViewport`, not here - this type just has to carry the
   *  three parts through from `searchParams` to that call. */
  lat?: string;
  lng?: string;
  zoom?: string;
}

const VALID_DAYS = new Set<string>([
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
]);

/**
 * Turn an untrusted query string into filters.
 *
 * Lives in `lib/` rather than inside the route so it can be tested directly.
 * It previously sat module-private in `app/page.tsx`, where nothing covered it
 * - which is how it came to hold a different default radius from `getVenues`,
 * making the result set depend on whether you arrived via the URL. The
 * radius is gone now - the viewport decides what's on screen - so there is no
 * longer a default to keep in sync.
 *
 * Never throws on a hand-edited URL: an unknown day falls back to 'any',
 * because a link someone shares is the only way to share a filter and it must
 * not be able to break the page.
 */
export function parseFilters(params: SearchParams): FilterState {
  const tonight = params.tonight === "1";
  // Tonight and a day filter are mutually exclusive; tonight wins if both appear.
  // `day` is comma-separated ("mon,wed"); unknown tokens are dropped, dupes
  // collapsed, so a hand-edited URL can never break the page.
  const days = tonight
    ? []
    : [
        ...new Set(
          (params.day ?? "")
            .split(",")
            .map((d) => d.trim().toLowerCase())
            .filter((d): d is DayKey => VALID_DAYS.has(d)),
        ),
      ];
  const q = typeof params.q === "string" ? params.q : "";
  return { days, q, tonight };
}
