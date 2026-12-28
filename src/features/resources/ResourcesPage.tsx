import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { useNavigation } from "../../components/navigation/navigation";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { Icon } from "../../components/ui/Icon";
import { IconTile } from "../../components/ui/IconTile";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages } from "../../i18n";
import type { ResourceSummary } from "../../domain/resources";
import type { AppError } from "../../domain/core/errors";
import { listResources } from "../../lib/storage";
import { ResourceDetail } from "./ResourceDetail";
import { groupByDate } from "./grouping";
import { formatShortDate, resourceKindTile } from "./kinds";
import styles from "./ResourcesPage.module.css";

const PAGE_SIZE = 20;

export function ResourcesPage() {
  const m = useMessages();
  const page = m.pages.resources;
  const labels = m.labels;
  const { location, navigate } = useNavigation();

  const [items, setItems] = useState<ResourceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  // Another page (the dashboard) can open a resource directly.
  const [selectedId, setSelectedId] = useState<string | null>(
    location.route === "resources" ? (location.section ?? null) : null,
  );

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

  const groups = groupByDate(items, new Date());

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
              {page.emptyAction}
            </Button>
          }
        />
      ) : (
        <>
          {groups.map(({ group, items: groupItems }) => (
            <section
              key={group}
              className={styles.group}
              aria-labelledby={`group-${group}`}
            >
              <h2 id={`group-${group}`} className={styles.groupTitle}>
                <Icon name="clock" size={16} className={styles.groupIcon} />
                {page.groups[group]}
                <span className={styles.groupCount}>{groupItems.length}</span>
              </h2>
              <ul className={styles.grid}>
                {groupItems.map((item) => {
                  const tile = resourceKindTile[item.kind];
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={styles.card}
                        onClick={() => setSelectedId(item.id)}
                      >
                        <span className={styles.cardTop}>
                          <IconTile icon={tile.icon} tone={tile.tone} />
                          <span className={styles.tags}>
                            <Badge variant="active">
                              {labels.resourceKinds[item.kind]}
                            </Badge>
                            <Badge>{item.subject}</Badge>
                          </span>
                        </span>
                        <span className={styles.cardTitle}>{item.title}</span>
                        <span className={styles.cardFooter}>
                          <span>{formatShortDate(item.updatedAt)}</span>
                          <Icon
                            name="arrowRight"
                            size={16}
                            className={styles.cardArrow}
                          />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {(offset > 0 || hasMore) && (
            <nav
              className={styles.pagination}
              aria-label={page.pagination.label}
            >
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
