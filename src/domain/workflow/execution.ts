import { appError, type AppError } from "../core/errors";
import { err, ok, type Result } from "../core/result";
import type { FieldError } from "../core/validation";

/**
 * Lifecycle of one workflow execution, as a pure state machine:
 *
 *   draft ──start──▶ running ──succeed──▶ review ──accept──▶ accepted
 *     ▲                │  │                 │
 *     │             fail  cancel            └──start (regenerate)──▶ running
 *     │                ▼  ▼
 *     └────edit──── failed / cancelled ──start (retry)──▶ running
 *
 * In `review`, `revise` changes the draft output without leaving the state.
 * `review` and `failed`/`cancelled` can also go back to `draft` to change the input.
 */
export type ExecutionState<Input, Output> =
  | { status: "draft"; draft: unknown; fieldErrors: FieldError[] }
  | { status: "running"; input: Input; attempt: number; startedAt: string }
  | {
      status: "review";
      input: Input;
      /** What the executor returned. Never changes while reviewing. */
      output: Output;
      /** What gets accepted: `output` plus the user's edits so far. */
      draftOutput: Output;
      attempt: number;
      finishedAt: string;
    }
  | { status: "failed"; input: Input; error: AppError; attempt: number }
  | { status: "cancelled"; input: Input; attempt: number }
  | { status: "accepted"; input: Input; output: Output; acceptedAt: string };

export type ExecutionStatus = ExecutionState<unknown, unknown>["status"];

export type ExecutionEvent<Input, Output> =
  | { type: "reject"; draft: unknown; fieldErrors: FieldError[] }
  | { type: "start"; input: Input; at: string }
  | { type: "succeed"; output: Output; at: string }
  | { type: "fail"; error: AppError }
  | { type: "cancel" }
  | { type: "edit" }
  | { type: "revise"; output: Output }
  | { type: "accept"; at: string };

export function initialState<Input, Output>(
  draft: unknown = {},
): ExecutionState<Input, Output> {
  return { status: "draft", draft, fieldErrors: [] };
}

function previousAttempt(state: ExecutionState<unknown, unknown>): number {
  return "attempt" in state ? state.attempt : 0;
}

/** Applies an event; returns `invalid_transition` instead of guessing. */
export function transition<Input, Output>(
  state: ExecutionState<Input, Output>,
  event: ExecutionEvent<Input, Output>,
): Result<ExecutionState<Input, Output>, AppError> {
  switch (event.type) {
    case "reject":
      if (state.status === "draft") {
        return ok({
          status: "draft",
          draft: event.draft,
          fieldErrors: event.fieldErrors,
        });
      }
      break;
    case "start":
      if (
        state.status === "draft" ||
        state.status === "review" ||
        state.status === "failed" ||
        state.status === "cancelled"
      ) {
        return ok({
          status: "running",
          input: event.input,
          attempt: previousAttempt(state) + 1,
          startedAt: event.at,
        });
      }
      break;
    case "succeed":
      if (state.status === "running") {
        return ok({
          status: "review",
          input: state.input,
          output: event.output,
          draftOutput: event.output,
          attempt: state.attempt,
          finishedAt: event.at,
        });
      }
      break;
    case "fail":
      if (state.status === "running") {
        return ok({
          status: "failed",
          input: state.input,
          error: event.error,
          attempt: state.attempt,
        });
      }
      break;
    case "cancel":
      if (state.status === "running") {
        return ok({
          status: "cancelled",
          input: state.input,
          attempt: state.attempt,
        });
      }
      break;
    case "edit":
      if (
        state.status === "review" ||
        state.status === "failed" ||
        state.status === "cancelled"
      ) {
        return ok({ status: "draft", draft: state.input, fieldErrors: [] });
      }
      break;
    case "revise":
      if (state.status === "review") {
        return ok({ ...state, draftOutput: event.output });
      }
      break;
    case "accept":
      if (state.status === "review") {
        return ok({
          status: "accepted",
          input: state.input,
          output: state.draftOutput,
          acceptedAt: event.at,
        });
      }
      break;
  }
  return err(
    appError(
      "invalid_transition",
      `Cannot apply "${event.type}" while ${state.status}.`,
    ),
  );
}
