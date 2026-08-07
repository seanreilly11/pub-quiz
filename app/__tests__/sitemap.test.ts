import { describe, it, expect } from "vitest";
import sitemap from "../sitemap";
import { allVenues } from "@/lib/data";
import { SITE_URL } from "@/lib/site";

const urls = () => sitemap().map((e) => e.url);

describe("sitemap", () => {
  it("includes the home page", () => {
    expect(urls()).toContain(SITE_URL);
  });

  it("includes every listing", () => {
    const listed = urls();
    for (const v of allVenues()) {
      expect(listed, `${v.slug}/${v.eventSlug}`).toContain(
        `${SITE_URL}/quiz/london/${v.slug}/${v.eventSlug}`,
      );
    }
  });

  it("includes the ended listing, which keeps its SEO equity", () => {
    expect(urls()).toContain(
      `${SITE_URL}/quiz/london/the-old-forge-peckham/tuesday-quiz`,
    );
  });

  it("includes the static pages", () => {
    const listed = urls();
    for (const path of ["/meet", "/privacy", "/cookies", "/terms"]) {
      expect(listed).toContain(`${SITE_URL}${path}`);
    }
  });

  it("omits /admin, which is not for the public", () => {
    expect(urls().some((u) => u.includes("/admin"))).toBe(false);
  });

  it("omits venue-level URLs, which redirect", () => {
    // A URL that 307s is not a destination, and listing it invites the crawler
    // to spend budget rediscovering the redirect.
    expect(urls()).not.toContain(
      `${SITE_URL}/quiz/london/the-foxed-badger-shoreditch`,
    );
  });

  it("lists the chooser, which does render", () => {
    expect(urls()).toContain(
      `${SITE_URL}/quiz/london/the-brass-monkey-deptford`,
    );
  });

  it("contains no duplicates", () => {
    const listed = urls();
    expect(new Set(listed).size).toBe(listed.length);
  });

  it("dates each listing from when we last checked it", () => {
    const entry = sitemap().find(
      (e) =>
        e.url ===
        `${SITE_URL}/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz`,
    )!;
    // confirmedDate '2026-06-12' beats foundDate '2026-04-02'.
    expect((entry.lastModified as Date).toISOString().slice(0, 10)).toBe(
      "2026-06-12",
    );
  });

  it("dates the home page from the freshest confirmation in the dataset, not build time", () => {
    // A build-time `new Date()` bumps on every deploy regardless of whether
    // any listing actually changed - exactly what this file's own
    // `lastChecked` doc comment says trains crawlers to ignore the field.
    const home = sitemap().find((e) => e.url === SITE_URL)!;
    const freshest = allVenues()
      .map((v) => v.verification.confirmedDate ?? v.verification.foundDate)
      .sort()
      .at(-1);
    expect((home.lastModified as Date).toISOString().slice(0, 10)).toBe(
      freshest,
    );
  });

  it("ages ended listings yearly, not weekly - they do not change weekly", () => {
    const entry = sitemap().find(
      (e) =>
        e.url === `${SITE_URL}/quiz/london/the-old-forge-peckham/tuesday-quiz`,
    )!;
    expect(entry.changeFrequency).toBe("yearly");
  });
});
