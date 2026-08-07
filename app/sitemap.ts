import type { MetadataRoute } from "next";
import { allVenues } from "@/lib/data";
import { eventPath, venuePath, absoluteUrl } from "@/lib/urls";
import { parseISODate } from "@/lib/dates";
import { chooserVenues } from "@/lib/chooserVenues";
import { lastCheckedDate } from "@/lib/trust";

const STATIC_PATHS = ["/meet", "/privacy", "/cookies", "/terms"];

export default function sitemap(): MetadataRoute.Sitemap {
  const venues = allVenues();

  // A venue-level URL is only a destination when the pub runs more than one
  // quiz. With one quiz it 307s, and listing a redirect just spends crawl
  // budget rediscovering it. Grouped by city + slug - the same key every
  // other lookup in the codebase uses - so two venues in different cities
  // that happen to share a slug are never merged into a false multi-quiz venue.
  const choosers = chooserVenues(venues).map((v) => ({
    url: absoluteUrl(venuePath(v)),
    lastModified: lastChecked(lastCheckedDate(v.verification)),
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));

  return [
    {
      url: absoluteUrl(""),
      // Not build time: that bumps on every deploy whether or not any listing
      // actually changed - the exact thing lastChecked's own comment says
      // trains crawlers to ignore the field. The home page aggregates every
      // listing, so the freshest confirmation in the dataset is the honest
      // answer to "when did this page's content last change".
      lastModified: lastChecked(freshestCheck(venues)),
      changeFrequency: "daily",
      priority: 1,
    },
    ...STATIC_PATHS.map((path) => ({
      url: absoluteUrl(path),
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
    ...choosers,
    // Ended listings included: §7a keeps them indexed so a search result that
    // still points here converts into an onward journey rather than a bounce.
    ...venues.map((v) => ({
      url: absoluteUrl(eventPath(v)),
      lastModified: lastChecked(lastCheckedDate(v.verification)),
      // An ended quiz does not change weekly - short of the pub reopening it
      // never changes again, so reusing a live listing's cadence overstates it.
      changeFrequency:
        v.status === "live" ? ("weekly" as const) : ("yearly" as const),
      priority: v.status === "live" ? 0.8 : 0.4,
    })),
  ];
}

/** `lastModified` is a claim about when the page's facts were last verified -
 *  the confirmation date, not the build time. Bumping every URL on every
 *  deploy trains crawlers to ignore the field. */
function lastChecked(iso: string): Date {
  return parseISODate(iso);
}

/** The most recent "last checked" date across every venue - used for the
 *  home page, which aggregates all of them. */
function freshestCheck(venues: ReturnType<typeof allVenues>): string {
  return venues
    .map((v) => lastCheckedDate(v.verification))
    .sort()
    .at(-1)!;
}
