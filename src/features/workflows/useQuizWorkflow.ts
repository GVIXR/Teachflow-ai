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
  handleAccept: (quiz: Quiz) => Promise<void>;
} {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  // Kept until a save succeeds, so a retry never creates a second resource.
  const resourceIdRef = useRef<string | null>(null);
  const savingRef = useRef(false);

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
      resourceIdRef.current = null;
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

  const handleAccept = useCallback(
    async (quiz: Quiz) => {
      if (state.status !== "review" || savingRef.current) return;
      savingRef.current = true;
      setSaveStatus("saving");
      session.revise(quiz);
      resourceIdRef.current ??= crypto.randomUUID();
      const saved = await saveResource(
        createQuizResource({
          id: resourceIdRef.current,
          now: new Date().toISOString(),
          input: state.input,
          quiz,
          origin: {
            workflowId: quizWorkflow.id,
            workflowVersion: quizWorkflow.version,
            executionId: session.executionId,
            provider: activeRunner.summary,
          },
        }),
      );
      savingRef.current = false;
      if (!saved.ok) {
        setSaveStatus("error");
        return;
      }
      resourceIdRef.current = null;
      session.accept();
      setSaveStatus("saved");
    },
    [state, session, activeRunner],
  );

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
  };
}
