import { Page } from "../../components/layout/Page";
import { Icon, type IconName } from "../../components/ui/Icon";
import { IconTile, type Tone } from "../../components/ui/IconTile";
import { format, useMessages } from "../../i18n";
import { PluginCard } from "./PluginCard";
import { pluginCatalog, plannedPlugins, readyPlugins } from "./catalog";
import styles from "./MarketplacePage.module.css";

const steps: ReadonlyArray<{
  key: "topic" | "plugin" | "resource";
  icon: IconName;
  tone: Tone;
}> = [
  { key: "topic", icon: "fileText", tone: "violet" },
  { key: "plugin", icon: "clipboardCheck", tone: "green" },
  { key: "resource", icon: "folder", tone: "amber" },
];

export function MarketplacePage() {
  const m = useMessages().pages.marketplace;

  return (
    <Page
      title={m.title}
      description={m.description}
      aside={
        <span className={styles.pill}>
          {format(m.count, {
            ready: readyPlugins.length,
            planned: plannedPlugins.length,
          })}
        </span>
      }
    >
      <section className={styles.how} aria-labelledby="how-title">
        <h2 id="how-title" className={styles.howTitle}>
          {m.howTitle}
        </h2>
        <ol className={styles.steps}>
          {steps.map((step, index) => (
            <li key={step.key} className={styles.step}>
              <IconTile icon={step.icon} tone={step.tone} size="sm" />
              <div>
                <h3 className={styles.stepTitle}>{m.steps[step.key].title}</h3>
                <p className={styles.stepBody}>{m.steps[step.key].body}</p>
              </div>
              {index < steps.length - 1 && (
                <Icon name="arrowRight" size={16} className={styles.arrow} />
              )}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="browse-title">
        <div className={styles.sectionHead}>
          <h2 id="browse-title" className={styles.sectionTitle}>
            {m.browseTitle}
          </h2>
          <span className={styles.sectionCount}>
            {format(m.browseCount, { count: pluginCatalog.length })}
          </span>
        </div>
        <ul className={styles.grid}>
          {pluginCatalog.map((plugin) => (
            <li key={plugin.id}>
              <PluginCard plugin={plugin} />
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
