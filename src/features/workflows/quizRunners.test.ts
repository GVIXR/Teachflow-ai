import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

import type { AgentStatus } from "../../domain/agents";
import { defaultPreferences } from "../../domain/preferences";
import type { ProviderConfig } from "../../domain/providers";
import { resolveQuizRunners } from "./quizRunners";

const openai: ProviderConfig = {
  id: "openai",
  label: "OpenAI",
  kind: "cloud",
  protocol: "openai",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  credential: "stored",
};
const anthropic: ProviderConfig = {
  ...openai,
  id: "anthropic",
  protocol: "anthropic",
  baseUrl: "https://api.anthropic.com",
};
const ollama: ProviderConfig = {
  ...openai,
  id: "ollama",
  kind: "local",
  protocol: "ollama",
  baseUrl: "http://localhost:11434",
  credential: "none",
};
const gemini: ProviderConfig = {
  ...openai,
  id: "gemini",
  protocol: "openai-compatible",
  baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
};

const agent = (
  id: AgentStatus["id"],
  signedIn: boolean | null,
): AgentStatus => ({
  id,
  installed: true,
  path: `/usr/bin/${id}`,
  version: "1",
  signedIn,
  pathOverride: null,
  model: null,
  unsupportedPath: null,
});

function resolve(active: ProviderConfig | null, agents: AgentStatus[] | null) {
  const setup = resolveQuizRunners(
    { ...defaultPreferences, activeProviderId: active?.id ?? null },
    active ? [active] : [],
    agents,
  );
  return setup.status === "ready" ? setup.runners.map((r) => r.key) : setup;
}

describe("resolveQuizRunners", () => {
  it("uses the ChatGPT sign-in before an OpenAI API key", () => {
    expect(resolve(openai, [agent("codex", true)])).toEqual([
      "agent:codex",
      "provider:openai",
    ]);
  });

  it("uses the sign-in when the OpenAI provider has no key", () => {
    const noKey = { ...openai, credential: "none" as const };
    expect(resolve(noKey, [agent("codex", true)])).toEqual(["agent:codex"]);
  });

  it("keeps the API key first for companies without a sign-in", () => {
    expect(resolve(anthropic, [agent("codex", true)])).toEqual([
      "provider:anthropic",
      "agent:codex",
    ]);
  });

  it("never moves the default from this computer to the cloud", () => {
    expect(resolve(ollama, [agent("codex", true)])).toEqual([
      "provider:ollama",
      "agent:codex",
    ]);
  });

  it("keeps the key first when the sign-in can't be confirmed", () => {
    expect(resolve(gemini, [agent("agy", null)])).toEqual([
      "provider:gemini",
      "agent:agy",
    ]);
  });

  it("does not offer an agent that is signed out", () => {
    expect(resolve(openai, [agent("codex", false)])).toEqual([
      "provider:openai",
    ]);
  });

  it("puts a confirmed sign-in first when no provider is set up", () => {
    expect(resolve(null, [agent("agy", null), agent("codex", true)])).toEqual([
      "agent:codex",
      "agent:agy",
    ]);
  });

  it("says which app to sign in to when that is all that is missing", () => {
    expect(resolve(null, [agent("codex", false)])).toEqual({
      status: "signed-out",
      agentId: "codex",
    });
    expect(resolve(null, [])).toEqual({ status: "no-provider" });
    expect(resolve(null, null)).toEqual({ status: "no-provider" });
  });
});
