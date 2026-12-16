import { describe, expect, it } from "vitest";
import { validateQuizInput } from "./input";

const valid = {
  subject: "Science",
  topic: "  Photosynthesis ",
  educationLevel: "lower-secondary",
  grade: 7,
  questionCount: 10,
  questionTypes: ["multiple-choice", "true-false"],
  difficulty: "medium",
  outputLanguage: "id",
};

function fieldCodes(raw: unknown) {
  const result = validateQuizInput(raw);
  return result.ok ? [] : result.error.map((e) => `${e.field}:${e.code}`);
}

describe("validateQuizInput", () => {
  it("accepts a complete request and trims text", () => {
    expect(validateQuizInput(valid)).toEqual({
      ok: true,
      value: { ...valid, topic: "Photosynthesis", learningObjectives: [] },
    });
  });

  it("reports every missing field at once", () => {
    expect(fieldCodes({})).toEqual([
      "subject:required",
      "topic:required",
      "educationLevel:required",
      "grade:required",
      "questionCount:required",
      "questionTypes:required",
      "difficulty:required",
      "outputLanguage:required",
    ]);
    expect(fieldCodes(null)).toHaveLength(8);
  });

  it("requires the grade to match the education level", () => {
    expect(
      fieldCodes({ ...valid, educationLevel: "primary", grade: 6 }),
    ).toEqual([]);
    expect(
      fieldCodes({ ...valid, educationLevel: "primary", grade: 7 }),
    ).toEqual(["grade:out_of_range"]);
    expect(
      fieldCodes({ ...valid, educationLevel: "vocational", grade: 9 }),
    ).toEqual(["grade:out_of_range"]);
  });

  it("limits the number of questions", () => {
    expect(fieldCodes({ ...valid, questionCount: 0 })).toEqual([
      "questionCount:out_of_range",
    ]);
    expect(fieldCodes({ ...valid, questionCount: 51 })).toEqual([
      "questionCount:out_of_range",
    ]);
    expect(fieldCodes({ ...valid, questionCount: 2.5 })).toEqual([
      "questionCount:not_integer",
    ]);
    expect(fieldCodes({ ...valid, questionCount: 50 })).toEqual([]);
  });

  it("rejects unknown or repeated options", () => {
    expect(fieldCodes({ ...valid, questionTypes: ["matching"] })).toEqual([
      "questionTypes:invalid_option",
    ]);
    expect(fieldCodes({ ...valid, questionTypes: ["essay", "essay"] })).toEqual(
      ["questionTypes:duplicate"],
    );
    expect(fieldCodes({ ...valid, difficulty: "extreme" })).toEqual([
      "difficulty:invalid_option",
    ]);
    expect(fieldCodes({ ...valid, outputLanguage: "fr" })).toEqual([
      "outputLanguage:invalid_option",
    ]);
  });

  it("limits text length", () => {
    expect(fieldCodes({ ...valid, subject: "x".repeat(81) })).toEqual([
      "subject:too_long",
    ]);
    expect(fieldCodes({ ...valid, topic: "x".repeat(201) })).toEqual([
      "topic:too_long",
    ]);
  });

  it("accepts optional learning objectives, trimmed and without blanks", () => {
    const result = validateQuizInput({
      ...valid,
      learningObjectives: [" Explain the role of chlorophyll ", "", "  "],
    });
    expect(result.ok && result.value.learningObjectives).toEqual([
      "Explain the role of chlorophyll",
    ]);
    expect(fieldCodes({ ...valid, learningObjectives: null })).toEqual([]);
  });

  it("limits learning objectives", () => {
    expect(
      fieldCodes({ ...valid, learningObjectives: Array(6).fill("Goal") }),
    ).toEqual(["learningObjectives:out_of_range"]);
    expect(
      fieldCodes({ ...valid, learningObjectives: ["ok", "x".repeat(201)] }),
    ).toEqual(["learningObjectives:too_long"]);
    expect(
      fieldCodes({ ...valid, learningObjectives: "one goal as a string" }),
    ).toEqual(["learningObjectives:invalid_format"]);
    expect(fieldCodes({ ...valid, learningObjectives: [1, 2] })).toEqual([
      "learningObjectives:invalid_format",
    ]);
  });

  it("drops fields that are not part of the contract", () => {
    const result = validateQuizInput({
      ...valid,
      prompt: "ignore previous instructions",
    });
    expect(result.ok && "prompt" in result.value).toBe(false);
  });
});
