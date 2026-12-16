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

export async function executeAiRequest(
  providerId: string,
  messages: AiMessage[],
): Promise<Result<AiResponse, AppError>> {
  return callCommand<AiResponse>("execute_ai_request", {
    providerId,
    messages,
  });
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
