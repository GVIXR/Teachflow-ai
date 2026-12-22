import { describe, expect, it } from "vitest";
import limits from "../../../src-tauri/tests/fixtures/quiz/limits.json";
import { educationLevels, gradeRanges, outputLanguages } from "../education";
import {
  difficulties,
  questionTypes,
  quizLimits,
  validateQuizInput,
} from "./input";
import { parseQuizOutput, parseStoredQuiz, quizOutputLimits } from "./output";

/**
 * Shared fixtures in src-tauri/tests/fixtures/quiz/. The Rust validators
 * (src-tauri/src/quiz/validate.rs) run the same files and must reach the same
 * verdict, errors and cleaned value.
 */
interface Fixture {
  description: string;
  check: "input" | "output" | "stored";
  input?: unknown;
  quiz?: unknown;
  expected: {
    valid: boolean;
    value?: unknown;
    errors?: unknown;
    error?: string;
  };
}

const files = import.meta.glob<Fixture>(
  "../../../src-tauri/tests/fixtures/quiz/{valid,invalid}-*.json",
  { eager: true, import: "default" },
);
const fixtures = Object.entries(files).map(([path, fixture]) => ({
  name: path.split("/").pop()!,
  fixture,
}));

describe("shared quiz fixtures", () => {
  it("finds the fixtures", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(20);
  });

  it("pins the same lists and limits as Rust", () => {
    expect(limits.questionTypes).toEqual(questionTypes);
    expect(limits.difficulties).toEqual(difficulties);
    expect(limits.educationLevels).toEqual(educationLevels);
    expect(limits.gradeRanges).toEqual(gradeRanges);
    expect(limits.outputLanguages).toEqual(outputLanguages);
    expect(limits.quizLimits).toEqual(quizLimits);
    expect(limits.output).toEqual(quizOutputLimits);
  });

  it.each(fixtures)("$name", ({ name, fixture }) => {
    const { expected } = fixture;
    expect(expected.valid).toBe(name.startsWith("valid-"));

    if (fixture.check === "input") {
      const result = validateQuizInput(fixture.input);
      if (expected.valid) {
        expect(result).toEqual({ ok: true, value: expected.value });
      } else {
        expect(result).toEqual({ ok: false, error: expected.errors });
      }
      return;
    }

    let result;
    if (fixture.check === "output") {
      const input = validateQuizInput(fixture.input);
      if (!input.ok) throw new Error(`${name}: fixture input is invalid`);
      result = parseQuizOutput(fixture.quiz, input.value);
    } else {
      result = parseStoredQuiz(fixture.quiz);
    }
    if (expected.valid) {
      expect(result).toEqual({ ok: true, value: expected.value });
    } else {
      expect(result).toEqual({ ok: false, error: expected.error });
    }
  });
});
