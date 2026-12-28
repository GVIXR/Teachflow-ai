import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { format, useMessages } from "../../i18n";
import type { ResourceSummary } from "../../domain/resources";
import type { AppError } from "../../domain/core/errors";
import { useNavigate, useNavigationIntent } from "../../lib/navigation";
import { listResources } from "../../lib/storage";
import { ResourceDetail } from "./ResourceDetail";
import styles from "./ResourcesPage.module.css";

const PAGE_SIZE = 20;

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ResourcesPage() {
  const m = useMessages();
  const page = m.pages.resources;
  const labels = m.labels;
  const navigate = useNavigate();
  const { intent, clearIntent } = useNavigationIntent();

  const [items, setItems] = useState<ResourceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => intent?.resourceId ?? null,
  );

  useEffect(() => {
    if (intent?.resourceId) {
      clearIntent();
    }
  }, [intent, clearIntent]);

  useEffect(() => {
    let active = true;
    listResources({ limit: PAGE_SIZE + 1, offset: 0 }).then((result) => {
      if (!active) return;
      if (result.ok) {
        setHasMore(result.value.length > PAGE_SIZE);
        setItems(result.value.slice(0, PAGE_SIZE));
      } else {
        setError(result.error);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadPage = async (pageOffset: number) => {
    setLoading(true);
    setError(null);
    const result = await listResources({
      limit: PAGE_SIZE + 1,
      offset: pageOffset,
    });
    if (result.ok) {
      setHasMore(result.value.length > PAGE_SIZE);
      setItems(result.value.slice(0, PAGE_SIZE));
      setOffset(pageOffset);
    } else {
      setError(result.error);
    }
    setLoading(false);
  };

  const handleDeleted = () => {
    setSelectedId(null);
    loadPage(offset);
  };

  if (selectedId) {
    return (
      <ResourceDetail
        id={selectedId}
        onBack={() => setSelectedId(null)}
        onDeleted={handleDeleted}
      />
    );
  }

  return (
    <Page title={page.title} description={page.description}>
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState
          title={page.loadError}
          details={error.message}
          detailsLabel={m.states.errorDetails}
          action={
            <Button onClick={() => loadPage(offset)}>{page.retry}</Button>
          }
        />
      ) : items.length === 0 && offset === 0 ? (
        <EmptyState
          title={page.emptyTitle}
          body={page.emptyBody}
          action={
            <Button variant="primary" onClick={() => navigate("quizGenerator")}>
              {page.openQuizGenerator}
            </Button>
          }
        />
      ) : (
        <>
          <ul className={styles.list} role="list">
            {items.map((item) => (
              <li key={item.id} className={styles.item}>
                <button
                  type="button"
                  className={styles.itemButton}
                  onClick={() => setSelectedId(item.id)}
                >
                  <span className={styles.itemTitle}>{item.title}</span>
                  <span className={styles.itemMeta}>
                    <span className={styles.badge}>
                      {labels.resourceKinds[item.kind]}
                    </span>
                    <span>{item.subject}</span>
                    <span className={styles.date}>
                      {format(page.updated, {
                        date: formatDate(item.updatedAt),
                      })}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {(offset > 0 || hasMore) && (
            <nav className={styles.pagination} aria-label="Pagination">
              <Button
                disabled={offset === 0}
                onClick={() => loadPage(Math.max(0, offset - PAGE_SIZE))}
              >
                {page.pagination.previous}
              </Button>
              <Button
                disabled={!hasMore}
                onClick={() => loadPage(offset + PAGE_SIZE)}
              >
                {page.pagination.next}
              </Button>
            </nav>
          )}
        </>
      )}
    </Page>
  );
}
