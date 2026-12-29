import {
  agentForProvider,
  type AgentId,
  type AgentStatus,
} from "../../domain/agents";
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
      /** In order of preference; the first one is selected by default. */
      runners: QuizRunner[];
      fallback: QuizRunner | null;
    }
  | { status: "stale-config" | "no-provider" | "no-credential" }
  /** Nothing else is set up, but this agent app only needs a sign-in. */
  | { status: "signed-out"; agentId: AgentId };

/**
 * What the Quiz Generator can run on right now. `agents` is `null` when the
 * agent apps couldn't be listed; then only providers are offered.
 *
 * A confirmed sign-in comes before the API key of the same company: OpenAI
 * through Codex rather than an OpenAI key. The default never moves to another
 * company, or from this computer to the cloud; the teacher can still pick any
 * runner. Agents known to be signed out are left out, since they would fail.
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

  const installed = (agents ?? []).filter((a) => a.installed);
  const usable = [
    ...installed.filter((a) => a.signedIn === true),
    ...installed.filter((a) => a.signedIn === null),
  ];
  const sameCompany = provider && agentForProvider(provider);
  const preferred = usable.find(
    (a) => a.id === sameCompany && a.signedIn === true,
  );

  const runners = [
    ...(preferred ? [agentRunner(preferred)] : []),
    ...(providerReady ? [providerRunner(provider)] : []),
    ...usable.filter((a) => a !== preferred).map(agentRunner),
  ];

  if (runners.length === 0) {
    const signedOut = installed.find((a) => a.signedIn === false);
    if (signedOut) return { status: "signed-out", agentId: signedOut.id };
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
