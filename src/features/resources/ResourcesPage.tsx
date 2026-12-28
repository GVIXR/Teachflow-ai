import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import {
  format,
  formatDate,
  formatNumber,
  useLocale,
  useMessages,
} from "../../i18n";
import { outputLanguages, type OutputLanguage } from "../../domain/education";
import {
  resourceSorts,
  type ResourceKind,
  type ResourceSort,
  type ResourceSummary,
} from "../../domain/resources";
import { toAppError, type AppError } from "../../domain/core/errors";
import { useNavigate, useNavigationIntent } from "../../lib/navigation";
import { queryResources } from "../../lib/storage";
import { ResourceDetail } from "./ResourceDetail";
import styles from "./ResourcesPage.module.css";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 250;
const DEFAULT_SORT: ResourceSort = "updated-desc";

type QueryState = {
  search: string;
  kind: ResourceKind | "";
  language: OutputLanguage | "";
  sort: ResourceSort;
  offset: number;
};

function sortLabel(
  sort: ResourceSort,
  filters: ReturnType<typeof useMessages>["pages"]["resources"]["filters"],
): string {
  const labels: Record<ResourceSort, string> = {
    "updated-desc": filters.updatedDesc,
    "updated-asc": filters.updatedAsc,
    "created-desc": filters.createdDesc,
    "created-asc": filters.createdAsc,
    "title-asc": filters.titleAsc,
    "title-desc": filters.titleDesc,
  };
  return labels[sort];
}

export function ResourcesPage() {
  const m = useMessages();
  const { locale } = useLocale();
  const page = m.pages.resources;
  const labels = m.labels;
  const navigate = useNavigate();
  const { intent, clearIntent } = useNavigationIntent();

  const [items, setItems] = useState<ResourceSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppError | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState<QueryState>({
    search: "",
    kind: "",
    language: "",
    sort: DEFAULT_SORT,
    offset: 0,
  });
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => intent?.resourceId ?? null,
  );

  useEffect(() => {
    if (intent?.resourceId) clearIntent();
  }, [intent, clearIntent]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const search = searchInput.trim();
      setQuery((current) =>
        current.search === search ? current : { ...current, search, offset: 0 },
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;

    const request = {
      limit: PAGE_SIZE,
      offset: query.offset,
      sort: query.sort,
      ...(query.search ? { search: query.search } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.language ? { language: query.language } : {}),
    };

    void Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setError(null);
        return queryResources(request);
      })
      .then((result) => {
        if (!active || !result) return;
        if (result.ok) {
          setItems(result.value.items);
          setTotal(result.value.total);
          if (
            result.value.items.length === 0 &&
            result.value.total > 0 &&
            query.offset >= result.value.total
          ) {
            setQuery((current) => ({
              ...current,
              offset:
                Math.floor((result.value.total - 1) / PAGE_SIZE) * PAGE_SIZE,
            }));
          }
        } else {
          setError(result.error);
          setItems([]);
          setTotal(0);
        }
        setLoading(false);
      })
      .catch((thrown: unknown) => {
        if (!active) return;
        setError(toAppError(thrown));
        setItems([]);
        setTotal(0);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, refreshKey]);

  const handleDeleted = () => {
    setSelectedId(null);
    setRefreshKey((key) => key + 1);
  };

  const resetFilters = () => {
    setSearchInput("");
    setQuery({
      search: "",
      kind: "",
      language: "",
      sort: DEFAULT_SORT,
      offset: 0,
    });
  };

  const hasFilters =
    query.search !== "" || query.kind !== "" || query.language !== "";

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
      <section className={styles.queryPanel} aria-label={page.filters.search}>
        <div className={styles.searchField}>
          <label htmlFor="resources-search" className={styles.label}>
            {page.filters.search}
          </label>
          <input
            id="resources-search"
            className={styles.input}
            type="search"
            maxLength={200}
            value={searchInput}
            placeholder={page.filters.searchPlaceholder}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </div>
        <div className={styles.selectField}>
          <label htmlFor="resources-kind" className={styles.label}>
            {page.filters.kind}
          </label>
          <select
            id="resources-kind"
            className={styles.select}
            value={query.kind}
            onChange={(event) =>
              setQuery((current) => ({
                ...current,
                kind: event.target.value as ResourceKind | "",
                offset: 0,
              }))
            }
          >
            <option value="">{page.filters.allKinds}</option>
            {Object.entries(labels.resourceKinds).map(([kind, label]) => (
              <option key={kind} value={kind}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.selectField}>
          <label htmlFor="resources-language" className={styles.label}>
            {page.filters.language}
          </label>
          <select
            id="resources-language"
            className={styles.select}
            value={query.language}
            onChange={(event) =>
              setQuery((current) => ({
                ...current,
                language: event.target.value as OutputLanguage | "",
                offset: 0,
              }))
            }
          >
            <option value="">{page.filters.allLanguages}</option>
            {outputLanguages.map((language) => (
              <option key={language} value={language}>
                {labels.outputLanguages[language]}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.selectField}>
          <label htmlFor="resources-sort" className={styles.label}>
            {page.filters.sort}
          </label>
          <select
            id="resources-sort"
            className={styles.select}
            value={query.sort}
            onChange={(event) =>
              setQuery((current) => ({
                ...current,
                sort: event.target.value as ResourceSort,
                offset: 0,
              }))
            }
          >
            {resourceSorts.map((sort) => (
              <option key={sort} value={sort}>
                {sortLabel(sort, page.filters)}
              </option>
            ))}
          </select>
        </div>
        {hasFilters && total > 0 && (
          <Button className={styles.reset} onClick={resetFilters}>
            {page.filters.reset}
          </Button>
        )}
      </section>

      {loading ? (
        <LoadingState label={page.loadingResults} />
      ) : error ? (
        <ErrorState
          title={page.loadError}
          details={error.message}
          detailsLabel={m.states.errorDetails}
          action={
            <Button onClick={() => setRefreshKey((key) => key + 1)}>
              {page.retry}
            </Button>
          }
        />
      ) : total === 0 && hasFilters ? (
        <EmptyState
          title={page.noResults}
          body={page.noResultsBody}
          action={<Button onClick={resetFilters}>{page.filters.reset}</Button>}
        />
      ) : total === 0 ? (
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
          <p className={styles.resultCount} role="status">
            {format(page.resultCount, {
              count: formatNumber(total, locale),
            })}
          </p>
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
                        date: formatDate(item.updatedAt, locale),
                      })}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {total > PAGE_SIZE && (
            <nav
              className={styles.pagination}
              aria-label={page.pagination.label}
            >
              <Button
                disabled={query.offset === 0}
                onClick={() =>
                  setQuery((current) => ({
                    ...current,
                    offset: Math.max(0, current.offset - PAGE_SIZE),
                  }))
                }
              >
                {page.pagination.previous}
              </Button>
              <Button
                disabled={query.offset + items.length >= total}
                onClick={() =>
                  setQuery((current) => ({
                    ...current,
                    offset: current.offset + PAGE_SIZE,
                  }))
                }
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
