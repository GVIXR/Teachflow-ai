import type { Result } from "../core/result";
import type { Validation } from "../core/validation";

export type WorkflowId = "quiz-generator";

/**
 * What a workflow is: how to validate its input and how to check the output
 * that comes back. It does not know how the output is produced; that is the
 * executor's job (an AI provider, added in Phase 3).
 */
export interface WorkflowDefinition<Input, Output> {
  id: WorkflowId;
  /** Bump when the input or output contract changes. */
  version: number;
  validateInput(raw: unknown): Validation<Input>;
  /**
   * Checks raw executor output (untrusted: it comes from a model) against the
   * contract and the request. Returns a developer-facing reason on failure.
   */
  parseOutput(raw: unknown, input: Input): Result<Output, string>;
}

export interface ExecutionRequest<Input> {
  workflowId: WorkflowId;
  workflowVersion: number;
  executionId: string;
  input: Input;
}

/**
 * Produces raw output for a validated request. Must stop work and reject when
 * `signal` aborts. Throw an AppError (e.g. `provider_failed`) for known failures.
 */
export type WorkflowExecutor<Input> = (
  request: ExecutionRequest<Input>,
  signal: AbortSignal,
) => Promise<unknown>;
