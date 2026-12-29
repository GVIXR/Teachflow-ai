import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { format, useMessages } from "../../i18n";
import { agentProducts, type AgentStatus } from "../../domain/agents";
import type { AppError } from "../../domain/core/errors";
import { listAgents, saveAgentSettings } from "../../lib/agents";
import { AgentSignIn } from "./AgentSignIn";
import styles from "./Integrations.module.css";

/** How each agent's own CLI signs in; TeachFlow never handles it. */
const signInCommands = {
  codex: "codex login",
  agy: "agy",
} as const;

type Load =
  | { status: "loading" }
  | { status: "ready"; agents: AgentStatus[] }
  | { status: "error"; error: AppError };

export function AgentsSection() {
  const m = useMessages();
  const t = m.pages.aiProviders.agents;
  const headingId = useId();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [checking, setChecking] = useState(false);
  const [trigger, setTrigger] = useState(0);

  const refresh = useCallback(() => {
    setChecking(true);
    setTrigger((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    listAgents().then((result) => {
      if (!active) return;
      setChecking(false);
      setLoad(
        result.ok
          ? { status: "ready", agents: result.value }
          : { status: "error", error: result.error },
      );
    });
    return () => {
      active = false;
    };
  }, [trigger]);

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.sectionHeader}>
        <div>
          <h2 id={headingId} className={styles.sectionTitle}>
            {t.title}
          </h2>
          <p className={styles.sectionBody}>{t.description}</p>
        </div>
        <Button
          onClick={refresh}
          disabled={checking || load.status === "loading"}
        >
          {checking ? t.checking : t.checkAgain}
        </Button>
      </div>

      {load.status === "loading" && <LoadingState />}
      {load.status === "error" && (
        <ErrorState
          title={t.loadError}
          details={load.error.message}
          detailsLabel={m.states.errorDetails}
        />
      )}
      {load.status === "ready" && (
        <ul className={styles.list}>
          {load.agents.map((agent) => (
            <li key={agent.id}>
              <AgentCard agent={agent} onSaved={refresh} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AgentCard({
  agent,
  onSaved,
}: {
  agent: AgentStatus;
  onSaved: () => void;
}) {
  const m = useMessages();
  const t = m.pages.aiProviders.agents;
  const product = agentProducts[agent.id];
  const pathId = useId();
  const modelId = useId();
  const [binaryPath, setBinaryPath] = useState(agent.pathOverride ?? "");
  const [model, setModel] = useState(agent.model ?? "");
  const [save, setSave] = useState<
    | { status: "idle" | "saving" | "saved" }
    | { status: "error"; error: AppError }
  >({ status: "idle" });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSave({ status: "saving" });
    const result = await saveAgentSettings({
      id: agent.id,
      binaryPath,
      model,
    });
    if (result.ok) {
      setSave({ status: "saved" });
      onSaved();
    } else {
      setSave({ status: "error", error: result.error });
    }
  };

  const command = signInCommands[agent.id];
  const signIn =
    agent.signedIn === true
      ? t.signedIn
      : agent.signedIn === false
        ? format(t.notSignedIn, { command })
        : format(t.signInUnknown, { command });

  return (
    <article className={styles.card} aria-label={product.name}>
      <div className={styles.cardTitleRow}>
        <h3 className={styles.cardTitle}>
          {format(t.heading, { name: product.name, vendor: product.vendor })}
        </h3>
        <Badge variant={agent.installed ? "success" : "muted"}>
          {agent.installed ? t.installed : t.notInstalled}
        </Badge>
      </div>

      {agent.installed ? (
        <dl className={styles.facts}>
          <dt>{t.version}</dt>
          <dd>{agent.version ?? "—"}</dd>
          <dt>{t.program}</dt>
          <dd>
            <code>{agent.path}</code>
          </dd>
          <dt>{t.signIn}</dt>
          <dd>{signIn}</dd>
        </dl>
      ) : (
        <p className={styles.hint}>
          {agent.unsupportedPath
            ? format(t.unsupported, { path: agent.unsupportedPath })
            : format(t.notInstalledHint, { vendor: product.vendor })}
        </p>
      )}

      {agent.id === "codex" && agent.installed && agent.signedIn === false && (
        <AgentSignIn onSignedIn={onSaved} />
      )}

      <form onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor={pathId}>
            {t.pathLabel}
          </label>
          <input
            id={pathId}
            className={styles.input}
            value={binaryPath}
            onChange={(e) => setBinaryPath(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          <p className={styles.hint}>{t.pathHint}</p>
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor={modelId}>
            {t.modelLabel}
          </label>
          <input
            id={modelId}
            className={styles.input}
            value={model}
            onChange={(e) => setModel(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          <p className={styles.hint}>{t.modelHint}</p>
        </div>
        <div className={styles.actions}>
          <Button type="submit" disabled={save.status === "saving"}>
            {save.status === "saving" ? t.saving : t.save}
          </Button>
          <div aria-live="polite">
            {save.status === "saved" && <p className={styles.ok}>{t.saved}</p>}
          </div>
        </div>
        {save.status === "error" && (
          <div role="alert">
            <p className={styles.error}>{t.saveError}</p>
            <p className={styles.hint}>{save.error.message}</p>
          </div>
        )}
      </form>
    </article>
  );
}
