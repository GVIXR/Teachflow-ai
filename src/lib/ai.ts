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

const CANCEL_RETRY_MS = 100;
const CANCEL_ATTEMPTS = 20;

/**
 * Sends one request to a provider. With a `signal`, aborting it also stops the
 * request in Rust, so a cancelled run no longer costs money or CPU.
 */
export async function executeAiRequest(
  providerId: string,
  messages: AiMessage[],
  signal?: AbortSignal,
): Promise<Result<AiResponse, AppError>> {
  if (!signal) {
    return callCommand<AiResponse>("execute_ai_request", {
      providerId,
      messages,
    });
  }

  const runId = crypto.randomUUID();
  let settled = false;
  const cancel = async () => {
    // Rust registers the run shortly after the call starts; a cancel that
    // arrives before that finds nothing to stop, so try again until it does.
    for (let i = 0; i < CANCEL_ATTEMPTS && !settled; i++) {
      const stopped = await callCommand<boolean>("cancel_run", { runId });
      if (!stopped.ok || stopped.value) return;
      await new Promise((resolve) => setTimeout(resolve, CANCEL_RETRY_MS));
    }
  };
  const onAbort = () => void cancel();

  signal.addEventListener("abort", onAbort, { once: true });
  try {
    return await callCommand<AiResponse>("execute_ai_request", {
      providerId,
      messages,
      runId,
    });
  } finally {
    settled = true;
    signal.removeEventListener("abort", onAbort);
  }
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
