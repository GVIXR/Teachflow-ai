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
vi.mock("../../lib/agents", () => ({
  listAgents: vi.fn(),
}));

import { listAgents } from "../../lib/agents";
import { loadPreferences } from "../../lib/storage";
import { listProviders } from "../../lib/providers";
import type { AgentStatus } from "../../domain/agents";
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

const agy: AgentStatus = {
  id: "agy",
  installed: true,
  path: "/usr/local/bin/agy",
  version: "1.6.2",
  signedIn: null,
  pathOverride: null,
  model: null,
  unsupportedPath: null,
};

const codexMissing: AgentStatus = {
  ...agy,
  id: "codex",
  installed: false,
  path: null,
  version: null,
};

beforeEach(() => {
  vi.mocked(loadPreferences).mockReset();
  vi.mocked(listProviders).mockReset();
  vi.mocked(listAgents).mockReset();
  vi.mocked(listAgents).mockResolvedValue({ ok: true, value: [] });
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
          "Add an AI service in Settings and set it as active, or install an agent app.",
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

  it("offers an installed agent app when no provider is set up", async () => {
    vi.mocked(loadPreferences).mockResolvedValue({
      ok: true,
      value: { ...validPrefs, activeProviderId: null },
    });
    vi.mocked(listProviders).mockResolvedValue({ ok: true, value: [] });
    vi.mocked(listAgents).mockResolvedValue({
      ok: true,
      value: [codexMissing, agy],
    });

    wrap(<QuizGeneratorPage />);

    const picker = (await screen.findByLabelText(
      "Generate With",
    )) as HTMLSelectElement;
    expect(Array.from(picker.options).map((o) => o.textContent)).toEqual([
      "Antigravity by Google (agent app, Cloud)",
    ]);
    expect(screen.getByLabelText("Subject")).toBeDefined();
  });

  it("lets the teacher choose between the active provider and an agent app", async () => {
    vi.mocked(loadPreferences).mockResolvedValue({
      ok: true,
      value: validPrefs,
    });
    vi.mocked(listProviders).mockResolvedValue({
      ok: true,
      value: [validProvider],
    });
    vi.mocked(listAgents).mockResolvedValue({ ok: true, value: [agy] });

    wrap(<QuizGeneratorPage />);

    const picker = (await screen.findByLabelText(
      "Generate With",
    )) as HTMLSelectElement;
    expect(Array.from(picker.options).map((o) => o.textContent)).toEqual([
      "Test OpenAI, gpt-4o-mini (Cloud)",
      "Antigravity by Google (agent app, Cloud)",
    ]);
    expect(picker.value).toBe("provider:p1");
  });

  it("uses the provider when agent apps can't be listed", async () => {
    vi.mocked(loadPreferences).mockResolvedValue({
      ok: true,
      value: validPrefs,
    });
    vi.mocked(listProviders).mockResolvedValue({
      ok: true,
      value: [validProvider],
    });
    vi.mocked(listAgents).mockResolvedValue({
      ok: false,
      error: { code: "unexpected", message: "probe failed", retryable: false },
    });

    wrap(<QuizGeneratorPage />);

    const picker = (await screen.findByLabelText(
      "Generate With",
    )) as HTMLSelectElement;
    expect(picker.options).toHaveLength(1);
    expect(screen.getByLabelText("Subject")).toBeDefined();
  });

  it("explains how to sign in when that is all that is missing", async () => {
    vi.mocked(loadPreferences).mockResolvedValue({
      ok: true,
      value: { ...validPrefs, activeProviderId: null },
    });
    vi.mocked(listProviders).mockResolvedValue({ ok: true, value: [] });
    vi.mocked(listAgents).mockResolvedValue({
      ok: true,
      value: [{ ...agy, id: "codex", signedIn: false }],
    });

    wrap(<QuizGeneratorPage />);

    await screen.findByText("Sign in to Codex first.");
    expect(screen.getByText(/run codex login in a terminal/)).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Sign in with ChatGPT" }),
    ).toBeDefined();
  });
});
