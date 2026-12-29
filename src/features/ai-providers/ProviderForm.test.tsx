// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

import { I18nProvider } from "../../i18n";
import { ProviderForm } from "./ProviderForm";

const onSaved = vi.fn();
let stored: Record<string, unknown>;

beforeEach(() => {
  onSaved.mockReset();
  stored = {
    id: "p1",
    label: "Work",
    kind: "cloud",
    protocol: "openai-compatible",
    baseUrl: "https://api.example.com/v1",
    model: "m1",
    credential: "stored",
  };
  invoke.mockReset();
  invoke.mockImplementation(async (command: string, args) => {
    if (command === "get_provider") return stored;
    if (command === "save_provider") {
      // What Rust does: a new destination loses its key.
      const moved = args.provider.baseUrl !== stored.baseUrl;
      stored = {
        ...stored,
        ...args.provider,
        ...(moved && { credential: "none" }),
      };
    }
    return undefined;
  });
});
afterEach(() => cleanup());

async function editAndSave(field: string, value: string) {
  const { container } = render(
    <I18nProvider>
      <ProviderForm
        mode="edit"
        providerId="p1"
        activeProviderId={null}
        onSaved={onSaved}
        onDeleted={vi.fn()}
        onCancel={vi.fn()}
        onSetActive={vi.fn()}
      />
    </I18nProvider>,
  );
  const input = await screen.findByDisplayValue(String(stored[field]));
  fireEvent.change(input, { target: { value } });
  fireEvent.submit(container.querySelector("form")!);
}

it("stays open and says so when saving a new URL removed the API key", async () => {
  await editAndSave("baseUrl", "https://other.example.com/v1");
  await screen.findByText(/Its API key was removed/);
  expect(onSaved).not.toHaveBeenCalled();
});

it("closes as usual when the destination is unchanged", async () => {
  await editAndSave("label", "School");
  await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
});
