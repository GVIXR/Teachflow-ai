import type { useMessages } from "../../i18n";
import { format, useMessages as useMsg } from "../../i18n";
import type { EducationLevel } from "../../domain/education";
import type { ProviderConfig } from "../../domain/providers";
import type { QuizPrefill } from "../../domain/quiz/prefill";
import type { Quiz } from "../../domain/quiz/output";
import { useNavigate } from "../../lib/navigation";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { QuizForm } from "./QuizForm";
import { QuizReview } from "./QuizReview";
import { useQuizWorkflow } from "./useQuizWorkflow";
import styles from "./QuizGeneratorPage.module.css";

/** Undoing an edit by hand counts as not edited. */
const sameQuiz = (a: Quiz, b: Quiz) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

export function QuizWorkflow({
  provider,
  fallbackProvider,
  defaults,
  prefill,
  labels,
  page,
  onReset,
}: {
  provider: ProviderConfig;
  fallbackProvider: ProviderConfig | null;
  defaults: { educationLevel: EducationLevel | null; outputLanguage: string };
  prefill?: QuizPrefill;
  labels: ReturnType<typeof useMessages>["labels"];
  page: ReturnType<typeof useMessages>["pages"]["quizGenerator"];
  onReset: () => void;
}) {
  const m = useMsg();
  const navigate = useNavigate();
  const {
    state,
    session,
    useFallback,
    awaitingFallbackConsent,
    saving,
    saveError,
    handleSubmit,
    handleAccept,
    handleRegenerate,
    handleApproveFallback,
    handleEditParameters,
  } = useQuizWorkflow({ provider, fallbackProvider });

  if (state.status === "draft") {
    return (
      <QuizForm
        defaults={defaults}
        labels={labels}
        page={page}
        fieldErrors={state.fieldErrors}
        prefill={prefill}
        draft={state.draft}
        onSubmit={handleSubmit}
      />
    );
  }

  if (state.status === "running") {
    return (
      <div className={styles.runningState}>
        <p>{page.generating}</p>
        <Button onClick={() => session.cancel()}>{page.cancel}</Button>
      </div>
    );
  }

  const fallbackBanner =
    useFallback && fallbackProvider ? (
      <p className={styles.fallbackBanner}>
        {format(page.fallbackBanner, { name: fallbackProvider.label })}
      </p>
    ) : null;

  if (state.status === "review") {
    return (
      <>
        {fallbackBanner}
        <QuizReview
          key={`${state.attempt}-${state.finishedAt}`}
          quiz={state.draftOutput}
          edited={!sameQuiz(state.draftOutput, state.output)}
          page={page}
          saving={saving}
          saveError={saveError}
          onChange={(quiz) => session.revise(quiz)}
          onRegenerate={handleRegenerate}
          onEditParameters={handleEditParameters}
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
        <p className={styles.hint}>
          {awaitingFallbackConsent && fallbackProvider
            ? format(page.fallbackConsent, { name: fallbackProvider.label })
            : page.retryHint}
        </p>
        <div className={styles.actions}>
          <Button onClick={() => session.regenerate()}>
            {page.regenerate}
          </Button>
          {awaitingFallbackConsent && fallbackProvider && (
            <Button onClick={handleApproveFallback}>
              {format(page.fallbackSend, { name: fallbackProvider.label })}
            </Button>
          )}
          <Button onClick={() => session.edit()}>{page.editParameters}</Button>
        </div>
      </>
    );
  }

  if (state.status === "cancelled") {
    return (
      <div className={styles.actions}>
        <Button onClick={() => session.regenerate()}>{page.regenerate}</Button>
        <Button onClick={() => session.edit()}>{page.editParameters}</Button>
      </div>
    );
  }

  return null;
}
