import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { appError } from "../../domain/core/errors";
import type { ProviderConfig } from "../../domain/providers";
import { summarizeProvider } from "../../domain/providers";
import { createQuizResource } from "../../domain/resources";
import type { QuizInput } from "../../domain/quiz/input";
import type { Quiz } from "../../domain/quiz/output";
import { quizWorkflow } from "../../domain/quiz/definition";
import { createQuizExecutor } from "./quizExecutor";
import { createWorkflowSession } from "../../domain/workflow/session";
import type { WorkflowSession } from "../../domain/workflow/session";
import type { ExecutionState } from "../../domain/workflow/execution";
import { saveResource } from "../../lib/storage";
import { shouldTriggerFallback } from "../../domain/routing";

export function useQuizWorkflow({
  provider,
  fallbackProvider,
}: {
  provider: ProviderConfig;
  fallbackProvider: ProviderConfig | null;
}): {
  state: ExecutionState<QuizInput, Quiz>;
  session: WorkflowSession<QuizInput, Quiz>;
  useFallback: boolean;
  saveError: boolean;
  handleSubmit: (raw: Record<string, unknown>) => void;
  handleAccept: () => Promise<void>;
  handleRetrySave: () => Promise<void>;
} {
  const [saveError, setSaveError] = useState(false);
  const pendingResourceRef = useRef<ReturnType<
    typeof createQuizResource
  > | null>(null);

  const [useFallback, setUseFallback] = useState(false);

  const hasEverStartedRef = useRef(false);

  const primarySession = useMemo(
    () =>
      createWorkflowSession(quizWorkflow, createQuizExecutor(provider.id), {
        executionId: crypto.randomUUID(),
      }),
    [provider.id],
  );

  const noopSession = useMemo(
    () =>
      createWorkflowSession(
        quizWorkflow,
        async (_req, signal) => {
          if (signal.aborted) throw appError("cancelled", "Cancelled.");
          throw appError("cancelled", "No fallback configured.");
        },
        { executionId: "noop" },
      ),
    [],
  );

  const fallbackSession = useMemo(
    () =>
      fallbackProvider
        ? createWorkflowSession(
            quizWorkflow,
            createQuizExecutor(fallbackProvider.id),
            { executionId: crypto.randomUUID() },
          )
        : null,
    [fallbackProvider],
  );

  const activeFallbackSession = fallbackSession ?? noopSession;

  const primaryState = useSyncExternalStore(
    primarySession.subscribe,
    primarySession.getState,
  );
  const fallbackState = useSyncExternalStore(
    activeFallbackSession.subscribe,
    activeFallbackSession.getState,
  );

  const state = useFallback && fallbackSession ? fallbackState : primaryState;
  const session =
    useFallback && fallbackSession ? activeFallbackSession : primarySession;

  useEffect(() => {
    if (state.status === "running") {
      hasEverStartedRef.current = true;
    }
    if (state.status === "draft" && hasEverStartedRef.current && useFallback) {
      setUseFallback(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  useEffect(() => {
    if (
      primaryState.status === "failed" &&
      !useFallback &&
      fallbackSession !== null &&
      shouldTriggerFallback(primaryState.error.code)
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional one-time fallback trigger
      setUseFallback(true);
      fallbackSession.submit(primaryState.input as unknown).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryState.status]);

  const handleSubmit = useCallback(
    (raw: Record<string, unknown>) => {
      session.submit(raw);
    },
    [session],
  );

  const handleAccept = useCallback(async () => {
    if (state.status !== "review") return;
    const result = session.accept();
    if (!result.ok) return;
    const resource = createQuizResource({
      id: crypto.randomUUID(),
      now: new Date().toISOString(),
      input: state.input,
      quiz: state.output,
      origin: {
        workflowId: quizWorkflow.id,
        workflowVersion: quizWorkflow.version,
        executionId: session.executionId,
        provider: summarizeProvider(
          useFallback && fallbackProvider ? fallbackProvider : provider,
        ),
      },
    });
    pendingResourceRef.current = resource;
    const saved = await saveResource(resource);
    if (!saved.ok) {
      setSaveError(true);
    } else {
      pendingResourceRef.current = null;
    }
  }, [state, session, provider, useFallback, fallbackProvider]);

  const handleRetrySave = useCallback(async () => {
    const resource = pendingResourceRef.current;
    if (!resource) return;
    setSaveError(false);
    const saved = await saveResource(resource);
    if (!saved.ok) {
      setSaveError(true);
    } else {
      pendingResourceRef.current = null;
    }
  }, []);

  return {
    state,
    session,
    useFallback,
    saveError,
    handleSubmit,
    handleAccept,
    handleRetrySave,
  };
}
