import type { FieldError, Validation } from "../core/validation";
import { err, ok } from "../core/result";
import { quizLimits, type QuestionType } from "./input";
import { parseStoredQuiz, type Quiz, type QuizQuestion } from "./output";

/**
 * Editing a generated quiz before it is saved. While the teacher types, the
 * quiz may be incomplete; `finishQuiz` decides whether it can be saved.
 */
export const quizEditLimits = {
  minQuestions: quizLimits.minQuestions,
  maxQuestions: quizLimits.maxQuestions,
  minOptions: 2,
  maxOptions: 6,
  /** The title becomes the resource title, which Rust limits to this. */
  maxTitleLength: 300,
  maxTextLength: 4000,
} as const;

const limits = quizEditLimits;

/** An empty question for the teacher to fill in. */
export function blankQuestion(type: QuestionType): QuizQuestion {
  switch (type) {
    case "multiple-choice":
      return { type, prompt: "", options: ["", "", "", ""], correctOption: 0 };
    case "true-false":
      return { type, prompt: "", answer: true };
    case "short-answer":
      return { type, prompt: "", sampleAnswer: "" };
    case "essay":
      return { type, prompt: "" };
  }
}

type MultipleChoice = Extract<QuizQuestion, { type: "multiple-choice" }>;

/**
 * Removes an option and keeps the answer key on the same text. The correct
 * option can't be removed: picking another one silently would leave a wrong key.
 */
export function removeOption(
  question: MultipleChoice,
  index: number,
): MultipleChoice {
  const { options, correctOption } = question;
  if (index === correctOption || options.length <= limits.minOptions) {
    return question;
  }
  return {
    ...question,
    options: options.filter((_, i) => i !== index),
    correctOption: index < correctOption ? correctOption - 1 : correctOption,
  };
}

function blankToAbsent(question: QuizQuestion): QuizQuestion {
  if (question.type === "essay") {
    return question.guidance?.trim()
      ? question
      : { type: question.type, prompt: question.prompt };
  }
  if ("explanation" in question && !question.explanation?.trim()) {
    const copy = { ...question };
    delete copy.explanation;
    return copy;
  }
  return question;
}

/** Field of question `index`, e.g. `questions.2.prompt`. */
export function questionField(index: number, name: string): string {
  return `questions.${index}.${name}`;
}

/** Every problem that stops the quiz from being saved, by field. */
export function quizProblems(quiz: Quiz): FieldError[] {
  const errors: FieldError[] = [];
  const check = (
    field: string,
    value: string | undefined,
    max: number,
    required = true,
  ) => {
    const length = value?.trim().length ?? 0;
    if (length === 0 && required) errors.push({ field, code: "required" });
    if (length > max) errors.push({ field, code: "too_long", params: { max } });
  };

  check("title", quiz.title, limits.maxTitleLength);
  const count = quiz.questions.length;
  if (count < limits.minQuestions || count > limits.maxQuestions) {
    errors.push({
      field: "questions",
      code: "out_of_range",
      params: { min: limits.minQuestions, max: limits.maxQuestions },
    });
  }

  quiz.questions.forEach((question, i) => {
    const max = limits.maxTextLength;
    check(questionField(i, "prompt"), question.prompt, max);
    if (question.type === "multiple-choice") {
      const seen = new Set<string>();
      question.options.forEach((option, j) => {
        const field = questionField(i, `options.${j}`);
        check(field, option, max);
        const key = option.trim().toLowerCase();
        if (key && seen.has(key)) errors.push({ field, code: "duplicate" });
        seen.add(key);
      });
    }
    if (question.type === "short-answer") {
      check(questionField(i, "sampleAnswer"), question.sampleAnswer, max);
    } else if (question.type === "essay") {
      check(questionField(i, "guidance"), question.guidance, max, false);
    } else {
      check(questionField(i, "explanation"), question.explanation, max, false);
    }
  });
  return errors;
}

/** The quiz ready to save (texts trimmed), or what still has to be fixed. */
export function finishQuiz(quiz: Quiz): Validation<Quiz> {
  const problems = quizProblems(quiz);
  if (problems.length > 0) return err(problems);
  const parsed = parseStoredQuiz({
    title: quiz.title,
    questions: quiz.questions.map(blankToAbsent),
  });
  return parsed.ok
    ? ok(parsed.value)
    : err([{ field: "questions", code: "invalid_format" }]);
}
