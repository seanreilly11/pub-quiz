/** §6: the map answers *where*, the list answers *what*, and split shows both.
 *  List is a first-class full-width view, not a mobile fallback — it is the
 *  right tool when someone is comparing five pubs on detail rather than
 *  location. */
export type ViewMode = 'map' | 'list' | 'split';

const MODES: ViewMode[] = ['map', 'list', 'split'];

/** Split is the desktop default: map + filter rail + results together. */
export const DEFAULT_VIEW: ViewMode = 'split';

export function isViewMode(value: unknown): value is ViewMode {
  return typeof value === 'string' && (MODES as string[]).includes(value);
}

/**
 * A `view` query param, or the default.
 *
 * Never throws on a hand-edited URL: an unrecognised value falls back rather
 * than leaving the page in a state no toggle can describe.
 */
export function parseViewMode(value: string | undefined): ViewMode {
  return isViewMode(value) ? value : DEFAULT_VIEW;
}
