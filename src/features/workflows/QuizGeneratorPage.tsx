import { useCallback, useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages } from "../../i18n";
import { appError, type AppError } from "../../domain/core/errors";
import type { EducationLevel } from "../../domain/education";
import type { ProviderConfig } from "../../domain/providers";
import { quizWorkflow } from "../../domain/quiz/definition";
import { parseQuizPrefill } from "../../domain/quiz/prefill";
import { loadPreferences } from "../../lib/storage";
import { useNavigate, useNavigationIntent } from "../../lib/navigation";
import { listProviders } from "../../lib/providers";
import { workflowReadiness } from "../../domain/routing";
import { QuizWorkflow } from "./QuizWorkflow";
import styles from "./QuizGeneratorPage.module.css";

type PagePhase =
  | "loading"
  | "ready"
  | "no-provider"
  | "no-credential"
  | "stale-config"
  | "error";

export function QuizGeneratorPage() {
  const m = useMessages();
  const page = m.pages.quizGenerator;
  const labels = m.labels;
  const navigate = useNavigate();
  const { intent, clearIntent } = useNavigationIntent();
  // Taken once, so coming back to this page later starts with a clean form.
  const [prefill, setPrefill] = useState(() =>
    parseQuizPrefill(intent?.quizPrefill),
  );

  useEffect(() => {
    if (intent?.quizPrefill) clearIntent();
  }, [intent, clearIntent]);

  const [phase, setPhase] = useState<PagePhase>("loading");
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [activeProvider, setActiveProvider] = useState<ProviderConfig | null>(
    null,
  );
  const [fallbackProvider, setFallbackProvider] =
    useState<ProviderConfig | null>(null);
  const [defaults, setDefaults] = useState<{
    educationLevel: EducationLevel | null;
    outputLanguage: string;
  }>({ educationLevel: null, outputLanguage: "en" });

  const [loadTrigger, setLoadTrigger] = useState(0);

  const reload = useCallback(() => {
    setPhase("loading");
    setLoadTrigger((n) => n + 1);
  }, []);

  const startOver = () => {
    setPrefill({});
    reload();
  };

  useEffect(() => {
    let active = true;

    Promise.all([loadPreferences(), listProviders()])
      .then(async ([prefsResult, providersResult]) => {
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

        const { status, route } = workflowReadiness(
          quizWorkflow.id,
          prefs,
          providersResult.value,
        );

        setActiveProvider(route.primary);
        setFallbackProvider(route.fallback);
        setPhase(status);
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
            <div className={styles.emptyActions}>
              <Button variant="primary" onClick={() => navigate("settings")}>
                {page.goToSettings}
              </Button>
              <Button onClick={reload}>{m.states.reload}</Button>
            </div>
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
          action={
            <Button variant="primary" onClick={() => navigate("aiProviders")}>
              {page.goToProviders}
            </Button>
          }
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
          action={
            <Button variant="primary" onClick={() => navigate("aiProviders")}>
              {page.goToProviders}
            </Button>
          }
        />
      </Page>
    );
  }

  return (
    <Page title={page.title} description={page.description}>
      <QuizWorkflow
        key={`${activeProvider!.id}-${loadTrigger}`}
        provider={activeProvider!}
        fallbackProvider={fallbackProvider}
        defaults={defaults}
        prefill={prefill}
        labels={labels}
        page={page}
        onReset={startOver}
      />
    </Page>
  );
}
