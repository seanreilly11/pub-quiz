import { describe, it, expect } from "vitest";
import { partitionQuizzes } from "../quizPartition";
import type { TriviaVenue } from "../types";

// A pub with one live and one ended quiz. Not reachable with the real mock
// data - every real venue today is either all-live or all-ended - so this
// synthetic fixture is what actually exercises the mixed case (§7a: an ended
// listing keeps its page but is never offered as a choice).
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

describe("partitionQuizzes", () => {
  it("separates live quizzes from ended ones", () => {
    const live = quiz({ eventSlug: "monday-quiz", status: "live" });
    const ended = quiz({
      eventSlug: "thursday-quiz",
      day: "thu",
      status: "ended",
    });

    const result = partitionQuizzes([live, ended]);

    expect(result.live).toEqual([live]);
    expect(result.ended).toEqual([ended]);
  });

  it("returns an empty live list when every quiz has ended", () => {
    const ended = quiz({ status: "ended" });
    expect(partitionQuizzes([ended]).live).toEqual([]);
    expect(partitionQuizzes([ended]).ended).toEqual([ended]);
  });

  it("returns an empty ended list when every quiz is live", () => {
    const live = quiz({ status: "live" });
    expect(partitionQuizzes([live]).ended).toEqual([]);
    expect(partitionQuizzes([live]).live).toEqual([live]);
  });

  it("preserves relative order within each list", () => {
    const a = quiz({ id: "a", eventSlug: "monday-quiz", status: "live" });
    const b = quiz({
      id: "b",
      eventSlug: "tuesday-quiz",
      day: "tue",
      status: "live",
    });
    expect(partitionQuizzes([a, b]).live).toEqual([a, b]);
  });
});
