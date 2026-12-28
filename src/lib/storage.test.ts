import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultPreferences } from "../domain/preferences";
import type { Resource } from "../domain/resources";
import {
  deleteResource,
  getResource,
  listResources,
  loadPreferences,
  queryResources,
  savePreferences,
  saveResource,
} from "./storage";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const resource: Resource = {
  id: "r1",
  kind: "quiz",
  title: "Fotosintesis",
  content: {
    title: "Fotosintesis",
    questions: [
      { type: "true-false", prompt: "Tumbuhan butuh cahaya.", answer: true },
    ],
  },
  metadata: {
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    language: "id",
    subject: "Science",
    topic: "Photosynthesis",
    educationLevel: "lower-secondary",
    grade: 7,
    tags: [],
    origin: {
      workflowId: "quiz-generator",
      workflowVersion: 1,
      executionId: "exec-1",
      provider: {
        providerId: "p1",
        label: "Ollama",
        kind: "local",
        model: "llama",
      },
    },
  },
};

const summary = {
  id: "r1",
  kind: "quiz",
  title: "Fotosintesis",
  subject: "Science",
  language: "id",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("storage", () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it("loads defaults when nothing is saved yet", async () => {
    invoke.mockResolvedValue(null);
    expect(await loadPreferences()).toEqual({
      ok: true,
      value: defaultPreferences,
    });
    expect(invoke).toHaveBeenCalledWith("get_preferences", undefined);
  });

  it("repairs invalid stored preferences field by field", async () => {
    invoke.mockResolvedValue({ defaultOutputLanguage: "id", uiLocale: "xx" });
    const result = await loadPreferences();
    expect(result.ok && result.value).toEqual({
      ...defaultPreferences,
      defaultOutputLanguage: "id",
    });
  });

  it("passes storage errors through", async () => {
    invoke.mockRejectedValue({ code: "storage_failed", message: "disk full" });
    expect(await savePreferences(defaultPreferences)).toEqual({
      ok: false,
      error: { code: "storage_failed", message: "disk full", retryable: false },
    });
  });

  it("sends resources and preferences under the expected argument names", async () => {
    invoke.mockResolvedValue(null);
    await savePreferences(defaultPreferences);
    await saveResource(resource);
    expect(invoke).toHaveBeenNthCalledWith(1, "save_preferences", {
      preferences: defaultPreferences,
    });
    expect(invoke).toHaveBeenNthCalledWith(2, "save_resource", { resource });
  });

  it("returns a stored resource after validating it", async () => {
    invoke.mockResolvedValue({ ...resource, extra: "dropped" });
    expect(await getResource("r1")).toEqual({ ok: true, value: resource });
    expect(invoke).toHaveBeenCalledWith("get_resource", { id: "r1" });
  });

  it("returns null for a missing resource", async () => {
    invoke.mockResolvedValue(null);
    expect(await getResource("nope")).toEqual({ ok: true, value: null });
  });

  it("reports damaged stored resources as storage failures", async () => {
    invoke.mockResolvedValue({
      ...resource,
      content: { title: "T", questions: [{ type: "essay" }] },
    });
    const result = await getResource("r1");
    expect(!result.ok && result.error.code).toBe("storage_failed");

    invoke.mockResolvedValue({ ...resource, metadata: { subject: "S" } });
    const second = await getResource("r1");
    expect(!second.ok && second.error.code).toBe("storage_failed");
  });

  it("lists summaries with paging", async () => {
    invoke.mockResolvedValue([summary]);
    expect(await listResources({ limit: 20, offset: 40 })).toEqual({
      ok: true,
      value: [summary],
    });
    expect(invoke).toHaveBeenCalledWith("list_resources", {
      limit: 20,
      offset: 40,
    });

    invoke.mockResolvedValue([{ ...summary, kind: "script" }]);
    const bad = await listResources();
    expect(!bad.ok && bad.error.code).toBe("storage_failed");
  });

  it("queries one page and keeps the total", async () => {
    invoke.mockResolvedValue({ items: [summary], total: 41 });
    const query = {
      search: "foto",
      language: "id",
      sort: "title-asc",
      limit: 20,
      offset: 40,
    } as const;
    expect(await queryResources(query)).toEqual({
      ok: true,
      value: { items: [summary], total: 41 },
    });
    expect(invoke).toHaveBeenCalledWith("query_resources", { query });
  });

  it("rejects malformed query results and passes errors through", async () => {
    const page = { limit: 20, offset: 0 };
    for (const bad of [
      null,
      [summary],
      { items: [summary] },
      { items: [summary], total: -1 },
      { items: "x", total: 1 },
      { items: [{ ...summary, kind: "script" }], total: 1 },
    ]) {
      invoke.mockResolvedValue(bad);
      const result = await queryResources(page);
      expect(!result.ok && result.error.code).toBe("storage_failed");
    }
    invoke.mockImplementationOnce(() =>
      Promise.reject({ code: "validation_failed", message: "Too long." }),
    );
    const rejected = await queryResources(page);
    expect(!rejected.ok && rejected.error.code).toBe("validation_failed");
  });

  it("deletes by id", async () => {
    invoke.mockResolvedValue(true);
    expect(await deleteResource("r1")).toEqual({ ok: true, value: true });
    expect(invoke).toHaveBeenCalledWith("delete_resource", { id: "r1" });
  });
});
