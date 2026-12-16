import type { WorkflowDefinition } from "../workflow/definition";
import { validateQuizInput, type QuizInput } from "./input";
import { parseQuizOutput, type Quiz } from "./output";

/**
 * Quiz Generator contract. There is no executor yet: generating a quiz needs
 * an AI provider (Phase 3), so nothing in the UI can run this today.
 */
export const quizWorkflow: WorkflowDefinition<QuizInput, Quiz> = {
  id: "quiz-generator",
  version: 1,
  validateInput: validateQuizInput,
  parseOutput: parseQuizOutput,
};
