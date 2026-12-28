import { useEffect, useRef, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages, useLocale } from "../../i18n";
import {
  educationLevels,
  outputLanguages,
  type EducationLevel,
  type OutputLanguage,
} from "../../domain/education";
import {
  uiLocales,
  type UiLocale,
  type UserPreferences,
} from "../../domain/preferences";
import type { AppError } from "../../domain/core/errors";
import { loadPreferences, savePreferences } from "../../lib/storage";
import { listProviders } from "../../lib/providers";
import type { ProviderConfig } from "../../domain/providers";
import { resolveWorkflowRoute, type WorkflowRoute } from "../../domain/routing";
import type { WorkflowId } from "../../domain/workflow/definition";
import styles from "./SettingsPage.module.css";

type Phase =
  "loading" | "ready" | "saving" | "saved" | "load-error" | "save-error";

export function SettingsPage() {
  const m = useMessages();
  const {
    locale,
    setLocale,
    loadError: localeLoadError,
    saveError: localeSaveError,
  } = useLocale();
  const page = m.pages.settings;
  const labels = m.labels;

  const [phase, setPhase] = useState<Phase>("loading");
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => {
    let active = true;
    Promise.all([loadPreferences(), listProviders()]).then(
      ([prefsResult, providersResult]) => {
        if (!active) return;
        if (prefsResult.ok) {
          setPrefs(prefsResult.value);
        } else {
          setError(prefsResult.error);
          setPhase("load-error");
          return;
        }
        if (providersResult.ok) {
          setProviders(providersResult.value);
        }
        setPhase("ready");
      },
    );
    return () => {
      active = false;
      clearTimeout(savedTimer.current);
    };
  }, []);

  const retry = async () => {
    setPhase("loading");
    setError(null);
    const [prefsResult, providersResult] = await Promise.all([
      loadPreferences(),
      listProviders(),
    ]);
    if (prefsResult.ok) {
      setPrefs(prefsResult.value);
      if (providersResult.ok) setProviders(providersResult.value);
      setPhase("ready");
    } else {
      setError(prefsResult.error);
      setPhase("load-error");
    }
  };

  const save = async () => {
    if (!prefs) return;
    setPhase("saving");
    setError(null);
    const result = await savePreferences(prefs);
    if (result.ok) {
      setPhase("saved");
      clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => {
        setPhase((p) => (p === "saved" ? "ready" : p));
      }, 2500);
    } else {
      setError(result.error);
      setPhase("save-error");
    }
  };

  const update = <K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K],
  ) => {
    setPrefs((prev) => (prev ? { ...prev, [key]: value } : prev));
    setPhase((p) => (p === "saved" || p === "save-error" ? "ready" : p));
  };

  if (phase === "loading") {
    return (
      <Page title={page.title} description={page.description}>
        <LoadingState />
      </Page>
    );
  }

  if (phase === "load-error") {
    return (
      <Page title={page.title} description={page.description}>
        <ErrorState
          title={page.loadError}
          details={error?.message}
          detailsLabel={m.states.errorDetails}
          action={<Button onClick={retry}>{page.retry}</Button>}
        />
      </Page>
    );
  }

  const p = prefs!;

  const updateRoute = (
    workflowId: WorkflowId,
    patch: Partial<WorkflowRoute>,
  ) => {
    setPrefs((prev) => {
      if (!prev) return prev;
      const existing = prev.workflowRouting[workflowId] ?? {
        providerId: null,
        fallbackProviderId: null,
      };
      return {
        ...prev,
        workflowRouting: {
          ...prev.workflowRouting,
          [workflowId]: { ...existing, ...patch },
        },
      };
    });
    setPhase((ph) => (ph === "saved" || ph === "save-error" ? "ready" : ph));
  };

  const changeLocale = async (next: UiLocale) => {
    if (!prefs) return;
    const previous = locale;
    setPrefs((current) => (current ? { ...current, uiLocale: next } : current));
    const saved = await setLocale(next);
    if (!saved) {
      setPrefs((current) =>
        current ? { ...current, uiLocale: previous } : current,
      );
    }
  };

  return (
    <Page title={page.title} description={page.description}>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <fieldset className={styles.section}>
          <legend className={styles.sectionTitle}>
            {page.sections.defaults}
          </legend>

          <div className={styles.field}>
            <label htmlFor="outputLanguage" className={styles.label}>
              {page.fields.defaultOutputLanguage.label}
            </label>
            <select
              id="outputLanguage"
              className={styles.select}
              value={p.defaultOutputLanguage}
              onChange={(e) =>
                update(
                  "defaultOutputLanguage",
                  e.target.value as OutputLanguage,
                )
              }
            >
              {outputLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {labels.outputLanguages[lang]}
                </option>
              ))}
            </select>
            <p className={styles.hint}>
              {page.fields.defaultOutputLanguage.description}
            </p>
          </div>

          <div className={styles.field}>
            <label htmlFor="educationLevel" className={styles.label}>
              {page.fields.defaultEducationLevel.label}
            </label>
            <select
              id="educationLevel"
              className={styles.select}
              value={p.defaultEducationLevel ?? ""}
              onChange={(e) =>
                update(
                  "defaultEducationLevel",
                  e.target.value === ""
                    ? null
                    : (e.target.value as EducationLevel),
                )
              }
            >
              <option value="">{page.fields.defaultEducationLevel.none}</option>
              {educationLevels.map((level) => (
                <option key={level} value={level}>
                  {labels.educationLevels[level]}
                </option>
              ))}
            </select>
            <p className={styles.hint}>
              {page.fields.defaultEducationLevel.description}
            </p>
          </div>
        </fieldset>

        <fieldset className={styles.section}>
          <legend className={styles.sectionTitle}>
            {page.sections.interface}
          </legend>

          <div className={styles.field}>
            <label htmlFor="uiLocale" className={styles.label}>
              {page.fields.uiLocale.label}
            </label>
            <select
              id="uiLocale"
              className={styles.select}
              value={locale}
              disabled={uiLocales.length <= 1}
              onChange={(e) => {
                void changeLocale(e.target.value as UiLocale);
              }}
            >
              {uiLocales.map((locale) => (
                <option key={locale} value={locale}>
                  {labels.outputLanguages[locale]}
                </option>
              ))}
            </select>
            <p className={styles.hint}>{page.fields.uiLocale.description}</p>
            {localeLoadError && (
              <p className={styles.saveError} role="alert">
                {page.loadError}
              </p>
            )}
            {localeSaveError && (
              <p className={styles.saveError} role="alert">
                {page.saveError}
              </p>
            )}
          </div>
        </fieldset>

        <fieldset className={styles.section}>
          <legend className={styles.sectionTitle}>
            {page.workflowRouting.title}
          </legend>
          <p className={styles.sectionDescription}>
            {page.workflowRouting.description}
          </p>

          {(() => {
            const workflowId: WorkflowId = "quiz-generator";
            const route = p.workflowRouting[workflowId] ?? {
              providerId: null,
              fallbackProviderId: null,
            };
            const resolved = resolveWorkflowRoute(workflowId, p, providers);

            return (
              <div className={styles.routeBlock}>
                <h3 className={styles.routeTitle}>
                  {page.workflowRouting.workflowLabel}
                </h3>

                <div className={styles.field}>
                  <label
                    htmlFor="routing-quiz-primary"
                    className={styles.label}
                  >
                    {page.workflowRouting.primaryLabel}
                  </label>
                  {resolved.primaryStale && (
                    <p className={styles.staleWarning}>
                      {page.workflowRouting.staleWarning}
                    </p>
                  )}
                  <select
                    id="routing-quiz-primary"
                    className={styles.select}
                    value={route.providerId ?? ""}
                    onChange={(e) =>
                      updateRoute(workflowId, {
                        providerId: e.target.value || null,
                      })
                    }
                  >
                    <option value="">
                      {page.workflowRouting.globalDefault}
                      {p.activeProviderId
                        ? ` (${providers.find((pv) => pv.id === p.activeProviderId)?.label ?? p.activeProviderId})`
                        : ""}
                    </option>
                    {providers.map((pv) => (
                      <option key={pv.id} value={pv.id}>
                        {pv.label}
                      </option>
                    ))}
                  </select>
                  <p className={styles.hint}>
                    {page.workflowRouting.primaryHint}
                  </p>
                </div>

                <div className={styles.field}>
                  <label
                    htmlFor="routing-quiz-fallback"
                    className={styles.label}
                  >
                    {page.workflowRouting.fallbackLabel}
                  </label>
                  {resolved.fallbackStale && (
                    <p className={styles.staleWarning}>
                      {page.workflowRouting.staleWarning}
                    </p>
                  )}
                  {route.fallbackProviderId &&
                    route.fallbackProviderId ===
                      (route.providerId ?? p.activeProviderId) && (
                      <p className={styles.staleWarning}>
                        {page.workflowRouting.samePrimaryFallbackWarning}
                      </p>
                    )}
                  <select
                    id="routing-quiz-fallback"
                    className={styles.select}
                    value={route.fallbackProviderId ?? ""}
                    onChange={(e) =>
                      updateRoute(workflowId, {
                        fallbackProviderId: e.target.value || null,
                      })
                    }
                  >
                    <option value="">{page.workflowRouting.noFallback}</option>
                    {providers
                      .filter(
                        (pv) =>
                          pv.id !== (route.providerId ?? p.activeProviderId),
                      )
                      .map((pv) => (
                        <option key={pv.id} value={pv.id}>
                          {pv.label}
                        </option>
                      ))}
                  </select>
                  <p className={styles.hint}>
                    {page.workflowRouting.fallbackHint}
                  </p>
                </div>
              </div>
            );
          })()}
        </fieldset>

        <div className={styles.actions}>
          <Button type="submit" variant="primary" disabled={phase === "saving"}>
            {phase === "saving" ? page.saving : page.save}
          </Button>

          {phase === "saved" && (
            <p className={styles.success} role="status">
              {page.saved}
            </p>
          )}

          {phase === "save-error" && (
            <p className={styles.saveError} role="alert">
              {page.saveError}
            </p>
          )}
        </div>
      </form>
    </Page>
  );
}
