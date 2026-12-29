// @vitest-environment happy-dom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appError } from "../../domain/core/errors";
import { err, ok } from "../../domain/core/result";
import type { ResourcePage, ResourceSummary } from "../../domain/resources";
import { I18nProvider } from "../../i18n";

vi.mock("../../lib/storage", () => ({ queryResources: vi.fn() }));
vi.mock("./ResourceDetail", () => ({
  ResourceDetail: ({ onDeleted }: { onDeleted: () => void }) => (
    <button onClick={onDeleted}>delete it</button>
  ),
}));

import { queryResources } from "../../lib/storage";
import { ResourcesPage } from "./ResourcesPage";

const ask = vi.mocked(queryResources);
const lastQuery = () => ask.mock.lastCall![0];

const item = (title: string): ResourceSummary => ({
  id: title,
  kind: "quiz",
  title,
  subject: "Math",
  language: "en",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-02T00:00:00Z",
});
const answer = (total: number, ...titles: string[]) =>
  ok<ResourcePage>({ total, items: titles.map(item) });
const type = (value: string) =>
  fireEvent.change(screen.getByLabelText("Search"), { target: { value } });

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  ask.mockResolvedValue(answer(45, "Fractions"));
});

async function open() {
  render(
    <I18nProvider>
      <ResourcesPage />
    </I18nProvider>,
  );
  await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
}

describe("ResourcesPage", () => {
  it("searches once typing stops, from the first page", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(lastQuery().offset).toBe(20));

    type("f");
    type(" frac ");
    await waitFor(() => expect(lastQuery().search).toBe("frac"));
    expect(lastQuery().offset).toBe(0);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("ignores an answer that arrives after a newer one", async () => {
    await open();
    let late: (value: ReturnType<typeof answer>) => void = () => {};
    ask.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
    const sort = screen.getByLabelText("Sort by");
    fireEvent.change(sort, { target: { value: "title-asc" } });
    ask.mockResolvedValue(answer(1, "Newest answer"));
    fireEvent.change(sort, { target: { value: "title-desc" } });
    await screen.findByText("Newest answer");

    late(answer(1, "Late answer"));
    await new Promise((resolve) => setTimeout(resolve));
    expect(screen.queryByText("Late answer")).toBeNull();
  });

  it("groups by day only when the last changed come first", async () => {
    await open();
    expect(screen.getByRole("heading", { name: /Older/ })).toBeDefined();
    fireEvent.change(screen.getByLabelText("Sort by"), {
      target: { value: "title-asc" },
    });
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: /Older/ })).toBeNull(),
    );
  });

  it("offers to clear filters that match nothing", async () => {
    await open();
    ask.mockResolvedValue(answer(0));
    fireEvent.change(screen.getByLabelText("Language"), {
      target: { value: "id" },
    });
    await screen.findByText("No matching resources");

    ask.mockResolvedValue(answer(45, "Fractions"));
    fireEvent.click(screen.getByRole("button", { name: "Clear Filters" }));
    await screen.findByText("Fractions");
    expect(lastQuery().language).toBeUndefined();
  });

  it("shows no filters while nothing is saved yet", async () => {
    ask.mockResolvedValue(answer(0));
    await open();
    expect(screen.getByText("Nothing saved yet")).toBeDefined();
    expect(screen.queryByRole("search")).toBeNull();
  });

  it("goes a page back when the last page became empty", async () => {
    await open();
    ask.mockImplementation(async ({ offset }) =>
      answer(41, offset === 40 ? "Only one here" : "Page two"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Page two");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(await screen.findByText("Only one here"));

    ask.mockImplementation(async ({ offset }) =>
      offset === 40 ? answer(40) : answer(40, "Page two"),
    );
    fireEvent.click(screen.getByText("delete it"));
    await screen.findByText("Page two");
    expect(lastQuery().offset).toBe(20);
  });

  it("shows an error and tries again", async () => {
    ask.mockResolvedValue(err(appError("storage_failed", "Locked.")));
    await open();
    ask.mockResolvedValue(answer(1, "Fractions"));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Fractions");
  });
});
