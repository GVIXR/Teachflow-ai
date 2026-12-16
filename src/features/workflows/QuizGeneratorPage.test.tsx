// @vitest-environment happy-dom
import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import type { ReactElement } from "react";
import { I18nProvider } from "../../i18n";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

vi.mock("../../lib/storage", () => ({
  loadPreferences: vi.fn(),
  saveResource: vi.fn(),
}));
vi.mock("../../lib/providers", () => ({
  listProviders: vi.fn(),
}));

import { loadPreferences } from "../../lib/storage";
import { listProviders } from "../../lib/providers";
import { QuizGeneratorPage } from "./QuizGeneratorPage";

function wrap(ui: ReactElement) {
  return render(<I18nProvider>{ui}</I18nProvider>);
}

const validPrefs = {
  uiLocale: "en" as const,
  defaultOutputLanguage: "en" as const,
  defaultEducationLevel: null,
  activeProviderId: "p1",
  uiTheme: "system" as const,
  workflowRouting: {},
};

const validProvider = {
  id: "p1",
  label: "Test OpenAI",
  kind: "cloud" as const,
  protocol: "openai" as const,
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  credential: "stored" as const,
};

beforeEach(() => {
  vi.mocked(loadPreferences).mockReset();
  vi.mocked(listProviders).mockReset();
  invoke.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("QuizGeneratorPage", () => {
  it("shows loading indicator while providers are loading", () => {
    vi.mocked(loadPreferences).mockReturnValue(new Promise(() => {}));
    vi.mocked(listProviders).mockReturnValue(new Promise(() => {}));

    wrap(<QuizGeneratorPage />);

    expect(screen.getByRole("status")).toBeDefined();
    expect(screen.getByText("Loading…")).toBeDefined();
  });

  it("shows error state when preferences cannot be loaded", async () => {
    vi.mocked(loadPreferences).mockResolvedValue({
      ok: false,
      error: { code: "unexpected", message: "DB error", retryable: false },
    });
    vi.mocked(listProviders).mockResolvedValue({ ok: true, value: [] });

    wrap(<QuizGeneratorPage />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText("Could not reach the provider.")).toBeDefined();
    });
  });

  it("shows empty state when no providers are configured", async () => {
    vi.mocked(loadPreferences).mockResolvedValue({
      ok: true,
      value: { ...validPrefs, activeProviderId: null },
    });
    vi.mocked(listProviders).mockResolvedValue({ ok: true, value: [] });

    wrap(<QuizGeneratorPage />);

    await waitFor(() => {
      expect(screen.getByText("No AI provider selected.")).toBeDefined();
      expect(
        screen.getByText(
          "Go to AI Providers to configure a provider and set it as active.",
        ),
      ).toBeDefined();
    });
  });

  it("shows stale-config state when routing references a deleted provider", async () => {
    vi.mocked(loadPreferences).mockResolvedValue({
      ok: true,
      value: {
        ...validPrefs,
        activeProviderId: null,
        workflowRouting: {
          "quiz-generator": {
            providerId: "deleted-id",
            fallbackProviderId: null,
          },
        },
      },
    });
    vi.mocked(listProviders).mockResolvedValue({ ok: true, value: [] });

    wrap(<QuizGeneratorPage />);

    await waitFor(() => {
      expect(screen.getByText("No AI provider selected.")).toBeDefined();
      expect(screen.getByText(/no longer exists/)).toBeDefined();
    });
  });

  it("does not set state after unmount (stale async guard)", async () => {
    // Controlled promise: resolves AFTER the component is unmounted
    let resolvePrefs!: (v: unknown) => void;
    const prefsPromise = new Promise((res) => {
      resolvePrefs = res;
    });
    vi.mocked(loadPreferences).mockReturnValue(
      prefsPromise as ReturnType<typeof loadPreferences>,
    );
    vi.mocked(listProviders).mockResolvedValue({ ok: true, value: [] });

    // Spy on console.error — React logs a warning if setState is called on an
    // unmounted component (or if an unhandled rejection escapes).
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const { unmount } = wrap(<QuizGeneratorPage />);
    unmount(); // Unmount while loadPreferences is still pending

    // Now resolve the hanging promise — the active flag should suppress setState
    resolvePrefs({ ok: true, value: validPrefs });
    await new Promise((r) => setTimeout(r, 20));

    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("renders the quiz form when a valid provider with stored credential is active", async () => {
    vi.mocked(loadPreferences).mockResolvedValue({
      ok: true,
      value: validPrefs,
    });
    vi.mocked(listProviders).mockResolvedValue({
      ok: true,
      value: [validProvider],
    });

    wrap(<QuizGeneratorPage />);

    await waitFor(() => {
      expect(screen.getByLabelText("Subject")).toBeDefined();
      expect(screen.getByLabelText("Topic")).toBeDefined();
      expect(
        screen.getByRole("button", { name: "Generate Quiz" }),
      ).toBeDefined();
    });
  });
});
