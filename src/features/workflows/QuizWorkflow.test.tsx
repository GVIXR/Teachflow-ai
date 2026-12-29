// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  cleanup,
} from "@testing-library/react";
import type { ComponentProps, ReactElement } from "react";
import { I18nProvider, useMessages } from "../../i18n";
import type { ProviderConfig } from "../../domain/providers";
import type { EducationLevel } from "../../domain/education";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../../lib/storage", () => ({
  saveResource: vi.fn(),
}));

import { saveResource } from "../../lib/storage";
import { QuizWorkflow } from "./QuizWorkflow";
import { agentRunner, providerRunner } from "./quizExecutor";

const provider: ProviderConfig = {
  id: "test-openai",
  label: "Test OpenAI",
  kind: "cloud",
  protocol: "openai",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  credential: "stored",
};

const validQuiz = {
  title: "Math Quiz",
  questions: Array.from({ length: 5 }, (_, i) => ({
    type: "multiple-choice",
    prompt: `Question ${i + 1}?`,
    options: ["A", "B", "C", "D"],
    correctOption: 1,
  })),
};

function WorkflowWithMessages(
  props: Omit<
    ComponentProps<typeof QuizWorkflow>,
    "labels" | "page" | "defaults"
  > & {
    defaults?: {
      educationLevel: EducationLevel | null;
      outputLanguage: string;
    };
  },
) {
  const m = useMessages();
  return (
    <QuizWorkflow
      {...props}
      labels={m.labels}
      page={m.pages.quizGenerator}
      defaults={
        props.defaults ?? { educationLevel: null, outputLanguage: "en" }
      }
    />
  );
}

function wrap(ui: ReactElement) {
  return render(<I18nProvider>{ui}</I18nProvider>);
}

function fillAndSubmit() {
  const subjectInput = document.getElementById(
    "qg-subject",
  ) as HTMLInputElement;
  const topicInput = document.getElementById("qg-topic") as HTMLInputElement;
  fireEvent.change(subjectInput, { target: { value: "Math" } });
  fireEvent.change(topicInput, { target: { value: "Algebra" } });
  fireEvent.click(screen.getByRole("button", { name: "Generate Quiz" }));
}

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
});

/** The run id the last call to `command` used. */
function startedRunId(command: string): string {
  const calls = invoke.mock.calls.filter(([cmd]) => cmd === command);
  const runId = calls[calls.length - 1]?.[1]?.runId;
  expect(typeof runId).toBe("string");
  return runId;
}

describe("QuizWorkflow", () => {
  it("renders form fields in draft state", () => {
    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Generate Quiz" })).toBeDefined();
    expect(document.getElementById("qg-subject")).not.toBeNull();
    expect(document.getElementById("qg-topic")).not.toBeNull();
  });

  it("shows generating state while AI request is in flight", async () => {
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") return new Promise(() => {});
      return Promise.resolve(undefined);
    });

    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(screen.getByText("Generating with Test OpenAI…")).toBeDefined();
    });
  });

  it("shows quiz review after successful AI generation", async () => {
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") {
        return Promise.resolve({
          content: JSON.stringify(validQuiz),
          model: "gpt-4o-mini",
          usage: null,
        });
      }
      return Promise.resolve(undefined);
    });

    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(screen.getByText("Math Quiz")).toBeDefined();
      expect(
        screen.getByRole("button", { name: "Accept & Save" }),
      ).toBeDefined();
    });
  });

  it("shows error state when AI generation fails", async () => {
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") {
        return Promise.reject({
          code: "provider_failed",
          message: "Network error.",
        });
      }
      return Promise.resolve(undefined);
    });

    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Regenerate" })).toBeDefined();
      expect(
        screen.getByRole("button", { name: "Edit details" }),
      ).toBeDefined();
    });
  });

  it("saves resource and shows accepted state after accept", async () => {
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") {
        return Promise.resolve({
          content: JSON.stringify(validQuiz),
          model: "gpt-4o-mini",
          usage: null,
        });
      }
      return Promise.resolve(undefined);
    });
    vi.mocked(saveResource).mockResolvedValue({ ok: true, value: undefined });

    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Accept & Save" }),
      ).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: "Accept & Save" }));

    await waitFor(() => {
      expect(screen.getByText("Quiz Saved")).toBeDefined();
      expect(
        screen.getByText("Your quiz was saved to My Resources."),
      ).toBeDefined();
    });
  });

  it("shows save error and retry button when saveResource fails, then clears on retry", async () => {
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") {
        return Promise.resolve({
          content: JSON.stringify(validQuiz),
          model: "gpt-4o-mini",
          usage: null,
        });
      }
      return Promise.resolve(undefined);
    });
    // First call → fail, second call (retry) → succeed
    vi.mocked(saveResource)
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "unexpected", message: "DB error", retryable: false },
      })
      .mockResolvedValueOnce({ ok: true, value: undefined });

    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Accept & Save" }),
      ).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: "Accept & Save" }));

    await waitFor(() => {
      expect(screen.getByText("Could not save the quiz.")).toBeDefined();
      expect(screen.getByRole("button", { name: "Retry Save" })).toBeDefined();
      expect(screen.queryByText("Quiz Saved")).toBeNull();
    });

    // Click retry → saveResource succeeds → error clears, accepted state shown
    fireEvent.click(screen.getByRole("button", { name: "Retry Save" }));

    await waitFor(() => {
      expect(screen.getByText("Quiz Saved")).toBeDefined();
      expect(screen.queryByRole("button", { name: "Retry Save" })).toBeNull();
    });
  });

  it("asks before switching to fallback when primary fails with provider_unavailable", async () => {
    const fallback: ProviderConfig = {
      id: "fallback-ollama",
      label: "Ollama Fallback",
      kind: "local",
      protocol: "ollama",
      baseUrl: "http://localhost:11434",
      model: "llama3",
      credential: "none",
    };

    let callCount = 0;
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") {
        callCount++;
        if (callCount === 1) {
          return Promise.reject({
            code: "provider_unavailable",
            message: "Primary unavailable",
          });
        }
        return Promise.resolve({
          content: JSON.stringify(validQuiz),
          model: "llama3",
          usage: null,
        });
      }
      return Promise.resolve(undefined);
    });

    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={providerRunner(fallback)}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(screen.getByText("Primary AI service failed")).toBeDefined();
      expect(
        screen.getByRole("button", { name: "Try with Ollama Fallback" }),
      ).toBeDefined();
    });
    // Must not silently call the fallback before the teacher confirms.
    expect(callCount).toBe(1);

    fireEvent.click(
      screen.getByRole("button", { name: "Try with Ollama Fallback" }),
    );

    await waitFor(() => {
      expect(screen.getByText("Using fallback: Ollama Fallback")).toBeDefined();
      expect(screen.getByText("Math Quiz")).toBeDefined();
    });
    expect(callCount).toBe(2);
  });

  it("stops the backend run with the same run id when cancelled", async () => {
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") return new Promise(() => {});
      if (cmd === "cancel_run") return Promise.resolve(true);
      return Promise.resolve(undefined);
    });

    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    const runId = startedRunId("execute_ai_request");
    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith("cancel_run", { runId });
    });
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeDefined();
  });

  it("retries a cancel that arrives before the backend has the run", async () => {
    let cancelCalls = 0;
    let runId = "";
    invoke.mockImplementation((cmd: string, args?: { runId?: string }) => {
      if (cmd === "execute_ai_request") {
        runId = args?.runId ?? "";
        return new Promise(() => {});
      }
      if (cmd === "cancel_run" && args?.runId === runId) {
        cancelCalls++;
        return Promise.resolve(cancelCalls >= 2);
      }
      return Promise.resolve(false);
    });

    wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(cancelCalls).toBe(2));
    await new Promise((r) => setTimeout(r, 250));
    expect(cancelCalls).toBe(2);
  });

  it("stops a run in progress when the workflow is closed", async () => {
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "execute_ai_request") return new Promise(() => {});
      if (cmd === "cancel_run") return Promise.resolve(true);
      return Promise.resolve(undefined);
    });

    const { unmount } = wrap(
      <WorkflowWithMessages
        runner={providerRunner(provider)}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
    });
    const runId = startedRunId("execute_ai_request");
    unmount();

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith("cancel_run", { runId });
    });
  });

  it("runs an agent app and records it as the quiz's origin", async () => {
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "run_agent") {
        return Promise.resolve({
          content: JSON.stringify(validQuiz),
          model: "default",
          usage: null,
        });
      }
      return Promise.resolve(undefined);
    });
    vi.mocked(saveResource).mockResolvedValue({ ok: true, value: undefined });

    wrap(
      <WorkflowWithMessages
        runner={agentRunner({
          id: "agy",
          installed: true,
          path: "/usr/local/bin/agy",
          version: "1.6.2",
          signedIn: null,
          pathOverride: null,
          model: null,
          unsupportedPath: null,
        })}
        fallbackRunner={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Accept & Save" }),
      ).toBeDefined();
    });
    const call = invoke.mock.calls.find(([cmd]) => cmd === "run_agent");
    expect(call?.[1]).toMatchObject({ id: "agy", schemaId: "quiz" });
    expect(call?.[1].prompt).toContain("Topic: Algebra");
    expect(typeof call?.[1].runId).toBe("string");
    expect(invoke).not.toHaveBeenCalledWith(
      "execute_ai_request",
      expect.anything(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Accept & Save" }));
    await waitFor(() => expect(saveResource).toHaveBeenCalled());
    const saved = vi.mocked(saveResource).mock.calls[0][0];
    expect(saved.metadata.origin.provider).toEqual({
      providerId: "agy",
      label: "Antigravity",
      kind: "cloud",
      model: "default",
    });
  });

  describe("editing the quiz before saving", () => {
    const button = (name: string) =>
      screen.getByRole("button", { name }) as HTMLButtonElement;
    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const requests = () =>
      invoke.mock.calls.filter(([cmd]) => cmd === "execute_ai_request").length;
    const saved = () => vi.mocked(saveResource).mock.lastCall![0];

    beforeEach(async () => {
      invoke.mockResolvedValue({
        content: JSON.stringify(validQuiz),
        model: "gpt-4o-mini",
        usage: null,
      });
      vi.mocked(saveResource).mockResolvedValue({ ok: true, value: undefined });
      wrap(
        <WorkflowWithMessages
          runner={providerRunner(provider)}
          fallbackRunner={null}
          onReset={vi.fn()}
        />,
      );
      fillAndSubmit();
      await screen.findByText("Math Quiz");
    });

    it("adds a question, and won't save it until it is complete", async () => {
      fireEvent.change(screen.getByLabelText("New question type"), {
        target: { value: "short-answer" },
      });
      fireEvent.click(button("Add Question"));
      const prompt = screen.getByLabelText("Question text");
      expect(document.activeElement).toBe(prompt);

      fireEvent.click(button("Done"));
      fireEvent.click(button("Accept & Save"));
      expect(saveResource).not.toHaveBeenCalled();
      expect(screen.getAllByText("This field is required.")).toHaveLength(2);
      const reopened = screen.getByLabelText("Question text");
      expect(document.activeElement).toBe(reopened);
      expect(reopened.getAttribute("aria-invalid")).toBe("true");

      type("Question text", "Name a prime number.");
      type("Sample answer:", "7");
      expect(screen.queryByText("This field is required.")).toBeNull();
      fireEvent.click(button("Accept & Save"));
      await screen.findByText("Quiz Saved");
      expect(saved().content.questions).toHaveLength(6);
      expect(saved().content.questions[5]).toEqual({
        type: "short-answer",
        prompt: "Name a prime number.",
        sampleAnswer: "7",
      });
    });

    it("removes a question and can undo it", () => {
      fireEvent.click(button("Remove question 2"));
      expect(screen.queryByText("Question 2?")).toBeNull();
      expect(document.activeElement).toBe(button("Undo"));

      fireEvent.click(button("Undo"));
      const prompts = screen.getAllByText(/^Question \d\?$/);
      expect(prompts.map((p) => p.textContent)).toEqual(
        validQuiz.questions.map((q) => q.prompt),
      );
      expect(document.activeElement).toBe(button("Edit question 2"));
    });

    it("keeps the last question", () => {
      for (let i = 0; i < 4; i++) fireEvent.click(button("Remove question 1"));
      expect(button("Remove question 1").disabled).toBe(true);
    });

    it("edits options without losing the answer key", async () => {
      fireEvent.click(button("Edit question 1"));
      // B is correct, so it can't be removed.
      expect(button("Remove option B").disabled).toBe(true);
      fireEvent.click(button("Remove option A"));
      fireEvent.click(button("Add Option"));
      type("Option D", "c");
      fireEvent.click(button("Accept & Save"));
      expect(screen.getByText("Remove duplicate entries.")).toBeDefined();

      type("Option D", "E");
      fireEvent.click(button("Accept & Save"));
      await screen.findByText("Quiz Saved");
      expect(saved().content.questions[0]).toMatchObject({
        options: ["B", "C", "D", "E"],
        correctOption: 0,
      });
    });

    it("asks before regenerating throws edits away", async () => {
      fireEvent.click(button("Remove question 1"));
      fireEvent.click(button("Regenerate"));
      expect(requests()).toBe(1);
      expect(
        screen.getByText("Your edits to this quiz will be lost."),
      ).toBeDefined();

      fireEvent.click(button("Keep Editing"));
      expect(screen.queryByText("Question 1?")).toBeNull();
      expect(document.activeElement).toBe(button("Regenerate"));

      fireEvent.click(button("Regenerate"));
      fireEvent.click(button("Discard and Regenerate"));
      await screen.findByText("Question 1?");
      expect(requests()).toBe(2);
    });

    it("regenerates right away when nothing was edited", async () => {
      fireEvent.click(button("Regenerate"));
      await waitFor(() => expect(requests()).toBe(2));
    });

    it("saves once on a double click", async () => {
      const save = button("Accept & Save");
      save.click();
      save.click();
      await screen.findByText("Quiz Saved");
      expect(saveResource).toHaveBeenCalledTimes(1);
    });

    it("keeps edits after a failed save and retries the same resource", async () => {
      vi.mocked(saveResource).mockResolvedValueOnce({
        ok: false,
        error: { code: "storage_failed", message: "Full.", retryable: false },
      });
      fireEvent.click(button("Remove question 5"));
      fireEvent.click(button("Accept & Save"));
      await screen.findByText("Could not save the quiz.");
      const firstTry = saved();

      fireEvent.click(button("Remove question 4"));
      await new Promise((resolve) => setTimeout(resolve, 5));
      fireEvent.click(button("Retry Save"));
      await screen.findByText("Quiz Saved");
      expect(saved().id).toBe(firstTry.id);
      expect(saved().content.questions).toHaveLength(3);
      expect(saved().metadata.updatedAt > firstTry.metadata.updatedAt).toBe(
        true,
      );
    });

    it("won't make a PDF with symbols it would print wrong", async () => {
      fireEvent.click(button("Edit question 1"));
      type("Question text", "What is √16?");
      fireEvent.click(button("Download .pdf"));
      expect(screen.getByRole("alert").textContent).toContain(".docx");
    });
  });
});
