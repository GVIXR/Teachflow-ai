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

describe("QuizWorkflow", () => {
  it("renders form fields in draft state", () => {
    wrap(
      <WorkflowWithMessages
        provider={provider}
        fallbackProvider={null}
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
        provider={provider}
        fallbackProvider={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(screen.getByText("Generating…")).toBeDefined();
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
        provider={provider}
        fallbackProvider={null}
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
        provider={provider}
        fallbackProvider={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Regenerate" })).toBeDefined();
      expect(
        screen.getByRole("button", { name: "Edit Parameters" }),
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
        provider={provider}
        fallbackProvider={null}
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
        screen.getByText("Your quiz was saved to Resources."),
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
        provider={provider}
        fallbackProvider={null}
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
    });
    // A failed save must not look saved, and the quiz must stay on screen.
    expect(screen.queryByText("Quiz Saved")).toBeNull();
    expect(screen.getByText("Math Quiz")).toBeDefined();

    // Click retry → saveResource succeeds → error clears, accepted state shown
    fireEvent.click(screen.getByRole("button", { name: "Retry Save" }));

    await waitFor(() => {
      expect(screen.getByText("Quiz Saved")).toBeDefined();
      expect(screen.queryByRole("button", { name: "Retry Save" })).toBeNull();
    });
    // The retry reuses the id, so it cannot create a duplicate resource.
    const [first, second] = vi.mocked(saveResource).mock.calls;
    expect(second[0].id).toBe(first[0].id);
  });

  it("saves the teacher's inline edits, not the original AI output", async () => {
    invoke.mockResolvedValue({
      content: JSON.stringify(validQuiz),
      model: "gpt-4o-mini",
      usage: null,
    });
    vi.mocked(saveResource).mockResolvedValue({ ok: true, value: undefined });

    wrap(
      <WorkflowWithMessages
        provider={provider}
        fallbackProvider={null}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => expect(screen.getByText("Math Quiz")).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: "Edit quiz title" }));
    fireEvent.change(document.getElementById("qg-edit-title")!, {
      target: { value: "Edited Quiz" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Accept & Save" }));

    await waitFor(() => expect(screen.getByText("Quiz Saved")).toBeDefined());
    expect(JSON.stringify(vi.mocked(saveResource).mock.calls[0][0])).toContain(
      "Edited Quiz",
    );
  });

  it("shows fallback banner and review when primary fails with provider_unavailable", async () => {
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
        provider={provider}
        fallbackProvider={fallback}
        onReset={vi.fn()}
      />,
    );
    fillAndSubmit();

    await waitFor(() => {
      expect(screen.getByText("Using fallback: Ollama Fallback")).toBeDefined();
      expect(screen.getByText("Math Quiz")).toBeDefined();
    });
  });

  describe("when a local provider fails and the fallback is in the cloud", () => {
    const local: ProviderConfig = {
      id: "local-ollama",
      label: "My Ollama",
      kind: "local",
      protocol: "ollama",
      baseUrl: "http://localhost:11434",
      model: "llama3",
      credential: "none",
    };
    const requestedProviders = () =>
      invoke.mock.calls
        .filter(([cmd]) => cmd === "execute_ai_request")
        .map(([, args]) => args.providerId);

    beforeEach(() => {
      invoke.mockImplementation((cmd: string, args: { providerId: string }) => {
        if (cmd !== "execute_ai_request") return Promise.resolve(undefined);
        return args.providerId === local.id
          ? Promise.reject({ code: "provider_failed", message: "Timed out." })
          : Promise.resolve({
              content: JSON.stringify(validQuiz),
              model: "gpt-4o-mini",
              usage: null,
            });
      });
      wrap(
        <WorkflowWithMessages
          provider={local}
          fallbackProvider={provider}
          onReset={vi.fn()}
        />,
      );
      fillAndSubmit();
    });

    it("sends nothing to the cloud until the teacher agrees", async () => {
      const send = await screen.findByRole("button", {
        name: "Send to Test OpenAI",
      });
      expect(requestedProviders()).toEqual([local.id]);

      fireEvent.click(send);
      await waitFor(() => expect(screen.getByText("Math Quiz")).toBeDefined());
      expect(requestedProviders()).toEqual([local.id, provider.id]);
    });

    it("asks again after the parameters are edited", async () => {
      fireEvent.click(
        await screen.findByRole("button", { name: "Send to Test OpenAI" }),
      );
      await waitFor(() => expect(screen.getByText("Math Quiz")).toBeDefined());

      fireEvent.click(screen.getByRole("button", { name: "Edit Parameters" }));
      fireEvent.click(
        await screen.findByRole("button", { name: "Generate Quiz" }),
      );
      await screen.findByRole("button", { name: "Send to Test OpenAI" });
      expect(requestedProviders()).toEqual([local.id, provider.id, local.id]);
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
          provider={provider}
          fallbackProvider={null}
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
      const prompt = screen.getByLabelText("Question Prompt");
      expect(document.activeElement).toBe(prompt);

      fireEvent.click(button("Done"));
      fireEvent.click(button("Accept & Save"));
      expect(saveResource).not.toHaveBeenCalled();
      expect(screen.getAllByText("This field is required.")).toHaveLength(2);
      const reopened = screen.getByLabelText("Question Prompt");
      expect(document.activeElement).toBe(reopened);
      expect(reopened.getAttribute("aria-invalid")).toBe("true");

      type("Question Prompt", "Name a prime number.");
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
      expect(
        screen.getByText("Duplicate entries are not allowed."),
      ).toBeDefined();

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
  });
});
