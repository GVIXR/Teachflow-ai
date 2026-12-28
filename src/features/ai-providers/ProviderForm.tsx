import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { formatFieldError, useMessages, type Messages } from "../../i18n";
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
import {
  deleteProvider,
  deleteProviderCredential,
  getProvider,
  saveProvider,
  setProviderCredential,
} from "../../lib/providers";
import { ModelSelector } from "./ModelSelector";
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

type CredPhase = "idle" | "entering" | "saving" | "removing";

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

function fieldErrorMessage(
  errors: FieldError[],
  field: string,
  messages: Messages,
): string | undefined {
  const err = errors.find((e) => e.field === field);
  return err ? formatFieldError(err, messages) : undefined;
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
  const [credPhase, setCredPhase] = useState<CredPhase>("idle");
  const [credError, setCredError] = useState<string | undefined>();
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingRemoveKey, setConfirmingRemoveKey] = useState(false);

  const labelRef = useRef<HTMLInputElement>(null);
  const apiKeyRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    if (credPhase === "entering") {
      apiKeyRef.current?.focus();
    }
  }, [credPhase]);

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
    if (mode === "edit" && needsCredential && form.credential === "stored") {
      // Rust drops the key when the destination changes: say so here instead
      // of closing and letting the next request fail.
      const saved = await getProvider(validated.value.id);
      if (saved.ok && saved.value?.credential === "none") {
        setForm((prev) => ({ ...prev, credential: "none" }));
        setPhase("ready");
        setCredError(page.apiKeyCleared);
        return;
      }
    }
    onSaved();
  };

  const handleDelete = async () => {
    if (!providerId) return;
    setConfirmingDelete(false);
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

  const handleAddKey = () => {
    setApiKeyInput("");
    setCredError(undefined);
    setCredPhase("entering");
  };

  const handleSaveKey = async () => {
    if (!form.id) return;
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setCredError(page.apiKeySaveError);
      return;
    }
    setCredPhase("saving");
    setCredError(undefined);
    const result = await setProviderCredential(form.id, trimmed);
    if (!result.ok) {
      setCredPhase("entering");
      setCredError(
        result.error.code === "credential_unavailable"
          ? page.credentialUnavailable
          : page.apiKeySaveError,
      );
      return;
    }
    setApiKeyInput("");
    setForm((prev) => ({ ...prev, credential: "stored" }));
    setCredPhase("idle");
  };

  const handleRemoveKey = async () => {
    if (!form.id) return;
    setConfirmingRemoveKey(false);
    setCredPhase("removing");
    setCredError(undefined);
    const result = await deleteProviderCredential(form.id);
    if (!result.ok) {
      setCredPhase("idle");
      setCredError(page.apiKeyRemoveError);
      return;
    }
    setForm((prev) => ({ ...prev, credential: "none" }));
    setCredPhase("idle");
  };

  const handleCancelKey = () => {
    setApiKeyInput("");
    setCredError(undefined);
    setCredPhase("idle");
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

  const isBusy =
    phase === "saving" ||
    phase === "deleting" ||
    settingActive ||
    credPhase === "saving" ||
    credPhase === "removing";

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <fieldset className={styles.section}>
        <legend className={styles.sectionTitle}>
          {page.sections.identity}
        </legend>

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
              fieldErrorMessage(fieldErrors, "label", m)
                ? "pf-label-err"
                : undefined
            }
            aria-invalid={!!fieldErrorMessage(fieldErrors, "label", m)}
            onChange={(e) => update("label", e.target.value)}
          />
          {fieldErrorMessage(fieldErrors, "label", m) && (
            <p id="pf-label-err" className={styles.fieldError} role="alert">
              {fieldErrorMessage(fieldErrors, "label", m)}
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
          {form.protocol === "gemini" && (
            <p className={styles.geminiWarning}>
              {page.hints.geminiProtocolWarning}
            </p>
          )}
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
            aria-invalid={!!fieldErrorMessage(fieldErrors, "baseUrl", m)}
            onChange={(e) => update("baseUrl", e.target.value)}
          />
          {fieldErrorMessage(fieldErrors, "baseUrl", m) ? (
            <p id="pf-url-hint" className={styles.fieldError} role="alert">
              {fieldErrorMessage(fieldErrors, "baseUrl", m)}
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
          <ModelSelector
            protocol={form.protocol}
            baseUrl={form.baseUrl}
            value={form.model}
            onChange={(model) => update("model", model)}
            fieldError={fieldErrorMessage(fieldErrors, "model", m)}
            disabled={isBusy}
          />
        </div>

        {form.id && (
          <div className={styles.field}>
            <span className={styles.label}>{page.fields.id}</span>
            <p className={styles.idDisplay}>{form.id}</p>
            <p className={styles.hint}>{page.hints.id}</p>
          </div>
        )}
      </fieldset>

      {/* Credential section */}
      <fieldset className={styles.section}>
        <legend className={styles.sectionTitle}>
          {page.sections.credential}
        </legend>

        {/* Local providers: no credential needed */}
        {!needsCredential && (
          <p className={styles.hint}>{page.credentialNotRequired}</p>
        )}

        {/* Cloud providers: credential management */}
        {needsCredential && (
          <>
            {/* Add mode: credential not yet possible */}
            {mode === "add" && (
              <>
                <p className={styles.credentialNone}>{page.credentialNone}</p>
                <div className={styles.field}>
                  <Button disabled>{page.addApiKey}</Button>
                  <p className={styles.hint}>{page.addApiKeyHint}</p>
                </div>
              </>
            )}

            {/* Edit mode: full credential management */}
            {mode === "edit" && form.id && (
              <>
                {/* Status display */}
                <div className={styles.credentialStatus}>
                  {form.credential === "stored" ? (
                    <p className={styles.credentialStored}>
                      {page.credentialStored}
                    </p>
                  ) : (
                    <p className={styles.credentialNone}>
                      {page.credentialNone}
                    </p>
                  )}
                </div>

                {/* Idle: action buttons */}
                {credPhase === "idle" &&
                  (confirmingRemoveKey ? (
                    <div
                      className={styles.confirmBox}
                      role="alertdialog"
                      aria-labelledby="pf-remove-key-confirm"
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setConfirmingRemoveKey(false);
                      }}
                    >
                      <p
                        id="pf-remove-key-confirm"
                        className={styles.confirmText}
                      >
                        {page.removeApiKeyConfirm}
                      </p>
                      <div className={styles.confirmActions}>
                        <Button
                          type="button"
                          variant="danger"
                          disabled={isBusy}
                          onClick={handleRemoveKey}
                        >
                          {page.removeApiKeyConfirmAction}
                        </Button>
                        <Button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmingRemoveKey(false)}
                        >
                          {page.cancel}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className={styles.credActions}>
                      {form.credential === "none" ? (
                        <Button
                          type="button"
                          disabled={isBusy}
                          onClick={handleAddKey}
                        >
                          {page.addApiKey}
                        </Button>
                      ) : (
                        <>
                          <Button
                            type="button"
                            disabled={isBusy}
                            onClick={handleAddKey}
                          >
                            {page.replaceApiKey}
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            disabled={isBusy}
                            onClick={() => setConfirmingRemoveKey(true)}
                          >
                            {page.removeApiKey}
                          </Button>
                        </>
                      )}
                    </div>
                  ))}

                {/* Entering: password input */}
                {(credPhase === "entering" || credPhase === "saving") && (
                  <div className={styles.field}>
                    <label htmlFor="pf-apikey" className={styles.label}>
                      {page.apiKeyLabel}
                    </label>
                    <input
                      ref={apiKeyRef}
                      id="pf-apikey"
                      type="password"
                      autoComplete="off"
                      className={styles.input}
                      value={apiKeyInput}
                      placeholder={page.apiKeyPlaceholder}
                      disabled={credPhase === "saving"}
                      onChange={(e) => {
                        setApiKeyInput(e.target.value);
                        setCredError(undefined);
                      }}
                    />
                    <div className={styles.credActions}>
                      <Button
                        type="button"
                        variant="primary"
                        disabled={credPhase === "saving"}
                        onClick={handleSaveKey}
                      >
                        {credPhase === "saving"
                          ? page.savingApiKey
                          : page.saveApiKey}
                      </Button>
                      <Button
                        type="button"
                        disabled={credPhase === "saving"}
                        onClick={handleCancelKey}
                      >
                        {page.cancel}
                      </Button>
                    </div>
                  </div>
                )}

                {/* Removing indicator */}
                {credPhase === "removing" && (
                  <p className={styles.hint} role="status">
                    {page.savingApiKey}
                  </p>
                )}

                {/* Credential errors */}
                {credError && (
                  <p className={styles.credentialError} role="alert">
                    {credError}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </fieldset>

      {mode === "edit" && form.id && (
        <fieldset className={styles.section}>
          <legend className={styles.sectionTitle}>
            {page.sections.activeProvider}
          </legend>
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
        <p className={styles.saveError} role="alert">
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
        {mode === "edit" && providerId && !confirmingDelete && (
          <Button
            type="button"
            variant="danger"
            disabled={isBusy}
            className={styles.deleteButton}
            onClick={() => setConfirmingDelete(true)}
          >
            {phase === "deleting" ? page.saving : page.deleteProvider}
          </Button>
        )}
      </div>

      {mode === "edit" && providerId && confirmingDelete && (
        <div
          className={styles.confirmBox}
          role="alertdialog"
          aria-labelledby="pf-delete-confirm"
          onKeyDown={(e) => {
            if (e.key === "Escape" && phase !== "deleting") {
              setConfirmingDelete(false);
            }
          }}
        >
          <p id="pf-delete-confirm" className={styles.confirmText}>
            {page.deleteConfirm}
          </p>
          <div className={styles.confirmActions}>
            <Button
              type="button"
              variant="danger"
              disabled={isBusy}
              onClick={handleDelete}
            >
              {page.deleteConfirmAction}
            </Button>
            <Button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmingDelete(false)}
            >
              {page.cancel}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
