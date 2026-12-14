import { beforeEach, describe, expect, it, vi } from "vitest";
import { callCommand, fromCommandError } from "./ipc";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("callCommand", () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it("returns the command result", async () => {
    invoke.mockResolvedValue({ version: "0.1.0" });
    expect(await callCommand("app_info", { verbose: true })).toEqual({
      ok: true,
      value: { version: "0.1.0" },
    });
    expect(invoke).toHaveBeenCalledWith("app_info", { verbose: true });
  });

  it("maps a Rust CommandError to an AppError", async () => {
    invoke.mockRejectedValue({ code: "provider_failed", message: "HTTP 503" });
    expect(await callCommand("generate")).toEqual({
      ok: false,
      error: { code: "provider_failed", message: "HTTP 503", retryable: true },
    });
  });
});

describe("fromCommandError", () => {
  it("accepts every code the Rust side emits", () => {
    // Keep in sync with ErrorCode in src-tauri/src/error.rs.
    for (const code of [
      "validation_failed",
      "provider_unavailable",
      "provider_failed",
      "invalid_output",
      "cancelled",
      "storage_failed",
      "credential_unavailable",
      "credential_failed",
      "unexpected",
    ]) {
      expect(fromCommandError({ code, message: "m" }).code).toBe(code);
    }
  });

  it("treats anything else as an IPC failure", () => {
    expect(fromCommandError("command not found")).toEqual({
      code: "ipc_failed",
      message: "command not found",
      retryable: true,
    });
    expect(fromCommandError({ code: "weird", message: "m" }).code).toBe(
      "ipc_failed",
    );
    expect(fromCommandError(undefined).code).toBe("ipc_failed");
  });
});
