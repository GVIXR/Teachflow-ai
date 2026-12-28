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
    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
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
});
