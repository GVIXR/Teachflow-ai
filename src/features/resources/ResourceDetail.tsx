import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { ConfirmBar } from "../../components/ui/ConfirmBar";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { QuizQuestionCard } from "../../components/quiz/QuizQuestionCard";
import { formatQuizMarkdown } from "../../domain/quiz/export";
import { format, useMessages } from "../../i18n";
import type { Resource } from "../../domain/resources";
import type { AppError } from "../../domain/core/errors";
import { deleteResource, getResource } from "../../lib/storage";
import styles from "./ResourceDetail.module.css";

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ResourceDetail({
  id,
  onBack,
  onDeleted,
}: {
  id: string;
  onBack: () => void;
  onDeleted: () => void;
}) {
  const m = useMessages();
  const page = m.pages.resources;
  const detail = page.detail;
  const labels = m.labels;

  const [resource, setResource] = useState<Resource | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [showAnswers, setShowAnswers] = useState(true);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );

  const handleCopyMarkdown = async () => {
    if (!resource || resource.kind !== "quiz") return;
    const qPage = m.pages.quizGenerator;
    try {
      const md = formatQuizMarkdown(
        resource.content,
        {
          answerTrue: qPage.answerTrue,
          answerFalse: qPage.answerFalse,
          answerLabel: detail.answerLabel,
          sampleAnswerLabel: qPage.sampleAnswerLabel,
          guidanceLabel: qPage.guidanceLabel,
          explanationLabel: detail.explanationLabel,
        },
        showAnswers,
      );
      await navigator.clipboard.writeText(md);
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("error");
    }
  };

  useEffect(() => {
    let active = true;
    getResource(id).then((result) => {
      if (!active) return;
      if (result.ok) {
        setResource(result.value);
      } else {
        setError(result.error);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [id]);

  const retry = async () => {
    setLoading(true);
    setError(null);
    const result = await getResource(id);
    if (result.ok) {
      setResource(result.value);
    } else {
      setError(result.error);
    }
    setLoading(false);
  };

  const handleDelete = async () => {
    if (!resource) return;
    setDeleteError(false);
    setDeleting(true);
    const result = await deleteResource(id);
    if (result.ok) {
      onDeleted();
    } else {
      setDeleteError(true);
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const title = resource?.title ?? page.title;

  return (
    <Page title={title}>
      <button type="button" className={styles.backButton} onClick={onBack}>
        ← {detail.back}
      </button>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState
          title={detail.loadError}
          details={error.message}
          detailsLabel={m.states.errorDetails}
          action={<Button onClick={retry}>{page.retry}</Button>}
        />
      ) : resource === null ? (
        <ErrorState title={detail.loadError} />
      ) : (
        <div className={styles.content}>
          <dl className={styles.meta}>
            <MetaItem
              label={detail.subject}
              value={resource.metadata.subject}
            />
            <MetaItem label={detail.topic} value={resource.metadata.topic} />
            <MetaItem
              label={detail.level}
              value={labels.educationLevels[resource.metadata.educationLevel]}
            />
            <MetaItem
              label={detail.grade}
              value={String(resource.metadata.grade)}
            />
            <MetaItem
              label={detail.language}
              value={labels.outputLanguages[resource.metadata.language]}
            />
            <MetaItem
              label={detail.created}
              value={formatDate(resource.metadata.createdAt)}
            />
            <MetaItem
              label={detail.updated}
              value={formatDate(resource.metadata.updatedAt)}
            />
          </dl>

          <section>
            <h2 className={styles.sectionTitle}>{detail.origin}</h2>
            <dl className={styles.meta}>
              <MetaItem
                label={detail.provider}
                value={`${resource.metadata.origin.provider.label} (${labels.providerKinds[resource.metadata.origin.provider.kind]})`}
              />
              <MetaItem
                label={detail.model}
                value={resource.metadata.origin.provider.model}
              />
            </dl>
          </section>

          {resource.kind === "quiz" && (
            <section>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>
                  {format(detail.questions, {
                    count: String(resource.content.questions.length),
                  })}
                </h2>
                <div className={styles.sectionActions}>
                  <Button
                    size="sm"
                    aria-pressed={showAnswers}
                    onClick={() => setShowAnswers((prev) => !prev)}
                  >
                    {showAnswers ? detail.hideAnswerKey : detail.showAnswerKey}
                  </Button>
                  <Button size="sm" onClick={handleCopyMarkdown}>
                    {copyState === "copied"
                      ? detail.copiedMarkdown
                      : detail.copyMarkdown}
                  </Button>
                  <Button size="sm" onClick={() => window.print()}>
                    {detail.printQuiz}
                  </Button>
                </div>
              </div>
              {copyState === "error" && (
                <p className={styles.deleteError} role="alert">
                  {detail.copyError}
                </p>
              )}
              <ol className={styles.questions}>
                {resource.content.questions.map((q, i) => (
                  <li key={i}>
                    <QuizQuestionCard
                      index={i}
                      total={resource.content.questions.length}
                      question={q}
                      showAnswers={showAnswers}
                    />
                  </li>
                ))}
              </ol>
            </section>
          )}

          <div className={styles.dangerZone}>
            {confirmDelete ? (
              <ConfirmBar
                message={format(detail.deleteConfirm, {
                  title: resource.title,
                })}
                confirmLabel={deleting ? detail.deleting : detail.deleteButton}
                cancelLabel={m.pages.aiProviders.cancel}
                busy={deleting}
                onConfirm={handleDelete}
                onCancel={() => setConfirmDelete(false)}
              />
            ) : (
              <Button
                variant="danger"
                disabled={deleting}
                onClick={() => setConfirmDelete(true)}
              >
                {deleting ? detail.deleting : detail.deleteButton}
              </Button>
            )}
            {deleteError && (
              <p className={styles.deleteError} role="alert">
                {detail.deleteError}
              </p>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.metaItem}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
