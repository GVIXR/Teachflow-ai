import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { appError } from "../../domain/core/errors";
import { createQuizResource } from "../../domain/resources";
import type { QuizInput } from "../../domain/quiz/input";
import type { Quiz } from "../../domain/quiz/output";
import { quizWorkflow } from "../../domain/quiz/definition";
import type { QuizRunner } from "./quizExecutor";
import { createWorkflowSession } from "../../domain/workflow/session";
import type { WorkflowSession } from "../../domain/workflow/session";
import type { ExecutionState } from "../../domain/workflow/execution";
import { saveResource } from "../../lib/storage";
import { shouldTriggerFallback } from "../../domain/routing";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * Drives one Quiz Generator run on `runner`. When the primary fails with a
 * fallback-eligible error, exposes `pendingFallback` so the UI asks the
 * teacher before sending the quiz request to `fallbackRunner`.
 * Sessions are created once: key the component by the runners so a change
 * starts a fresh one.
 */
export function useQuizWorkflow({
  runner,
  fallbackRunner,
}: {
  runner: QuizRunner;
  fallbackRunner: QuizRunner | null;
}): {
  state: ExecutionState<QuizInput, Quiz>;
  session: WorkflowSession<QuizInput, Quiz>;
  activeRunner: QuizRunner;
  useFallback: boolean;
  pendingFallback: QuizRunner | null;
  saveStatus: SaveStatus;
  confirmFallback: () => void;
  declineFallback: () => void;
  handleSubmit: (raw: Record<string, unknown>) => void;
  handleAccept: () => Promise<void>;
  handleRetrySave: () => Promise<void>;
} {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const pendingResourceRef = useRef<ReturnType<
    typeof createQuizResource
  > | null>(null);

  const [useFallback, setUseFallback] = useState(false);
  const [pendingFallback, setPendingFallback] = useState<QuizRunner | null>(
    null,
  );
  const declinedFallbackRef = useRef(false);
  const hasEverStartedRef = useRef(false);

  const [primarySession] = useState(() =>
    createWorkflowSession(quizWorkflow, runner.createExecutor(), {
      executionId: crypto.randomUUID(),
    }),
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

  const [fallbackSession] = useState(() =>
    fallbackRunner
      ? createWorkflowSession(quizWorkflow, fallbackRunner.createExecutor(), {
          executionId: crypto.randomUUID(),
        })
      : null,
  );

  // Leaving the page (or switching runner) stops a run still in progress,
  // so no request or agent process keeps going in the background.
  useEffect(
    () => () => {
      for (const s of [primarySession, fallbackSession]) {
        if (s?.getState().status === "running") s.cancel();
      }
    },
    [primarySession, fallbackSession],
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
  const activeRunner = useFallback && fallbackRunner ? fallbackRunner : runner;

  useEffect(() => {
    if (state.status === "running") {
      hasEverStartedRef.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset save status for a new run
      setSaveStatus("idle");
      pendingResourceRef.current = null;
    }
    if (primaryState.status === "draft" || primaryState.status === "running") {
      declinedFallbackRef.current = false;
      setPendingFallback(null);
    }
    if (state.status === "draft" && hasEverStartedRef.current && useFallback) {
      setUseFallback(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, primaryState.status]);

  // Never silently switch providers (especially local -> cloud): surface a
  // confirmation prompt and wait for explicit teacher approval.
  useEffect(() => {
    if (
      primaryState.status === "failed" &&
      !useFallback &&
      !declinedFallbackRef.current &&
      fallbackSession !== null &&
      fallbackRunner !== null &&
      shouldTriggerFallback(primaryState.error.code)
    ) {
      setPendingFallback(fallbackRunner);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryState.status]);

  const confirmFallback = useCallback(() => {
    if (
      primaryState.status !== "failed" ||
      !fallbackSession ||
      !fallbackRunner
    ) {
      return;
    }
    setPendingFallback(null);
    setUseFallback(true);
    fallbackSession.submit(primaryState.input as unknown).catch(() => {});
  }, [primaryState, fallbackSession, fallbackRunner]);

  const declineFallback = useCallback(() => {
    declinedFallbackRef.current = true;
    setPendingFallback(null);
  }, []);

  const handleSubmit = useCallback(
    (raw: Record<string, unknown>) => {
      declinedFallbackRef.current = false;
      setPendingFallback(null);
      session.submit(raw);
    },
    [session],
  );

  const handleAccept = useCallback(async () => {
    if (state.status !== "review" || saveStatus === "saving") return;
    setSaveStatus("saving");
    const resource = createQuizResource({
      id: crypto.randomUUID(),
      now: new Date().toISOString(),
      input: state.input,
      quiz: state.output,
      origin: {
        workflowId: quizWorkflow.id,
        workflowVersion: quizWorkflow.version,
        executionId: session.executionId,
        provider: activeRunner.summary,
      },
    });
    pendingResourceRef.current = resource;
    const saved = await saveResource(resource);
    if (!saved.ok) {
      setSaveStatus("error");
      return;
    }
    pendingResourceRef.current = null;
    session.accept();
    setSaveStatus("saved");
  }, [state, saveStatus, session, activeRunner]);

  const handleRetrySave = useCallback(async () => {
    const resource = pendingResourceRef.current;
    if (!resource || saveStatus === "saving") return;
    setSaveStatus("saving");
    const saved = await saveResource(resource);
    if (!saved.ok) {
      setSaveStatus("error");
      return;
    }
    pendingResourceRef.current = null;
    session.accept();
    setSaveStatus("saved");
  }, [saveStatus, session]);

  return {
    state,
    session,
    activeRunner,
    useFallback,
    pendingFallback,
    saveStatus,
    confirmFallback,
    declineFallback,
    handleSubmit,
    handleAccept,
    handleRetrySave,
  };
}
