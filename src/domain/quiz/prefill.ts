import { isRecord } from "../core/validation";
import {
  difficulties,
  questionTypes,
  quizLimits,
  type QuizInput,
} from "./input";

/** Quiz settings a catalog entry can fill in. The teacher still fills in the rest. */
export type QuizPrefill = Partial<
  Pick<QuizInput, "questionCount" | "questionTypes" | "difficulty">
>;

/**
 * Reads a prefill handed over by another page. It only ever helps to fill in a
 * form, so bad values are dropped or clamped instead of reported.
 */
export function parseQuizPrefill(raw: unknown): QuizPrefill {
  if (!isRecord(raw)) return {};
  const prefill: QuizPrefill = {};

  const count = raw.questionCount;
  if (typeof count === "number" && Number.isFinite(count)) {
    prefill.questionCount = Math.min(
      quizLimits.maxQuestions,
      Math.max(quizLimits.minQuestions, Math.round(count)),
    );
  }
  const types = raw.questionTypes;
  if (Array.isArray(types)) {
    const known = questionTypes.filter((type) => types.includes(type));
    if (known.length > 0) prefill.questionTypes = known;
  }
  const difficulty = difficulties.find((d) => d === raw.difficulty);
  if (difficulty) prefill.difficulty = difficulty;

  return prefill;
}
