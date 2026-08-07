import { describe, it, expect, vi, afterEach } from "vitest";
import { SITE_URL } from "../site";
import { eventPath, venuePath, absoluteUrl } from "../urls";

const venue = {
  city: "London",
  slug: "the-foxed-badger-shoreditch",
  eventSlug: "tuesday-quiz",
};

describe("eventPath", () => {
  it("builds the three-segment path with a lowercased city", () => {
    expect(eventPath(venue)).toBe(
      "/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz",
    );
  });
});

describe("venuePath", () => {
  it("builds the two-segment venue-level path", () => {
    expect(venuePath(venue)).toBe("/quiz/london/the-foxed-badger-shoreditch");
  });
});

describe("absoluteUrl", () => {
  it("prefixes a path with the site origin", () => {
    expect(absoluteUrl("/quiz/london/x/y")).toBe(`${SITE_URL}/quiz/london/x/y`);
  });

  it("does not double the slash when the origin already ends in one", () => {
    // SITE_URL is normalised at source, so this pins the normalisation rather
    // than the current literal value.
    expect(absoluteUrl("/")).toBe(`${SITE_URL}/`);
    expect(SITE_URL.endsWith("/")).toBe(false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("strips a trailing slash off NEXT_PUBLIC_SITE_URL", async () => {
    // site.ts reads process.env at module-import time, so exercising the
    // `.replace(/\/+$/, '')` normalisation needs a fresh module instance -
    // importing the already-loaded module would just see the cached constant.
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://x.com/");
    vi.resetModules();
    const { SITE_URL: stubbed } = await import("../site");
    expect(stubbed).toBe("https://x.com");
  });
});
