import { useCallback, useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages } from "../../i18n";
import type { ProviderConfig } from "../../domain/providers";
import type { AppError } from "../../domain/core/errors";
import { listProviders } from "../../lib/providers";
import { loadPreferences, savePreferences } from "../../lib/storage";
import { ProviderForm } from "./ProviderForm";
import styles from "./AiProvidersPage.module.css";

type View = "list" | "add" | { edit: string };
type Phase = "loading" | "ready" | "error";

export function AiProvidersPage() {
  const m = useMessages();
  const page = m.pages.aiProviders;
  const labels = m.labels;

  const [view, setView] = useState<View>("list");
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<AppError | null>(null);
  const [activeProviderId, setActiveProviderId] = useState<string | null>(null);
  const [loadTrigger, setLoadTrigger] = useState(0);

  const load = useCallback(() => {
    setLoadTrigger((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([listProviders(), loadPreferences()]).then(
      ([provResult, prefsResult]) => {
        if (!active) return;
        if (!provResult.ok) {
          setError(provResult.error);
          setPhase("error");
          return;
        }
        setProviders(provResult.value);
        if (prefsResult.ok) {
          setActiveProviderId(prefsResult.value.activeProviderId);
        }
        setPhase("ready");
      },
    );
    return () => {
      active = false;
    };
  }, [loadTrigger]);

  const handleSaved = () => {
    setView("list");
    load();
  };

  const handleDeleted = async (deletedId: string) => {
    if (deletedId === activeProviderId) {
      const prefsResult = await loadPreferences();
      if (prefsResult.ok) {
        const saveResult = await savePreferences({
          ...prefsResult.value,
          activeProviderId: null,
        });
        if (saveResult.ok) {
          setActiveProviderId(null);
        }
      }
    }
    setView("list");
    load();
  };

  const handleSetActive = async (id: string) => {
    const prefsResult = await loadPreferences();
    if (!prefsResult.ok) return;
    const newId = id === activeProviderId ? null : id;
    const result = await savePreferences({
      ...prefsResult.value,
      activeProviderId: newId,
    });
    if (result.ok) setActiveProviderId(newId);
  };

  if (phase === "loading") {
    return (
      <Page title={page.title} description={page.description}>
        <LoadingState />
      </Page>
    );
  }

  if (phase === "error") {
    return (
      <Page title={page.title} description={page.description}>
        <ErrorState
          title={page.loadError}
          details={error?.message}
          detailsLabel={m.states.errorDetails}
          action={<Button onClick={() => load()}>{page.retry}</Button>}
        />
      </Page>
    );
  }

  if (view === "add") {
    return (
      <Page title={page.addProvider} description={page.description}>
        <ProviderForm
          mode="add"
          activeProviderId={activeProviderId}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
          onCancel={() => setView("list")}
          onSetActive={handleSetActive}
        />
      </Page>
    );
  }

  if (typeof view === "object" && "edit" in view) {
    return (
      <Page title={page.editProvider} description={page.description}>
        <ProviderForm
          mode="edit"
          providerId={view.edit}
          activeProviderId={activeProviderId}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
          onCancel={() => setView("list")}
          onSetActive={handleSetActive}
        />
      </Page>
    );
  }

  return (
    <Page title={page.title} description={page.description}>
      {providers.length === 0 ? (
        <EmptyState
          title={page.emptyTitle}
          body={page.emptyBody}
          action={
            <Button variant="primary" onClick={() => setView("add")}>
              {page.addProvider}
            </Button>
          }
        />
      ) : (
        <>
          <div className={styles.listHeader}>
            <Button variant="primary" onClick={() => setView("add")}>
              {page.addProvider}
            </Button>
          </div>
          <ul className={styles.list} role="list">
            {providers.map((p) => (
              <li key={p.id} className={styles.item}>
                <button
                  type="button"
                  className={styles.itemButton}
                  onClick={() => setView({ edit: p.id })}
                >
                  <div className={styles.itemMain}>
                    <span className={styles.itemLabel}>
                      {p.label}
                      {p.id === activeProviderId && (
                        <span className={styles.activeBadge}>
                          {page.active}
                        </span>
                      )}
                    </span>
                    <span className={styles.itemMeta}>
                      <span className={styles.badge}>
                        {labels.protocols[p.protocol]}
                      </span>
                      <span className={styles.badge}>
                        {labels.providerKinds[p.kind]}
                      </span>
                      <span>{p.model}</span>
                    </span>
                  </div>
                  <div className={styles.itemStatus}>
                    {p.kind === "cloud" ? (
                      <span
                        className={
                          p.credential === "stored"
                            ? styles.credentialStored
                            : styles.credentialNone
                        }
                      >
                        {p.credential === "stored"
                          ? page.credentialStored
                          : page.credentialNone}
                      </span>
                    ) : (
                      <span className={styles.credentialNeutral}>
                        {page.credentialNotRequired}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}
