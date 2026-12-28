// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ResourcePage } from "../../domain/resources";
import { defaultPreferences } from "../../domain/preferences";
import { I18nProvider, LocaleProvider } from "../../i18n";
import { loadPreferences, queryResources } from "../../lib/storage";
import { ResourcesPage } from "./ResourcesPage";

vi.mock("../../lib/storage", () => ({
  loadPreferences: vi.fn(),
  queryResources: vi.fn(),
  listResources: vi.fn(),
  getResource: vi.fn(),
  deleteResource: vi.fn(),
}));
vi.mock("../../lib/providers", () => ({ listProviders: vi.fn() }));

const mockLoad = vi.mocked(loadPreferences);
const mockQuery = vi.mocked(queryResources);

const resource = {
  id: "r1",
  kind: "quiz" as const,
  title: "Fractions basics",
  subject: "Math",
  language: "en" as const,
  createdAt: "2024-03-05T12:00:00.000Z",
  updatedAt: "2024-03-05T12:00:00.000Z",
};
const page = (items = [resource], total = items.length): ResourcePage => ({
  items,
  total,
});

function renderPage() {
  return render(
    <LocaleProvider>
      <I18nProvider>
        <ResourcesPage />
      </I18nProvider>
    </LocaleProvider>,
  );
}

describe("ResourcesPage query UI", () => {
  beforeEach(() => {
    mockLoad.mockReset();
    mockQuery.mockReset();
    mockLoad.mockResolvedValue({ ok: true, value: defaultPreferences });
    mockQuery.mockResolvedValue({ ok: true, value: page() });
  });

  afterEach(() => cleanup());

  it("loads the whole-library query and shows its result count", async () => {
    renderPage();

    expect(await screen.findByText("Fractions basics")).toBeTruthy();
    expect(mockQuery).toHaveBeenCalledWith({
      limit: 20,
      offset: 0,
      sort: "updated-desc",
    });
    expect(screen.getByText("Results: 1")).toBeTruthy();
  });

  it("passes only kind and language as metadata filters", async () => {
    renderPage();
    await screen.findByText("Fractions basics");

    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "quiz" },
    });
    fireEvent.change(screen.getByLabelText("Language"), {
      target: { value: "id" },
    });

    await waitFor(() =>
      expect(mockQuery).toHaveBeenLastCalledWith({
        kind: "quiz",
        language: "id",
        sort: "updated-desc",
        limit: 20,
        offset: 0,
      }),
    );
  });

  it("ignores a late response from an older filter query", async () => {
    let resolveOld!: (
      result: Awaited<ReturnType<typeof queryResources>>,
    ) => void;
    mockQuery
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveOld = resolve)),
      )
      .mockResolvedValue({
        ok: true,
        value: page([{ ...resource, id: "r2", title: "Indonesian quiz" }]),
      });

    renderPage();
    await waitFor(() => expect(mockQuery).toHaveBeenCalledTimes(1));
    const language = screen.getByLabelText("Language");
    fireEvent.change(language, { target: { value: "id" } });
    await waitFor(() => expect(mockQuery).toHaveBeenCalledTimes(2));

    expect(await screen.findByText("Indonesian quiz")).toBeTruthy();
    resolveOld({ ok: true, value: page() });
    await waitFor(() =>
      expect(screen.queryByText("Fractions basics")).toBeNull(),
    );
    expect(screen.getByText("Indonesian quiz")).toBeTruthy();
  });

  it("shows a distinct no-results state and reset action", async () => {
    mockQuery.mockResolvedValue({ ok: true, value: page([], 0) });
    renderPage();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "not here" },
    });

    expect(await screen.findByText("No matching resources")).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: "Reset filters" }),
    ).toHaveLength(1);
  });
});
