import type { ReactNode } from "react";
import type { useMessages } from "../../i18n";
import { format, useMessages as useMsg } from "../../i18n";
import type { EducationLevel } from "../../domain/education";
import { useNavigation } from "../../components/navigation/navigation";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { QuizForm } from "./QuizForm";
import { QuizReview } from "./QuizReview";
import type { QuizRunner } from "./quizExecutor";
import { useQuizWorkflow } from "./useQuizWorkflow";
import styles from "./QuizGeneratorPage.module.css";

export function QuizWorkflow({
  runner,
  fallbackRunner,
  picker,
  defaults,
  initialDraft,
  onDraftChange,
  labels,
  page,
  onReset,
}: {
  runner: QuizRunner;
  fallbackRunner: QuizRunner | null;
  /** Shown above the form, only while the teacher is filling it in. */
  picker?: ReactNode;
  defaults: { educationLevel: EducationLevel | null; outputLanguage: string };
  initialDraft?: Record<string, unknown>;
  onDraftChange?: (draft: Record<string, unknown>) => void;
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  onReset: () => void;
}) {
  const m = useMsg();
  const { navigate } = useNavigation();
  const {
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
  } = useQuizWorkflow({ runner, fallbackRunner });

  if (state.status === "draft") {
    const mergedDraft =
      typeof state.draft === "object" && state.draft !== null
        ? state.draft
        : initialDraft;
    return (
      <>
        {picker}
        <QuizForm
          defaults={defaults}
          labels={labels}
          page={page}
          fieldErrors={state.fieldErrors}
          draft={mergedDraft}
          onDraftChange={onDraftChange}
          onSubmit={handleSubmit}
        />
      </>
    );
  }

  if (state.status === "running") {
    return (
      <div className={styles.runningState} role="status" aria-live="polite">
        <p>
          {format(page.generatingWith, { name: activeRunner.summary.label })}
        </p>
        {activeRunner.type === "agent" && (
          <p className={styles.hint}>{page.agentSlowHint}</p>
        )}
        <Button onClick={() => session.cancel()}>{page.cancel}</Button>
      </div>
    );
  }

  const fallbackBanner =
    useFallback && fallbackRunner ? (
      <p className={styles.fallbackBanner} role="status">
        {format(page.fallbackBanner, { name: fallbackRunner.summary.label })}
      </p>
    ) : null;

  if (state.status === "review") {
    return (
      <>
        {fallbackBanner}
        {saveStatus === "error" && (
          <div className={styles.saveErrorBanner} role="alert">
            <span>{page.saveError}</span>
            <Button size="sm" onClick={handleRetrySave}>
              {page.retrySave}
            </Button>
          </div>
        )}
        <QuizReview
          quiz={state.output}
          labels={labels}
          page={page}
          runnerSummary={activeRunner.summary}
          saving={saveStatus === "saving"}
          onEdit={() => session.edit()}
          onRegenerate={() => session.regenerate()}
          onAccept={handleAccept}
        />
      </>
    );
  }

  if (state.status === "accepted") {
    return (
      <div className={styles.successBanner} role="status">
        {fallbackBanner}
        <h2>{page.acceptedTitle}</h2>
        <p>{page.acceptedBody}</p>
        <div className={styles.successActions}>
          <Button variant="primary" onClick={() => navigate("resources")}>
            {page.goToResources}
          </Button>
          <Button onClick={onReset}>{page.generateAnother}</Button>
        </div>
      </div>
    );
  }

  if (state.status === "failed") {
    const errorMsg = (() => {
      switch (state.error.code) {
        case "invalid_output":
          return page.invalidOutput;
        case "unsupported_protocol":
          return page.unsupportedProtocol;
        case "provider_unavailable":
          return page.providerUnavailable;
        case "credential_unavailable":
          return page.credentialUnavailableError;
        case "credential_failed":
          return page.credentialFailedError;
        default:
          return page.providerError;
      }
    })();
    const needsAiSettings =
      state.error.code === "credential_unavailable" ||
      state.error.code === "credential_failed" ||
      state.error.code === "unsupported_protocol" ||
      state.error.code === "provider_unavailable";

    if (pendingFallback) {
      const fbSummary = pendingFallback.summary;
      const fbKind = labels.providerKinds[fbSummary.kind];
      const costHint =
        fbSummary.kind === "cloud"
          ? format(page.fallbackCostCloud, { fallback: fbSummary.label })
          : format(page.fallbackCostLocal, { fallback: fbSummary.label });
      return (
        <>
          <div
            className={styles.fallbackConfirm}
            role="alertdialog"
            aria-labelledby="fallback-confirm-title"
          >
            <h2
              id="fallback-confirm-title"
              className={styles.fallbackConfirmTitle}
            >
              {page.fallbackConfirmTitle}
            </h2>
            <p className={styles.fallbackConfirmBody}>
              {format(page.fallbackConfirmBody, {
                primary: runner.summary.label,
                fallback: fbSummary.label,
                model: fbSummary.model,
                kind: fbKind,
              })}
            </p>
            <p className={styles.fallbackConfirmMeta}>{costHint}</p>
            <div className={styles.fallbackConfirmActions}>
              <Button variant="primary" onClick={confirmFallback}>
                {format(page.fallbackConfirmAction, {
                  fallback: fbSummary.label,
                })}
              </Button>
              <Button onClick={declineFallback}>
                {format(page.fallbackDeclineAction, {
                  primary: runner.summary.label,
                })}
              </Button>
            </div>
          </div>
          <ErrorState
            title={errorMsg}
            details={state.error.message}
            detailsLabel={m.states.errorDetails}
          />
        </>
      );
    }

    return (
      <>
        <ErrorState
          title={errorMsg}
          details={state.error.message}
          detailsLabel={m.states.errorDetails}
        />
        <p className={styles.hint}>{page.retryHint}</p>
        <div className={styles.actions}>
          <Button variant="primary" onClick={() => session.regenerate()}>
            {page.regenerate}
          </Button>
          <Button onClick={() => session.edit()}>{page.editDetails}</Button>
          {needsAiSettings && (
            <Button variant="ghost" onClick={() => navigate("settings", "ai")}>
              {page.openAiServices}
            </Button>
          )}
        </div>
      </>
    );
  }

  if (state.status === "cancelled") {
    return (
      <div className={styles.cancelledState} role="status">
        <h2>{page.cancelledTitle}</h2>
        <p>{page.cancelledBody}</p>
        <div className={styles.successActions}>
          <Button variant="primary" onClick={() => session.regenerate()}>
            {page.regenerate}
          </Button>
          <Button onClick={() => session.edit()}>{page.editDetails}</Button>
        </div>
      </div>
    );
  }

  return null;
}
