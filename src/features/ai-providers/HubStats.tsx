import type { ProviderConfig } from "../../domain/providers";
import styles from "./HubStats.module.css";

interface HubStatsProps {
  providers: ProviderConfig[];
  activeProviderId: string | null;
}

export function HubStats({ providers, activeProviderId }: HubStatsProps) {
  const cloudCount = providers.filter((p) => p.kind === "cloud").length;
  const localCount = providers.filter((p) => p.kind === "local").length;
  const activeProvider = providers.find((p) => p.id === activeProviderId);

  return (
    <div className={styles.grid} role="list">
      <div className={styles.stat} role="listitem">
        <span className={styles.value}>{providers.length}</span>
        <span className={styles.label}>
          {providers.length === 1 ? "Provider" : "Providers"}
        </span>
      </div>

      <div className={styles.stat} role="listitem">
        <span className={styles.value}>
          {activeProvider ? activeProvider.label : "—"}
        </span>
        <span className={styles.label}>Active Provider</span>
      </div>

      <div className={styles.stat} role="listitem">
        <span className={styles.value}>{cloudCount}</span>
        <span className={styles.label}>Cloud</span>
      </div>

      <div className={styles.stat} role="listitem">
        <span className={styles.value}>{localCount}</span>
        <span className={styles.label}>Local</span>
      </div>
    </div>
  );
}
