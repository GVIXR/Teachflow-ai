import { describe, expect, it } from "vitest";
import { quizWorkflow } from "./quiz/definition";
import { parseQuizPrefill } from "./quiz/prefill";
import { quizStarterIds, toolCatalog, toolIds } from "./tools";

const available = toolCatalog.filter((tool) => tool.status === "available");
const comingSoon = toolCatalog.filter((tool) => tool.status === "coming-soon");

describe("toolCatalog", () => {
  it("lists every tool exactly once", () => {
    expect(toolCatalog.map((tool) => tool.id)).toEqual([...toolIds]);
  });

  it("only offers tools whose workflow exists", () => {
    expect(available.map((tool) => tool.workflowId)).toEqual([quizWorkflow.id]);
  });

  it("gives coming-soon tools nothing to open or run", () => {
    expect(comingSoon.length).toBeGreaterThan(0);
    for (const tool of comingSoon) {
      expect(Object.keys(tool).sort()).toEqual(["id", "status"]);
    }
  });

  it("has starters whose settings survive validation unchanged", () => {
    const starters = available.flatMap((tool) => tool.starters);
    expect(starters.map((starter) => starter.id)).toEqual([...quizStarterIds]);
    for (const { prefill } of starters) {
      expect(parseQuizPrefill(prefill)).toEqual(prefill);
    }
  });
});
