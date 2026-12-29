import { useEffect, useState, type ReactNode } from "react";
import { Page } from "../../components/layout/Page";
import { useNavigation } from "../../components/navigation/navigation";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { Icon } from "../../components/ui/Icon";
import { IconTile } from "../../components/ui/IconTile";
import { LoadingState } from "../../components/ui/LoadingState";
import { format, formatNumber, useLocale, useMessages } from "../../i18n";
import { outputLanguages, type OutputLanguage } from "../../domain/education";
import {
  resourceKinds,
  resourceSorts,
  type ResourceKind,
  type ResourcePage,
  type ResourceQuery,
  type ResourceSort,
  type ResourceSummary,
} from "../../domain/resources";
import type { AppError } from "../../domain/core/errors";
import { queryResources } from "../../lib/storage";
import { ResourceDetail } from "./ResourceDetail";
import { groupByDate } from "./grouping";
import { formatShortDate, resourceKindTile } from "./kinds";
import styles from "./ResourcesPage.module.css";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 250;
/** Same limit as `query_resources` in Rust. */
const SEARCH_MAX_LENGTH = 200;

const firstPage: ResourceQuery = {
  sort: "updated-desc",
  limit: PAGE_SIZE,
  offset: 0,
};

export function ResourcesPage() {
  const m = useMessages();
  const locale = useLocale();
  const page = m.pages.resources;
  const labels = m.labels;
  const { location, navigate } = useNavigation();

  const [search, setSearch] = useState("");
  // A new object loads again, even with the same values.
  const [query, setQuery] = useState(firstPage);
  const [answered, setAnswered] = useState<{
    query: ResourceQuery;
    error: AppError | null;
  } | null>(null);
  // The last page that loaded stays on screen while the next one loads.
  const [shown, setShown] = useState<ResourcePage | null>(null);
  // Another page (the dashboard) can open a resource directly.
  const [selectedId, setSelectedId] = useState<string | null>(
    location.route === "resources" ? (location.section ?? null) : null,
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const text = search.trim() || undefined;
      setQuery((q) =>
        q.search === text ? q : { ...q, search: text, offset: 0 },
      );
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    queryResources(query).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setAnswered({ query, error: result.error });
        return;
      }
      const { items, total } = result.value;
      if (items.length === 0 && total > 0) {
        // The last item of the last page was deleted: go to the page before.
        const offset = Math.floor((total - 1) / PAGE_SIZE) * PAGE_SIZE;
        setQuery({ ...query, offset });
        return;
      }
      setShown(result.value);
      setAnswered({ query, error: null });
    });
    return () => {
      active = false;
    };
  }, [query]);

  const reload = () => setQuery((q) => ({ ...q }));
  const filter = (change: Partial<ResourceQuery>) =>
    setQuery((q) => ({ ...q, ...change, offset: 0 }));
  const clearFilters = () => {
    setSearch("");
    setQuery((q) => ({ ...firstPage, sort: q.sort }));
  };

  const loading = answered?.query !== query;
  const error = answered?.error ?? null;
  const filtered = Boolean(query.search || query.kind || query.language);
  const total = shown?.total ?? 0;

  if (selectedId) {
    return (
      <ResourceDetail
        id={selectedId}
        onBack={() => setSelectedId(null)}
        onDeleted={() => {
          setSelectedId(null);
          reload();
        }}
      />
    );
  }

  const renderCard = (item: ResourceSummary) => {
    const tile = resourceKindTile[item.kind];
    const byCreated =
      query.sort === "created-desc" || query.sort === "created-asc";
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
              <Badge variant="active">{labels.resourceKinds[item.kind]}</Badge>
              <Badge>{item.subject}</Badge>
            </span>
          </span>
          <span className={styles.cardTitle}>{item.title}</span>
          <span className={styles.cardFooter}>
            <span>
              {formatShortDate(
                byCreated ? item.createdAt : item.updatedAt,
                locale,
              )}
            </span>
            <Icon name="arrowRight" size={16} className={styles.cardArrow} />
          </span>
        </button>
      </li>
    );
  };

  let results: ReactNode;
  if (error && !loading) {
    results = (
      <ErrorState
        title={page.loadError}
        details={error.message}
        detailsLabel={m.states.errorDetails}
        action={<Button onClick={reload}>{page.retry}</Button>}
      />
    );
  } else if (!shown) {
    results = <LoadingState />;
  } else if (total === 0 && filtered) {
    results = (
      <EmptyState
        title={page.filters.noResults}
        body={page.filters.noResultsBody}
        action={<Button onClick={clearFilters}>{page.filters.reset}</Button>}
      />
    );
  } else if (total === 0) {
    results = (
      <EmptyState
        title={page.emptyTitle}
        body={page.emptyBody}
        action={
          <Button variant="primary" onClick={() => navigate("quizGenerator")}>
            {page.emptyAction}
          </Button>
        }
      />
    );
  } else if (query.sort === "updated-desc") {
    results = groupByDate(shown.items, new Date()).map(({ group, items }) => (
      <section
        key={group}
        className={styles.group}
        aria-labelledby={`group-${group}`}
      >
        <h2 id={`group-${group}`} className={styles.groupTitle}>
          <Icon name="clock" size={16} className={styles.groupIcon} />
          {page.groups[group]}
          <span className={styles.groupCount}>{items.length}</span>
        </h2>
        <ul className={styles.grid}>{items.map(renderCard)}</ul>
      </section>
    ));
  } else {
    results = <ul className={styles.grid}>{shown.items.map(renderCard)}</ul>;
  }

  return (
    <Page title={page.title} description={page.description}>
      {(total > 0 || filtered || search !== "") && (
        <div
          className={styles.filters}
          role="search"
          aria-label={page.filters.label}
        >
          <label className={styles.searchField}>
            {page.filters.search}
            <input
              type="search"
              className={styles.control}
              value={search}
              maxLength={SEARCH_MAX_LENGTH}
              placeholder={page.filters.searchPlaceholder}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className={styles.filterField}>
            {page.filters.kind}
            <select
              className={styles.control}
              value={query.kind ?? ""}
              onChange={(e) =>
                filter({ kind: (e.target.value || undefined) as ResourceKind })
              }
            >
              <option value="">{page.filters.allKinds}</option>
              {resourceKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {labels.resourceKinds[kind]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.filterField}>
            {page.filters.language}
            <select
              className={styles.control}
              value={query.language ?? ""}
              onChange={(e) =>
                filter({
                  language: (e.target.value || undefined) as OutputLanguage,
                })
              }
            >
              <option value="">{page.filters.allLanguages}</option>
              {outputLanguages.map((language) => (
                <option key={language} value={language}>
                  {labels.outputLanguages[language]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.filterField}>
            {page.filters.sort}
            <select
              className={styles.control}
              value={query.sort}
              onChange={(e) => filter({ sort: e.target.value as ResourceSort })}
            >
              {resourceSorts.map((sort) => (
                <option key={sort} value={sort}>
                  {page.filters.sorts[sort]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {shown && (total > 0 || filtered) && !(error && !loading) && (
        <p className={styles.resultCount} role="status">
          {format(page.filters.resultCount, {
            count: formatNumber(total, locale),
          })}
        </p>
      )}
      <div aria-busy={loading}>{results}</div>
      {total > PAGE_SIZE && (
        <nav className={styles.pagination} aria-label={page.pagination.label}>
          <Button
            disabled={loading || query.offset === 0}
            onClick={() =>
              setQuery((q) => ({ ...q, offset: q.offset - PAGE_SIZE }))
            }
          >
            {page.pagination.previous}
          </Button>
          <Button
            disabled={loading || query.offset + PAGE_SIZE >= total}
            onClick={() =>
              setQuery((q) => ({ ...q, offset: q.offset + PAGE_SIZE }))
            }
          >
            {page.pagination.next}
          </Button>
        </nav>
      )}
    </Page>
  );
}
