import { footerRoutes, navGroups, navOwner, type RouteId } from "./routes";
import { useMessages } from "../i18n";
import { BrandMark, Icon, type IconName } from "../components/ui/Icon";
import styles from "./Sidebar.module.css";

const icons: Partial<Record<RouteId, IconName>> = {
  dashboard: "home",
  marketplace: "grid",
  plugins: "box",
  resources: "folder",
  settings: "settings",
};

export function Sidebar({
  current,
  onNavigate,
}: {
  current: RouteId;
  onNavigate: (route: RouteId) => void;
}) {
  const m = useMessages();
  const owner = navOwner(current);

  const item = (route: RouteId) => (
    <li key={route}>
      <button
        type="button"
        className={styles.item}
        aria-current={route === owner ? "page" : undefined}
        onClick={() => onNavigate(route)}
      >
        <Icon name={icons[route] ?? "grid"} size={18} />
        <span>{m.nav.items[route]}</span>
      </button>
    </li>
  );

  return (
    <nav className={styles.sidebar} aria-label={m.nav.label}>
      <p className={styles.brand}>
        <BrandMark size={34} />
        <span>{m.app.name}</span>
      </p>
      {navGroups.map((group) => (
        <section
          key={group.id}
          className={styles.group}
          aria-labelledby={`nav-${group.id}`}
        >
          <h2 id={`nav-${group.id}`} className={styles.groupLabel}>
            {m.nav.groups[group.id]}
          </h2>
          <ul className={styles.list}>{group.routes.map(item)}</ul>
        </section>
      ))}
      <ul className={`${styles.list} ${styles.footer}`}>
        {footerRoutes.map(item)}
      </ul>
    </nav>
  );
}
