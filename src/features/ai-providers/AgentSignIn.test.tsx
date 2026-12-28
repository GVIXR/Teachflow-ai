// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

import { I18nProvider } from "../../i18n";
import { AgentSignIn } from "./AgentSignIn";

const onSignedIn = vi.fn();
let finish: { ok: () => void; fail: (error: unknown) => void };

beforeEach(() => {
  onSignedIn.mockReset();
  invoke.mockReset();
  invoke.mockImplementation((command: string) => {
    if (command === "sign_in_agent") {
      return new Promise<void>((resolve, reject) => {
        finish = { ok: () => resolve(), fail: reject };
      });
    }
    finish.fail({ code: "cancelled", message: "The run was cancelled." });
    return Promise.resolve(true);
  });
});
afterEach(() => cleanup());

const begin = () => {
  const view = render(
    <I18nProvider>
      <AgentSignIn onSignedIn={onSignedIn} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Sign in with ChatGPT" }));
  return view;
};
const calls = (command: string) =>
  invoke.mock.calls.filter(([name]) => name === command);

it("waits for the browser, then reports the sign-in", async () => {
  begin();
  expect(screen.getByText(/Finish signing in in your browser/)).toBeDefined();
  expect(calls("sign_in_agent")[0][1]).toMatchObject({ id: "codex" });
  await act(async () => finish.ok());
  expect(onSignedIn).toHaveBeenCalledTimes(1);
});

it("can be cancelled without showing an error", async () => {
  begin();
  fireEvent.click(screen.getByRole("button", { name: "Cancel Sign-in" }));
  await screen.findByRole("button", { name: "Sign in with ChatGPT" });
  expect(calls("cancel_run")[0][1].runId).toBe(
    calls("sign_in_agent")[0][1].runId,
  );
  expect(screen.queryByRole("alert")).toBeNull();
  expect(onSignedIn).not.toHaveBeenCalled();
});

it("shows what went wrong and allows another try", async () => {
  begin();
  await act(async () =>
    finish.fail({ code: "provider_failed", message: "Took too long." }),
  );
  expect(screen.getByRole("alert").textContent).toContain("Took too long.");
  expect(
    screen.getByRole("button", { name: "Sign in with ChatGPT" }),
  ).toBeDefined();
});

it("stops waiting when the page is left", () => {
  begin().unmount();
  expect(calls("cancel_run")).toHaveLength(1);
});
