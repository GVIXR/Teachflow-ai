import { err, ok, type Result } from "../core/result";
import { isRecord } from "../core/validation";
import { questionTypes, type QuestionType, type QuizInput } from "./input";

export type QuizQuestion =
  | {
      type: "multiple-choice";
      prompt: string;
      options: string[];
      /** Index into `options`. */
      correctOption: number;
      explanation?: string;
    }
  | {
      type: "true-false";
      prompt: string;
      answer: boolean;
      explanation?: string;
    }
  | { type: "short-answer"; prompt: string; sampleAnswer: string }
  | { type: "essay"; prompt: string; guidance?: string };

export interface Quiz {
  title: string;
  questions: QuizQuestion[];
}

/** Limits on generated quiz text; Rust mirrors them in `quiz/validate.rs`. */
export const quizOutputLimits = {
  maxTextLength: 4000,
  /** The title becomes the resource title, which Rust limits to this. */
  maxTitleLength: 300,
  minOptions: 2,
  maxOptions: 6,
} as const;
const { maxTextLength, maxTitleLength, minOptions, maxOptions } =
  quizOutputLimits;

function text(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  return value !== "" && value.length <= maxTextLength ? value : undefined;
}

function optionalText(raw: unknown): string | undefined | null {
  if (raw === undefined || raw === null || raw === "") return undefined;
  return text(raw) ?? null; // null = present but invalid
}

function parseQuestion(
  raw: unknown,
  allowed: readonly QuestionType[],
): Result<QuizQuestion, string> {
  if (!isRecord(raw)) return err("not an object");
  const type = raw.type as QuestionType;
  if (!allowed.includes(type))
    return err(`type "${String(raw.type)}" not requested`);
  const prompt = text(raw.prompt);
  if (!prompt) return err("missing prompt");

  switch (type) {
    case "multiple-choice": {
      const options = Array.isArray(raw.options) ? raw.options.map(text) : [];
      if (options.length < minOptions || options.length > maxOptions) {
        return err(`needs ${minOptions}–${maxOptions} options`);
      }
      if (options.some((option) => option === undefined)) {
        return err("empty option");
      }
      const distinct = new Set(options.map((option) => option!.toLowerCase()));
      if (distinct.size !== options.length) return err("duplicate options");
      const correct = raw.correctOption;
      if (
        typeof correct !== "number" ||
        !Number.isInteger(correct) ||
        correct < 0 ||
        correct >= options.length
      ) {
        return err("correctOption out of range");
      }
      const explanation = optionalText(raw.explanation);
      if (explanation === null) return err("invalid explanation");
      return ok({
        type,
        prompt,
        options: options as string[],
        correctOption: correct,
        ...(explanation ? { explanation } : {}),
      });
    }
    case "true-false": {
      if (typeof raw.answer !== "boolean") return err("answer must be boolean");
      const explanation = optionalText(raw.explanation);
      if (explanation === null) return err("invalid explanation");
      return ok({
        type,
        prompt,
        answer: raw.answer,
        ...(explanation ? { explanation } : {}),
      });
    }
    case "short-answer": {
      const sampleAnswer = text(raw.sampleAnswer);
      if (!sampleAnswer) return err("missing sampleAnswer");
      return ok({ type, prompt, sampleAnswer });
    }
    case "essay": {
      const guidance = optionalText(raw.guidance);
      if (guidance === null) return err("invalid guidance");
      return ok({ type, prompt, ...(guidance ? { guidance } : {}) });
    }
  }
}

function parseQuiz(
  raw: unknown,
  allowed: readonly QuestionType[],
  expectedCount?: number,
): Result<Quiz, string> {
  if (!isRecord(raw)) return err("Quiz output is not an object.");
  const title = text(raw.title);
  if (!title) return err("Quiz output has no title.");
  if (title.length > maxTitleLength) {
    return err(`Quiz title is longer than ${maxTitleLength} characters.`);
  }
  if (!Array.isArray(raw.questions)) {
    return err("Quiz output has no questions list.");
  }
  if (expectedCount !== undefined && raw.questions.length !== expectedCount) {
    return err(
      `Expected ${expectedCount} questions, got ${raw.questions.length}.`,
    );
  }

  const questions: QuizQuestion[] = [];
  for (const [index, item] of raw.questions.entries()) {
    const parsed = parseQuestion(item, allowed);
    if (!parsed.ok) return err(`Question ${index + 1}: ${parsed.error}.`);
    questions.push(parsed.value);
  }
  return ok({ title, questions });
}

/**
 * Checks a generated quiz against the request: right number of questions, only
 * requested question types, well-formed answers. Unknown fields are dropped.
 */
export function parseQuizOutput(
  raw: unknown,
  input: QuizInput,
): Result<Quiz, string> {
  return parseQuiz(raw, input.questionTypes, input.questionCount);
}

/**
 * Checks a quiz read back from storage (also untrusted). The teacher may have
 * edited it, so any question count and type is allowed; shapes still must hold.
 */
export function parseStoredQuiz(raw: unknown): Result<Quiz, string> {
  return parseQuiz(raw, questionTypes);
}
