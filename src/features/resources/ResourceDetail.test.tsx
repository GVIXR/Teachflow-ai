// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appError } from "../../domain/core/errors";
import { err, ok } from "../../domain/core/result";
import type { QuizQuestion } from "../../domain/quiz/output";
import { createQuizResource } from "../../domain/resources";
import { I18nProvider } from "../../i18n";

vi.mock("../../lib/storage", () => ({
  getResource: vi.fn(),
  deleteResource: vi.fn(),
}));

import { deleteResource, getResource } from "../../lib/storage";
import { ResourceDetail } from "./ResourceDetail";

const quiz = (...questions: QuizQuestion[]) =>
  createQuizResource({
    id: "r1",
    now: "2026-12-01T05:00:00Z",
    input: {
      subject: "Science",
      topic: "Plants",
      educationLevel: "lower-secondary",
      grade: 7,
      questionCount: questions.length,
      questionTypes: ["multiple-choice"],
      difficulty: "easy",
      outputLanguage: "en",
      learningObjectives: [],
    },
    quiz: { title: "Photosynthesis", questions },
    origin: {
      workflowId: "quiz-generator",
      workflowVersion: 1,
      executionId: "e1",
      provider: {
        providerId: "ollama",
        label: "My Ollama",
        kind: "local",
        model: "llama3",
      },
    },
  });

const onBack = vi.fn();
const onDeleted = vi.fn();

async function open(...questions: QuizQuestion[]) {
  vi.mocked(getResource).mockResolvedValue(ok(quiz(...questions)));
  render(
    <I18nProvider>
      <ResourceDetail id="r1" onBack={onBack} onDeleted={onDeleted} />
    </I18nProvider>,
  );
  await screen.findByText("Origin");
}

const button = (name: string) => screen.getByRole("button", { name });
const essay: QuizQuestion = { type: "essay", prompt: "Why?" };

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("ResourceDetail", () => {
  it("shows the answers of every question type, and hides them on request", async () => {
    await open(
      {
        type: "multiple-choice",
        prompt: "Which gas?",
        options: ["Oxygen", "Carbon dioxide"],
        correctOption: 1,
        explanation: "Taken in by leaves.",
      },
      { type: "true-false", prompt: "Plants breathe.", answer: true },
      { type: "short-answer", prompt: "Name it.", sampleAnswer: "Chlorophyll" },
      { ...essay, guidance: "Mentions sunlight." },
    );
    const answers = [
      "Taken in by leaves.",
      "True",
      "Chlorophyll",
      "Mentions sunlight.",
    ];
    for (const text of answers) expect(screen.getByText(text)).toBeDefined();
    expect(screen.getByText(/B\. Carbon dioxide/).parentElement).toBe(
      screen.getByText("Correct").parentElement,
    );

    fireEvent.click(button("Hide answer key"));
    for (const text of [...answers, "Correct"]) {
      expect(screen.queryByText(text)).toBeNull();
    }
    expect(screen.getByText(/B\. Carbon dioxide/)).toBeDefined();
  });

  it("shows questions without the optional parts", async () => {
    await open(essay, {
      type: "multiple-choice",
      prompt: "Pick one.",
      options: ["A", "B"],
      correctOption: 0,
    });
    expect(screen.getByText("Why?")).toBeDefined();
    expect(screen.queryByText("Guidance:")).toBeNull();
    expect(screen.queryByText("Explanation:")).toBeNull();
  });

  it("shows where the quiz came from", async () => {
    await open(essay);
    expect(screen.getByText("My Ollama (Local)")).toBeDefined();
    expect(screen.getByText("llama3")).toBeDefined();
  });

  it("deletes only after confirming, and keeps the keyboard focus nearby", async () => {
    vi.mocked(deleteResource).mockResolvedValue(ok(true));
    await open(essay);
    fireEvent.click(button("Delete Resource"));
    expect(document.activeElement).toBe(button("Cancel"));
    fireEvent.keyDown(button("Cancel"), { key: "Escape" });
    expect(document.activeElement).toBe(button("Delete Resource"));
    expect(deleteResource).not.toHaveBeenCalled();

    fireEvent.click(button("Delete Resource"));
    fireEvent.click(button("Yes, delete"));
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    expect(deleteResource).toHaveBeenCalledExactlyOnceWith("r1");
  });

  it("keeps the resource open when deleting fails", async () => {
    vi.mocked(deleteResource).mockResolvedValue(
      err(appError("storage_failed", "Locked.")),
    );
    await open(essay);
    fireEvent.click(button("Delete Resource"));
    fireEvent.click(button("Yes, delete"));
    await screen.findByText("Could not delete this resource.");
    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.getByText("Why?")).toBeDefined();
  });
});
