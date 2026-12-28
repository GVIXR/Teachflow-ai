import { appError } from "../../domain/core/errors";
import type { WorkflowExecutor } from "../../domain/workflow/definition";
import { executeAiRequest } from "../../lib/ai";
import { buildQuizMessages } from "../../domain/quiz/prompts";
import type { QuizInput } from "../../domain/quiz/input";

export function createQuizExecutor(
  providerId: string,
): WorkflowExecutor<QuizInput> {
  return async (request, signal) => {
    if (signal.aborted) {
      throw appError("cancelled", "Quiz generation was cancelled.");
    }

    const messages = buildQuizMessages(request.input);
    const result = await executeAiRequest(providerId, messages, signal);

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
  try {
    return JSON.parse(stripped);
  } catch {
    throw appError(
      "invalid_output",
      "Provider returned a response that could not be parsed as JSON.",
    );
  }
}
