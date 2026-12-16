import type { FieldError } from "./validation";

/**
 * One error shape for the whole app: domain, workflow engine and Rust commands.
 * `message` is a developer-facing English description; the UI shows a
 * localized text chosen by `code`. Never put secrets or user content in it.
 */
export type ErrorCode =
  | "validation_failed"
  | "invalid_transition"
  | "provider_unavailable"
  | "provider_failed"
  | "invalid_output"
  | "cancelled"
  | "storage_failed"
  | "ipc_failed"
  | "credential_unavailable"
  | "credential_failed"
  | "unsupported_protocol"
  | "unexpected";

export interface AppError {
  code: ErrorCode;
  message: string;
  /** Whether trying the same action again can reasonably succeed. */
  retryable: boolean;
  fieldErrors?: FieldError[];
}

const errorCodes: readonly ErrorCode[] = [
  "validation_failed",
  "invalid_transition",
  "provider_unavailable",
  "provider_failed",
  "invalid_output",
  "cancelled",
  "storage_failed",
  "ipc_failed",
  "credential_unavailable",
  "credential_failed",
  "unsupported_protocol",
  "unexpected",
];

const retryableCodes: ReadonlySet<ErrorCode> = new Set([
  "provider_unavailable",
  "provider_failed",
  "invalid_output",
  "ipc_failed",
  "credential_failed",
]);

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && errorCodes.includes(value as ErrorCode);
}

export function appError(
  code: ErrorCode,
  message: string,
  fieldErrors?: FieldError[],
): AppError {
  const error: AppError = {
    code,
    message,
    retryable: retryableCodes.has(code),
  };
  if (fieldErrors) error.fieldErrors = fieldErrors;
  return error;
}

export function isAppError(value: unknown): value is AppError {
  return (
    typeof value === "object" &&
    value !== null &&
    isErrorCode((value as AppError).code) &&
    typeof (value as AppError).message === "string" &&
    typeof (value as AppError).retryable === "boolean"
  );
}

/** Normalizes anything thrown into an AppError (stack traces are dropped). */
export function toAppError(thrown: unknown): AppError {
  if (isAppError(thrown)) return thrown;
  if (thrown instanceof Error && thrown.name === "AbortError") {
    return appError("cancelled", "The operation was cancelled.");
  }
  if (thrown instanceof Error) return appError("unexpected", thrown.message);
  return appError("unexpected", "An unknown error occurred.");
}
