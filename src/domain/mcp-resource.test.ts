import { describe, expect, it } from "vitest";
import resource from "../../src-tauri/tests/fixtures/mcp/quiz-resource.json";
import { parseResource } from "./resources";

/**
 * The resource TeachFlow's MCP server stores for `save_quiz`, pinned by a
 * Rust test in src-tauri/src/mcp/mod.rs. My Resources must be able to open it.
 */
describe("a quiz saved through MCP", () => {
  it("opens in My Resources", () => {
    const parsed = parseResource(resource);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.kind).toBe("quiz");
    expect(parsed.value.content.questions).toHaveLength(2);
    expect(parsed.value.metadata.origin.provider).toEqual({
      providerId: "mcp",
      label: "Claude Code",
      kind: "cloud",
      model: "unknown",
    });
  });
});
