import { beforeEach, describe, expect, it, vi } from "vitest";
import { cancelRun, executeAiRequest, testProviderConnection } from "./ai";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const mockResponse = {
  content: '{"title":"Test Quiz","questions":[]}',
  model: "gpt-4o",
  usage: { promptTokens: 100, completionTokens: 50 },
};

describe("executeAiRequest", () => {
  beforeEach(() => invoke.mockReset());

  it("calls execute_ai_request with providerId and messages", async () => {
    invoke.mockResolvedValue(mockResponse);
    const messages = [{ role: "user" as const, content: "hi" }];
    const result = await executeAiRequest("openai-prod-ab12", messages);
    expect(result.ok).toBe(true);
    expect(invoke).toHaveBeenCalledWith("execute_ai_request", {
      providerId: "openai-prod-ab12",
      messages,
    });
  });

  it("passes a run id when one is given", async () => {
    invoke.mockResolvedValue(mockResponse);
    const messages = [{ role: "user" as const, content: "hi" }];
    await executeAiRequest("p1", messages, "run-7");
    expect(invoke).toHaveBeenCalledWith("execute_ai_request", {
      providerId: "p1",
      messages,
      runId: "run-7",
    });
  });

  it("returns the AI response content and model", async () => {
    invoke.mockResolvedValue(mockResponse);
    const result = await executeAiRequest("p1", [
      { role: "user", content: "x" },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.content).toBe(mockResponse.content);
      expect(result.value.model).toBe("gpt-4o");
    }
  });

  it("propagates credential_failed errors", async () => {
    invoke.mockImplementationOnce(() =>
      Promise.reject({ code: "credential_failed", message: "Auth failed." }),
    );
    const result = await executeAiRequest("p1", [
      { role: "user", content: "x" },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("credential_failed");
  });

  it("propagates provider_unavailable errors", async () => {
    invoke.mockImplementationOnce(() =>
      Promise.reject({
        code: "provider_unavailable",
        message: "No network.",
      }),
    );
    const result = await executeAiRequest("p1", [
      { role: "user", content: "x" },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("provider_unavailable");
      expect(result.error.retryable).toBe(true);
    }
  });

  it("propagates invalid_output errors", async () => {
    invoke.mockImplementationOnce(() =>
      Promise.reject({ code: "invalid_output", message: "Bad JSON." }),
    );
    const result = await executeAiRequest("p1", [
      { role: "user", content: "x" },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("invalid_output");
  });
});

describe("testProviderConnection", () => {
  beforeEach(() => invoke.mockReset());

  it("calls test_provider_connection with providerId", async () => {
    invoke.mockResolvedValue({
      ok: true,
      message: "Connected.",
      latencyMs: 123,
    });
    const result = await testProviderConnection("openai-prod-ab12");
    expect(result.ok).toBe(true);
    expect(invoke).toHaveBeenCalledWith("test_provider_connection", {
      providerId: "openai-prod-ab12",
    });
  });

  it("returns ok:false for a failed probe without erroring", async () => {
    invoke.mockResolvedValue({
      ok: false,
      message: "Authentication failed.",
      latencyMs: 45,
    });
    const result = await testProviderConnection("p1");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.ok).toBe(false);
      expect(result.value.message).toBe("Authentication failed.");
    }
  });
});

describe("cancelRun", () => {
  beforeEach(() => invoke.mockReset());

  it("calls cancel_run with the run id", async () => {
    invoke.mockResolvedValue(true);
    expect(await cancelRun("run-7")).toEqual({ ok: true, value: true });
    expect(invoke).toHaveBeenCalledWith("cancel_run", { runId: "run-7" });
  });
});
