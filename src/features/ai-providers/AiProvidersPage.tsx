import { useCallback, useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages } from "../../i18n";
import type { ProviderConfig } from "../../domain/providers";
import type { AppError } from "../../domain/core/errors";
import {
  useNavigationIntent,
  type NavigationIntent,
} from "../../lib/navigation";
import { listProviders } from "../../lib/providers";
import { loadPreferences, savePreferences } from "../../lib/storage";
import { ProviderForm } from "./ProviderForm";
import { HubStats } from "./HubStats";
import { ProviderCard } from "./ProviderCard";
import styles from "./AiProvidersPage.module.css";

type View = "list" | "add" | { edit: string };
type Phase = "loading" | "ready" | "error";

export function AiProvidersPage() {
  const m = useMessages();
  const page = m.pages.aiProviders;
  const { intent, clearIntent } = useNavigationIntent();

  const [initialPreset, setInitialPreset] = useState<
    NavigationIntent["addProviderPreset"] | undefined
  >(() => intent?.addProviderPreset);
  const [view, setView] = useState<View>(() =>
    intent?.addProviderPreset ? "add" : "list",
  );
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<AppError | null>(null);
  const [activeProviderId, setActiveProviderId] = useState<string | null>(null);
  const [activeError, setActiveError] = useState(false);
  const [updatingActiveId, setUpdatingActiveId] = useState<string | null>(null);
  const [loadTrigger, setLoadTrigger] = useState(0);

  useEffect(() => {
    if (intent?.addProviderPreset) {
      clearIntent();
    }
  }, [intent, clearIntent]);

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
    setInitialPreset(undefined);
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
    setActiveError(false);
    setUpdatingActiveId(id);
    const prefsResult = await loadPreferences();
    if (!prefsResult.ok) {
      setUpdatingActiveId(null);
      setActiveError(true);
      return;
    }
    const newId = id === activeProviderId ? null : id;
    const result = await savePreferences({
      ...prefsResult.value,
      activeProviderId: newId,
    });
    setUpdatingActiveId(null);
    if (result.ok) {
      setActiveProviderId(newId);
    } else {
      setActiveError(true);
    }
  };

  /* ── Loading / Error ─────────────────────────────────────── */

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

  /* ── Add / Edit forms ────────────────────────────────────── */

  if (view === "add") {
    return (
      <Page title={page.addProvider} description={page.description}>
        <ProviderForm
          mode="add"
          activeProviderId={activeProviderId}
          initialPreset={initialPreset}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
          onCancel={() => {
            setInitialPreset(undefined);
            setView("list");
          }}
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

  /* ── Hub list view ───────────────────────────────────────── */

  return (
    <Page title={page.title} description={page.description}>
      {/* Page-level header with Add button */}
      <div className={styles.hubHeader}>
        <Button variant="primary" onClick={() => setView("add")}>
          {page.addProvider}
        </Button>
      </div>

      {activeError && (
        <p className={styles.activeError} role="alert">
          {page.setActiveError}
        </p>
      )}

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
          {/* Stats overview */}
          <HubStats providers={providers} activeProviderId={activeProviderId} />

          {/* Provider cards grid */}
          <div className={styles.cardGrid} role="list">
            {providers.map((p) => (
              <div key={p.id} role="listitem">
                <ProviderCard
                  provider={p}
                  isActive={p.id === activeProviderId}
                  updatingActive={updatingActiveId === p.id}
                  onEdit={() => setView({ edit: p.id })}
                  onSetActive={() => handleSetActive(p.id)}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
