/**
 * Slugify a URL pathname for use in a snapshot filename. This is a filename
 * slug (lossy, filesystem-safe), NOT the reserved-slug-aware venue slugifier in
 * the web app's lib/slugify.ts - a different job, so it lives here rather than
 * reaching across the standalone/web boundary.
 */
const MAX_SLUG_LEN = 80;

export function slugifyPath(pathname: string): string {
  const cleaned = pathname
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-") // reserved chars, unicode, separators -> '-'
    .replace(/^-+|-+$/g, ""); // trim leading/trailing '-'
  const slug = cleaned || "root"; // empty pathname ('' or '/') -> 'root'
  if (slug.length <= MAX_SLUG_LEN) return slug;
  return slug.slice(0, MAX_SLUG_LEN).replace(/-+$/g, "");
}

/** Compact, sortable UTC timestamp for snapshot filenames: 20260807T142153Z. */
export function compactTimestamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}
