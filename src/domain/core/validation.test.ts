import { describe, expect, it } from "vitest";
import { FieldReader } from "./validation";

describe("FieldReader", () => {
  it("trims text and rejects blank or too long values", () => {
    const r = new FieldReader();
    expect(r.text("  Algebra ", "a", 20)).toBe("Algebra");
    expect(r.text("   ", "b", 20)).toBeUndefined();
    expect(r.text(42, "c", 20)).toBeUndefined();
    expect(r.text("x".repeat(21), "d", 20)).toBeUndefined();
    expect(r.errors).toEqual([
      { field: "b", code: "required" },
      { field: "c", code: "required" },
      { field: "d", code: "too_long", params: { max: 20 } },
    ]);
  });

  it("treats empty optional text as absent", () => {
    const r = new FieldReader();
    expect(r.optionalText("", "a", 5)).toBeUndefined();
    expect(r.optionalText(undefined, "b", 5)).toBeUndefined();
    expect(r.optionalText("toolong", "c", 5)).toBeUndefined();
    expect(r.errors).toEqual([
      { field: "c", code: "too_long", params: { max: 5 } },
    ]);
  });

  it("accepts integers in range only", () => {
    const r = new FieldReader();
    expect(r.integer(5, "a", 1, 10)).toBe(5);
    expect(r.integer(2.5, "b", 1, 10)).toBeUndefined();
    expect(r.integer("5", "c", 1, 10)).toBeUndefined();
    expect(r.integer(11, "d", 1, 10)).toBeUndefined();
    expect(r.integer(undefined, "e", 1, 10)).toBeUndefined();
    expect(r.errors.map((e) => [e.field, e.code])).toEqual([
      ["b", "not_integer"],
      ["c", "not_integer"],
      ["d", "out_of_range"],
      ["e", "required"],
    ]);
  });

  it("checks single and multiple options", () => {
    const options = ["x", "y", "z"] as const;
    const r = new FieldReader();
    expect(r.oneOf("y", "a", options)).toBe("y");
    expect(r.oneOf("w", "b", options)).toBeUndefined();
    expect(r.someOf(["x", "z"], "c", options)).toEqual(["x", "z"]);
    expect(r.someOf([], "d", options)).toBeUndefined();
    expect(r.someOf(["x", "x"], "e", options)).toBeUndefined();
    expect(r.someOf(["x", "w"], "f", options)).toBeUndefined();
    expect(r.errors.map((e) => [e.field, e.code])).toEqual([
      ["b", "invalid_option"],
      ["d", "required"],
      ["e", "duplicate"],
      ["f", "invalid_option"],
    ]);
  });

  it("finishes with a value only when there are no errors", () => {
    const clean = new FieldReader();
    expect(clean.finish(() => 1)).toEqual({ ok: true, value: 1 });

    const dirty = new FieldReader();
    dirty.fail("a", "required");
    expect(dirty.finish(() => 1)).toEqual({
      ok: false,
      error: [{ field: "a", code: "required" }],
    });
  });
});
