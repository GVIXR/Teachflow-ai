import { describe, expect, it } from "vitest";
import { appError } from "../core/errors";
import type { Result } from "../core/result";
import {
  initialState,
  transition,
  type ExecutionEvent,
  type ExecutionState,
} from "./execution";

type State = ExecutionState<string, number>;
type Event = ExecutionEvent<string, number>;

const at = "2026-01-01T00:00:00.000Z";

function unwrap(result: Result<State, unknown>): State {
  if (!result.ok) throw new Error("expected ok");
  return result.value;
}

function run(...events: Event[]): State {
  return events.reduce(
    (state, event) => unwrap(transition(state, event)),
    initialState<string, number>(),
  );
}

describe("execution state machine", () => {
  it("goes draft → running → review → accepted", () => {
    const state = run(
      { type: "start", input: "in", at },
      { type: "succeed", output: 1, at },
      { type: "accept", at },
    );
    expect(state).toEqual({
      status: "accepted",
      input: "in",
      output: 1,
      acceptedAt: at,
    });
  });

  it("keeps field errors on rejected drafts", () => {
    const state = run({
      type: "reject",
      draft: { topic: "" },
      fieldErrors: [{ field: "topic", code: "required" }],
    });
    expect(state).toEqual({
      status: "draft",
      draft: { topic: "" },
      fieldErrors: [{ field: "topic", code: "required" }],
    });
  });

  it("records failures and allows retry with a new attempt", () => {
    const error = appError("provider_failed", "503");
    const failed = run(
      { type: "start", input: "in", at },
      { type: "fail", error },
    );
    expect(failed).toMatchObject({ status: "failed", error, attempt: 1 });

    const retried = unwrap(
      transition(failed, { type: "start", input: "in", at }),
    );
    expect(retried).toMatchObject({ status: "running", attempt: 2 });
  });

  it("regenerates from review and counts attempts", () => {
    const state = run(
      { type: "start", input: "in", at },
      { type: "succeed", output: 1, at },
      { type: "start", input: "in", at },
    );
    expect(state).toMatchObject({ status: "running", attempt: 2 });
  });

  it("supports cancellation and going back to edit the input", () => {
    const cancelled = run(
      { type: "start", input: "in", at },
      { type: "cancel" },
    );
    expect(cancelled).toEqual({ status: "cancelled", input: "in", attempt: 1 });

    const draft = unwrap(transition(cancelled, { type: "edit" }));
    expect(draft).toEqual({ status: "draft", draft: "in", fieldErrors: [] });
  });

  it.each<[string, Event[], Event]>([
    ["succeed while draft", [], { type: "succeed", output: 1, at }],
    ["cancel while draft", [], { type: "cancel" }],
    [
      "accept while running",
      [{ type: "start", input: "in", at }],
      { type: "accept", at },
    ],
    [
      "start while running",
      [{ type: "start", input: "in", at }],
      { type: "start", input: "in", at },
    ],
    [
      "edit while running",
      [{ type: "start", input: "in", at }],
      { type: "edit" },
    ],
    [
      "reject after start",
      [{ type: "start", input: "in", at }],
      { type: "reject", draft: {}, fieldErrors: [] },
    ],
    [
      "anything after accepted",
      [
        { type: "start", input: "in", at },
        { type: "succeed", output: 1, at },
        { type: "accept", at },
      ],
      { type: "edit" },
    ],
  ])("rejects %s", (_name, setup, event) => {
    const result = transition(run(...setup), event);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("invalid_transition");
  });
});
