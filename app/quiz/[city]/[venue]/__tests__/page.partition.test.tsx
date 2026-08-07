import { describe, it, expect, vi, beforeEach } from "vitest";
import type { TriviaVenue } from "@/lib/types";

// Defect 4: the mock dataset cannot reach the mixed live/ended branch today -
// every real venue is either all-live or all-ended - so this synthetic
// fixture is built to exercise it. `lib/quizPartition.ts` has its own direct
// unit tests; this file instead checks the ROUTE actually wires that
// function in, which a pure-function test alone cannot prove.
function quiz(overrides: Partial<TriviaVenue>): TriviaVenue {
  return {
    id: "x",
    slug: "the-mixed-arms-hoxton",
    eventSlug: "monday-quiz",
    name: "The Mixed Arms",
    area: "Hoxton",
    street: "Test St",
    city: "London",
    lat: 51.5,
    lng: -0.09,
    day: "mon",
    startTime: "8:00pm",
    frequency: "Weekly",
    frequencyKey: "weekly",
    anchorDate: "2026-07-06",
    entryFeeRaw: null,
    bookingRequired: null,
    maxTeamSize: null,
    minAge: null,
    prize: null,
    host: null,
    generalNotes: null,
    websiteUrl: "https://mixedarms.example",
    verification: {
      source: "pub",
      foundDate: "2026-01-01",
      emailDate: "2026-01-02",
      confirmedDate: "2026-06-01",
    },
    status: "live",
    ...overrides,
  };
}

const LIVE = quiz({ id: "live", eventSlug: "monday-quiz", status: "live" });
const ENDED = quiz({
  id: "ended",
  eventSlug: "thursday-quiz",
  day: "thu",
  status: "ended",
});

const redirect = vi.fn((path: string) => {
  throw new Error(`REDIRECT:${path}`);
});
const permanentRedirect = vi.fn((path: string) => {
  throw new Error(`PERMANENT:${path}`);
});
const notFound = vi.fn(() => {
  throw new Error("NOT_FOUND");
});
const getVenueQuizzes = vi.fn(() => [LIVE, ENDED]);

vi.mock("next/navigation", () => ({ redirect, permanentRedirect, notFound }));
vi.mock("@/lib/data", () => ({ getVenueQuizzes }));

const { default: VenuePage, generateMetadata } = await import("../page");

beforeEach(() => {
  redirect.mockClear();
  permanentRedirect.mockClear();
  notFound.mockClear();
  getVenueQuizzes.mockClear();
  getVenueQuizzes.mockImplementation(() => [LIVE, ENDED]);
});

describe("/quiz/[city]/[venue] - a pub with one live and one ended quiz", () => {
  it("redirects to the single live quiz rather than rendering a chooser that includes the ended one", async () => {
    await expect(
      VenuePage({
        params: Promise.resolve({
          city: "london",
          venue: "the-mixed-arms-hoxton",
        }),
      }),
    ).rejects.toThrow(
      "REDIRECT:/quiz/london/the-mixed-arms-hoxton/monday-quiz",
    );
  });

  it("counts only the live quiz in generateMetadata, not the ended one", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({
        city: "london",
        venue: "the-mixed-arms-hoxton",
      }),
    });
    // "runs 2 pub quizzes a week" would be false - only one still runs.
    expect(meta.description).toContain("runs one pub quiz a week");
  });

  it("redirects to the ended quiz rather than 404ing when no live quiz remains", async () => {
    getVenueQuizzes.mockImplementation(() => [ENDED]);
    await expect(
      VenuePage({
        params: Promise.resolve({
          city: "london",
          venue: "the-mixed-arms-hoxton",
        }),
      }),
    ).rejects.toThrow(
      "REDIRECT:/quiz/london/the-mixed-arms-hoxton/thursday-quiz",
    );
    expect(notFound).not.toHaveBeenCalled();
  });
});
