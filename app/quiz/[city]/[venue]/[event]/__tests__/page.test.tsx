import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { allVenues } from "@/lib/data";

const notFound = vi.fn(() => {
  throw new Error("NOT_FOUND");
});
const permanentRedirect = vi.fn((path: string) => {
  throw new Error(`PERMANENT:${path}`);
});

vi.mock("next/navigation", () => ({ notFound, permanentRedirect }));

const {
  default: ListingPage,
  generateStaticParams,
  generateMetadata,
} = await import("../page");

beforeEach(() => {
  notFound.mockClear();
  permanentRedirect.mockClear();
});

describe("generateStaticParams", () => {
  it("emits one entry per listing, ended included", () => {
    const params = generateStaticParams();
    expect(params).toHaveLength(allVenues().length);
  });

  it("emits all three segments", () => {
    const params = generateStaticParams();
    expect(params).toContainEqual({
      city: "london",
      venue: "the-brass-monkey-deptford",
      event: "thursday-quiz",
    });
  });

  it("includes the ended listing, so its page is still built", () => {
    expect(generateStaticParams()).toContainEqual({
      city: "london",
      venue: "the-old-forge-peckham",
      event: "tuesday-quiz",
    });
  });
});

describe("generateMetadata", () => {
  it("canonicalises to the page itself", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({
        city: "london",
        venue: "the-foxed-badger-shoreditch",
        event: "tuesday-quiz",
      }),
    });
    expect(meta.alternates?.canonical).toBe(
      "/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz",
    );
  });

  it("returns empty metadata for an unknown listing rather than throwing", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ city: "london", venue: "nope", event: "nope" }),
    });
    expect(meta).toEqual({});
  });
});

describe("ListingPage - default export", () => {
  // §7a / §4: a retired slug must only 308 to a destination that actually
  // exists. Verified live before this fix: /quiz/london/the-foxed-badger/
  // no-such-quiz → 308 → /quiz/london/the-foxed-badger-shoreditch/no-such-quiz,
  // which itself 404s. A 308 is cached near-permanently, so that was a
  // permanent client-side redirect to a dead end.
  it("redirects a retired venue slug to the current slug when the event slug is valid", async () => {
    await expect(
      ListingPage({
        params: Promise.resolve({
          city: "london",
          venue: "the-foxed-badger",
          event: "tuesday-quiz",
        }),
      }),
    ).rejects.toThrow(
      "PERMANENT:/quiz/london/the-foxed-badger-shoreditch/tuesday-quiz",
    );
    expect(notFound).not.toHaveBeenCalled();
  });

  it("404s a retired venue slug when the event slug is invalid, without redirecting", async () => {
    await expect(
      ListingPage({
        params: Promise.resolve({
          city: "london",
          venue: "the-foxed-badger",
          event: "no-such-quiz",
        }),
      }),
    ).rejects.toThrow("NOT_FOUND");
    expect(permanentRedirect).not.toHaveBeenCalled();
  });

  it("404s an unknown venue", async () => {
    await expect(
      ListingPage({
        params: Promise.resolve({
          city: "london",
          venue: "no-such-pub-nowhere",
          event: "whatever",
        }),
      }),
    ).rejects.toThrow("NOT_FOUND");
    expect(permanentRedirect).not.toHaveBeenCalled();
  });

  it("renders a live listing", async () => {
    const el = await ListingPage({
      params: Promise.resolve({
        city: "london",
        venue: "the-foxed-badger-shoreditch",
        event: "tuesday-quiz",
      }),
    });
    const html = renderToStaticMarkup(el);
    expect(html).toContain("The Foxed Badger");
    // A live listing with a resolvable next occurrence carries JSON-LD.
    expect(html).toContain("application/ld+json");
  });
});
