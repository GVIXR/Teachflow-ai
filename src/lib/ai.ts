import type { AiMessage } from "../domain/ai-types";
import type { AppError } from "../domain/core/errors";
import type { Result } from "../domain/core/result";
import { callCommand } from "./ipc";

export type { AiMessage };

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
}

export interface AiResponse {
  content: string;
  model: string;
  usage: TokenUsage | null;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

/**
 * Sends a chat request to a configured provider. With a `runId`, the request
 * can be stopped with `cancelRun(runId)`.
 */
export async function executeAiRequest(
  providerId: string,
  messages: AiMessage[],
  runId?: string,
): Promise<Result<AiResponse, AppError>> {
  return callCommand<AiResponse>("execute_ai_request", {
    providerId,
    messages,
    ...(runId === undefined ? {} : { runId }),
  });
}

/**
 * Stops a run started with a run id. `true` if it was in progress; the run
 * itself then fails with `cancelled`.
 */
export async function cancelRun(
  runId: string,
): Promise<Result<boolean, AppError>> {
  return callCommand<boolean>("cancel_run", { runId });
}

export async function testProviderConnection(
  providerId: string,
): Promise<Result<ConnectionTestResult, AppError>> {
  return callCommand<ConnectionTestResult>("test_provider_connection", {
    providerId,
  });
}

export interface OllamaModelInfo {
  name: string;
}

export async function listOllamaModels(
  baseUrl: string,
): Promise<Result<OllamaModelInfo[], AppError>> {
  return callCommand<OllamaModelInfo[]>("list_ollama_models", { baseUrl });
}
