import {
  parseAgentStatus,
  type AgentId,
  type AgentStatus,
} from "../domain/agents";
import { appError, type AppError } from "../domain/core/errors";
import { err, ok, type Result } from "../domain/core/result";
import { parseMcpLaunchInfo, type McpLaunchInfo } from "../domain/mcp";
import type { AiResponse } from "./ai";
import { callCommand } from "./ipc";

/**
 * Agent apps (Codex, Antigravity) and TeachFlow's MCP server. Everything Rust
 * returns is re-validated here.
 */

export async function listAgents(): Promise<Result<AgentStatus[], AppError>> {
  const result = await callCommand<unknown>("list_agents");
  if (!result.ok) return result;
  if (!Array.isArray(result.value)) {
    return err(appError("unexpected", "Agent list is not an array."));
  }
  const agents: AgentStatus[] = [];
  for (const item of result.value) {
    const agent = parseAgentStatus(item);
    if (!agent) {
      return err(appError("unexpected", "Agent status is not valid."));
    }
    agents.push(agent);
  }
  return ok(agents);
}

/** Saves an agent's program path and model; empty strings clear them. */
export async function saveAgentSettings(settings: {
  id: AgentId;
  binaryPath: string;
  model: string;
}): Promise<Result<void, AppError>> {
  return callCommand<void>("save_agent_settings", {
    settings: {
      id: settings.id,
      binaryPath: settings.binaryPath,
      model: settings.model,
    },
  });
}

/**
 * Opens an agent's own sign-in in the browser and waits until it is done.
 * `cancelRun(runId)` stops waiting.
 */
export async function signInAgent(
  id: AgentId,
  runId: string,
): Promise<Result<void, AppError>> {
  return callCommand<void>("sign_in_agent", { id, runId });
}

/**
 * Runs an agent headless on `prompt`; its answer must match the output
 * schema `schemaId`. `cancelRun(runId)` stops it.
 */
export async function runAgent(args: {
  id: AgentId;
  runId: string;
  prompt: string;
  schemaId: "quiz";
}): Promise<Result<AiResponse, AppError>> {
  const result = await callCommand<unknown>("run_agent", {
    id: args.id,
    runId: args.runId,
    prompt: args.prompt,
    schemaId: args.schemaId,
  });
  if (!result.ok) return result;
  const value = result.value;
  if (
    typeof value !== "object" ||
    value === null ||
    typeof (value as { content?: unknown }).content !== "string" ||
    typeof (value as { model?: unknown }).model !== "string"
  ) {
    return err(appError("invalid_output", "Agent response is not valid."));
  }
  const { content, model } = value as { content: string; model: string };
  return ok({ content, model, usage: null });
}

export async function getMcpLaunchInfo(): Promise<
  Result<McpLaunchInfo, AppError>
> {
  const result = await callCommand<unknown>("get_mcp_launch_info");
  if (!result.ok) return result;
  const info = parseMcpLaunchInfo(result.value);
  return info
    ? ok(info)
    : err(appError("unexpected", "MCP launch info is not valid."));
}
