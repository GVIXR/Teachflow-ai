import { Page } from "../../components/layout/Page";
import { useNavigation } from "../../components/navigation/navigation";
import { format, useMessages } from "../../i18n";
import { PluginCard } from "./PluginCard";
import { plannedPlugins, readyPlugins } from "./catalog";
import styles from "./MarketplacePage.module.css";

export function PluginsPage() {
  const m = useMessages().pages.plugins;
  const { navigate } = useNavigation();

  return (
    <Page
      title={m.title}
      description={m.description}
      aside={
        <span className={styles.pill}>
          {format(m.count, { count: readyPlugins.length })}
        </span>
      }
    >
      <ul className={styles.grid} aria-label={m.heading}>
        {readyPlugins.map((plugin) => (
          <li key={plugin.id}>
            <PluginCard plugin={plugin} />
          </li>
        ))}
      </ul>
      {plannedPlugins.length > 0 && (
        <p className={styles.note}>
          {m.more}
          <button
            type="button"
            className={styles.link}
            onClick={() => navigate("marketplace")}
          >
            {m.moreLink}
          </button>
        </p>
      )}
    </Page>
  );
}
