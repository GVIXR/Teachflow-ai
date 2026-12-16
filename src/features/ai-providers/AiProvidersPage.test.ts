import { describe, expect, it } from "vitest";
import { generateProviderId, kindsForProtocol } from "../../domain/providers";

describe("active provider clearing logic", () => {
  it("clearing activeProviderId when deleted provider was active", () => {
    const activeProviderId = "openai-prod-ab12";

    function shouldClearActive(
      deletedId: string,
      activeId: string | null,
    ): boolean {
      return deletedId === activeId;
    }

    expect(shouldClearActive("openai-prod-ab12", activeProviderId)).toBe(true);
    expect(shouldClearActive("other-provider-xy34", activeProviderId)).toBe(
      false,
    );
    expect(shouldClearActive("openai-prod-ab12", null)).toBe(false);
  });

  it("toggling active provider: set when different, clear when same", () => {
    function computeNewActive(
      id: string,
      currentActive: string | null,
    ): string | null {
      return id === currentActive ? null : id;
    }

    expect(computeNewActive("p1", null)).toBe("p1");
    expect(computeNewActive("p1", "p1")).toBe(null);
    expect(computeNewActive("p1", "p2")).toBe("p1");
  });
});

describe("protocol-to-kind constraints in form", () => {
  it("auto-corrects kind when protocol changes", () => {
    function enforceKind(
      protocol: Parameters<typeof kindsForProtocol>[0],
      currentKind: "cloud" | "local",
    ): "cloud" | "local" {
      const kinds = kindsForProtocol(protocol);
      return kinds.includes(currentKind) ? currentKind : kinds[0];
    }

    expect(enforceKind("ollama", "cloud")).toBe("local");
    expect(enforceKind("ollama", "local")).toBe("local");
    expect(enforceKind("openai", "cloud")).toBe("cloud");
    expect(enforceKind("openai", "local")).toBe("cloud");
    expect(enforceKind("openai-compatible", "cloud")).toBe("cloud");
    expect(enforceKind("openai-compatible", "local")).toBe("local");
    expect(enforceKind("claude-code", "local")).toBe("cloud");
    expect(enforceKind("agy", "local")).toBe("cloud");
    expect(enforceKind("codex", "local")).toBe("cloud");
  });
});

describe("generateProviderId for form", () => {
  it("generates a readable ID from a provider name", () => {
    const id = generateProviderId("My Cloud OpenAI");
    expect(id).toMatch(/^my-cloud-openai-/);
    expect(id).toMatch(/^[a-z0-9_-]+$/);
    expect(id.length).toBeLessThanOrEqual(64);
  });
});
