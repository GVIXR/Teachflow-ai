import { useCallback, useEffect, useId, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { format, useMessages, type Messages } from "../../i18n";
import { AgentSignIn } from "../ai-providers/AgentSignIn";
import { useNavigation } from "../../components/navigation/navigation";
import {
  agentProducts,
  agentSignInCommands,
  type AgentId,
} from "../../domain/agents";
import { appError, type AppError } from "../../domain/core/errors";
import type { EducationLevel } from "../../domain/education";
import { listAgents } from "../../lib/agents";
import { loadPreferences } from "../../lib/storage";
import { listProviders } from "../../lib/providers";
import type { QuizRunner } from "./quizExecutor";
import { resolveQuizRunners } from "./quizRunners";
import { QuizWorkflow } from "./QuizWorkflow";
import styles from "./QuizGeneratorPage.module.css";

type PagePhase =
  | "loading"
  | "ready"
  | "no-provider"
  | "no-credential"
  | "stale-config"
  | "signed-out"
  | "error";

export function QuizGeneratorPage() {
  const m = useMessages();
  const page = m.pages.quizGenerator;
  const labels = m.labels;
  const { navigate } = useNavigation();
  const setUpAction = (
    <Button variant="primary" onClick={() => navigate("settings", "ai")}>
      {page.goToProviders}
    </Button>
  );

  const [phase, setPhase] = useState<PagePhase>("loading");
  const [loadError, setLoadError] = useState<AppError | null>(null);
  // Runners are kept in state so their identity is stable between renders.
  const [runners, setRunners] = useState<QuizRunner[]>([]);
  const [fallbackRunner, setFallbackRunner] = useState<QuizRunner | null>(null);
  const [signedOut, setSignedOut] = useState<AgentId | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const pickerId = useId();
  const [defaults, setDefaults] = useState<{
    educationLevel: EducationLevel | null;
    outputLanguage: string;
  }>({ educationLevel: null, outputLanguage: "en" });

  const [loadTrigger, setLoadTrigger] = useState(0);

  const reload = useCallback(() => {
    setDraft({});
    setPhase("loading");
    setLoadTrigger((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([loadPreferences(), listProviders(), listAgents()])
      .then(async ([prefsResult, providersResult, agentsResult]) => {
        if (!active) return;

        if (!prefsResult.ok) {
          setLoadError(prefsResult.error);
          setPhase("error");
          return;
        }
        if (!providersResult.ok) {
          setLoadError(providersResult.error);
          setPhase("error");
          return;
        }

        const prefs = prefsResult.value;
        setDefaults({
          educationLevel: prefs.defaultEducationLevel,
          outputLanguage: prefs.defaultOutputLanguage,
        });

        // Agent apps can't be listed (e.g. probes failed): offer providers only.
        const setup = resolveQuizRunners(
          prefs,
          providersResult.value,
          agentsResult.ok ? agentsResult.value : null,
        );
        if (setup.status === "signed-out") setSignedOut(setup.agentId);
        if (setup.status !== "ready") {
          setPhase(setup.status);
          return;
        }

        const available = setup.runners;
        setRunners(available);
        setFallbackRunner(setup.fallback);
        setSelectedKey((key) =>
          available.some((r) => r.key === key) ? key : available[0].key,
        );
        setPhase("ready");
      })
      .catch(() => {
        if (!active) return;
        setLoadError(
          appError("unexpected", "An unexpected error occurred while loading."),
        );
        setPhase("error");
      });

    return () => {
      active = false;
    };
  }, [loadTrigger]);

  if (phase === "loading") {
    return (
      <Page title={page.title} description={page.description}>
        <LoadingState />
      </Page>
    );
  }

  if (phase === "error") {
    return (
      <Page title={page.title} description={page.description}>
        <ErrorState
          title={page.providerError}
          details={loadError?.message}
          detailsLabel={m.states.errorDetails}
          action={<Button onClick={reload}>{m.states.reload}</Button>}
        />
      </Page>
    );
  }

  if (phase === "stale-config") {
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState
          title={page.noProvider}
          body={page.staleConfig}
          action={
            <>
              {setUpAction}
              <Button onClick={reload}>{m.states.reload}</Button>
            </>
          }
        />
      </Page>
    );
  }

  if (phase === "signed-out" && signedOut) {
    const product = agentProducts[signedOut];
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState
          title={format(page.signedOut, { name: product.name })}
          body={format(page.signedOutHint, {
            vendor: product.vendor,
            command: agentSignInCommands[signedOut],
          })}
          action={
            <>
              {signedOut === "codex" && <AgentSignIn onSignedIn={reload} />}
              <Button onClick={reload}>{m.states.reload}</Button>
              <Button onClick={() => navigate("settings", "ai")}>
                {page.goToProviders}
              </Button>
            </>
          }
        />
      </Page>
    );
  }

  if (phase === "no-provider") {
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState
          title={page.noProvider}
          body={page.noProviderHint}
          action={setUpAction}
        />
      </Page>
    );
  }

  if (phase === "no-credential") {
    return (
      <Page title={page.title} description={page.description}>
        <EmptyState
          title={page.noCredential}
          body={page.noCredentialHint}
          action={setUpAction}
        />
      </Page>
    );
  }

  const runner = runners.find((r) => r.key === selectedKey) ?? runners[0];
  const picker = (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={pickerId}>
        {page.runWith}
      </label>
      <select
        id={pickerId}
        className={styles.select}
        value={runner.key}
        onChange={(e) => setSelectedKey(e.target.value)}
      >
        {runners.map((r) => (
          <option key={r.key} value={r.key}>
            {runnerLabel(r, m)}
          </option>
        ))}
      </select>
      <p className={styles.hint}>
        {runner.type === "agent" ? page.runWithAgentHint : page.runWithHint}
      </p>
    </div>
  );

  return (
    <Page title={page.title} description={page.description}>
      <QuizWorkflow
        key={`${runner.key}-${loadTrigger}`}
        runner={runner}
        // A fallback provider backs up the routed provider, not an agent.
        fallbackRunner={runner.type === "provider" ? fallbackRunner : null}
        picker={picker}
        defaults={defaults}
        initialDraft={draft}
        onDraftChange={setDraft}
        labels={labels}
        page={page}
        onReset={reload}
      />
    </Page>
  );
}

function runnerLabel(runner: QuizRunner, m: Messages): string {
  const { summary } = runner;
  if (runner.type === "agent") {
    return format(m.pages.quizGenerator.runnerAgent, {
      name: summary.label,
      vendor: agentProducts[runner.agentId].vendor,
    });
  }
  return format(m.pages.quizGenerator.runnerProvider, {
    name: summary.label,
    model: summary.model,
    kind: m.labels.providerKinds[summary.kind],
  });
}
