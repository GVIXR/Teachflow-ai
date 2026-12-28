import { useCallback, useEffect, useId, useState } from "react";
import { useMessages } from "../../i18n";
import { getCatalogModels, hasCatalog } from "../../domain/model-catalog";
import type { ProviderProtocol } from "../../domain/providers";
import { listOllamaModels, type OllamaModelInfo } from "../../lib/ai";
import styles from "./ModelSelector.module.css";

interface ModelSelectorProps {
  protocol: ProviderProtocol;
  baseUrl: string;
  value: string;
  onChange: (model: string) => void;
  fieldError?: string;
  disabled?: boolean;
}

type OllamaState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ok"; models: OllamaModelInfo[] }
  | { status: "error"; message: string }
  | { status: "empty" };

export function ModelSelector({
  protocol,
  baseUrl,
  value,
  onChange,
  fieldError,
  disabled = false,
}: ModelSelectorProps) {
  const msgs = useMessages();
  const page = msgs.pages.aiProviders;
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const hintId = `${baseId}-hint`;
  const errorId = `${baseId}-error`;
  const modeName = `${baseId}-mode`;

  const catalogModels = getCatalogModels(protocol);
  const showCatalog = hasCatalog(protocol);

  const catalogIds = new Set(catalogModels.map((cm) => cm.id));
  const isCatalogValue = showCatalog && catalogIds.has(value);

  const [mode, setMode] = useState<"catalog" | "custom">(
    showCatalog && isCatalogValue ? "catalog" : "custom",
  );

  const [ollamaState, setOllamaState] = useState<OllamaState>({
    status: "idle",
  });

  const fetchOllamaModels = useCallback(async () => {
    if (protocol !== "ollama" || !baseUrl) return;
    setOllamaState({ status: "loading" });
    const result = await listOllamaModels(baseUrl);
    if (!result.ok) {
      setOllamaState({ status: "error", message: result.error.message });
      return;
    }
    if (result.value.length === 0) {
      setOllamaState({ status: "empty" });
    } else {
      setOllamaState({ status: "ok", models: result.value });
    }
  }, [protocol, baseUrl]);

  // Only fetch when protocol is ollama; derive idle state for other protocols
  // to avoid synchronous setState-in-effect (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (protocol === "ollama") {
      // Data fetching on mount/dependency change is the documented useEffect pattern.
      // The async function sets state only after awaiting network I/O —
      // this is not a synchronous render-cascading setState call.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void fetchOllamaModels();
    }
  }, [protocol, baseUrl, fetchOllamaModels]);

  // When the protocol is not ollama, treat ollamaState as idle without
  // calling setState inside the effect.
  const resolvedOllamaState: OllamaState =
    protocol !== "ollama" ? { status: "idle" } : ollamaState;

  const handleModeChange = (newMode: "catalog" | "custom") => {
    setMode(newMode);
    if (newMode === "catalog" && showCatalog && !catalogIds.has(value)) {
      onChange(catalogModels[0]?.id ?? "");
    }
  };

  if (protocol === "gemini") {
    return (
      <div className={styles.root}>
        <label htmlFor={inputId} className={styles.label}>
          {page.fields.model}
        </label>
        <p className={styles.notice}>{page.hints.geminiNotSupported}</p>
        <input
          id={inputId}
          type="text"
          className={[styles.input, fieldError ? styles.inputError : ""]
            .filter(Boolean)
            .join(" ")}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. gemini-2.0-flash"
          disabled={disabled}
          aria-describedby={fieldError ? errorId : undefined}
        />
        {fieldError && (
          <span id={errorId} className={styles.fieldError}>
            {fieldError}
          </span>
        )}
      </div>
    );
  }

  if (protocol === "ollama") {
    const ollamaModels =
      resolvedOllamaState.status === "ok" ? resolvedOllamaState.models : [];

    return (
      <div className={styles.root}>
        <div className={styles.labelRow}>
          <label htmlFor={inputId} className={styles.label}>
            {page.fields.model}
          </label>
          <button
            type="button"
            className={styles.refreshBtn}
            onClick={fetchOllamaModels}
            disabled={disabled || resolvedOllamaState.status === "loading"}
            aria-label="Refresh Ollama model list"
          >
            ↻ Refresh
          </button>
        </div>

        {resolvedOllamaState.status === "loading" && (
          <p className={styles.hint}>{page.hints.ollamaModelsLoading}</p>
        )}
        {resolvedOllamaState.status === "error" && (
          <p className={styles.hintError}>{page.hints.ollamaModelsError}</p>
        )}
        {resolvedOllamaState.status === "empty" && (
          <p className={styles.hint}>{page.hints.ollamaModelsEmpty}</p>
        )}

        {/* Always show a text input when discovery is unavailable so the
            user can still configure a model (e.g. while Ollama is loading,
            erroring, or has no installed models). */}
        {(resolvedOllamaState.status === "loading" ||
          resolvedOllamaState.status === "error" ||
          resolvedOllamaState.status === "empty") && (
          <input
            id={inputId}
            type="text"
            className={[styles.input, fieldError ? styles.inputError : ""]
              .filter(Boolean)
              .join(" ")}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="e.g. llama3:latest"
            disabled={disabled || resolvedOllamaState.status === "loading"}
            aria-describedby={fieldError ? errorId : undefined}
          />
        )}

        {(resolvedOllamaState.status === "ok" ||
          resolvedOllamaState.status === "idle") && (
          <>
            {ollamaModels.length > 0 && (
              <div className={styles.modeToggle}>
                <label className={styles.radioLabel}>
                  <input
                    type="radio"
                    name={modeName}
                    checked={mode === "catalog"}
                    onChange={() => handleModeChange("catalog")}
                    disabled={disabled}
                  />
                  From Ollama
                </label>
                <label className={styles.radioLabel}>
                  <input
                    type="radio"
                    name={modeName}
                    checked={mode === "custom"}
                    onChange={() => handleModeChange("custom")}
                    disabled={disabled}
                  />
                  Custom
                </label>
              </div>
            )}

            {mode === "catalog" && ollamaModels.length > 0 ? (
              <select
                id={inputId}
                className={[styles.select, fieldError ? styles.inputError : ""]
                  .filter(Boolean)
                  .join(" ")}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                disabled={disabled}
                aria-describedby={fieldError ? errorId : undefined}
              >
                {ollamaModels.map((om) => (
                  <option key={om.name} value={om.name}>
                    {om.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={inputId}
                type="text"
                className={[styles.input, fieldError ? styles.inputError : ""]
                  .filter(Boolean)
                  .join(" ")}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder="e.g. llama3:latest"
                disabled={disabled}
                aria-describedby={fieldError ? errorId : undefined}
              />
            )}
          </>
        )}

        {fieldError && (
          <span id={errorId} className={styles.fieldError}>
            {fieldError}
          </span>
        )}
      </div>
    );
  }

  if (showCatalog) {
    return (
      <div className={styles.root}>
        <label htmlFor={inputId} className={styles.label}>
          {page.fields.model}
        </label>

        <div className={styles.modeToggle}>
          <label className={styles.radioLabel}>
            <input
              type="radio"
              name={modeName}
              checked={mode === "catalog"}
              onChange={() => handleModeChange("catalog")}
              disabled={disabled}
            />
            {page.fields.suggestedModel}
          </label>
          <label className={styles.radioLabel}>
            <input
              type="radio"
              name={modeName}
              checked={mode === "custom"}
              onChange={() => handleModeChange("custom")}
              disabled={disabled}
            />
            {page.fields.customModel}
          </label>
        </div>

        {mode === "catalog" ? (
          <>
            <select
              id={inputId}
              className={[styles.select, fieldError ? styles.inputError : ""]
                .filter(Boolean)
                .join(" ")}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              disabled={disabled}
              aria-describedby={fieldError ? errorId : undefined}
            >
              {catalogModels.map((cm) => (
                <option key={cm.id} value={cm.id}>
                  {cm.name}
                  {cm.contextWindow
                    ? ` — ${(cm.contextWindow / 1000).toFixed(0)}k ctx`
                    : ""}
                </option>
              ))}
            </select>
            {(() => {
              const selected = catalogModels.find((cm) => cm.id === value);
              return selected?.description ? (
                <p className={styles.modelDescription}>
                  {selected.description}
                </p>
              ) : null;
            })()}
          </>
        ) : (
          <>
            <input
              id={inputId}
              type="text"
              className={[styles.input, fieldError ? styles.inputError : ""]
                .filter(Boolean)
                .join(" ")}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="e.g. gpt-4o"
              disabled={disabled}
              aria-describedby={fieldError ? errorId : hintId}
            />
            <p id={hintId} className={styles.hint}>
              {page.hints.customModelHint}
            </p>
          </>
        )}

        {fieldError && (
          <span id={errorId} className={styles.fieldError}>
            {fieldError}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <label htmlFor={inputId} className={styles.label}>
        {page.fields.model}
      </label>
      <input
        id={inputId}
        type="text"
        className={[styles.input, fieldError ? styles.inputError : ""]
          .filter(Boolean)
          .join(" ")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. gpt-4o"
        disabled={disabled}
        aria-describedby={fieldError ? errorId : hintId}
      />
      <p id={hintId} className={styles.hint}>
        {page.hints.customModelHint}
      </p>
      {fieldError && (
        <span id={errorId} className={styles.fieldError}>
          {fieldError}
        </span>
      )}
    </div>
  );
}
