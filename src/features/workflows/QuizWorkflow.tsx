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
  labels,
  page,
  onReset,
}: {
  runner: QuizRunner;
  fallbackRunner: QuizRunner | null;
  /** Shown above the form, only while the teacher is filling it in. */
  picker?: ReactNode;
  defaults: { educationLevel: EducationLevel | null; outputLanguage: string };
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  onReset: () => void;
}) {
  const m = useMsg();
  const { navigate } = useNavigation();
  const {
    state,
    session,
    useFallback,
    saveError,
    handleSubmit,
    handleAccept,
    handleRetrySave,
  } = useQuizWorkflow({ runner, fallbackRunner });

  if (state.status === "draft") {
    return (
      <>
        {picker}
        <QuizForm
          defaults={defaults}
          labels={labels}
          page={page}
          fieldErrors={state.fieldErrors}
          draft={state.draft}
          onSubmit={handleSubmit}
        />
      </>
    );
  }

  if (state.status === "running") {
    const current = useFallback && fallbackRunner ? fallbackRunner : runner;
    return (
      <div className={styles.runningState}>
        <p>{format(page.generatingWith, { name: current.summary.label })}</p>
        {current.type === "agent" && (
          <p className={styles.hint}>{page.agentSlowHint}</p>
        )}
        <Button onClick={() => session.cancel()}>{page.cancel}</Button>
      </div>
    );
  }

  const fallbackBanner =
    useFallback && fallbackRunner ? (
      <p className={styles.fallbackBanner}>
        {page.fallbackBanner.replace("{{name}}", fallbackRunner.summary.label)}
      </p>
    ) : null;

  if (state.status === "review") {
    return (
      <>
        {fallbackBanner}
        <QuizReview
          quiz={state.output}
          labels={labels}
          page={page}
          onRegenerate={() => session.regenerate()}
          onAccept={handleAccept}
        />
      </>
    );
  }

  if (state.status === "accepted") {
    return (
      <div className={styles.successBanner}>
        {fallbackBanner}
        <h2>{page.acceptedTitle}</h2>
        <p>{page.acceptedBody}</p>
        {saveError && (
          <>
            <p className={styles.errorMessage}>{page.saveError}</p>
            <Button onClick={handleRetrySave}>{page.retrySave}</Button>
          </>
        )}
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
    const errorMsg =
      state.error.code === "invalid_output"
        ? page.invalidOutput
        : state.error.code === "unsupported_protocol"
          ? page.unsupportedProtocol
          : page.providerError;
    return (
      <>
        <ErrorState
          title={errorMsg}
          details={state.error.message}
          detailsLabel={m.states.errorDetails}
        />
        <p className={styles.hint}>{page.retryHint}</p>
        <div className={styles.actions}>
          <Button onClick={() => session.regenerate()}>
            {page.regenerate}
          </Button>
          <Button onClick={() => session.edit()}>{page.editQuestion}</Button>
        </div>
      </>
    );
  }

  if (state.status === "cancelled") {
    return (
      <div className={styles.actions}>
        <Button onClick={() => session.regenerate()}>{page.regenerate}</Button>
        <Button onClick={() => session.edit()}>{page.editQuestion}</Button>
      </div>
    );
  }

  return null;
}
