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
import { saveAndAccept } from "./quizSave";
import {
  fallbackNeedsConsent,
  shouldTriggerFallback,
} from "../../domain/routing";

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
  /** The primary failed and only the teacher may send this to the fallback. */
  awaitingFallbackConsent: boolean;
  saving: boolean;
  saveError: boolean;
  handleSubmit: (raw: Record<string, unknown>) => void;
  handleAccept: (quizToSave: Quiz) => Promise<void>;
  handleRegenerate: () => void;
  handleApproveFallback: () => void;
  handleEditParameters: () => void;
} {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // A second click can arrive before `saving` has re-rendered.
  const savingRef = useRef(false);
  // Kept across save retries so a retry overwrites instead of duplicating.
  const resourceIdRef = useRef<string | null>(null);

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
      // Show the form again rather than the primary's old failure.
      primarySession.edit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  const fallbackAvailable =
    primaryState.status === "failed" &&
    !useFallback &&
    fallbackSession !== null &&
    shouldTriggerFallback(primaryState.error.code);
  const needsConsent =
    fallbackProvider !== null &&
    fallbackNeedsConsent(provider, fallbackProvider);
  const awaitingFallbackConsent = fallbackAvailable && needsConsent;

  const startFallback = () => {
    if (!fallbackSession || primaryState.status !== "failed") return;
    setUseFallback(true);
    fallbackSession.submit(primaryState.input as unknown).catch(() => {});
  };

  useEffect(() => {
    if (fallbackAvailable && !needsConsent) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional one-time fallback trigger
      startFallback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryState.status]);

  const handleSubmit = useCallback(
    (raw: Record<string, unknown>) => {
      session.submit(raw);
    },
    [session],
  );

  const persistAndAccept = useCallback(
    async (resource: ReturnType<typeof createQuizResource>) => {
      savingRef.current = true;
      setSaving(true);
      setSaveError(false);
      const ok = await saveAndAccept(
        () => saveResource(resource),
        () => {
          session.revise(resource.content);
          return session.accept();
        },
      );
      savingRef.current = false;
      setSaving(false);
      if (!ok) {
        setSaveError(true);
        return;
      }
      resourceIdRef.current = null;
    },
    [session],
  );

  const handleAccept = useCallback(
    async (quizToSave: Quiz) => {
      if (state.status !== "review" || savingRef.current) return;
      if (!resourceIdRef.current) {
        resourceIdRef.current = crypto.randomUUID();
      }
      const resource = createQuizResource({
        id: resourceIdRef.current,
        now: new Date().toISOString(),
        input: state.input,
        quiz: quizToSave,
        origin: {
          workflowId: quizWorkflow.id,
          workflowVersion: quizWorkflow.version,
          executionId: session.executionId,
          provider: summarizeProvider(
            useFallback && fallbackProvider ? fallbackProvider : provider,
          ),
        },
      });
      await persistAndAccept(resource);
    },
    [state, session, provider, useFallback, fallbackProvider, persistAndAccept],
  );

  const handleRegenerate = useCallback(() => {
    resourceIdRef.current = null;
    setSaveError(false);
    session.regenerate();
  }, [session]);

  const handleEditParameters = useCallback(() => {
    resourceIdRef.current = null;
    setSaveError(false);
    session.edit();
  }, [session]);

  return {
    state,
    session,
    useFallback,
    awaitingFallbackConsent,
    saving,
    saveError,
    handleSubmit,
    handleAccept,
    handleRegenerate,
    handleApproveFallback: startFallback,
    handleEditParameters,
  };
}
