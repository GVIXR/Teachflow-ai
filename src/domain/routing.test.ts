import { describe, expect, it } from "vitest";
import {
  fallbackNeedsConsent,
  resolveWorkflowRoute,
  shouldTriggerFallback,
  FALLBACK_TRIGGER_CODES,
  workflowReadiness,
  type WorkflowRoute,
} from "./routing";
import type { ProviderConfig } from "./providers";

function provider(id: string): ProviderConfig {
  return {
    id,
    label: id,
    kind: "cloud",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o",
    credential: "none",
  };
}

const p1 = provider("p1");
const p2 = provider("p2");
const p3 = provider("p3");
const providers = [p1, p2, p3] as const;

function prefs(overrides?: {
  activeProviderId?: string | null;
  routing?: Partial<Record<"quiz-generator", WorkflowRoute>>;
}) {
  return {
    activeProviderId:
      overrides && "activeProviderId" in overrides
        ? (overrides.activeProviderId ?? null)
        : "p1",
    workflowRouting: overrides?.routing ?? {},
  };
}

describe("shouldTriggerFallback", () => {
  it("returns true for provider availability errors", () => {
    expect(shouldTriggerFallback("provider_unavailable")).toBe(true);
    expect(shouldTriggerFallback("provider_failed")).toBe(true);
  });

  it("returns false for authentication errors", () => {
    expect(shouldTriggerFallback("credential_failed")).toBe(false);
    expect(shouldTriggerFallback("credential_unavailable")).toBe(false);
  });

  it("returns false for bad output", () => {
    expect(shouldTriggerFallback("invalid_output")).toBe(false);
  });

  it("returns false for cancellation", () => {
    expect(shouldTriggerFallback("cancelled")).toBe(false);
  });

  it("returns false for configuration errors", () => {
    expect(shouldTriggerFallback("unsupported_protocol")).toBe(false);
    expect(shouldTriggerFallback("validation_failed")).toBe(false);
  });

  it("returns false for storage and IPC errors", () => {
    expect(shouldTriggerFallback("storage_failed")).toBe(false);
    expect(shouldTriggerFallback("ipc_failed")).toBe(false);
  });

  it("covers all FALLBACK_TRIGGER_CODES", () => {
    for (const code of FALLBACK_TRIGGER_CODES) {
      expect(shouldTriggerFallback(code)).toBe(true);
    }
  });
});

describe("fallbackNeedsConsent", () => {
  it("is required only when content would leave the computer", () => {
    const local = { kind: "local" } as const;
    const cloud = { kind: "cloud" } as const;
    expect(fallbackNeedsConsent(local, cloud)).toBe(true);
    expect(fallbackNeedsConsent(local, local)).toBe(false);
    expect(fallbackNeedsConsent(cloud, cloud)).toBe(false);
    expect(fallbackNeedsConsent(cloud, local)).toBe(false);
  });
});

describe("resolveWorkflowRoute — primary", () => {
  it("uses per-workflow override when set", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({
        activeProviderId: "p1",
        routing: {
          "quiz-generator": { providerId: "p2", fallbackProviderId: null },
        },
      }),
      providers,
    );
    expect(result.primary?.id).toBe("p2");
    expect(result.primaryStale).toBe(false);
  });

  it("falls back to global activeProviderId when no override", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({ activeProviderId: "p1" }),
      providers,
    );
    expect(result.primary?.id).toBe("p1");
  });

  it("returns null primary when both override and activeProviderId are null", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({ activeProviderId: null }),
      providers,
    );
    expect(result.primary).toBeNull();
    expect(result.primaryStale).toBe(false);
  });

  it("returns null primary and primaryStale=true for stale override ID", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({
        routing: {
          "quiz-generator": {
            providerId: "deleted-id",
            fallbackProviderId: null,
          },
        },
      }),
      providers,
    );
    expect(result.primary).toBeNull();
    expect(result.primaryStale).toBe(true);
  });

  it("returns null primary and primaryStale=true for stale global activeProviderId", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({ activeProviderId: "ghost-id" }),
      providers,
    );
    expect(result.primary).toBeNull();
    expect(result.primaryStale).toBe(true);
  });
});

describe("resolveWorkflowRoute — fallback", () => {
  it("resolves fallback provider when configured", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({
        routing: {
          "quiz-generator": { providerId: "p1", fallbackProviderId: "p2" },
        },
      }),
      providers,
    );
    expect(result.fallback?.id).toBe("p2");
    expect(result.fallbackStale).toBe(false);
  });

  it("returns null fallback when not configured", () => {
    const result = resolveWorkflowRoute("quiz-generator", prefs(), providers);
    expect(result.fallback).toBeNull();
    expect(result.fallbackStale).toBe(false);
  });

  it("guards: returns null fallback when fallback ID equals primary ID", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({
        routing: {
          "quiz-generator": { providerId: "p1", fallbackProviderId: "p1" },
        },
      }),
      providers,
    );
    expect(result.fallback).toBeNull();
    expect(result.fallbackStale).toBe(false);
  });

  it("guards: when per-workflow override = global active, same fallback ID still rejected", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({
        activeProviderId: "p1",
        routing: {
          "quiz-generator": { providerId: "p2", fallbackProviderId: "p2" },
        },
      }),
      providers,
    );
    expect(result.primary?.id).toBe("p2");
    expect(result.fallback).toBeNull();
  });

  it("fallbackStale=true for stale fallback ID", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({
        routing: {
          "quiz-generator": { providerId: "p1", fallbackProviderId: "ghost" },
        },
      }),
      providers,
    );
    expect(result.fallback).toBeNull();
    expect(result.fallbackStale).toBe(true);
  });

  it("three providers: primary p1, fallback p3", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({
        activeProviderId: "p1",
        routing: {
          "quiz-generator": { providerId: "p1", fallbackProviderId: "p3" },
        },
      }),
      providers,
    );
    expect(result.primary?.id).toBe("p1");
    expect(result.fallback?.id).toBe("p3");
  });
});

describe("resolveWorkflowRoute — empty providers list", () => {
  it("returns null primary and null fallback with stale flags", () => {
    const result = resolveWorkflowRoute(
      "quiz-generator",
      prefs({
        routing: {
          "quiz-generator": { providerId: "p1", fallbackProviderId: "p2" },
        },
      }),
      [],
    );
    expect(result.primary).toBeNull();
    expect(result.primaryStale).toBe(true);
    expect(result.fallback).toBeNull();
    expect(result.fallbackStale).toBe(true);
  });
});

describe("workflowReadiness", () => {
  const status = (
    activeProviderId: string | null,
    list: ProviderConfig[] = [provider("p1")],
  ) =>
    workflowReadiness("quiz-generator", prefs({ activeProviderId }), list)
      .status;

  it("says why a workflow can't run yet", () => {
    expect(status(null)).toBe("no-provider");
    expect(status("deleted")).toBe("stale-config");
    expect(status("p1", [{ ...provider("p1"), credential: "none" }])).toBe(
      "no-credential",
    );
  });

  it("is ready with a stored key, or without one for a local provider", () => {
    expect(status("p1", [{ ...provider("p1"), credential: "stored" }])).toBe(
      "ready",
    );
    expect(
      status("p1", [
        {
          ...provider("p1"),
          kind: "local",
          protocol: "ollama",
          credential: "none",
        },
      ]),
    ).toBe("ready");
  });
});
