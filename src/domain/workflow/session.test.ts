import { describe, expect, it } from "vitest";
import { appError } from "../core/errors";
import { err, ok } from "../core/result";
import type { WorkflowDefinition, WorkflowExecutor } from "./definition";
import { createWorkflowSession } from "./session";

/** Minimal definition: input is a non-empty string, output must be a number. */
const echo: WorkflowDefinition<string, number> = {
  id: "quiz-generator",
  version: 7,
  validateInput: (raw) =>
    typeof raw === "string" && raw !== ""
      ? ok(raw)
      : err([{ field: "value", code: "required" }]),
  parseOutput: (raw) =>
    typeof raw === "number" ? ok(raw) : err("not a number"),
};

const deps = { executionId: "exec-1", now: () => "2026-01-01T00:00:00.000Z" };

/** Executor whose result the test resolves by hand; records abort signals. */
function controllable() {
  const calls: {
    resolve: (v: unknown) => void;
    reject: (e: unknown) => void;
    signal: AbortSignal;
  }[] = [];
  const executor: WorkflowExecutor<string> = (_request, signal) =>
    new Promise((resolve, reject) => {
      calls.push({ resolve, reject, signal });
      signal.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      );
    });
  return { executor, calls };
}

describe("workflow session", () => {
  it("validates, runs and moves to review", async () => {
    const requests: unknown[] = [];
    const session = createWorkflowSession(
      echo,
      async (request) => {
        requests.push(request);
        return 42;
      },
      deps,
    );
    const statuses: string[] = [];
    session.subscribe(() => statuses.push(session.getState().status));

    await session.submit("hello");

    expect(requests).toEqual([
      {
        workflowId: "quiz-generator",
        workflowVersion: 7,
        executionId: "exec-1",
        input: "hello",
      },
    ]);
    expect(statuses).toEqual(["running", "review"]);
    expect(session.getState()).toMatchObject({ status: "review", output: 42 });
  });

  it("stays in draft with field errors and never calls the executor", async () => {
    let called = false;
    const session = createWorkflowSession(
      echo,
      async () => {
        called = true;
        return 1;
      },
      deps,
    );
    await session.submit("");
    expect(called).toBe(false);
    expect(session.getState()).toEqual({
      status: "draft",
      draft: "",
      fieldErrors: [{ field: "value", code: "required" }],
    });
  });

  it("turns executor errors into a failed state", async () => {
    const session = createWorkflowSession(
      echo,
      async () => {
        throw appError("provider_unavailable", "No provider configured.");
      },
      deps,
    );
    await session.submit("x");
    expect(session.getState()).toMatchObject({
      status: "failed",
      error: { code: "provider_unavailable", retryable: true },
    });
  });

  it("wraps unexpected exceptions", async () => {
    const session = createWorkflowSession(
      echo,
      async () => {
        throw new TypeError("bad");
      },
      deps,
    );
    await session.submit("x");
    expect(session.getState()).toMatchObject({
      status: "failed",
      error: { code: "unexpected", message: "bad" },
    });
  });

  it("rejects output that breaks the contract", async () => {
    const session = createWorkflowSession(
      echo,
      async () => "not a number",
      deps,
    );
    await session.submit("x");
    expect(session.getState()).toMatchObject({
      status: "failed",
      error: { code: "invalid_output", message: "not a number" },
    });
  });

  it("cancels a running execution and aborts the executor", async () => {
    const { executor, calls } = controllable();
    const session = createWorkflowSession(echo, executor, deps);
    const done = session.submit("x");

    expect(session.getState().status).toBe("running");
    expect(session.cancel().ok).toBe(true);
    await done;

    expect(calls[0].signal.aborted).toBe(true);
    expect(session.getState()).toEqual({
      status: "cancelled",
      input: "x",
      attempt: 1,
    });
  });

  it("ignores a late result from a cancelled attempt", async () => {
    const { executor, calls } = controllable();
    const session = createWorkflowSession(echo, executor, deps);
    const first = session.submit("x");
    session.cancel();
    await first;

    const second = session.regenerate();
    expect(session.getState()).toMatchObject({ status: "running", attempt: 2 });

    calls[0].resolve(1); // stale attempt finishing late: must be ignored
    calls[1].resolve(2);
    await second;

    expect(session.getState()).toMatchObject({
      status: "review",
      output: 2,
      attempt: 2,
    });
  });

  it("refuses to cancel when nothing is running", () => {
    const session = createWorkflowSession(echo, async () => 1, deps);
    const result = session.cancel();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("invalid_transition");
  });

  it("regenerates, edits and accepts", async () => {
    let next = 1;
    const session = createWorkflowSession(echo, async () => next++, deps);
    await session.submit("x");
    await session.regenerate();
    expect(session.getState()).toMatchObject({
      status: "review",
      output: 2,
      attempt: 2,
    });

    expect(session.edit().ok).toBe(true);
    expect(session.getState()).toEqual({
      status: "draft",
      draft: "x",
      fieldErrors: [],
    });

    await session.submit("y");
    expect(session.accept().ok).toBe(true);
    expect(session.getState()).toMatchObject({
      status: "accepted",
      input: "y",
      output: 3,
    });
  });

  it("accepts the revised output and keeps the original while reviewing", async () => {
    let next = 1;
    const session = createWorkflowSession(echo, async () => next++, deps);
    expect(session.revise(9).ok).toBe(false);

    await session.submit("x");
    expect(session.revise(10).ok).toBe(true);
    expect(session.getState()).toMatchObject({
      status: "review",
      output: 1,
      draftOutput: 10,
    });

    // A new attempt starts from its own output, not from old edits.
    await session.regenerate();
    expect(session.getState()).toMatchObject({ output: 2, draftOutput: 2 });

    session.revise(20);
    session.accept();
    expect(session.getState()).toMatchObject({
      status: "accepted",
      output: 20,
    });
    expect(session.revise(30).ok).toBe(false);
  });

  it("ignores submit outside draft", async () => {
    let calls = 0;
    const session = createWorkflowSession(
      echo,
      async () => {
        calls++;
        return 1;
      },
      deps,
    );
    await session.submit("x");
    await session.submit("y");
    expect(calls).toBe(1);
    expect(session.getState()).toMatchObject({ status: "review", input: "x" });
  });

  it("stops notifying after unsubscribe", async () => {
    const session = createWorkflowSession(echo, async () => 1, deps);
    let count = 0;
    const unsubscribe = session.subscribe(() => count++);
    unsubscribe();
    await session.submit("x");
    expect(count).toBe(0);
  });
});
