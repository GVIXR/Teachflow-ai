import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { useMessages } from "../../i18n";
import type { UserPreferences } from "../../domain/preferences";
import type { ProviderConfig } from "../../domain/providers";
import { resolveWorkflowRoute, type WorkflowRoute } from "../../domain/routing";
import type { WorkflowId } from "../../domain/workflow/definition";
import { loadPreferences, savePreferences } from "../../lib/storage";
import styles from "./Integrations.module.css";

type Phase = "loading" | "ready" | "saving" | "saved" | "error";

const workflowId: WorkflowId = "quiz-generator";
const noRoute: WorkflowRoute = { providerId: null, fallbackProviderId: null };

/**
 * Which provider each plugin uses, and its fallback. Saves only the routing,
 * on top of freshly loaded preferences, so it never undoes a change made
 * elsewhere (such as the theme or the active provider).
 */
export function WorkflowRouting({
  providers,
  activeProviderId,
}: {
  providers: ProviderConfig[];
  activeProviderId: string | null;
}) {
  const m = useMessages();
  const t = m.pages.settings.workflowRouting;
  const settings = m.pages.settings;

  const [phase, setPhase] = useState<Phase>("loading");
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [route, setRoute] = useState<WorkflowRoute>(noRoute);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => {
    let active = true;
    loadPreferences().then((result) => {
      if (!active) return;
      if (result.ok) {
        setPrefs(result.value);
        setRoute(result.value.workflowRouting[workflowId] ?? noRoute);
        setPhase("ready");
      } else {
        setPhase("error");
      }
    });
    return () => {
      active = false;
      clearTimeout(savedTimer.current);
    };
  }, []);

  if (!prefs) return null;

  const update = (patch: Partial<WorkflowRoute>) => {
    setRoute((prev) => ({ ...prev, ...patch }));
    setPhase((p) => (p === "saved" || p === "error" ? "ready" : p));
  };

  const save = async () => {
    setPhase("saving");
    const fresh = await loadPreferences();
    if (!fresh.ok) {
      setPhase("error");
      return;
    }
    const next = {
      ...fresh.value,
      workflowRouting: { ...fresh.value.workflowRouting, [workflowId]: route },
    };
    const result = await savePreferences(next);
    if (result.ok) {
      setPrefs(next);
      setPhase("saved");
      clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => {
        setPhase((p) => (p === "saved" ? "ready" : p));
      }, 2500);
    } else {
      setPhase("error");
    }
  };

  const resolved = resolveWorkflowRoute(
    workflowId,
    {
      activeProviderId,
      workflowRouting: { ...prefs.workflowRouting, [workflowId]: route },
    },
    providers,
  );
  const primaryId = route.providerId ?? activeProviderId;
  const primaryProvider = primaryId
    ? providers.find((p) => p.id === primaryId)
    : undefined;
  const fallbackProvider = route.fallbackProviderId
    ? providers.find((p) => p.id === route.fallbackProviderId)
    : undefined;
  const activeLabel = activeProviderId
    ? (providers.find((p) => p.id === activeProviderId)?.label ??
      activeProviderId)
    : null;
  const localToCloud =
    primaryProvider?.kind === "local" && fallbackProvider?.kind === "cloud";

  return (
    <section className={styles.section} aria-labelledby="routing-title">
      <div className={styles.sectionHeader}>
        <div>
          <h2 id="routing-title" className={styles.sectionTitle}>
            {t.title}
          </h2>
          <p className={styles.sectionBody}>{t.description}</p>
        </div>
      </div>

      <form
        className={styles.card}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h3 className={styles.cardTitleRow}>
          <span className={styles.cardTitle}>{t.workflowLabel}</span>
        </h3>

        <div className={styles.routingFields}>
          <div className={styles.field}>
            <label htmlFor="routing-quiz-primary" className={styles.label}>
              {t.primaryLabel}
            </label>
            {resolved.primaryStale && (
              <p className={styles.warning}>{t.staleWarning}</p>
            )}
            <select
              id="routing-quiz-primary"
              className={styles.input}
              value={route.providerId ?? ""}
              onChange={(e) => update({ providerId: e.target.value || null })}
            >
              <option value="">
                {t.globalDefault}
                {activeLabel ? ` (${activeLabel})` : ""}
              </option>
              {providers.map((pv) => (
                <option key={pv.id} value={pv.id}>
                  {pv.label} ({m.labels.providerKinds[pv.kind]})
                </option>
              ))}
            </select>
            <p className={styles.hint}>{t.primaryHint}</p>
          </div>

          <div className={styles.field}>
            <label htmlFor="routing-quiz-fallback" className={styles.label}>
              {t.fallbackLabel}
            </label>
            {resolved.fallbackStale && (
              <p className={styles.warning}>{t.staleWarning}</p>
            )}
            {route.fallbackProviderId &&
              route.fallbackProviderId === primaryId && (
                <p className={styles.warning}>{t.samePrimaryFallbackWarning}</p>
              )}
            {localToCloud && (
              <p className={styles.warning} role="note">
                {t.localToCloudWarning}
              </p>
            )}
            <select
              id="routing-quiz-fallback"
              className={styles.input}
              value={route.fallbackProviderId ?? ""}
              onChange={(e) =>
                update({ fallbackProviderId: e.target.value || null })
              }
            >
              <option value="">{t.noFallback}</option>
              {providers
                .filter((pv) => pv.id !== primaryId)
                .map((pv) => (
                  <option key={pv.id} value={pv.id}>
                    {pv.label} ({m.labels.providerKinds[pv.kind]})
                  </option>
                ))}
            </select>
            <p className={styles.hint}>{t.fallbackHint}</p>
          </div>
        </div>

        <div className={styles.actions}>
          <Button
            type="submit"
            variant="primary"
            disabled={phase === "saving" || phase === "loading"}
          >
            {phase === "saving" ? settings.saving : settings.save}
          </Button>
          {phase === "saved" && (
            <p className={styles.ok} role="status">
              {settings.routingSaved}
            </p>
          )}
          {phase === "error" && (
            <p className={styles.error} role="alert">
              {settings.saveError}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
