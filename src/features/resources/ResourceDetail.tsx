import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { ConfirmBar } from "../../components/ui/ConfirmBar";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { QuizQuestionCard } from "../../components/quiz/QuizQuestionCard";
import {
  formatQuizCsv,
  formatQuizHtml,
  formatQuizMarkdown,
  safeQuizFilename,
  type QuizExportFormat,
  type QuizExportLabels,
} from "../../domain/quiz/export";
import { format, formatDate, useLocale, useMessages } from "../../i18n";
import type { Resource } from "../../domain/resources";
import type { AppError } from "../../domain/core/errors";
import { deleteResource, getResource } from "../../lib/storage";
import styles from "./ResourceDetail.module.css";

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
  const { locale } = useLocale();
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
  const [downloadError, setDownloadError] = useState(false);

  const getExportLabels = (): QuizExportLabels => ({
    answerTrue: m.pages.quizGenerator.answerTrue,
    answerFalse: m.pages.quizGenerator.answerFalse,
    answerLabel: detail.answerLabel,
    sampleAnswerLabel: m.pages.quizGenerator.sampleAnswerLabel,
    guidanceLabel: m.pages.quizGenerator.guidanceLabel,
    explanationLabel: detail.explanationLabel,
    correctMarker: detail.correctAnswerTag,
    questionTypes: labels.questionTypes,
    columns: detail.exportColumns,
  });

  const handleDownload = (exportFormat: QuizExportFormat) => {
    if (!resource || resource.kind !== "quiz") return;
    try {
      const exportLabels = getExportLabels();
      const content =
        exportFormat === "html"
          ? formatQuizHtml(resource.content, exportLabels, showAnswers, locale)
          : exportFormat === "csv"
            ? formatQuizCsv(resource.content, exportLabels, showAnswers)
            : formatQuizMarkdown(resource.content, exportLabels, showAnswers);
      const mimeTypes: Record<QuizExportFormat, string> = {
        md: "text/markdown;charset=utf-8",
        html: "text/html;charset=utf-8",
        csv: "text/csv;charset=utf-8",
      };
      let objectUrl: string | null = null;
      if (typeof URL.createObjectURL === "function") {
        try {
          objectUrl = URL.createObjectURL(
            new Blob([content], { type: mimeTypes[exportFormat] }),
          );
        } catch {
          objectUrl = null;
        }
      }
      const downloadUrl =
        objectUrl ??
        `data:${mimeTypes[exportFormat]},${encodeURIComponent(content)}`;
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = safeQuizFilename(resource.title, exportFormat);
      link.hidden = true;
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (objectUrl) {
        const urlToRevoke = objectUrl;
        window.setTimeout(() => {
          try {
            URL.revokeObjectURL(urlToRevoke);
          } catch {
            // The download already started; cleanup support is best-effort.
          }
        }, 0);
      }
      setDownloadError(false);
    } catch {
      setDownloadError(true);
    }
  };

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
          correctMarker: detail.correctAnswerTag,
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
      <button
        type="button"
        className={styles.backButton}
        data-print-hidden="true"
        onClick={onBack}
      >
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
              value={formatDate(resource.metadata.createdAt, locale)}
            />
            <MetaItem
              label={detail.updated}
              value={formatDate(resource.metadata.updatedAt, locale)}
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
                <div className={styles.sectionActions} data-print-hidden="true">
                  <Button
                    size="sm"
                    onClick={() => setShowAnswers((prev) => !prev)}
                    aria-pressed={showAnswers}
                  >
                    {showAnswers ? detail.hideAnswerKey : detail.showAnswerKey}
                  </Button>
                  <Button size="sm" onClick={handleCopyMarkdown}>
                    {copyState === "copied"
                      ? detail.copiedMarkdown
                      : detail.copyMarkdown}
                  </Button>
                  <Button size="sm" onClick={() => handleDownload("md")}>
                    {detail.downloadMarkdown}
                  </Button>
                  <Button size="sm" onClick={() => handleDownload("html")}>
                    {detail.downloadHtml}
                  </Button>
                  <Button size="sm" onClick={() => handleDownload("csv")}>
                    {detail.downloadCsv}
                  </Button>
                  <Button size="sm" onClick={() => window.print()}>
                    {detail.printQuiz}
                  </Button>
                </div>
              </div>
              {copyState === "error" && (
                <p
                  className={styles.deleteError}
                  data-print-hidden="true"
                  role="alert"
                >
                  {detail.copyError}
                </p>
              )}
              {downloadError && (
                <p
                  className={styles.deleteError}
                  data-print-hidden="true"
                  role="alert"
                >
                  {detail.exportError}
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

          <div className={styles.dangerZone} data-print-hidden="true">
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
