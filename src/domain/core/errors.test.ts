import { describe, expect, it } from "vitest";
import { appError, isAppError, toAppError } from "./errors";

describe("appError", () => {
  it("marks provider and output failures as retryable", () => {
    expect(appError("provider_failed", "x").retryable).toBe(true);
    expect(appError("invalid_output", "x").retryable).toBe(true);
    expect(appError("validation_failed", "x").retryable).toBe(false);
    expect(appError("cancelled", "x").retryable).toBe(false);
  });

  it("only includes field errors when given", () => {
    expect(appError("unexpected", "x")).not.toHaveProperty("fieldErrors");
    expect(
      appError("validation_failed", "x", [{ field: "a", code: "required" }])
        .fieldErrors,
    ).toHaveLength(1);
  });
});

describe("toAppError", () => {
  it("passes AppErrors through unchanged", () => {
    const original = appError("provider_unavailable", "offline");
    expect(toAppError(original)).toBe(original);
  });

  it("maps aborts to cancelled", () => {
    const abort = new DOMException("aborted", "AbortError");
    expect(toAppError(abort).code).toBe("cancelled");
  });

  it("wraps other errors without the stack", () => {
    const result = toAppError(new Error("boom"));
    expect(result).toEqual({
      code: "unexpected",
      message: "boom",
      retryable: false,
    });
    expect(toAppError("string thrown").code).toBe("unexpected");
  });

  it("recognizes only well-formed AppErrors", () => {
    expect(isAppError(appError("unexpected", "x"))).toBe(true);
    expect(isAppError({ code: "nope", message: "x", retryable: false })).toBe(
      false,
    );
    expect(isAppError(null)).toBe(false);
  });
});
