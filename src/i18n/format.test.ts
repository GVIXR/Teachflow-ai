import { describe, expect, it } from "vitest";
import { format } from "./format";

describe("format", () => {
  it("returns templates without placeholders unchanged", () => {
    expect(format("Settings")).toBe("Settings");
  });

  it("fills named placeholders", () => {
    expect(
      format("{count} questions for {grade}", { count: 10, grade: "Grade 7" }),
    ).toBe("10 questions for Grade 7");
  });

  it("fills a placeholder used more than once", () => {
    expect(format("{a} and {a}", { a: "x" })).toBe("x and x");
  });

  it("keeps unknown placeholders visible", () => {
    expect(format("Hello, {name}", {})).toBe("Hello, {name}");
  });

  it("does not resolve inherited object properties", () => {
    expect(format("{toString}", {})).toBe("{toString}");
  });

  it("does not interpret replacement patterns in values", () => {
    expect(format("{v}", { v: "$&$1" })).toBe("$&$1");
  });
});
