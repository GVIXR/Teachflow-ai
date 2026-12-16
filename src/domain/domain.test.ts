import { describe, expect, it } from "vitest";
import { defaultPreferences, parsePreferences } from "./preferences";
import {
  requiresCredential,
  summarizeProvider,
  validateProviderConfig,
  type ProviderConfig,
} from "./providers";
import { quizWorkflow } from "./quiz/definition";
import type { QuizInput } from "./quiz/input";
import { createQuizResource } from "./resources";

describe("parsePreferences", () => {
  it("returns defaults for missing or damaged data", () => {
    expect(parsePreferences(undefined)).toEqual(defaultPreferences);
    expect(parsePreferences("garbage")).toEqual(defaultPreferences);
  });

  it("keeps valid fields and replaces invalid ones individually", () => {
    expect(
      parsePreferences({
        uiLocale: "xx",
        defaultOutputLanguage: "id",
        defaultEducationLevel: "primary",
        activeProviderId: "   ",
      }),
    ).toEqual({
      uiLocale: "en",
      defaultOutputLanguage: "id",
      defaultEducationLevel: "primary",
      activeProviderId: null,
      uiTheme: "system",
      workflowRouting: {},
    });
  });
});

describe("validateProviderConfig", () => {
  const cloud = {
    id: "p1",
    label: "OpenAI",
    kind: "cloud",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1/",
    model: "gpt-x",
  };
  const local = {
    id: "p2",
    label: "Ollama",
    kind: "local",
    protocol: "ollama",
    baseUrl: "http://127.0.0.1:11434",
    model: "llama",
  };

  function codes(raw: object) {
    const result = validateProviderConfig(raw);
    return result.ok ? [] : result.error.map((e) => `${e.field}:${e.code}`);
  }

  it("accepts cloud and local configs and normalizes the URL", () => {
    const result = validateProviderConfig(cloud);
    expect(result).toEqual({
      ok: true,
      value: {
        ...cloud,
        baseUrl: "https://api.openai.com/v1",
        credential: "none",
      },
    });
    expect(codes(local)).toEqual([]);
    expect(codes({ ...local, baseUrl: "http://localhost:1234" })).toEqual([]);
    expect(codes({ ...local, baseUrl: "http://[::1]:1234" })).toEqual([]);
  });

  it("never copies an API key from the input", () => {
    const result = validateProviderConfig({ ...cloud, apiKey: "sk-secret" });
    expect(JSON.stringify(result)).not.toContain("sk-secret");
  });

  it("requires https for cloud providers", () => {
    expect(codes({ ...cloud, baseUrl: "http://api.openai.com" })).toEqual([
      "baseUrl:not_allowed",
    ]);
  });

  it("requires local providers to run on this computer", () => {
    expect(codes({ ...local, baseUrl: "http://192.168.1.5:11434" })).toEqual([
      "baseUrl:not_allowed",
    ]);
    expect(codes({ ...local, baseUrl: "http://localhost.evil.com" })).toEqual([
      "baseUrl:not_allowed",
    ]);
  });

  it("rejects credentials embedded in the URL and malformed URLs", () => {
    expect(
      codes({ ...cloud, baseUrl: "https://user:pw@api.example.com" }),
    ).toEqual(["baseUrl:not_allowed"]);
    expect(codes({ ...cloud, baseUrl: "not a url" })).toEqual([
      "baseUrl:invalid_format",
    ]);
    expect(codes({ ...local, baseUrl: "file://localhost/etc" })).toEqual([
      "baseUrl:invalid_format",
    ]);
  });

  it("checks that the protocol supports the kind", () => {
    expect(
      codes({ ...cloud, kind: "local", baseUrl: "http://localhost" }),
    ).toEqual(["kind:not_allowed"]);
    expect(codes({ ...local, protocol: "openai-compatible" })).toEqual([]);
  });

  it("requires credentials only for cloud providers", () => {
    const config = (kind: "cloud" | "local") => ({ kind }) as ProviderConfig;
    expect(requiresCredential(config("cloud"))).toBe(true);
    expect(requiresCredential(config("local"))).toBe(false);
  });
});

describe("createQuizResource", () => {
  it("records content, teaching metadata and provenance", () => {
    const input: QuizInput = {
      subject: "Science",
      topic: "Photosynthesis",
      educationLevel: "lower-secondary",
      grade: 7,
      questionCount: 1,
      questionTypes: ["true-false"],
      difficulty: "easy",
      outputLanguage: "id",
      learningObjectives: [],
    };
    const quiz = {
      title: "Fotosintesis",
      questions: [
        {
          type: "true-false" as const,
          prompt: "Tumbuhan butuh cahaya.",
          answer: true,
        },
      ],
    };
    const provider = summarizeProvider({
      id: "p2",
      label: "Ollama",
      kind: "local",
      protocol: "ollama",
      baseUrl: "http://127.0.0.1:11434",
      model: "llama",
      credential: "none",
    });

    const resource = createQuizResource({
      id: "r1",
      now: "2026-01-01T00:00:00.000Z",
      input,
      quiz,
      origin: {
        workflowId: quizWorkflow.id,
        workflowVersion: quizWorkflow.version,
        executionId: "exec-1",
        provider,
      },
    });

    expect(resource).toEqual({
      id: "r1",
      kind: "quiz",
      title: "Fotosintesis",
      content: quiz,
      metadata: {
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        language: "id",
        subject: "Science",
        topic: "Photosynthesis",
        educationLevel: "lower-secondary",
        grade: 7,
        tags: [],
        origin: {
          workflowId: "quiz-generator",
          workflowVersion: 1,
          executionId: "exec-1",
          provider: {
            providerId: "p2",
            label: "Ollama",
            kind: "local",
            model: "llama",
          },
        },
      },
    });
  });
});
