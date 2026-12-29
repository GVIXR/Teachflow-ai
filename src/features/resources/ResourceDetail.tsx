import { useEffect, useRef, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { format, formatDate, useLocale, useMessages } from "../../i18n";
import type { Resource } from "../../domain/resources";
import type { AppError } from "../../domain/core/errors";
import { deleteResource, getResource } from "../../lib/storage";
import { QuizQuestionView } from "../workflows/QuizQuestionView";
import styles from "./ResourceDetail.module.css";

const DELETE_BUTTON_ID = "resource-delete";
const KEEP_BUTTON_ID = "resource-keep";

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
  const locale = useLocale();
  const page = m.pages.resources;
  const detail = page.detail;
  const labels = m.labels;

  const [resource, setResource] = useState<Resource | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState(false);

  // The two sets of buttons replace each other: move the keyboard focus along.
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });

  const askDelete = () => {
    setDeleteError(false);
    setConfirmingDelete(true);
    focusNext.current = KEEP_BUTTON_ID;
  };
  const keepResource = () => {
    setConfirmingDelete(false);
    focusNext.current = DELETE_BUTTON_ID;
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
      keepResource();
    }
  };

  const title = resource?.title ?? page.title;

  return (
    <Page title={title}>
      <button type="button" className={styles.backButton} onClick={onBack}>
        <Icon name="arrowLeft" size={16} />
        {detail.back}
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
              <h2 className={styles.sectionTitle}>
                {format(detail.questions, {
                  count: String(resource.content.questions.length),
                })}
              </h2>
              <QuizQuestionView
                quiz={{
                  title: resource.title,
                  questions: resource.content.questions,
                }}
                defaultShowAnswers
              />
            </section>
          )}

          <div className={styles.dangerZone}>
            {confirmingDelete ? (
              <div
                className={styles.confirmBox}
                role="alertdialog"
                aria-labelledby="resource-delete-confirm"
                onKeyDown={(e) => {
                  if (e.key === "Escape" && !deleting) keepResource();
                }}
              >
                <p id="resource-delete-confirm" className={styles.confirmText}>
                  {format(detail.deleteConfirm, { title: resource.title })}
                </p>
                <div className={styles.confirmActions}>
                  <Button
                    variant="danger"
                    disabled={deleting}
                    onClick={handleDelete}
                  >
                    {detail.deleteConfirmAction}
                  </Button>
                  <Button
                    id={KEEP_BUTTON_ID}
                    disabled={deleting}
                    onClick={keepResource}
                  >
                    {detail.deleteCancel}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                id={DELETE_BUTTON_ID}
                variant="danger"
                disabled={deleting}
                onClick={askDelete}
              >
                {detail.deleteButton}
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
