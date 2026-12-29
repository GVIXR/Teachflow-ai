import { describe, expect, it } from "vitest";
import {
  blankQuestion,
  finishQuiz,
  quizEditLimits,
  quizProblems,
  removeOption,
} from "./edit";
import { questionTypes } from "./input";
import type { Quiz, QuizQuestion } from "./output";

const choice = {
  type: "multiple-choice" as const,
  prompt: "2 + 2?",
  options: ["3", "4", "5"],
  correctOption: 1,
};
const quiz = (...questions: QuizQuestion[]): Quiz => ({
  title: "Math",
  questions,
});
const fields = (value: Quiz) =>
  quizProblems(value).map(({ field, code }) => `${field}: ${code}`);

describe("quizProblems", () => {
  it("accepts a complete quiz", () => {
    expect(quizProblems(quiz(choice))).toEqual([]);
  });

  it("points at what is missing in a blank question of each type", () => {
    const missing = Object.fromEntries(
      questionTypes.map((type) => [type, fields(quiz(blankQuestion(type)))]),
    );
    expect(missing["true-false"]).toEqual(["questions.0.prompt: required"]);
    expect(missing.essay).toEqual(["questions.0.prompt: required"]);
    expect(missing["short-answer"]).toEqual([
      "questions.0.prompt: required",
      "questions.0.sampleAnswer: required",
    ]);
    expect(missing["multiple-choice"]).toHaveLength(5);
  });

  it("finds duplicate options, whatever their case and spaces", () => {
    const question = { ...choice, options: ["Four", "five", " four "] };
    expect(fields(quiz(choice, question))).toEqual([
      "questions.1.options.2: duplicate",
    ]);
  });

  it("allows 1 to 50 questions", () => {
    const many = (count: number) => quiz(...Array(count).fill(choice));
    expect(fields(many(0))).toEqual(["questions: out_of_range"]);
    expect(fields(many(1))).toEqual([]);
    expect(fields(many(50))).toEqual([]);
    expect(fields(many(51))).toEqual(["questions: out_of_range"]);
  });

  it("limits the title to what a resource can store", () => {
    const max = quizEditLimits.maxTitleLength;
    const titled = (length: number) => ({
      ...quiz(choice),
      title: "x".repeat(length),
    });
    expect(fields(titled(max))).toEqual([]);
    expect(fields(titled(max + 1))).toEqual(["title: too_long"]);
  });
});

describe("finishQuiz", () => {
  it("trims texts and drops optional ones left blank", () => {
    const result = finishQuiz({
      title: " Math ",
      questions: [
        { ...choice, prompt: " 2 + 2? ", explanation: "  " },
        { type: "essay", prompt: "Why?", guidance: " " },
      ],
    });
    expect(result).toEqual({
      ok: true,
      value: {
        title: "Math",
        questions: [choice, { type: "essay", prompt: "Why?" }],
      },
    });
  });

  it("returns the problems instead of a quiz", () => {
    const result = finishQuiz(quiz({ ...choice, prompt: " " }));
    expect(!result.ok && result.error[0].field).toBe("questions.0.prompt");
  });
});

describe("removeOption", () => {
  it("keeps the answer key on the same option", () => {
    expect(removeOption(choice, 0)).toMatchObject({
      options: ["4", "5"],
      correctOption: 0,
    });
    expect(removeOption(choice, 2)).toMatchObject({
      options: ["3", "4"],
      correctOption: 1,
    });
  });

  it("never removes the correct option or goes below two", () => {
    expect(removeOption(choice, 1)).toBe(choice);
    const two = { ...choice, options: ["3", "4"] };
    expect(removeOption(two, 0)).toBe(two);
  });
});
