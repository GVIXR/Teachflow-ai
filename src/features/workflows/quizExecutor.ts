import {
  summarizeAgent,
  type AgentId,
  type AgentStatus,
} from "../../domain/agents";
import { appError, type AppError } from "../../domain/core/errors";
import type { Result } from "../../domain/core/result";
import {
  summarizeProvider,
  type ProviderConfig,
  type ProviderSummary,
} from "../../domain/providers";
import { buildQuizMessages, buildQuizPrompt } from "../../domain/quiz/prompts";
import type { QuizInput } from "../../domain/quiz/input";
import type { WorkflowExecutor } from "../../domain/workflow/definition";
import { runAgent } from "../../lib/agents";
import { cancelRun, executeAiRequest, type AiResponse } from "../../lib/ai";

/** What the Quiz Generator runs on: a configured provider or an agent app. */
export type QuizRunner = {
  /** Changes whenever the target does; used as a React key. */
  key: string;
  /** Recorded in the saved resource and shown to the teacher. */
  summary: ProviderSummary;
  createExecutor(): WorkflowExecutor<QuizInput>;
} & ({ type: "provider" } | { type: "agent"; agentId: AgentId });

export function providerRunner(provider: ProviderConfig): QuizRunner {
  return {
    key: `provider:${provider.id}`,
    type: "provider",
    summary: summarizeProvider(provider),
    createExecutor: () => createQuizExecutor(provider.id),
  };
}

export function agentRunner(agent: AgentStatus): QuizRunner {
  return {
    key: `agent:${agent.id}`,
    type: "agent",
    agentId: agent.id,
    summary: summarizeAgent(agent),
    createExecutor: () => createAgentQuizExecutor(agent.id),
  };
}

export function createQuizExecutor(
  providerId: string,
): WorkflowExecutor<QuizInput> {
  return (request, signal) =>
    runCancellable(signal, (runId) =>
      executeAiRequest(providerId, buildQuizMessages(request.input), runId),
    );
}

export function createAgentQuizExecutor(
  agentId: AgentId,
): WorkflowExecutor<QuizInput> {
  return (request, signal) =>
    runCancellable(signal, (runId) =>
      runAgent({
        id: agentId,
        runId,
        prompt: buildQuizPrompt(request.input),
        schemaId: "quiz",
      }),
    );
}

const CANCEL_RETRY_MS = 100;
const CANCEL_ATTEMPTS = 20;

function cancelled(): AppError {
  return appError("cancelled", "Quiz generation was cancelled.");
}

/**
 * Starts a backend run under a fresh run id and stops it when `signal`
 * aborts. Rust registers the run a moment after the call starts, so a cancel
 * that comes too early is retried until the run is found or has ended.
 */
async function runCancellable(
  signal: AbortSignal,
  start: (runId: string) => Promise<Result<AiResponse, AppError>>,
): Promise<unknown> {
  if (signal.aborted) throw cancelled();

  const runId = crypto.randomUUID();
  let settled = false;
  const stop = async () => {
    for (let attempt = 0; attempt < CANCEL_ATTEMPTS && !settled; attempt++) {
      const result = await cancelRun(runId);
      if (!result.ok || result.value) return;
      await new Promise((resolve) => setTimeout(resolve, CANCEL_RETRY_MS));
    }
  };
  const onAbort = () => void stop();
  signal.addEventListener("abort", onAbort, { once: true });

  let result: Result<AiResponse, AppError>;
  try {
    result = await start(runId);
  } finally {
    settled = true;
    signal.removeEventListener("abort", onAbort);
  }

  if (signal.aborted) throw cancelled();
  if (!result.ok) throw result.error;
  return parseJsonContent(result.value.content);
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
