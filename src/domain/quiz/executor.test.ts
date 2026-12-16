import { describe, expect, it, vi } from "vitest";
import { createQuizExecutor, type ExecuteAiFn } from "./executor";
import type { ExecutionRequest } from "../workflow/definition";
import type { QuizInput } from "./input";
import { appError } from "../core/errors";
import { err, ok } from "../core/result";

const baseInput: QuizInput = {
  subject: "Science",
  topic: "Photosynthesis",
  educationLevel: "primary",
  grade: 5,
  questionCount: 2,
  questionTypes: ["multiple-choice"],
  difficulty: "easy",
  outputLanguage: "en",
  learningObjectives: [],
};

const mockRequest: ExecutionRequest<QuizInput> = {
  workflowId: "quiz-generator",
  workflowVersion: 1,
  executionId: "test-exec-1",
  input: baseInput,
};

const validQuizJson = JSON.stringify({
  title: "Photosynthesis Quiz",
  questions: [
    {
      type: "multiple-choice",
      prompt: "What do plants need?",
      options: ["Water", "Stone", "Metal", "Glass"],
      correctOption: 0,
    },
    {
      type: "multiple-choice",
      prompt: "What gas do plants produce?",
      options: ["CO2", "Oxygen", "Nitrogen", "Hydrogen"],
      correctOption: 1,
    },
  ],
});

describe("createQuizExecutor", () => {
  it("returns parsed JSON on success", async () => {
    const mockExecuteAi = vi
      .fn<ExecuteAiFn>()
      .mockResolvedValue(
        ok({ content: validQuizJson, model: "gpt-4o", usage: null }),
      );
    const executor = createQuizExecutor("test-provider", mockExecuteAi);
    const result = await executor(mockRequest, new AbortController().signal);
    expect(typeof result).toBe("object");
    expect((result as { title: string }).title).toBe("Photosynthesis Quiz");
  });

  it("strips markdown code fences before parsing", async () => {
    const mockExecuteAi = vi.fn<ExecuteAiFn>().mockResolvedValue(
      ok({
        content: "```json\n" + validQuizJson + "\n```",
        model: "gpt-4o",
        usage: null,
      }),
    );
    const executor = createQuizExecutor("test-provider", mockExecuteAi);
    const result = await executor(mockRequest, new AbortController().signal);
    expect((result as { title: string }).title).toBe("Photosynthesis Quiz");
  });

  it("throws AppError on provider_failed", async () => {
    const mockExecuteAi = vi
      .fn<ExecuteAiFn>()
      .mockResolvedValue(err(appError("provider_failed", "Network error.")));
    const executor = createQuizExecutor("test-provider", mockExecuteAi);
    await expect(
      executor(mockRequest, new AbortController().signal),
    ).rejects.toMatchObject({ code: "provider_failed" });
  });

  it("throws cancelled when signal is already aborted", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const mockExecuteAi = vi.fn<ExecuteAiFn>();
    const executor = createQuizExecutor("test-provider", mockExecuteAi);
    await expect(executor(mockRequest, ctrl.signal)).rejects.toMatchObject({
      code: "cancelled",
    });
  });

  it("passes providerId and built messages to executeAi", async () => {
    const mockExecuteAi = vi
      .fn<ExecuteAiFn>()
      .mockResolvedValue(ok({ content: validQuizJson }));
    const executor = createQuizExecutor("my-provider", mockExecuteAi);
    await executor(mockRequest, new AbortController().signal);
    expect(mockExecuteAi).toHaveBeenCalledWith(
      "my-provider",
      expect.arrayContaining([
        expect.objectContaining({ role: "system" }),
        expect.objectContaining({ role: "user" }),
      ]),
    );
  });
});
