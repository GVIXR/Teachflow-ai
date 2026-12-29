import { appError, toAppError, type AppError } from "../core/errors";
import { err, ok, type Result } from "../core/result";
import type { WorkflowDefinition, WorkflowExecutor } from "./definition";
import {
  initialState,
  transition,
  type ExecutionEvent,
  type ExecutionState,
} from "./execution";

export interface SessionDeps {
  executionId: string;
  /** ISO timestamp source; injectable for tests. */
  now?: () => string;
}

export interface WorkflowSession<Input, Output> {
  readonly executionId: string;
  getState(): ExecutionState<Input, Output>;
  /** Shape fits React's `useSyncExternalStore`. Returns an unsubscribe fn. */
  subscribe(listener: () => void): () => void;
  /**
   * Validates `raw`; on success runs the executor. Resolves when the run ends
   * (any outcome). Invalid input leaves the session in `draft` with errors.
   */
  submit(raw: unknown): Promise<void>;
  /** Runs again with the current input (from review, failed or cancelled). */
  regenerate(): Promise<void>;
  cancel(): Result<void, AppError>;
  /** Back to the form, to change the input. */
  edit(): Result<void, AppError>;
  /** Replaces the draft output under review; `accept` takes the latest one. */
  revise(output: Output): Result<void, AppError>;
  accept(): Result<void, AppError>;
}

/**
 * Drives one execution: validation, running the executor, checking its output,
 * cancellation, and ignoring results from attempts that were superseded.
 */
export function createWorkflowSession<Input, Output>(
  definition: WorkflowDefinition<Input, Output>,
  executor: WorkflowExecutor<Input>,
  deps: SessionDeps,
  draft?: unknown,
): WorkflowSession<Input, Output> {
  const now = deps.now ?? (() => new Date().toISOString());
  let state = initialState<Input, Output>(draft);
  let controller: AbortController | null = null;
  const listeners = new Set<() => void>();

  function apply(event: ExecutionEvent<Input, Output>): Result<void, AppError> {
    const next = transition(state, event);
    if (!next.ok) return next;
    state = next.value;
    listeners.forEach((listener) => listener());
    return ok(undefined);
  }

  async function run(input: Input): Promise<void> {
    const started = apply({ type: "start", input, at: now() });
    if (!started.ok) return;
    const attempt = state.status === "running" ? state.attempt : 0;
    const current = new AbortController();
    controller = current;

    let outcome: ExecutionEvent<Input, Output>;
    try {
      const raw = await executor(
        {
          workflowId: definition.id,
          workflowVersion: definition.version,
          executionId: deps.executionId,
          input,
        },
        current.signal,
      );
      const parsed = definition.parseOutput(raw, input);
      outcome = parsed.ok
        ? { type: "succeed", output: parsed.value, at: now() }
        : { type: "fail", error: appError("invalid_output", parsed.error) };
    } catch (thrown) {
      const error = toAppError(thrown);
      outcome =
        error.code === "cancelled"
          ? { type: "cancel" }
          : { type: "fail", error };
    }

    // A cancelled or superseded attempt must not overwrite the current state.
    const stillCurrent =
      controller === current &&
      state.status === "running" &&
      state.attempt === attempt;
    if (stillCurrent) {
      controller = null;
      apply(outcome);
    }
  }

  return {
    executionId: deps.executionId,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async submit(raw) {
      if (state.status !== "draft") {
        return;
      }
      const validated = definition.validateInput(raw);
      if (!validated.ok) {
        apply({ type: "reject", draft: raw, fieldErrors: validated.error });
        return;
      }
      await run(validated.value);
    },
    async regenerate() {
      if (
        state.status === "review" ||
        state.status === "failed" ||
        state.status === "cancelled"
      ) {
        await run(state.input);
      }
    },
    cancel() {
      if (state.status !== "running") {
        return err(
          appError(
            "invalid_transition",
            `Cannot cancel while ${state.status}.`,
          ),
        );
      }
      controller?.abort();
      controller = null;
      return apply({ type: "cancel" });
    },
    edit: () => apply({ type: "edit" }),
    revise: (output) => apply({ type: "revise", output }),
    accept: () => apply({ type: "accept", at: now() }),
  };
}
