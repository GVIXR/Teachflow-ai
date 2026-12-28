import { useNavigation } from "../../components/navigation/navigation";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { IconTile } from "../../components/ui/IconTile";
import { format, useMessages } from "../../i18n";
import type { PluginEntry } from "./catalog";
import styles from "./PluginCard.module.css";

export function PluginCard({ plugin }: { plugin: PluginEntry }) {
  const m = useMessages().plugins;
  const { navigate } = useNavigation();
  const text = m.items[plugin.id];
  const route = plugin.route;

  return (
    <article className={styles.card} aria-labelledby={`plugin-${plugin.id}`}>
      <div className={styles.top}>
        <IconTile icon={plugin.icon} tone={plugin.tone} size="lg" />
        <Badge>{m.categories[plugin.category]}</Badge>
      </div>
      <h3 id={`plugin-${plugin.id}`} className={styles.name}>
        {text.name}
      </h3>
      <p className={styles.description}>{text.description}</p>
      <div className={styles.footer}>
        {route ? (
          <>
            <span className={styles.ready}>
              <Icon name="check" size={16} />
              {m.status.ready}
            </span>
            <Button
              variant="soft"
              size="sm"
              aria-label={format(m.openNamed, { name: text.name })}
              onClick={() => navigate(route)}
            >
              <Icon name="arrowRight" size={16} />
              {m.open}
            </Button>
          </>
        ) : (
          <>
            <span className={styles.planned}>
              <Icon name="clock" size={16} />
              {m.status.planned}
            </span>
            <span className={styles.note}>{m.notYet}</span>
          </>
        )}
      </div>
    </article>
  );
}
