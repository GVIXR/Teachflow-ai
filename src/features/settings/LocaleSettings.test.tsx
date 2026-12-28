// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { I18nProvider, LocaleProvider, useLocale } from "../../i18n";
import { parsePreferences, defaultPreferences } from "../../domain/preferences";
import { loadPreferences, savePreferences } from "../../lib/storage";
import { listProviders } from "../../lib/providers";
import { SettingsPage } from "./SettingsPage";

function Harness() {
  const { locale } = useLocale();
  return (
    <I18nProvider locale={locale}>
      <SettingsPage />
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
    expect(await screen.findByText("Pengaturan")).toBeTruthy();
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
