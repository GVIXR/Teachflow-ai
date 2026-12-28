import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages } from "../../i18n";
import type { ProviderConfig } from "../../domain/providers";
import type { AppError } from "../../domain/core/errors";
import { listProviders } from "../../lib/providers";
import { loadPreferences, savePreferences } from "../../lib/storage";
import { AgentsSection } from "./AgentsSection";
import { McpSection } from "./McpSection";
import { ProviderForm } from "./ProviderForm";
import { Icon } from "../../components/ui/Icon";
import { ProviderCard } from "./ProviderCard";
import { WorkflowRouting } from "./WorkflowRouting";
import styles from "./AiServicesPanel.module.css";

type View = "list" | "add" | { edit: string };
type Phase = "loading" | "ready" | "error";

/**
 * Settings, AI services: providers (cloud and on this computer), which one
 * each plugin uses, agent apps, and the MCP server for Claude.
 */
export function AiServicesPanel() {
  const m = useMessages();
  const page = m.pages.aiProviders;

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

  /* ── Loading / Error ─────────────────────────────────────── */

  if (phase === "loading") {
    return <LoadingState />;
  }

  if (phase === "error") {
    return (
      <ErrorState
        title={page.loadError}
        details={error?.message}
        detailsLabel={m.states.errorDetails}
        action={<Button onClick={() => load()}>{page.retry}</Button>}
      />
    );
  }

  /* ── Add / Edit forms ────────────────────────────────────── */

  if (view !== "list") {
    const editing = typeof view === "object" ? view.edit : null;
    return (
      <div className={styles.formView}>
        <button
          type="button"
          className={styles.back}
          onClick={() => setView("list")}
        >
          <Icon name="arrowLeft" size={16} />
          {page.back}
        </button>
        <h2 className={styles.formTitle}>
          {editing ? page.editProvider : page.addProvider}
        </h2>
        {editing ? (
          <ProviderForm
            mode="edit"
            providerId={editing}
            activeProviderId={activeProviderId}
            onSaved={handleSaved}
            onDeleted={handleDeleted}
            onCancel={() => setView("list")}
            onSetActive={handleSetActive}
          />
        ) : (
          <ProviderForm
            mode="add"
            activeProviderId={activeProviderId}
            onSaved={handleSaved}
            onDeleted={handleDeleted}
            onCancel={() => setView("list")}
            onSetActive={handleSetActive}
          />
        )}
      </div>
    );
  }

  /* ── List view ───────────────────────────────────────────── */

  const groups = [
    {
      kind: "cloud" as const,
      title: page.cloudTitle,
      hint: page.cloudHint,
      items: providers.filter((p) => p.kind === "cloud"),
    },
    {
      kind: "local" as const,
      title: page.localTitle,
      hint: page.localHint,
      items: providers.filter((p) => p.kind === "local"),
    },
  ].filter((group) => group.items.length > 0);

  return (
    <>
      <AgentsSection />
      <McpSection />

      <details
        className={styles.advanced}
        open={providers.length > 0 ? true : undefined}
      >
        <summary className={styles.advancedSummary}>
          <span>
            <span className={styles.advancedTitle}>{page.advancedTitle}</span>
            <span className={styles.advancedHint}>{page.advancedSummary}</span>
          </span>
          <Icon
            name="chevronRight"
            size={18}
            className={styles.advancedChevron}
          />
        </summary>
        <div className={styles.advancedBody}>
          <section className={styles.section} aria-labelledby="providers-title">
            <div className={styles.sectionHeader}>
              <div>
                <h2 id="providers-title" className={styles.sectionTitle}>
                  {page.title}
                </h2>
                <p className={styles.sectionBody}>{page.description}</p>
              </div>
              {providers.length > 0 && (
                <Button variant="primary" onClick={() => setView("add")}>
                  <Icon name="plus" size={18} />
                  {page.addProvider}
                </Button>
              )}
            </div>

            {providers.length === 0 ? (
              <EmptyState
                title={page.emptyTitle}
                body={page.emptyBody}
                action={
                  <Button variant="primary" onClick={() => setView("add")}>
                    <Icon name="plus" size={18} />
                    {page.addProvider}
                  </Button>
                }
              />
            ) : (
              groups.map((group) => (
                <div key={group.kind} className={styles.group}>
                  <h3 className={styles.groupTitle}>
                    <Icon
                      name={group.kind === "cloud" ? "cloud" : "laptop"}
                      size={16}
                    />
                    {group.title}
                    <span className={styles.groupHint}>{group.hint}</span>
                  </h3>
                  <ul className={styles.list}>
                    {group.items.map((p) => (
                      <li key={p.id}>
                        <ProviderCard
                          provider={p}
                          isActive={p.id === activeProviderId}
                          onEdit={() => setView({ edit: p.id })}
                          onSetActive={() => handleSetActive(p.id)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>

          {providers.length > 0 && (
            <WorkflowRouting
              providers={providers}
              activeProviderId={activeProviderId}
            />
          )}
        </div>
      </details>
    </>
  );
}
