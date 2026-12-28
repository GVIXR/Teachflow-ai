import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useMessages } from "../../i18n";
import type { AppError } from "../../domain/core/errors";
import {
  claudeCodeCommand,
  claudeDesktopConfig,
  type McpLaunchInfo,
} from "../../domain/mcp";
import { getMcpLaunchInfo } from "../../lib/agents";
import styles from "./Integrations.module.css";

type Load =
  | { status: "loading" }
  | { status: "ready"; info: McpLaunchInfo }
  | { status: "error"; error: AppError };

/**
 * How to connect Claude to TeachFlow's MCP server. TeachFlow only shows the
 * snippets; it never edits another app's config.
 */
export function McpSection() {
  const m = useMessages();
  const t = m.pages.aiProviders.mcp;
  const headingId = useId();
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    let active = true;
    getMcpLaunchInfo().then((result) => {
      if (!active) return;
      setLoad(
        result.ok
          ? { status: "ready", info: result.value }
          : { status: "error", error: result.error },
      );
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.sectionHeader}>
        <div>
          <h2 id={headingId} className={styles.sectionTitle}>
            {t.title}
          </h2>
          <p className={styles.sectionBody}>{t.description}</p>
        </div>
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
          <li>
            <Snippet
              title={t.claudeCodeTitle}
              hint={t.claudeCodeHint}
              text={claudeCodeCommand(load.info)}
            />
          </li>
          <li>
            <Snippet
              title={t.claudeDesktopTitle}
              hint={t.claudeDesktopHint}
              text={claudeDesktopConfig(load.info)}
            />
          </li>
        </ul>
      )}
    </section>
  );
}

function Snippet({
  title,
  hint,
  text,
}: {
  title: string;
  hint: string;
  text: string;
}) {
  const t = useMessages().pages.aiProviders.mcp;
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => setCopy("idle"), 2500);
  };

  return (
    <article className={styles.card} aria-label={title}>
      <h3 className={styles.cardTitle}>{title}</h3>
      <p className={styles.hint}>{hint}</p>
      <pre className={styles.snippet}>
        <code>{text}</code>
      </pre>
      <div className={styles.actions}>
        <Button onClick={handleCopy}>
          <Icon name={copy === "copied" ? "check" : "copy"} size={16} />
          {copy === "copied" ? t.copied : t.copy}
        </Button>
        <div aria-live="polite">
          {copy === "failed" && <p className={styles.error}>{t.copyFailed}</p>}
        </div>
      </div>
    </article>
  );
}
