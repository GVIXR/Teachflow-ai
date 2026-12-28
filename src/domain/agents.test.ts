import { describe, expect, it } from "vitest";
import { parseAgentStatus, summarizeAgent } from "./agents";

// The shape `list_agents` returns (src-tauri/src/agents/mod.rs AgentStatus).
const fromRust = {
  id: "codex",
  installed: true,
  path: "/usr/local/bin/codex",
  version: "codex-cli 0.80.0",
  signedIn: false,
  pathOverride: null,
  model: "gpt-5-codex",
  unsupportedPath: null,
};

describe("parseAgentStatus", () => {
  it("reads what list_agents returns", () => {
    expect(parseAgentStatus(fromRust)).toEqual(fromRust);
  });

  it("keeps an unknown sign-in state as null", () => {
    expect(parseAgentStatus({ ...fromRust, signedIn: null })?.signedIn).toBe(
      null,
    );
  });

  it("rejects unknown agents and wrong field types", () => {
    expect(parseAgentStatus({ ...fromRust, id: "claude" })).toBeNull();
    expect(parseAgentStatus({ ...fromRust, installed: "yes" })).toBeNull();
    expect(parseAgentStatus({ ...fromRust, path: 42 })).toBeNull();
    expect(parseAgentStatus({ ...fromRust, signedIn: "no" })).toBeNull();
    expect(parseAgentStatus(null)).toBeNull();
  });

  it("drops fields it doesn't know", () => {
    const parsed = parseAgentStatus({ ...fromRust, token: "secret" });
    expect(parsed).not.toHaveProperty("token");
  });
});

describe("summarizeAgent", () => {
  it("records an agent run as a cloud provider with its model", () => {
    const agent = parseAgentStatus(fromRust)!;
    expect(summarizeAgent(agent)).toEqual({
      providerId: "codex",
      label: "Codex",
      kind: "cloud",
      model: "gpt-5-codex",
    });
    expect(summarizeAgent({ ...agent, model: null }).model).toBe("default");
  });
});
