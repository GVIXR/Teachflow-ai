import { useCallback, useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import {
  CheckIcon,
  CloseIcon,
  CloudIcon,
  CpuIcon,
  TerminalIcon,
} from "../../components/ui/Icons";
import { testProviderConnection } from "../../lib/ai";
import { useMessages } from "../../i18n";
import {
  isCliProtocol,
  providerAuthMode,
  type ProviderConfig,
} from "../../domain/providers";
import styles from "./ProviderCard.module.css";

interface ProviderCardProps {
  provider: ProviderConfig;
  isActive: boolean;
  updatingActive?: boolean;
  onEdit: () => void;
  onSetActive: () => void;
}

type TestState =
  | { status: "idle" }
  | { status: "testing" }
  | { status: "ok"; message: string; latencyMs: number }
  | { status: "fail"; message: string };

export function ProviderCard({
  provider,
  isActive,
  updatingActive = false,
  onEdit,
  onSetActive,
}: ProviderCardProps) {
  const m = useMessages();
  const page = m.pages.aiProviders;
  const labels = m.labels;
  const isCli = isCliProtocol(provider.protocol);
  const authMode = providerAuthMode(provider.protocol, provider.kind);

  const [testState, setTestState] = useState<TestState>({ status: "idle" });

  const handleTest = useCallback(async () => {
    setTestState({ status: "testing" });
    const result = await testProviderConnection(provider.id);
    if (result.ok) {
      if (result.value.ok) {
        setTestState({
          status: "ok",
          message: result.value.message,
          latencyMs: result.value.latencyMs,
        });
      } else {
        setTestState({ status: "fail", message: result.value.message });
      }
    } else {
      setTestState({ status: "fail", message: result.error.message });
    }
  }, [provider.id]);

  const credentialStatus = () => {
    if (authMode === "cli-session") {
      return (
        <span className={styles.credentialNeutral}>
          {page.cliSessionStatus}
        </span>
      );
    }
    if (authMode === "none") {
      return (
        <span className={styles.credentialNeutral}>
          {page.credentialNotRequired}
        </span>
      );
    }
    if (provider.credential === "stored") {
      return (
        <span className={styles.credentialOk}>
          <CheckIcon size={14} /> {page.credentialStored}
        </span>
      );
    }
    return (
      <span className={styles.credentialMissing}>{page.credentialNone}</span>
    );
  };

  return (
    <article
      className={[styles.card, isActive ? styles.cardActive : ""]
        .filter(Boolean)
        .join(" ")}
      aria-label={provider.label}
    >
      <div className={styles.cardBody}>
        {/* Header */}
        <header className={styles.cardHeader}>
          <div className={styles.titleRow}>
            <span className={styles.icon} aria-hidden="true">
              {isCli ? (
                <TerminalIcon size={16} />
              ) : provider.kind === "cloud" ? (
                <CloudIcon size={16} />
              ) : (
                <CpuIcon size={16} />
              )}
            </span>
            <h3 className={styles.title}>{provider.label}</h3>
            {isActive && (
              <Badge variant="active" size="sm">
                {page.active}
              </Badge>
            )}
            {isCli && (
              <Badge variant="info" size="sm">
                {page.cliBadge}
              </Badge>
            )}
          </div>
        </header>

        {/* Meta */}
        <div className={styles.meta}>
          <span className={styles.metaItem}>
            <span className={styles.metaLabel}>{page.fields.protocol}</span>{" "}
            {labels.protocols[provider.protocol]}
          </span>
          <span className={styles.metaDot} aria-hidden="true">
            {"·"}
          </span>
          <span className={styles.metaItem}>
            <span className={styles.metaLabel}>{page.fields.model}</span>{" "}
            <code className={styles.modelId}>{provider.model}</code>
          </span>
          <span className={styles.metaDot} aria-hidden="true">
            {"·"}
          </span>
          <Badge variant="muted" size="sm">
            {labels.providerKinds[provider.kind]}
          </Badge>
        </div>

        {/* Credential */}
        <div className={styles.credential}>{credentialStatus()}</div>

        {isCli && <p className={styles.hint}>{page.cliConnectionPending}</p>}

        {/* Test result */}
        {testState.status === "ok" && (
          <p className={styles.testOk} role="status">
            <CheckIcon size={14} /> {testState.message}{" "}
            <span className={styles.latency}>{testState.latencyMs}ms</span>
          </p>
        )}
        {testState.status === "fail" && (
          <p className={styles.testFail} role="alert">
            <CloseIcon size={14} /> {testState.message}
          </p>
        )}
      </div>

      {/* Footer actions */}
      <footer className={styles.cardFooter}>
        <Button onClick={onEdit}>{page.editProvider}</Button>
        <Button
          onClick={handleTest}
          disabled={isCli || testState.status === "testing"}
          title={isCli ? page.cliConnectionPending : undefined}
        >
          {testState.status === "testing"
            ? page.testingConnection
            : page.testConnection}
        </Button>
        <span className={styles.footerSpacer} />
        <Button onClick={onSetActive} disabled={updatingActive}>
          {updatingActive
            ? page.saving
            : isActive
              ? page.unsetActive
              : page.setActive}
        </Button>
      </footer>
    </article>
  );
}
