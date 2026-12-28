import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { ConfirmBar } from "../../components/ui/ConfirmBar";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { format, formatFieldError, useMessages } from "../../i18n";
import {
  cliCommandDefaults,
  cliProviderProtocols,
  defaultBaseUrlFor,
  generateProviderId,
  httpProviderProtocols,
  isCliProtocol,
  kindsForProtocol,
  providerPresets,
  requiresCredential,
  validateProviderConfig,
  type ProviderConfig,
  type ProviderKind,
  type ProviderPreset,
  type ProviderProtocol,
} from "../../domain/providers";
import type { NavigationIntent } from "../../lib/navigation";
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
  initialPreset?: NavigationIntent["addProviderPreset"];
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

function defaultFormState(
  preset?: NavigationIntent["addProviderPreset"],
): FormState {
  if (preset) {
    return {
      id: generateProviderId(preset.label),
      label: preset.label,
      protocol: preset.protocol,
      kind: preset.kind,
      baseUrl: preset.baseUrl,
      model: preset.model ?? "",
      credential: "none",
    };
  }
  return {
    id: "",
    label: "",
    protocol: "openai",
    kind: "cloud",
    baseUrl: defaultBaseUrlFor("openai", "cloud"),
    model: "gpt-4o-mini",
    credential: "none",
  };
}

function isKnownDefaultUrl(url: string): boolean {
  const normalized = url.trim().replace(/\/+$/, "");
  if (!normalized) return true;
  return (
    normalized === "https://api.openai.com/v1" ||
    normalized === "https://api.anthropic.com" ||
    normalized === "http://localhost:11434" ||
    normalized === "http://localhost:1234/v1"
  );
}

function findFieldError(
  errors: FieldError[],
  field: string,
): FieldError | undefined {
  return errors.find((e) => e.field === field);
}

export function ProviderForm({
  mode,
  providerId,
  activeProviderId,
  initialPreset,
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
  const [form, setForm] = useState<FormState>(() =>
    mode === "add" ? defaultFormState(initialPreset) : defaultFormState(),
  );
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [settingActive, setSettingActive] = useState(false);
  const [setActiveOnSave, setSetActiveOnSave] = useState(
    () => mode === "add" && activeProviderId === null,
  );
  const [credPhase, setCredPhase] = useState<CredPhase>("idle");
  const [credError, setCredError] = useState<string | undefined>();
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRemoveKey, setConfirmRemoveKey] = useState(false);
  const savedProviderIdRef = useRef<string | null>(null);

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
        const nextProto = value as ProviderProtocol;
        const wasCli = isCliProtocol(prev.protocol);
        const willBeCli = isCliProtocol(nextProto);
        const kinds = kindsForProtocol(nextProto);
        if (!kinds.includes(next.kind)) {
          next.kind = kinds[0];
        }
        if (wasCli !== willBeCli) {
          next.baseUrl = defaultBaseUrlFor(nextProto, next.kind);
        } else if (!willBeCli && isKnownDefaultUrl(prev.baseUrl)) {
          next.baseUrl = defaultBaseUrlFor(nextProto, next.kind);
        }
        if (willBeCli && (!next.model || wasCli === false)) {
          next.model = "default";
        } else if (!willBeCli && wasCli && next.model === "default") {
          next.model = "";
        }
      }
      if (key === "kind" && !isCliProtocol(next.protocol)) {
        const nextKind = value as ProviderKind;
        if (isKnownDefaultUrl(prev.baseUrl)) {
          next.baseUrl = defaultBaseUrlFor(next.protocol, nextKind);
        }
      }
      if (key === "label" && mode === "add" && !savedProviderIdRef.current) {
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

  const applyPreset = (preset: ProviderPreset) => {
    setFieldErrors([]);
    setCredError(undefined);
    setErrorMessage(undefined);
    setForm((prev) => ({
      ...prev,
      id: savedProviderIdRef.current ?? generateProviderId(preset.label),
      label: preset.label,
      protocol: preset.protocol,
      kind: preset.kind,
      baseUrl: preset.baseUrl,
      model: preset.model,
    }));
  };

  const availableKinds = kindsForProtocol(form.protocol);
  const isActive = form.id === activeProviderId;
  const isCli = isCliProtocol(form.protocol);
  const needsCredential = requiresCredential(form as ProviderConfig);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors([]);
    setCredError(undefined);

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
      const isPendingCliBackend =
        isCliProtocol(validated.value.protocol) &&
        (result.error.code === "validation_failed" ||
          result.error.code === "unsupported_protocol");
      setErrorMessage(
        isPendingCliBackend ? page.cliBackendSaveNotice : page.saveError,
      );
      return;
    }

    savedProviderIdRef.current = validated.value.id;

    if (mode === "add" && needsCredential && apiKeyInput.trim()) {
      const credResult = await setProviderCredential(
        validated.value.id,
        apiKeyInput.trim(),
      );
      if (!credResult.ok) {
        setPhase("ready");
        setCredError(
          credResult.error.code === "credential_unavailable"
            ? page.credentialUnavailable
            : page.apiKeySaveError,
        );
        return;
      }
      setApiKeyInput("");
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

    if (mode === "add" && setActiveOnSave) {
      await onSetActive(validated.value.id);
    }

    onSaved();
  };

  const handleDelete = async () => {
    if (!providerId) return;
    setConfirmDelete(false);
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
    setConfirmRemoveKey(false);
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

  const getFieldError = (field: string): string | undefined => {
    const fe = findFieldError(fieldErrors, field);
    return fe ? formatFieldError(fe, m.validation) : undefined;
  };

  const selectableHttpProtocols = httpProviderProtocols.filter(
    (p) => p !== "gemini" || form.protocol === "gemini",
  );

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {mode === "add" && (
        <fieldset className={styles.section}>
          <legend className={styles.sectionTitle}>{page.presetsLabel}</legend>
          <p className={styles.hint}>{page.presetsHint}</p>
          <div className={styles.presetRow}>
            {providerPresets.map((preset) => (
              <Button
                key={preset.id}
                size="sm"
                type="button"
                disabled={isBusy}
                onClick={() => applyPreset(preset)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </fieldset>
      )}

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
              getFieldError("label") ? "pf-label-err" : undefined
            }
            aria-invalid={!!getFieldError("label")}
            onChange={(e) => update("label", e.target.value)}
          />
          {getFieldError("label") && (
            <p id="pf-label-err" className={styles.fieldError}>
              {getFieldError("label")}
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
            {selectableHttpProtocols.length > 0 && (
              <optgroup label={page.protocolGroups.http}>
                {selectableHttpProtocols.map((p) => (
                  <option key={p} value={p}>
                    {labels.protocols[p]}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label={page.protocolGroups.cli}>
              {cliProviderProtocols.map((p) => (
                <option key={p} value={p}>
                  {labels.protocols[p]}
                </option>
              ))}
            </optgroup>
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

        {isCli ? (
          <div className={styles.field}>
            <label htmlFor="pf-cli-cmd" className={styles.label}>
              {page.cliCommandLabel}
            </label>
            <input
              id="pf-cli-cmd"
              type="text"
              className={styles.input}
              value={form.baseUrl}
              placeholder={
                cliCommandDefaults[
                  form.protocol as keyof typeof cliCommandDefaults
                ]
              }
              maxLength={300}
              disabled={isBusy}
              aria-describedby="pf-cli-hint"
              aria-invalid={!!getFieldError("baseUrl")}
              onChange={(e) => update("baseUrl", e.target.value)}
            />
            {getFieldError("baseUrl") ? (
              <p id="pf-cli-hint" className={styles.fieldError}>
                {getFieldError("baseUrl")}
              </p>
            ) : (
              <p id="pf-cli-hint" className={styles.hint}>
                {format(page.cliCommandHint, {
                  command:
                    cliCommandDefaults[
                      form.protocol as keyof typeof cliCommandDefaults
                    ],
                })}
              </p>
            )}
          </div>
        ) : (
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
              aria-invalid={!!getFieldError("baseUrl")}
              onChange={(e) => update("baseUrl", e.target.value)}
            />
            {getFieldError("baseUrl") ? (
              <p id="pf-url-hint" className={styles.fieldError}>
                {getFieldError("baseUrl")}
              </p>
            ) : (
              <p id="pf-url-hint" className={styles.hint}>
                {form.kind === "cloud"
                  ? page.hints.baseUrlCloud
                  : page.hints.baseUrlLocal}
              </p>
            )}
          </div>
        )}

        <div className={styles.field}>
          <ModelSelector
            key={form.protocol}
            protocol={form.protocol}
            baseUrl={form.baseUrl}
            value={form.model}
            onChange={(model) => update("model", model)}
            fieldError={getFieldError("model")}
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

        {/* CLI or local providers: no API key stored */}
        {isCli && (
          <div className={styles.cliNotice} role="note">
            <p className={styles.cliSessionTitle}>{page.cliSessionStatus}</p>
            <p className={styles.hint}>
              {format(page.cliNoScrapingNote, {
                command:
                  cliCommandDefaults[
                    form.protocol as keyof typeof cliCommandDefaults
                  ],
              })}
            </p>
            <p className={styles.hint}>{page.cliConnectionPending}</p>
          </div>
        )}

        {!isCli && !needsCredential && (
          <p className={styles.hint}>{page.credentialNotRequired}</p>
        )}

        {/* Cloud providers: credential management */}
        {needsCredential && (
          <>
            {/* Add mode: optional direct API key input */}
            {mode === "add" && (
              <div className={styles.field}>
                <label htmlFor="pf-add-apikey" className={styles.label}>
                  {page.apiKeyLabel}
                </label>
                <input
                  id="pf-add-apikey"
                  type="password"
                  autoComplete="off"
                  className={styles.input}
                  value={apiKeyInput}
                  placeholder={page.apiKeyPlaceholder}
                  disabled={isBusy}
                  onChange={(e) => {
                    setApiKeyInput(e.target.value);
                    setCredError(undefined);
                  }}
                />
                <p className={styles.hint}>{page.addApiKeyOptionalHint}</p>
                {credError && (
                  <p className={styles.credentialError} role="alert">
                    {credError}
                  </p>
                )}
              </div>
            )}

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
                {credPhase === "idle" && !confirmRemoveKey && (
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
                          onClick={() => setConfirmRemoveKey(true)}
                        >
                          {page.removeApiKey}
                        </Button>
                      </>
                    )}
                  </div>
                )}

                {credPhase === "idle" && confirmRemoveKey && (
                  <ConfirmBar
                    message={format(page.removeApiKeyConfirm, {
                      name: form.label || form.id,
                    })}
                    confirmLabel={page.removeApiKey}
                    cancelLabel={page.cancel}
                    busy={isBusy}
                    onConfirm={handleRemoveKey}
                    onCancel={() => setConfirmRemoveKey(false)}
                  />
                )}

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
                  <p className={styles.hint}>{page.removingApiKey}</p>
                )}

                {/* Credential errors */}
                {credError && (
                  <p className={styles.credentialError}>{credError}</p>
                )}
              </>
            )}
          </>
        )}
      </fieldset>

      {mode === "add" && (
        <fieldset className={styles.section}>
          <legend className={styles.sectionTitle}>
            {page.sections.activeProvider}
          </legend>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={setActiveOnSave}
              disabled={isBusy}
              onChange={(e) => setSetActiveOnSave(e.target.checked)}
            />
            {page.setActiveOnSave}
          </label>
        </fieldset>
      )}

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
          {phase === "delete-error" ? page.deleteError : errorMessage}
        </p>
      )}

      {confirmDelete && mode === "edit" && providerId && (
        <div className={styles.confirmRow}>
          <ConfirmBar
            message={format(page.deleteConfirm, {
              name: form.label || providerId,
            })}
            confirmLabel={
              phase === "deleting" ? page.deleting : page.deleteProvider
            }
            cancelLabel={page.cancel}
            busy={isBusy}
            onConfirm={handleDelete}
            onCancel={() => setConfirmDelete(false)}
          />
        </div>
      )}

      <div className={styles.actions}>
        <Button type="submit" variant="primary" disabled={isBusy}>
          {phase === "saving" ? page.saving : page.save}
        </Button>
        <Button type="button" disabled={isBusy} onClick={onCancel}>
          {page.cancel}
        </Button>
        {mode === "edit" && providerId && !confirmDelete && (
          <Button
            type="button"
            variant="danger"
            disabled={isBusy}
            className={styles.deleteButton}
            onClick={() => setConfirmDelete(true)}
          >
            {phase === "deleting" ? page.deleting : page.deleteProvider}
          </Button>
        )}
      </div>
    </form>
  );
}
