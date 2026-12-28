// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

import { App } from "../../app/App";
import { defaultPreferences } from "../../domain/preferences";

const provider = {
  id: "p1",
  label: "Test OpenAI",
  kind: "cloud",
  protocol: "openai",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  credential: "stored",
};

let activeProviderId: string | null;
let providers: unknown[];

beforeEach(() => {
  activeProviderId = "p1";
  providers = [provider];
  invoke.mockReset();
  invoke.mockImplementation((command: string) => {
    if (command === "get_preferences") {
      return Promise.resolve({ ...defaultPreferences, activeProviderId });
    }
    if (command === "list_providers") return Promise.resolve(providers);
    if (command === "list_resources") return Promise.resolve([]);
    return Promise.resolve(undefined);
  });
});
afterEach(() => cleanup());

const nav = (name: string) =>
  fireEvent.click(
    within(screen.getByRole("navigation")).getByRole("button", { name }),
  );
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const questionCount = async () =>
  ((await screen.findByLabelText("Number of Questions")) as HTMLInputElement)
    .value;

function openTools() {
  render(<App />);
  nav("Discover Tools");
}

describe("Discover Tools", () => {
  it("shows which provider the tool will use", async () => {
    openTools();
    await screen.findByText("Ready, using Test OpenAI");
    expect(screen.queryByRole("button", { name: /Set up/ })).toBeNull();
  });

  it("offers setup when no provider is chosen", async () => {
    activeProviderId = null;
    openTools();
    await screen.findByText("Needs an AI provider");
    click("Set up AI provider");
    await screen.findByRole("heading", { level: 1, name: /AI Provider/ });
  });

  it("keeps coming-soon tools disabled, with the reason attached", () => {
    openTools();
    const button = screen.getByRole("button", {
      name: "Open Lesson Planner",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    const reason = document.getElementById(
      button.getAttribute("aria-describedby")!,
    );
    expect(reason?.textContent).toBe("Not available yet.");

    fireEvent.click(button);
    screen.getByRole("heading", { level: 1, name: "Discover Tools" });
  });

  it("fills in the form from a starter without running it", async () => {
    openTools();
    click("Mixed practice");
    expect(await questionCount()).toBe("15");
    expect(
      (screen.getByLabelText("Short Answer") as HTMLInputElement).checked,
    ).toBe(true);
    expect(
      (screen.getByLabelText("Difficulty") as HTMLSelectElement).value,
    ).toBe("mixed");
    expect(invoke.mock.calls.map(([command]) => command)).not.toContain(
      "execute_ai_request",
    );
  });

  it("does not carry a starter over to the next visit", async () => {
    openTools();
    click("Essay questions");
    expect(await questionCount()).toBe("3");

    nav("Discover Tools");
    click("Open Quiz Generator");
    expect(await questionCount()).toBe("5");
  });
});
