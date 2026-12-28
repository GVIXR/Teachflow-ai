import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getMcpLaunchInfo,
  listAgents,
  runAgent,
  saveAgentSettings,
} from "./agents";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const agy = {
  id: "agy",
  installed: true,
  path: "/home/t/.local/bin/agy",
  version: "1.6.2",
  signedIn: null,
  pathOverride: null,
  model: null,
  unsupportedPath: null,
};

beforeEach(() => invoke.mockReset());

describe("listAgents", () => {
  it("returns the parsed agents", async () => {
    invoke.mockResolvedValue([agy]);
    const result = await listAgents();
    expect(invoke).toHaveBeenCalledWith("list_agents", undefined);
    expect(result).toEqual({ ok: true, value: [agy] });
  });

  it("fails on an entry it can't read", async () => {
    invoke.mockResolvedValue([{ ...agy, id: "claude" }]);
    const result = await listAgents();
    expect(result.ok).toBe(false);
  });
});

describe("saveAgentSettings", () => {
  it("sends only the id, path and model", async () => {
    invoke.mockResolvedValue(null);
    await saveAgentSettings({ id: "codex", binaryPath: "", model: "o4-mini" });
    expect(invoke).toHaveBeenCalledWith("save_agent_settings", {
      settings: { id: "codex", binaryPath: "", model: "o4-mini" },
    });
  });
});

describe("runAgent", () => {
  it("passes the run id and output schema", async () => {
    invoke.mockResolvedValue({ content: "{}", model: "default", usage: null });
    const result = await runAgent({
      id: "agy",
      runId: "run-1",
      prompt: "Make a quiz",
      schemaId: "quiz",
    });
    expect(invoke).toHaveBeenCalledWith("run_agent", {
      id: "agy",
      runId: "run-1",
      prompt: "Make a quiz",
      schemaId: "quiz",
    });
    expect(result).toEqual({
      ok: true,
      value: { content: "{}", model: "default", usage: null },
    });
  });

  it("maps Rust errors", async () => {
    invoke.mockImplementationOnce(() =>
      Promise.reject({ code: "cancelled", message: "Cancelled." }),
    );
    const result = await runAgent({
      id: "codex",
      runId: "run-2",
      prompt: "x",
      schemaId: "quiz",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("cancelled");
  });
});

describe("getMcpLaunchInfo", () => {
  it("returns the command and arguments", async () => {
    invoke.mockResolvedValue({ command: "/opt/tf", args: ["--mcp"] });
    expect(await getMcpLaunchInfo()).toEqual({
      ok: true,
      value: { command: "/opt/tf", args: ["--mcp"] },
    });
  });
});
