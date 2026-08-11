import { describe, it, expect } from "vitest";
import {
  classifyResultSchema,
  extractedFieldsSchema,
  extractionResponseSchema,
} from "../schema";

const validFields = {
  day: "thu",
  startTime: "20:00",
  frequencyKey: "weekly",
  frequencyDetail: null,
  entryFeeRaw: "£2 per person",
  entryFeeAmount: 2,
  entryFeeBasis: "per_person",
  bookingRequired: false,
  maxTeamSize: 6,
  minAge: null,
  host: null,
  hostCompany: null,
  prize: "bar tab",
  themeRotation: null,
  generalNotes: null,
  headlineNote: "Arrive by 7:45 - fills fast",
  formatTags: ["general", "music"],
};

describe("schema round-trip", () => {
  it("accepts a valid ExtractedFields", () => {
    expect(extractedFieldsSchema.safeParse(validFields).success).toBe(true);
  });

  it("accepts a valid classify result", () => {
    const r = classifyResultSchema.safeParse({
      hasQuiz: true,
      confidence: 0.9,
      reasoning: "It says 'quiz every Thursday'.",
      quizMentions: ["quiz every Thursday"],
    });
    expect(r.success).toBe(true);
  });

  it("accepts a valid extraction response", () => {
    const r = extractionResponseSchema.safeParse({
      fields: validFields,
      fieldConfidence: { day: 0.95, startTime: 0.9 },
      evidence: [{ field: "day", quote: "every Thursday" }],
      needsHuman: false,
    });
    expect(r.success).toBe(true);
  });

  it("defaults additionalQuizzes to [] and accepts a second quiz", () => {
    const noExtras = extractionResponseSchema.safeParse({
      fields: validFields,
      fieldConfidence: {},
      evidence: [],
      needsHuman: false,
    });
    expect(noExtras.success).toBe(true);
    if (noExtras.success) expect(noExtras.data.additionalQuizzes).toEqual([]);

    const twoQuizzes = extractionResponseSchema.safeParse({
      fields: { ...validFields, day: "wed" },
      fieldConfidence: {},
      evidence: [],
      additionalQuizzes: [{ ...validFields, day: "fri" }],
      needsHuman: false,
    });
    expect(twoQuizzes.success).toBe(true);
    if (twoQuizzes.success)
      expect(twoQuizzes.data.additionalQuizzes[0].day).toBe("fri");
  });
});

describe("schema rejects malformed input", () => {
  it("rejects a non-DayKey day", () => {
    expect(
      extractedFieldsSchema.safeParse({ ...validFields, day: "monday" }).success,
    ).toBe(false);
  });

  it("rejects a non-ISO startTime", () => {
    expect(
      extractedFieldsSchema.safeParse({ ...validFields, startTime: "8pm" })
        .success,
    ).toBe(false);
  });

  it("rejects confidence outside 0..1", () => {
    expect(
      classifyResultSchema.safeParse({
        hasQuiz: true,
        confidence: 1.5,
        reasoning: "x",
        quizMentions: [],
      }).success,
    ).toBe(false);
  });

  it("truncates a headlineNote over 60 chars to 60 rather than rejecting", () => {
    const r = extractedFieldsSchema.safeParse({
      ...validFields,
      headlineNote: "x".repeat(80),
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.headlineNote).toHaveLength(60);
  });
});

describe("FORMAT_TAGS union rejects invented tags", () => {
  it("accepts controlled-vocabulary tags", () => {
    expect(
      extractedFieldsSchema.safeParse({
        ...validFields,
        formatTags: ["music", "picture", "bingo"],
      }).success,
    ).toBe(true);
  });

  it("rejects an invented tag", () => {
    expect(
      extractedFieldsSchema.safeParse({
        ...validFields,
        formatTags: ["disco"],
      }).success,
    ).toBe(false);
  });

  it("accepts an empty tag list", () => {
    expect(
      extractedFieldsSchema.safeParse({ ...validFields, formatTags: [] })
        .success,
    ).toBe(true);
  });
});
