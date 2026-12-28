import { requiresCredential, type ProviderConfig } from "./providers";
import type { ErrorCode } from "./core/errors";
import type { WorkflowId } from "./workflow/definition";

export interface WorkflowRoute {
  providerId: string | null;
  fallbackProviderId: string | null;
}

export const FALLBACK_TRIGGER_CODES: ReadonlySet<ErrorCode> = new Set([
  "provider_unavailable",
  "provider_failed",
]);

export function shouldTriggerFallback(code: ErrorCode): boolean {
  return FALLBACK_TRIGGER_CODES.has(code);
}

/**
 * A teacher who chose a local provider has not agreed to send content to a
 * cloud service, so that switch must be confirmed each time.
 */
export function fallbackNeedsConsent(
  primary: Pick<ProviderConfig, "kind">,
  fallback: Pick<ProviderConfig, "kind">,
): boolean {
  return primary.kind === "local" && fallback.kind === "cloud";
}

export interface ResolvedRoute {
  primary: ProviderConfig | null;
  fallback: ProviderConfig | null;
  primaryStale: boolean;
  fallbackStale: boolean;
}

export function resolveWorkflowRoute(
  workflowId: WorkflowId,
  prefs: {
    activeProviderId: string | null;
    workflowRouting: Partial<Record<WorkflowId, WorkflowRoute>>;
  },
  providers: readonly ProviderConfig[],
): ResolvedRoute {
  const route = prefs.workflowRouting[workflowId];

  const primaryId = route?.providerId ?? prefs.activeProviderId;
  const primary = primaryId
    ? (providers.find((p) => p.id === primaryId) ?? null)
    : null;
  const primaryStale = !!primaryId && primary === null;

  const rawFallbackId = route?.fallbackProviderId ?? null;
  const effectiveFallbackId =
    rawFallbackId && rawFallbackId !== primaryId ? rawFallbackId : null;
  const fallback = effectiveFallbackId
    ? (providers.find((p) => p.id === effectiveFallbackId) ?? null)
    : null;
  const fallbackStale = !!effectiveFallbackId && fallback === null;

  return { primary, fallback, primaryStale, fallbackStale };
}

export type WorkflowReadiness =
  "ready" | "no-provider" | "no-credential" | "stale-config";

/** Whether a workflow can run with the current setup, and if not, why. */
export function workflowReadiness(
  workflowId: WorkflowId,
  prefs: Parameters<typeof resolveWorkflowRoute>[1],
  providers: readonly ProviderConfig[],
): { status: WorkflowReadiness; route: ResolvedRoute } {
  const route = resolveWorkflowRoute(workflowId, prefs, providers);
  const { primary } = route;
  if (route.primaryStale) return { status: "stale-config", route };
  if (!primary) return { status: "no-provider", route };
  if (requiresCredential(primary) && primary.credential !== "stored") {
    return { status: "no-credential", route };
  }
  return { status: "ready", route };
}
