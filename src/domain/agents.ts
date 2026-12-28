import { isRecord } from "./core/validation";
import type { ProviderSummary } from "./providers";

/**
 * Agent apps TeachFlow can run headless: the teacher's own, signed-in vendor
 * CLIs. TeachFlow never sees their credentials; it only knows whether a
 * program was found and, where the CLI can tell, whether it is signed in.
 */
export const agentIds = ["codex", "agy"] as const;
export type AgentId = (typeof agentIds)[number];

/** Product and vendor names, in plain text (no logos). */
export const agentProducts: Readonly<
  Record<AgentId, { name: string; vendor: string }>
> = {
  codex: { name: "Codex", vendor: "OpenAI" },
  agy: { name: "Antigravity", vendor: "Google" },
};

/** What `list_agents` reports for one agent. */
export interface AgentStatus {
  id: AgentId;
  installed: boolean;
  /** The program that would run. */
  path: string | null;
  version: string | null;
  /** `null` when the CLI can't tell without running a prompt (agy). */
  signedIn: boolean | null;
  pathOverride: string | null;
  model: string | null;
  /** A program found but not supported (a Windows npm `.cmd` shim). */
  unsupportedPath: string | null;
}

function optionalString(raw: unknown): string | null | undefined {
  if (raw === null || raw === undefined) return null;
  return typeof raw === "string" ? raw : undefined;
}

/** Reads one `list_agents` entry; `null` if it isn't one. */
export function parseAgentStatus(raw: unknown): AgentStatus | null {
  if (!isRecord(raw)) return null;
  const id = agentIds.find((a) => a === raw.id);
  const path = optionalString(raw.path);
  const version = optionalString(raw.version);
  const pathOverride = optionalString(raw.pathOverride);
  const model = optionalString(raw.model);
  const unsupportedPath = optionalString(raw.unsupportedPath);
  const signedIn =
    raw.signedIn === null || raw.signedIn === undefined
      ? null
      : typeof raw.signedIn === "boolean"
        ? raw.signedIn
        : undefined;
  if (
    !id ||
    typeof raw.installed !== "boolean" ||
    path === undefined ||
    version === undefined ||
    pathOverride === undefined ||
    model === undefined ||
    unsupportedPath === undefined ||
    signedIn === undefined
  ) {
    return null;
  }
  return {
    id,
    installed: raw.installed,
    path,
    version,
    signedIn,
    pathOverride,
    model,
    unsupportedPath,
  };
}

/** Provenance for a resource an agent generated. Agents run in the cloud. */
export function summarizeAgent(agent: AgentStatus): ProviderSummary {
  return {
    providerId: agent.id,
    label: agentProducts[agent.id].name,
    kind: "cloud",
    model: agent.model ?? "default",
  };
}
