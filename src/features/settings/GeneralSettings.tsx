import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { ThemeSwitch } from "../../components/ui/ThemeToggle";
import { useMessages } from "../../i18n";
import {
  educationLevels,
  outputLanguages,
  type EducationLevel,
  type OutputLanguage,
} from "../../domain/education";
import { uiLocales, type UserPreferences } from "../../domain/preferences";
import type { AppError } from "../../domain/core/errors";
import { loadPreferences, savePreferences } from "../../lib/storage";
import styles from "./SettingsPage.module.css";

type Phase =
  "loading" | "ready" | "saving" | "saved" | "load-error" | "save-error";

/** The fields this form owns; everything else is saved elsewhere. */
type GeneralFields = Pick<
  UserPreferences,
  "defaultOutputLanguage" | "defaultEducationLevel" | "uiLocale"
>;

export function GeneralSettings() {
  const m = useMessages();
  const page = m.pages.settings;
  const labels = m.labels;

  const [phase, setPhase] = useState<Phase>("loading");
  const [fields, setFields] = useState<GeneralFields | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const applyLoaded = (result: Awaited<ReturnType<typeof loadPreferences>>) => {
    if (result.ok) {
      const { defaultOutputLanguage, defaultEducationLevel, uiLocale } =
        result.value;
      setFields({ defaultOutputLanguage, defaultEducationLevel, uiLocale });
      setPhase("ready");
    } else {
      setError(result.error);
      setPhase("load-error");
    }
  };

  useEffect(() => {
    let active = true;
    loadPreferences().then((result) => {
      if (active) applyLoaded(result);
    });
    return () => {
      active = false;
      clearTimeout(savedTimer.current);
    };
  }, []);

  // Merge into freshly loaded preferences: the theme, the active provider
  // and routing may have changed since this form loaded.
  const save = async () => {
    if (!fields) return;
    setPhase("saving");
    setError(null);
    const fresh = await loadPreferences();
    const result = fresh.ok
      ? await savePreferences({ ...fresh.value, ...fields })
      : fresh;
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

  const update = <K extends keyof GeneralFields>(
    key: K,
    value: GeneralFields[K],
  ) => {
    setFields((prev) => (prev ? { ...prev, [key]: value } : prev));
    setPhase((p) => (p === "saved" || p === "save-error" ? "ready" : p));
  };

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-labelledby="appearance-title">
        <div className={styles.cardRow}>
          <div>
            <h2 id="appearance-title" className={styles.cardTitle}>
              {page.appearance.title}
            </h2>
            <p className={styles.cardDescription}>
              {page.appearance.description}
            </p>
          </div>
          <ThemeSwitch labelledBy="appearance-title" />
        </div>
      </section>

      {phase === "loading" && <LoadingState />}

      {phase === "load-error" && (
        <ErrorState
          title={page.loadError}
          details={error?.message}
          detailsLabel={m.states.errorDetails}
          action={
            <Button
              onClick={() => {
                setPhase("loading");
                loadPreferences().then(applyLoaded);
              }}
            >
              {page.retry}
            </Button>
          }
        />
      )}

      {fields && phase !== "loading" && phase !== "load-error" && (
        <form
          className={styles.card}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <fieldset className={styles.section}>
            <legend className={styles.cardTitle}>
              {page.sections.defaults}
            </legend>

            <div className={styles.fieldGrid}>
              <div className={styles.field}>
                <label htmlFor="outputLanguage" className={styles.label}>
                  {page.fields.defaultOutputLanguage.label}
                </label>
                <select
                  id="outputLanguage"
                  className={styles.select}
                  value={fields.defaultOutputLanguage}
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
                  value={fields.defaultEducationLevel ?? ""}
                  onChange={(e) =>
                    update(
                      "defaultEducationLevel",
                      e.target.value === ""
                        ? null
                        : (e.target.value as EducationLevel),
                    )
                  }
                >
                  <option value="">
                    {page.fields.defaultEducationLevel.none}
                  </option>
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
            </div>
          </fieldset>

          <fieldset className={styles.section}>
            <legend className={styles.cardTitle}>
              {page.sections.interface}
            </legend>

            <div className={styles.fieldGrid}>
              <div className={styles.field}>
                {uiLocales.length <= 1 ? (
                  <>
                    <span className={styles.label}>
                      {page.fields.uiLocale.label}
                    </span>
                    <p className={styles.hint}>
                      {labels.outputLanguages[fields.uiLocale]} —{" "}
                      {page.fields.uiLocale.description}
                    </p>
                  </>
                ) : (
                  <>
                    <label htmlFor="uiLocale" className={styles.label}>
                      {page.fields.uiLocale.label}
                    </label>
                    <select
                      id="uiLocale"
                      className={styles.select}
                      value={fields.uiLocale}
                      onChange={(e) =>
                        update(
                          "uiLocale",
                          e.target.value as typeof fields.uiLocale,
                        )
                      }
                    >
                      {uiLocales.map((locale) => (
                        <option key={locale} value={locale}>
                          {labels.outputLanguages[locale]}
                        </option>
                      ))}
                    </select>
                    <p className={styles.hint}>
                      {page.fields.uiLocale.description}
                    </p>
                  </>
                )}
              </div>
            </div>
          </fieldset>

          <div className={styles.actions}>
            <Button
              type="submit"
              variant="primary"
              disabled={phase === "saving"}
            >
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
      )}
    </div>
  );
}
