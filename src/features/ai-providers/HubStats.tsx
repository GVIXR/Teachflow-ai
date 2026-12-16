import type { ProviderConfig } from "../../domain/providers";
import { useMessages } from "../../i18n";
import styles from "./HubStats.module.css";

interface HubStatsProps {
  providers: ProviderConfig[];
  activeProviderId: string | null;
}

export function HubStats({ providers, activeProviderId }: HubStatsProps) {
  const stats = useMessages().pages.aiProviders.stats;
  const cloudCount = providers.filter((p) => p.kind === "cloud").length;
  const localCount = providers.filter((p) => p.kind === "local").length;
  const activeProvider = providers.find((p) => p.id === activeProviderId);

  return (
    <div className={styles.grid} role="list">
      <div className={styles.stat} role="listitem">
        <span className={styles.value}>{providers.length}</span>
        <span className={styles.label}>
          {providers.length === 1
            ? stats.providerSingular
            : stats.providerPlural}
        </span>
      </div>

      <div className={styles.stat} role="listitem">
        <span className={styles.value}>
          {activeProvider ? activeProvider.label : "—"}
        </span>
        <span className={styles.label}>{stats.activeProvider}</span>
      </div>

      <div className={styles.stat} role="listitem">
        <span className={styles.value}>{cloudCount}</span>
        <span className={styles.label}>{stats.cloud}</span>
      </div>

      <div className={styles.stat} role="listitem">
        <span className={styles.value}>{localCount}</span>
        <span className={styles.label}>{stats.local}</span>
      </div>
    </div>
  );
}
