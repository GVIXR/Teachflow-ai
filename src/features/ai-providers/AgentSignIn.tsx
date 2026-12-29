import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import type { AppError } from "../../domain/core/errors";
import { useMessages } from "../../i18n";
import { signInAgent } from "../../lib/agents";
import { cancelRun } from "../../lib/ai";
import styles from "./Integrations.module.css";

/**
 * Signs in to Codex with a ChatGPT account. Codex's own command opens the
 * browser and keeps the sign-in; TeachFlow only waits for it to finish.
 */
export function AgentSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const m = useMessages();
  const t = m.pages.aiProviders.agents;
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const runId = useRef<string | null>(null);

  // Leaving the page stops a sign-in that is still waiting.
  useEffect(
    () => () => {
      if (runId.current) void cancelRun(runId.current);
      runId.current = null;
    },
    [],
  );

  const start = async () => {
    if (runId.current) return;
    const id = crypto.randomUUID();
    runId.current = id;
    setWaiting(true);
    setError(null);
    const result = await signInAgent("codex", id);
    if (runId.current !== id) return;
    runId.current = null;
    setWaiting(false);
    if (result.ok) onSignedIn();
    else if (result.error.code !== "cancelled") setError(result.error);
  };

  return (
    <div className={styles.signInBox}>
      <div className={styles.actions}>
        {waiting ? (
          <Button onClick={() => runId.current && cancelRun(runId.current)}>
            {t.signInCancel}
          </Button>
        ) : (
          <Button variant="primary" onClick={start}>
            {t.signInWithChatGpt}
          </Button>
        )}
      </div>
      <p className={styles.hint} role="status">
        {waiting ? t.signInWaiting : t.signInHint}
      </p>
      {error && (
        <div role="alert">
          <p className={styles.error}>{t.signInError}</p>
          <p className={styles.hint}>{error.message}</p>
        </div>
      )}
    </div>
  );
}
