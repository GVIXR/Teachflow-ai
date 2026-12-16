import { describe, expect, it } from "vitest";
import type { QuizInput } from "./input";
import { parseQuizOutput, parseStoredQuiz } from "./output";

const input: QuizInput = {
  subject: "Science",
  topic: "Photosynthesis",
  educationLevel: "lower-secondary",
  grade: 7,
  questionCount: 2,
  questionTypes: ["multiple-choice", "true-false"],
  difficulty: "easy",
  outputLanguage: "en",
  learningObjectives: [],
};

const mc = {
  type: "multiple-choice",
  prompt: "What do plants need for photosynthesis?",
  options: ["Sunlight", "Sand", "Salt"],
  correctOption: 0,
};
const tf = {
  type: "true-false",
  prompt: "Plants release oxygen.",
  answer: true,
};

function reason(raw: unknown, request: QuizInput = input): string {
  const result = parseQuizOutput(raw, request);
  return result.ok ? "ok" : result.error;
}

describe("parseQuizOutput", () => {
  it("accepts a well-formed quiz and drops unknown fields", () => {
    const result = parseQuizOutput(
      { title: " Plants ", questions: [{ ...mc, extra: 1 }, tf], model: "x" },
      input,
    );
    expect(result).toEqual({
      ok: true,
      value: { title: "Plants", questions: [mc, tf] },
    });
  });

  it("rejects non-objects and missing parts", () => {
    expect(reason("text")).toMatch(/not an object/);
    expect(reason({ questions: [mc, tf] })).toMatch(/no title/);
    expect(reason({ title: "T" })).toMatch(/no questions/);
  });

  it("requires exactly the requested number of questions", () => {
    expect(reason({ title: "T", questions: [mc] })).toBe(
      "Expected 2 questions, got 1.",
    );
  });

  it("rejects question types that were not requested", () => {
    const essay = { type: "essay", prompt: "Explain." };
    expect(reason({ title: "T", questions: [mc, essay] })).toMatch(
      /Question 2: type "essay"/,
    );
  });

  it("validates multiple-choice answers", () => {
    const check = (q: object) =>
      reason({ title: "T", questions: [{ ...mc, ...q }, tf] });
    expect(check({ options: ["Only one"] })).toMatch(/options/);
    expect(check({ options: ["A", "a"] })).toMatch(/duplicate/);
    expect(check({ options: ["A", ""] })).toMatch(/empty option/);
    expect(check({ correctOption: 3 })).toMatch(/correctOption/);
    expect(check({ correctOption: "0" })).toMatch(/correctOption/);
  });

  it("validates true/false answers", () => {
    expect(
      reason({ title: "T", questions: [mc, { ...tf, answer: "yes" }] }),
    ).toMatch(/Question 2: answer must be boolean/);
  });

  it("handles short-answer and essay questions", () => {
    const request: QuizInput = {
      ...input,
      questionTypes: ["short-answer", "essay"],
    };
    const short = {
      type: "short-answer",
      prompt: "Name the gas.",
      sampleAnswer: "Oxygen",
    };
    const essay = { type: "essay", prompt: "Explain why leaves are green." };
    expect(reason({ title: "T", questions: [short, essay] }, request)).toBe(
      "ok",
    );
    expect(
      reason(
        { title: "T", questions: [{ ...short, sampleAnswer: " " }, essay] },
        request,
      ),
    ).toMatch(/sampleAnswer/);
  });
});

describe("parseStoredQuiz", () => {
  it("accepts any count and type but still checks shapes", () => {
    const essay = { type: "essay", prompt: "Explain." };
    expect(parseStoredQuiz({ title: "T", questions: [essay] }).ok).toBe(true);
    expect(parseStoredQuiz({ title: "T", questions: [] }).ok).toBe(true);
    expect(
      parseStoredQuiz({ title: "T", questions: [{ ...mc, correctOption: 9 }] })
        .ok,
    ).toBe(false);
  });
});
