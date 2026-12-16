import { describe, expect, it } from "vitest";
import {
  cliCommandDefaults,
  defaultBaseUrlFor,
  generateProviderId,
  isCliProtocol,
  kindsForProtocol,
  providerAuthMode,
  providerPresets,
  validateProviderConfig,
} from "./providers";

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
  it("returns [cloud] for openai, anthropic, gemini, and CLI cloud agents", () => {
    expect(kindsForProtocol("openai")).toEqual(["cloud"]);
    expect(kindsForProtocol("anthropic")).toEqual(["cloud"]);
    expect(kindsForProtocol("gemini")).toEqual(["cloud"]);
    expect(kindsForProtocol("agy")).toEqual(["cloud"]);
    expect(kindsForProtocol("claude-code")).toEqual(["cloud"]);
    expect(kindsForProtocol("codex")).toEqual(["cloud"]);
  });

  it("returns [cloud, local] for openai-compatible", () => {
    expect(kindsForProtocol("openai-compatible")).toEqual(["cloud", "local"]);
  });

  it("returns [local] for ollama", () => {
    expect(kindsForProtocol("ollama")).toEqual(["local"]);
  });
});

describe("CLI cloud provider helpers", () => {
  it("identifies CLI protocols and default commands", () => {
    expect(isCliProtocol("agy")).toBe(true);
    expect(isCliProtocol("claude-code")).toBe(true);
    expect(isCliProtocol("codex")).toBe(true);
    expect(isCliProtocol("openai")).toBe(false);
    expect(isCliProtocol("ollama")).toBe(false);

    expect(cliCommandDefaults.agy).toBe("agy");
    expect(cliCommandDefaults["claude-code"]).toBe("claude");
    expect(cliCommandDefaults.codex).toBe("codex");
  });

  it("resolves auth modes without requiring API keys for CLI sessions", () => {
    expect(providerAuthMode("claude-code", "cloud")).toBe("cli-session");
    expect(providerAuthMode("agy", "cloud")).toBe("cli-session");
    expect(providerAuthMode("codex", "cloud")).toBe("cli-session");
    expect(providerAuthMode("openai", "cloud")).toBe("api-key");
    expect(providerAuthMode("ollama", "local")).toBe("none");
  });
});

describe("defaultBaseUrlFor and providerPresets", () => {
  it("returns standard base URLs per protocol and kind", () => {
    expect(defaultBaseUrlFor("openai", "cloud")).toBe(
      "https://api.openai.com/v1",
    );
    expect(defaultBaseUrlFor("anthropic", "cloud")).toBe(
      "https://api.anthropic.com",
    );
    expect(defaultBaseUrlFor("ollama", "local")).toBe("http://localhost:11434");
    expect(defaultBaseUrlFor("openai-compatible", "local")).toBe(
      "http://localhost:1234/v1",
    );
    expect(defaultBaseUrlFor("claude-code", "cloud")).toBe("");
  });

  it("provides valid presets including Gemini via openai-compatible", () => {
    const gemini = providerPresets.find((p) => p.id === "gemini");
    expect(gemini?.protocol).toBe("openai-compatible");
    expect(gemini?.baseUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai",
    );
    for (const preset of providerPresets) {
      if (!preset.model) continue;
      const res = validateProviderConfig({
        id: `test-${preset.id}`,
        label: preset.label,
        kind: preset.kind,
        protocol: preset.protocol,
        baseUrl: preset.baseUrl,
        model: preset.model,
      });
      expect(res.ok).toBe(true);
    }
  });
});
