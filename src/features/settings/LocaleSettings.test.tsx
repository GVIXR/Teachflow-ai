// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  I18nProvider,
  LocaleProvider,
  useLocale,
  useMessages,
} from "../../i18n";
import { parsePreferences, defaultPreferences } from "../../domain/preferences";
import { loadPreferences, savePreferences } from "../../lib/storage";
import { listProviders } from "../../lib/providers";
import { SettingsPage } from "./SettingsPage";

function LocaleProbe() {
  const messages = useMessages();
  return (
    <output data-testid="dashboard-title">
      {messages.pages.dashboard.title}
    </output>
  );
}

function Harness() {
  const { locale } = useLocale();
  return (
    <I18nProvider locale={locale}>
      <SettingsPage />
      <LocaleProbe />
    </I18nProvider>
  );
}

vi.mock("../../lib/storage", () => ({
  loadPreferences: vi.fn(),
  savePreferences: vi.fn(),
}));
vi.mock("../../lib/providers", () => ({
  listProviders: vi.fn(),
}));

const mockLoad = vi.mocked(loadPreferences);
const mockSave = vi.mocked(savePreferences);
const mockProviders = vi.mocked(listProviders);

describe("settings locale wiring", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    document.documentElement.lang = "en";
    mockLoad.mockReset();
    mockSave.mockReset();
    mockProviders.mockReset();
    mockProviders.mockResolvedValue({ ok: true, value: [] });
    mockLoad.mockResolvedValue({
      ok: true,
      value: { ...defaultPreferences, uiLocale: "en" },
    });
  });

  it("switches the UI immediately and re-renders after saving", async () => {
    mockSave.mockResolvedValue({ ok: true, value: undefined });

    render(
      <LocaleProvider>
        <Harness />
      </LocaleProvider>,
    );

    const select = (await screen.findByLabelText(
      /interface language/i,
    )) as HTMLSelectElement;
    expect(select.value).toBe("en");

    fireEvent.change(select, { target: { value: "id" } });

    await waitFor(() =>
      expect(mockSave).toHaveBeenCalledWith(
        expect.objectContaining({ uiLocale: "id" }),
      ),
    );
    await waitFor(() => expect(select.value).toBe("id"));
    expect(document.documentElement.lang).toBe("id");
    expect(screen.getByTestId("dashboard-title").textContent).toBe("Beranda");
  });

  it("rolls back the UI and shows an error when persistence fails", async () => {
    mockSave.mockResolvedValue({
      ok: false,
      error: {
        code: "storage_failed",
        message: "disk unavailable",
        retryable: true,
      },
    });

    render(
      <LocaleProvider>
        <Harness />
      </LocaleProvider>,
    );

    const select = (await screen.findByLabelText(
      /interface language/i,
    )) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "id" } });

    await waitFor(() => expect(select.value).toBe("en"));
    expect(document.documentElement.lang).toBe("en");
    expect(
      await screen.findByText(/could not save your preferences/i),
    ).toBeTruthy();
  });

  it("shows a load error, not a save error, when the pre-save reload fails", async () => {
    render(
      <LocaleProvider>
        <Harness />
      </LocaleProvider>,
    );

    const uiLocale = (await screen.findByLabelText(
      /interface language/i,
    )) as HTMLSelectElement;
    await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
    mockLoad.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "storage_failed",
        message: "read failed",
        retryable: true,
      },
    });

    fireEvent.change(uiLocale, { target: { value: "id" } });

    expect(
      await screen.findByText(/could not load your preferences/i),
    ).toBeTruthy();
    expect(screen.queryByText(/could not save your preferences/i)).toBeNull();
    expect(mockSave).not.toHaveBeenCalled();
    expect(uiLocale.value).toBe("en");
  });

  it("preserves current provider and theme preferences when changing locale", async () => {
    mockSave.mockResolvedValue({ ok: true, value: undefined });

    render(
      <LocaleProvider>
        <Harness />
      </LocaleProvider>,
    );

    const uiLocale = (await screen.findByLabelText(
      /interface language/i,
    )) as HTMLSelectElement;
    await waitFor(() => expect(mockLoad).toHaveBeenCalled());

    const latestPreferences = {
      ...defaultPreferences,
      activeProviderId: "provider-after-startup",
      uiTheme: "dark" as const,
    };
    mockLoad.mockResolvedValue({ ok: true, value: latestPreferences });

    fireEvent.change(uiLocale, { target: { value: "id" } });

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledWith({
      ...latestPreferences,
      uiLocale: "id",
    });
    expect(uiLocale.value).toBe("id");
  });

  it("does not persist unsaved form edits when changing interface language", async () => {
    mockSave.mockResolvedValue({ ok: true, value: undefined });

    render(
      <LocaleProvider>
        <Harness />
      </LocaleProvider>,
    );

    const outputLanguage = (await screen.findByLabelText(
      /output language/i,
    )) as HTMLSelectElement;
    const uiLocale = (await screen.findByLabelText(
      /interface language/i,
    )) as HTMLSelectElement;

    fireEvent.change(outputLanguage, { target: { value: "id" } });
    fireEvent.change(uiLocale, { target: { value: "id" } });

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledWith({
      ...defaultPreferences,
      uiLocale: "id",
    });
    expect(outputLanguage.value).toBe("id");
    expect(uiLocale.value).toBe("id");
  });

  it("does not show a save error when loading preferences fails", async () => {
    mockLoad.mockResolvedValue({
      ok: false,
      error: {
        code: "storage_failed",
        message: "read failed",
        retryable: true,
      },
    });

    render(
      <LocaleProvider>
        <Harness />
      </LocaleProvider>,
    );

    expect(
      await screen.findByText(/could not load your preferences/i),
    ).toBeTruthy();
    expect(screen.queryByText(/could not save your preferences/i)).toBeNull();
  });

  it("falls back to English when the stored locale is invalid", async () => {
    mockLoad.mockResolvedValue({
      ok: true,
      value: parsePreferences({ uiLocale: "fr" }),
    });

    render(
      <LocaleProvider>
        <Harness />
      </LocaleProvider>,
    );

    const select = (await screen.findByLabelText(
      /interface language/i,
    )) as HTMLSelectElement;
    expect(select.value).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });
});
