import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeAiRequest, testProviderConnection } from "./ai";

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

describe("executeAiRequest cancellation", () => {
  beforeEach(() => invoke.mockReset());

  const hangingRun = (cancelResults: boolean[]) => {
    let rejectRun: (error: unknown) => void = () => {};
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") {
        return new Promise((_, reject) => (rejectRun = reject));
      }
      const stopped = cancelResults.shift() ?? false;
      if (stopped) rejectRun({ code: "cancelled", message: "Stopped." });
      return Promise.resolve(stopped);
    });
  };
  const cancelCalls = () =>
    invoke.mock.calls.filter(([cmd]) => cmd === "cancel_run");

  it("stops the same run in Rust when the signal aborts", async () => {
    hangingRun([true]);
    const controller = new AbortController();
    const pending = executeAiRequest("p1", [], controller.signal);
    controller.abort();
    const result = await pending;

    expect(result.ok).toBe(false);
    const { runId } = invoke.mock.calls[0][1];
    expect(runId).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(cancelCalls()).toEqual([["cancel_run", { runId }]]);
  });

  it("retries when the run was not registered yet", async () => {
    hangingRun([false, true]);
    const controller = new AbortController();
    const pending = executeAiRequest("p1", [], controller.signal);
    controller.abort();
    await pending;
    expect(cancelCalls()).toHaveLength(2);
  });

  it("does not cancel a run that already finished", async () => {
    invoke.mockResolvedValue(mockResponse);
    const controller = new AbortController();
    await executeAiRequest("p1", [], controller.signal);
    controller.abort();
    expect(cancelCalls()).toHaveLength(0);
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
