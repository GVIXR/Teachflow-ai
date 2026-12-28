import type { AgentStatus } from "../../domain/agents";
import type { UserPreferences } from "../../domain/preferences";
import {
  requiresCredential,
  type ProviderConfig,
} from "../../domain/providers";
import { quizWorkflow } from "../../domain/quiz/definition";
import { resolveWorkflowRoute } from "../../domain/routing";
import { agentRunner, providerRunner, type QuizRunner } from "./quizExecutor";

export type QuizRunnerSetup =
  | {
      status: "ready";
      /** In order of preference: the routed provider first, then agents. */
      runners: QuizRunner[];
      fallback: QuizRunner | null;
    }
  | { status: "stale-config" | "no-provider" | "no-credential" };

/**
 * What the Quiz Generator can run on right now. `agents` is `null` when the
 * agent apps couldn't be listed; then only providers are offered.
 */
export function resolveQuizRunners(
  prefs: UserPreferences,
  providers: readonly ProviderConfig[],
  agents: readonly AgentStatus[] | null,
): QuizRunnerSetup {
  const route = resolveWorkflowRoute(quizWorkflow.id, prefs, providers);
  const provider = route.primary;
  const providerReady =
    provider !== null &&
    !(requiresCredential(provider) && provider.credential !== "stored");

  const runners = [
    ...(providerReady ? [providerRunner(provider)] : []),
    ...(agents ?? []).filter((a) => a.installed).map(agentRunner),
  ];

  if (runners.length === 0) {
    if (route.primaryStale) return { status: "stale-config" };
    if (!provider) return { status: "no-provider" };
    return { status: "no-credential" };
  }

  return {
    status: "ready",
    runners,
    fallback: route.fallback ? providerRunner(route.fallback) : null,
  };
}
