import { describe, expect, it } from "vitest";
import { parseQuizPrefill } from "./prefill";

describe("parseQuizPrefill", () => {
  it("keeps valid settings", () => {
    const prefill = {
      questionCount: 10,
      questionTypes: ["essay"],
      difficulty: "hard",
    };
    expect(parseQuizPrefill(prefill)).toEqual(prefill);
  });

  it("clamps the question count", () => {
    expect(parseQuizPrefill({ questionCount: 500 }).questionCount).toBe(50);
    expect(parseQuizPrefill({ questionCount: -3 }).questionCount).toBe(1);
    expect(parseQuizPrefill({ questionCount: 4.6 }).questionCount).toBe(5);
  });

  it("drops anything it does not know", () => {
    expect(
      parseQuizPrefill({
        questionCount: Number.NaN,
        questionTypes: ["riddle"],
        difficulty: "impossible",
        topic: "not a catalog setting",
      }),
    ).toEqual({});
    expect(
      parseQuizPrefill({ questionTypes: ["riddle", "essay"] }).questionTypes,
    ).toEqual(["essay"]);
    for (const raw of [undefined, null, "x", 3, []]) {
      expect(parseQuizPrefill(raw)).toEqual({});
    }
  });
});
