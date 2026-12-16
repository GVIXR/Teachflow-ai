import { describe, expect, it } from "vitest";
import { generateProviderId, kindsForProtocol } from "./providers";

describe("generateProviderId", () => {
  it("produces a non-empty string for any label", () => {
    for (const label of ["OpenAI", "My Local Ollama", "   ", "", "!!!"]) {
      const id = generateProviderId(label);
      expect(typeof id).toBe("string");
      expect(id.length).toBeGreaterThan(0);
    }
  });

  it("produces IDs matching [a-z0-9-_]+ only", () => {
    for (const label of [
      "OpenAI",
      "My Local Ollama",
      "GPT-4o prod",
      "LM Studio v2",
    ]) {
      const id = generateProviderId(label);
      expect(id).toMatch(/^[a-z0-9_-]+$/);
    }
  });

  it("produces IDs no longer than 64 characters", () => {
    const longLabel = "A".repeat(200);
    const id = generateProviderId(longLabel);
    expect(id.length).toBeLessThanOrEqual(64);
  });

  it("produces different IDs for the same label (random suffix)", () => {
    const ids = Array.from({ length: 10 }, () => generateProviderId("OpenAI"));
    const unique = new Set(ids);
    expect(unique.size).toBeGreaterThan(1);
  });

  it("includes a readable slug from the label", () => {
    const id = generateProviderId("My Cloud Provider");
    expect(id).toMatch(/^my-cloud-provider-/);
  });
});

describe("kindsForProtocol", () => {
  it("returns [cloud] for openai, anthropic, gemini", () => {
    expect(kindsForProtocol("openai")).toEqual(["cloud"]);
    expect(kindsForProtocol("anthropic")).toEqual(["cloud"]);
    expect(kindsForProtocol("gemini")).toEqual(["cloud"]);
  });

  it("returns [cloud, local] for openai-compatible", () => {
    expect(kindsForProtocol("openai-compatible")).toEqual(["cloud", "local"]);
  });

  it("returns [local] for ollama", () => {
    expect(kindsForProtocol("ollama")).toEqual(["local"]);
  });
});
