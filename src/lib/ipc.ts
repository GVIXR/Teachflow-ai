import { invoke } from "@tauri-apps/api/core";
import { appError, isErrorCode, type AppError } from "../domain/core/errors";
import { err, ok, type Result } from "../domain/core/result";

/**
 * The only place the frontend calls Rust. Commands reject with
 * `CommandError` (`src-tauri/src/error.rs`): `{ code, message }`, mapped here
 * to an AppError so callers handle every failure the same way.
 */
export async function callCommand<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<Result<T, AppError>> {
  try {
    return ok(await invoke<T>(command, args));
  } catch (thrown) {
    return err(fromCommandError(thrown));
  }
}

export function fromCommandError(thrown: unknown): AppError {
  if (typeof thrown === "object" && thrown !== null) {
    const { code, message } = thrown as { code?: unknown; message?: unknown };
    if (isErrorCode(code) && typeof message === "string") {
      return appError(code, message);
    }
  }
  // Tauri itself rejects with a plain string (e.g. unknown command).
  const detail = typeof thrown === "string" ? thrown : "Unknown IPC failure.";
  return appError("ipc_failed", detail);
}
