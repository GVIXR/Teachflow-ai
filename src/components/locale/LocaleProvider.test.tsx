// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  defaultPreferences,
  type UserPreferences,
} from "../../domain/preferences";
import { appError } from "../../domain/core/errors";
import { err, ok } from "../../domain/core/result";
import { useMessages } from "../../i18n";

vi.mock("../../lib/storage", () => ({
  loadPreferences: vi.fn(),
  savePreferences: vi.fn(),
}));

import { loadPreferences, savePreferences } from "../../lib/storage";
import { LocaleProvider, useLocaleSetting } from "./LocaleProvider";

const load = vi.mocked(loadPreferences);
const save = vi.mocked(savePreferences);

function Probe() {
  const { setLocale, saving, error } = useLocaleSetting();
  return (
    <>
      <h1>{useMessages().nav.items.settings}</h1>
      <button onClick={() => setLocale("id")}>id</button>
      <p>{saving ? "saving" : (error?.code ?? "idle")}</p>
    </>
  );
}

const open = () =>
  render(
    <LocaleProvider>
      <Probe />
    </LocaleProvider>,
  );

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  load.mockResolvedValue(ok(defaultPreferences));
  save.mockResolvedValue(ok(undefined));
});

it("starts in the stored language and sets it on the document", async () => {
  load.mockResolvedValue(ok({ ...defaultPreferences, uiLocale: "id" }));
  open();
  await screen.findByText("Pengaturan");
  expect(document.documentElement.lang).toBe("id");
});

it("switches at once and saves only the language", async () => {
  open();
  await screen.findByText("Settings");
  // Something else changed since the app started.
  const latest: UserPreferences = {
    ...defaultPreferences,
    activeProviderId: "added-later",
  };
  load.mockResolvedValue(ok(latest));
  fireEvent.click(screen.getByText("id"));
  expect(screen.getByText("Pengaturan")).toBeDefined();
  await screen.findByText("idle");
  expect(save).toHaveBeenCalledExactlyOnceWith({ ...latest, uiLocale: "id" });
});

it("goes back to the old language when saving fails", async () => {
  save.mockResolvedValue(err(appError("storage_failed", "Full.")));
  open();
  fireEvent.click(screen.getByText("id"));
  await screen.findByText("storage_failed");
  expect(screen.getByText("Settings")).toBeDefined();
});
