import type { WorkflowDefinition } from "../workflow/definition";
import { validateQuizInput, type QuizInput } from "./input";
import { parseQuizOutput, type Quiz } from "./output";

/**
 * Quiz Generator contract: checks the input and the AI's output. The prompt and
 * the run itself are in `executor.ts` and `features/workflows/quizExecutor.ts`.
 */
export const quizWorkflow: WorkflowDefinition<QuizInput, Quiz> = {
  id: "quiz-generator",
  version: 1,
  validateInput: validateQuizInput,
  parseOutput: parseQuizOutput,
};
