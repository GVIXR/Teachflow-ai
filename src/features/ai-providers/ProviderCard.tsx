import { useCallback, useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { IconTile } from "../../components/ui/IconTile";
import { testProviderConnection } from "../../lib/ai";
import { format, useMessages } from "../../i18n";
import type { ProviderConfig } from "../../domain/providers";
import styles from "./ProviderCard.module.css";

interface ProviderCardProps {
  provider: ProviderConfig;
  isActive: boolean;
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
  onEdit,
  onSetActive,
}: ProviderCardProps) {
  const m = useMessages();
  const page = m.pages.aiProviders;
  const labels = m.labels;

  const [testState, setTestState] = useState<TestState>({ status: "idle" });

  const handleTest = useCallback(async () => {
    setTestState({ status: "testing" });
    const result = await testProviderConnection(provider.id);
    if (result.ok) {
      const { outcome } = result.value;
      const message = format(page.testOutcomes[outcome.code], {
        model: provider.model,
        status: "status" in outcome ? outcome.status : "",
      });
      if (result.value.ok) {
        setTestState({
          status: "ok",
          message,
          latencyMs: result.value.latencyMs,
        });
      } else {
        setTestState({ status: "fail", message });
      }
    } else {
      setTestState({ status: "fail", message: result.error.message });
    }
  }, [provider.id, provider.model, page]);

  const credentialStatus = () => {
    if (provider.kind === "local") {
      return (
        <span className={styles.credentialNeutral}>
          {page.credentialNotRequired}
        </span>
      );
    }
    if (provider.credential === "stored") {
      return (
        <span className={styles.credentialOk}>
          <Icon name="check" size={14} />
          {page.credentialStored}
        </span>
      );
    }
    return (
      <span className={styles.credentialMissing}>{page.credentialNone}</span>
    );
  };

  const local = provider.kind === "local";

  return (
    <article
      className={[styles.card, isActive ? styles.cardActive : ""]
        .filter(Boolean)
        .join(" ")}
      aria-label={provider.label}
    >
      <IconTile
        icon={local ? "laptop" : "cloud"}
        tone={local ? "green" : "blue"}
      />
      <div className={styles.cardBody}>
        <div className={styles.titleRow}>
          <h4 className={styles.title}>{provider.label}</h4>
          {isActive && (
            <Badge variant="active" size="sm">
              {page.active}
            </Badge>
          )}
        </div>
        <p className={styles.meta}>
          <span>
            <span className={styles.metaLabel}>{page.fields.protocol}</span>{" "}
            {labels.protocols[provider.protocol]}
          </span>
          <span>
            <span className={styles.metaLabel}>{page.fields.model}</span>{" "}
            <code className={styles.modelId}>{provider.model}</code>
          </span>
          {credentialStatus()}
        </p>

        {testState.status === "ok" && (
          <p className={styles.testOk} role="status">
            <Icon name="check" size={16} />
            {testState.message}{" "}
            <span className={styles.latency}>{testState.latencyMs} ms</span>
          </p>
        )}
        {testState.status === "fail" && (
          <p className={styles.testFail} role="alert">
            <Icon name="x" size={16} />
            {testState.message}
          </p>
        )}
      </div>

      <div className={styles.actions}>
        <Button
          size="sm"
          onClick={handleTest}
          disabled={testState.status === "testing"}
        >
          {testState.status === "testing"
            ? page.testingConnection
            : page.testConnection}
        </Button>
        <Button size="sm" onClick={onEdit}>
          {page.editProvider}
        </Button>
        <Button
          size="sm"
          variant={isActive ? "ghost" : "soft"}
          onClick={onSetActive}
        >
          {isActive ? page.unsetActive : page.setActive}
        </Button>
      </div>
    </article>
  );
}
