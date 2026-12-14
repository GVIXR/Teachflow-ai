import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages } from "../../i18n";
import {
  generateProviderId,
  kindsForProtocol,
  providerProtocols,
  requiresCredential,
  validateProviderConfig,
  type ProviderConfig,
  type ProviderKind,
  type ProviderProtocol,
} from "../../domain/providers";
import type { FieldError } from "../../domain/core/validation";
import { deleteProvider, getProvider, saveProvider } from "../../lib/providers";
import styles from "./ProviderForm.module.css";

interface ProviderFormProps {
  mode: "add" | "edit";
  providerId?: string;
  activeProviderId: string | null;
  onSaved: () => void;
  onDeleted: (id: string) => void;
  onCancel: () => void;
  onSetActive: (id: string) => Promise<void>;
}

type FormPhase =
  | "loading"
  | "ready"
  | "load-error"
  | "saving"
  | "save-error"
  | "deleting"
  | "delete-error";

interface FormState {
  id: string;
  label: string;
  protocol: ProviderProtocol;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  credential: "none" | "stored";
}

function defaultFormState(): FormState {
  return {
    id: "",
    label: "",
    protocol: "openai",
    kind: "cloud",
    baseUrl: "",
    model: "",
    credential: "none",
  };
}

function fieldErrorCode(
  errors: FieldError[],
  field: string,
): string | undefined {
  return errors.find((e) => e.field === field)?.code;
}

export function ProviderForm({
  mode,
  providerId,
  activeProviderId,
  onSaved,
  onDeleted,
  onCancel,
  onSetActive,
}: ProviderFormProps) {
  const m = useMessages();
  const page = m.pages.aiProviders;
  const labels = m.labels;

  const [phase, setPhase] = useState<FormPhase>(
    mode === "edit" ? "loading" : "ready",
  );
  const [form, setForm] = useState<FormState>(defaultFormState);
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [settingActive, setSettingActive] = useState(false);

  const labelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode !== "edit" || !providerId) return;
    let active = true;
    getProvider(providerId).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setPhase("load-error");
        setErrorMessage(result.error.message);
        return;
      }
      if (!result.value) {
        setPhase("load-error");
        setErrorMessage(page.providerNotFound);
        return;
      }
      const p = result.value;
      setForm({
        id: p.id,
        label: p.label,
        protocol: p.protocol,
        kind: p.kind,
        baseUrl: p.baseUrl,
        model: p.model,
        credential: p.credential,
      });
      setPhase("ready");
    });
    return () => {
      active = false;
    };
  }, [mode, providerId, page.providerNotFound]);

  useEffect(() => {
    if (phase === "ready") {
      labelRef.current?.focus();
    }
  }, [phase]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "protocol") {
        const kinds = kindsForProtocol(value as ProviderProtocol);
        if (!kinds.includes(next.kind)) {
          next.kind = kinds[0];
        }
      }
      if (key === "label" && mode === "add") {
        next.id = generateProviderId(value as string);
      }
      return next;
    });
    setFieldErrors((prev) => prev.filter((e) => e.field !== key));
    if (phase === "save-error" || phase === "delete-error") {
      setPhase("ready");
      setErrorMessage(undefined);
    }
  };

  const availableKinds = kindsForProtocol(form.protocol);
  const isActive = form.id === activeProviderId;
  const needsCredential = requiresCredential(form as ProviderConfig);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors([]);

    const validated = validateProviderConfig(form);
    if (!validated.ok) {
      setFieldErrors(validated.error);
      return;
    }

    setPhase("saving");
    setErrorMessage(undefined);

    const result = await saveProvider(validated.value);
    if (!result.ok) {
      setPhase("save-error");
      setErrorMessage(result.error.message);
      return;
    }
    onSaved();
  };

  const handleDelete = async () => {
    if (!providerId) return;
    const confirmed = window.confirm(page.deleteConfirm);
    if (!confirmed) return;

    setPhase("deleting");
    setErrorMessage(undefined);

    const result = await deleteProvider(providerId);
    if (!result.ok) {
      setPhase("delete-error");
      setErrorMessage(result.error.message);
      return;
    }
    onDeleted(providerId);
  };

  const handleToggleActive = async () => {
    if (!form.id) return;
    setSettingActive(true);
    await onSetActive(form.id);
    setSettingActive(false);
  };

  if (phase === "loading") {
    return <LoadingState />;
  }

  if (phase === "load-error") {
    return (
      <ErrorState
        title={page.loadError}
        details={errorMessage}
        detailsLabel={m.states.errorDetails}
        action={<Button onClick={onCancel}>{page.cancel}</Button>}
      />
    );
  }

  const isBusy = phase === "saving" || phase === "deleting" || settingActive;

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <fieldset className={styles.section}>
        <legend className={styles.sectionTitle}>{page.sections.identity}</legend>

        <div className={styles.field}>
          <label htmlFor="pf-label" className={styles.label}>
            {page.fields.label}
          </label>
          <input
            ref={labelRef}
            id="pf-label"
            type="text"
            className={styles.input}
            value={form.label}
            maxLength={60}
            disabled={isBusy}
            aria-describedby={
              fieldErrorCode(fieldErrors, "label") ? "pf-label-err" : undefined
            }
            aria-invalid={!!fieldErrorCode(fieldErrors, "label")}
            onChange={(e) => update("label", e.target.value)}
          />
          {fieldErrorCode(fieldErrors, "label") && (
            <p id="pf-label-err" className={styles.fieldError}>
              {fieldErrorCode(fieldErrors, "label")}
            </p>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor="pf-protocol" className={styles.label}>
            {page.fields.protocol}
          </label>
          <select
            id="pf-protocol"
            className={styles.select}
            value={form.protocol}
            disabled={isBusy}
            onChange={(e) =>
              update("protocol", e.target.value as ProviderProtocol)
            }
          >
            {providerProtocols.map((p) => (
              <option key={p} value={p}>
                {labels.protocols[p]}
              </option>
            ))}
          </select>
        </div>

        {availableKinds.length > 1 && (
          <div className={styles.field}>
            <label htmlFor="pf-kind" className={styles.label}>
              {page.fields.kind}
            </label>
            <select
              id="pf-kind"
              className={styles.select}
              value={form.kind}
              disabled={isBusy}
              onChange={(e) => update("kind", e.target.value as ProviderKind)}
            >
              {availableKinds.map((k) => (
                <option key={k} value={k}>
                  {labels.providerKinds[k]}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={styles.field}>
          <label htmlFor="pf-url" className={styles.label}>
            {page.fields.baseUrl}
          </label>
          <input
            id="pf-url"
            type="url"
            className={styles.input}
            value={form.baseUrl}
            maxLength={300}
            disabled={isBusy}
            aria-describedby="pf-url-hint"
            aria-invalid={!!fieldErrorCode(fieldErrors, "baseUrl")}
            onChange={(e) => update("baseUrl", e.target.value)}
          />
          {fieldErrorCode(fieldErrors, "baseUrl") ? (
            <p id="pf-url-hint" className={styles.fieldError}>
              {fieldErrorCode(fieldErrors, "baseUrl") === "not_allowed" &&
              form.kind === "local"
                ? page.hints.baseUrlLocal
                : page.hints.baseUrlCloud}
            </p>
          ) : (
            <p id="pf-url-hint" className={styles.hint}>
              {form.kind === "cloud"
                ? page.hints.baseUrlCloud
                : page.hints.baseUrlLocal}
            </p>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor="pf-model" className={styles.label}>
            {page.fields.model}
          </label>
          <input
            id="pf-model"
            type="text"
            className={styles.input}
            value={form.model}
            maxLength={120}
            disabled={isBusy}
            aria-invalid={!!fieldErrorCode(fieldErrors, "model")}
            onChange={(e) => update("model", e.target.value)}
          />
          {fieldErrorCode(fieldErrors, "model") && (
            <p className={styles.fieldError}>
              {fieldErrorCode(fieldErrors, "model")}
            </p>
          )}
        </div>

        {form.id && (
          <div className={styles.field}>
            <span className={styles.label}>{page.fields.id}</span>
            <p className={styles.idDisplay}>{form.id}</p>
            <p className={styles.hint}>{page.hints.id}</p>
          </div>
        )}
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.sectionTitle}>{page.sections.credential}</legend>

        <div className={styles.credentialStatus}>
          {!needsCredential ? (
            <p className={styles.hint}>{page.credentialNotRequired}</p>
          ) : form.credential === "stored" ? (
            <p className={styles.credentialStored}>{page.credentialStored}</p>
          ) : (
            <p className={styles.credentialNone}>{page.credentialNone}</p>
          )}
        </div>

        {needsCredential && (
          <div className={styles.field}>
            <Button disabled title={page.addApiKeyHint}>
              {page.addApiKey}
            </Button>
            <p className={styles.hint}>{page.addApiKeyHint}</p>
          </div>
        )}

        <div className={styles.field}>
          <Button disabled title={page.testConnectionHint}>
            {page.testConnection}
          </Button>
          <p className={styles.hint}>{page.testConnectionHint}</p>
        </div>
      </fieldset>

      {mode === "edit" && form.id && (
        <fieldset className={styles.section}>
          <legend className={styles.sectionTitle}>{page.sections.activeProvider}</legend>
          <div className={styles.field}>
            <Button
              type="button"
              disabled={isBusy || settingActive}
              onClick={handleToggleActive}
              variant={isActive ? "primary" : "secondary"}
            >
              {isActive ? page.unsetActive : page.setActive}
            </Button>
            {isActive && <p className={styles.activeNote}>{page.active}</p>}
          </div>
        </fieldset>
      )}

      {(phase === "save-error" || phase === "delete-error") && errorMessage && (
        <p className={styles.saveError}>
          {phase === "delete-error" ? page.deleteError : page.saveError}
        </p>
      )}

      <div className={styles.actions}>
        <Button type="submit" variant="primary" disabled={isBusy}>
          {phase === "saving" ? page.saving : page.save}
        </Button>
        <Button type="button" disabled={isBusy} onClick={onCancel}>
          {page.cancel}
        </Button>
        {mode === "edit" && providerId && (
          <Button
            type="button"
            disabled={isBusy}
            className={styles.deleteButton}
            onClick={handleDelete}
          >
            {phase === "deleting" ? page.saving : page.deleteProvider}
          </Button>
        )}
      </div>
    </form>
  );
}
