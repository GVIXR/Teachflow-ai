import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  saveProvider,
  getProvider,
  listProviders,
  deleteProvider,
  setProviderCredential,
  deleteProviderCredential,
} from "./providers";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const cloudProvider = {
  id: "openai-prod",
  label: "OpenAI Prod",
  kind: "cloud" as const,
  protocol: "openai" as const,
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o",
  credential: "none" as const,
};

const localProvider = {
  id: "ollama-local",
  label: "Local Ollama",
  kind: "local" as const,
  protocol: "ollama" as const,
  baseUrl: "http://localhost:11434",
  model: "llama3",
  credential: "none" as const,
};

describe("saveProvider", () => {
  beforeEach(() => invoke.mockReset());

  it("calls save_provider with config fields, excluding credential", async () => {
    invoke.mockResolvedValue(null);
    const result = await saveProvider(cloudProvider);
    expect(result).toEqual({ ok: true, value: null });
    expect(invoke).toHaveBeenCalledWith("save_provider", {
      provider: {
        id: cloudProvider.id,
        label: cloudProvider.label,
        kind: cloudProvider.kind,
        protocol: cloudProvider.protocol,
        baseUrl: cloudProvider.baseUrl,
        model: cloudProvider.model,
      },
    });
    // credential must NOT be in the sent payload
    const sentPayload = invoke.mock.calls[0][1];
    expect(sentPayload.provider).not.toHaveProperty("credential");
  });

  it("propagates command errors", async () => {
    invoke.mockImplementationOnce(() =>
      Promise.reject({ code: "validation_failed", message: "Bad URL" }),
    );
    const result = await saveProvider(cloudProvider);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("validation_failed");
  });
});

describe("getProvider", () => {
  beforeEach(() => invoke.mockReset());

  it("returns null when provider does not exist", async () => {
    invoke.mockResolvedValue(null);
    const result = await getProvider("missing");
    expect(result).toEqual({ ok: true, value: null });
  });

  it("validates and returns a valid stored provider", async () => {
    invoke.mockResolvedValue({
      id: cloudProvider.id,
      label: cloudProvider.label,
      kind: cloudProvider.kind,
      protocol: cloudProvider.protocol,
      baseUrl: cloudProvider.baseUrl,
      model: cloudProvider.model,
      credential: "stored",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const result = await getProvider(cloudProvider.id);
    expect(result.ok).toBe(true);
    if (result.ok && result.value) {
      expect(result.value.id).toBe(cloudProvider.id);
      expect(result.value.credential).toBe("stored");
      expect(result.value).not.toHaveProperty("createdAt");
    }
  });

  it("returns storage_failed for invalid stored data", async () => {
    invoke.mockResolvedValue({ id: "p1" }); // missing required fields
    const result = await getProvider("p1");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("storage_failed");
  });
});

describe("listProviders", () => {
  beforeEach(() => invoke.mockReset());

  it("returns an empty array when no providers exist", async () => {
    invoke.mockResolvedValue([]);
    const result = await listProviders();
    expect(result).toEqual({ ok: true, value: [] });
  });

  it("validates and returns all providers", async () => {
    invoke.mockResolvedValue([
      { ...cloudProvider, createdAt: "t", updatedAt: "t" },
      { ...localProvider, createdAt: "t", updatedAt: "t" },
    ]);
    const result = await listProviders();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toHaveLength(2);
      expect(result.value[0].id).toBe(cloudProvider.id);
      expect(result.value[1].id).toBe(localProvider.id);
    }
  });

  it("returns storage_failed if any item is invalid", async () => {
    invoke.mockResolvedValue([cloudProvider, { id: "bad" }]);
    const result = await listProviders();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("storage_failed");
  });

  it("returns storage_failed if the response is not an array", async () => {
    invoke.mockResolvedValue({ error: "wrong" });
    const result = await listProviders();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("storage_failed");
  });
});

describe("deleteProvider", () => {
  beforeEach(() => invoke.mockReset());

  it("returns true when a provider was deleted", async () => {
    invoke.mockResolvedValue(true);
    const result = await deleteProvider("some-id");
    expect(result).toEqual({ ok: true, value: true });
    expect(invoke).toHaveBeenCalledWith("delete_provider_config", {
      id: "some-id",
    });
  });

  it("returns false when provider did not exist", async () => {
    invoke.mockResolvedValue(false);
    const result = await deleteProvider("missing");
    expect(result).toEqual({ ok: true, value: false });
  });
});

describe("setProviderCredential", () => {
  beforeEach(() => invoke.mockReset());

  it("calls set_provider_credential with id and apiKey", async () => {
    invoke.mockResolvedValue(null);
    const result = await setProviderCredential(
      "openai-prod-ab12",
      "sk-test-key",
    );
    expect(result).toEqual({ ok: true, value: null });
    expect(invoke).toHaveBeenCalledWith("set_provider_credential", {
      id: "openai-prod-ab12",
      apiKey: "sk-test-key",
    });
  });

  it("returns credential_unavailable when keyring is inaccessible", async () => {
    invoke.mockImplementationOnce(() =>
      Promise.reject({
        code: "credential_unavailable",
        message: "No storage access.",
      }),
    );
    const result = await setProviderCredential("p1", "some-key");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("credential_unavailable");
  });

  it("returns credential_failed when keyring operation fails", async () => {
    invoke.mockImplementationOnce(() =>
      Promise.reject({ code: "credential_failed", message: "Keyring locked." }),
    );
    const result = await setProviderCredential("p1", "some-key");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("credential_failed");
  });
});

describe("deleteProviderCredential", () => {
  beforeEach(() => invoke.mockReset());

  it("calls delete_provider_credential with id", async () => {
    invoke.mockResolvedValue(null);
    const result = await deleteProviderCredential("openai-prod-ab12");
    expect(result).toEqual({ ok: true, value: null });
    expect(invoke).toHaveBeenCalledWith("delete_provider_credential", {
      id: "openai-prod-ab12",
    });
  });

  it("succeeds even when no credential was stored (idempotent)", async () => {
    invoke.mockResolvedValue(null);
    const result = await deleteProviderCredential("local-ollama-xy99");
    expect(result.ok).toBe(true);
  });

  it("propagates credential_failed errors", async () => {
    invoke.mockImplementationOnce(() =>
      Promise.reject({ code: "credential_failed", message: "Keyring locked." }),
    );
    const result = await deleteProviderCredential("p1");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("credential_failed");
  });
});
