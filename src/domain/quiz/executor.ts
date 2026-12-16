import type { AiMessage } from "../ai-types";
import { appError, type AppError } from "../core/errors";
import type { Result } from "../core/result";
import type { WorkflowExecutor } from "../workflow/definition";
import type { QuizInput } from "./input";
import { buildQuizMessages } from "./prompts";

export interface AiCallResult {
  content: string;
}

export type ExecuteAiFn = (
  providerId: string,
  messages: AiMessage[],
) => Promise<Result<AiCallResult, AppError>>;

export function createQuizExecutor(
  providerId: string,
  executeAi: ExecuteAiFn,
): WorkflowExecutor<QuizInput> {
  return async (request, signal) => {
    if (signal.aborted) {
      throw appError("cancelled", "Quiz generation was cancelled.");
    }

    const messages = buildQuizMessages(request.input);
    const result = await executeAi(providerId, messages);

    if (signal.aborted) {
      throw appError("cancelled", "Quiz generation was cancelled.");
    }

    if (!result.ok) {
      throw result.error;
    }

    return parseJsonContent(result.value.content);
  };
}

function parseJsonContent(raw: string): unknown {
  const stripped = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
  return JSON.parse(stripped);
}
