import { useMessages } from "../i18n";
import { Icon } from "../components/ui/Icon";
import { ThemeToggle } from "../components/ui/ThemeToggle";
import { childRoutes, type RouteId } from "./routes";
import styles from "./TopBar.module.css";

/** Where you are (and the way back from a child page), plus the theme. */
export function TopBar({
  current,
  onNavigate,
}: {
  current: RouteId;
  onNavigate: (route: RouteId) => void;
}) {
  const m = useMessages();
  const parent = childRoutes[current];

  return (
    <header className={styles.bar}>
      <nav aria-label={m.nav.breadcrumb}>
        <ol className={styles.crumbs}>
          <li className={styles.crumb}>
            {parent ? (
              <button
                type="button"
                className={styles.crumbLink}
                onClick={() => onNavigate(parent)}
              >
                {m.nav.items[parent]}
              </button>
            ) : (
              <span>{m.nav.groups.workspace}</span>
            )}
          </li>
          <li className={styles.crumb}>
            <Icon name="chevronRight" size={14} className={styles.sep} />
            <span aria-current="page" className={styles.currentCrumb}>
              {m.nav.items[current]}
            </span>
          </li>
        </ol>
      </nav>
      <div className={styles.tools}>
        <ThemeToggle />
      </div>
    </header>
  );
}
