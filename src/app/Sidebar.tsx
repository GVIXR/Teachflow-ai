import type { ComponentType } from "react";
import { navGroups, type RouteId } from "./routes";
import { useMessages } from "../i18n";
import { ThemeToggle } from "../components/ui/ThemeToggle";
import {
  CloudIcon,
  CpuIcon,
  FolderIcon,
  GridIcon,
  HomeIcon,
  SlidersIcon,
  SparkQuizIcon,
} from "../components/ui/Icons";
import styles from "./Sidebar.module.css";

const routeIcons: Record<RouteId, ComponentType<{ size?: number }>> = {
  dashboard: HomeIcon,
  tools: GridIcon,
  quizGenerator: SparkQuizIcon,
  resources: FolderIcon,
  aiProviders: CloudIcon,
  device: CpuIcon,
  settings: SlidersIcon,
};

export function Sidebar({
  current,
  onNavigate,
}: {
  current: RouteId;
  onNavigate: (route: RouteId) => void;
}) {
  const m = useMessages();

  return (
    <nav className={styles.sidebar} aria-label={m.nav.label}>
      <p className={styles.brand}>{m.app.name}</p>
      {navGroups.map((group) => (
        <section
          key={group.id}
          className={styles.group}
          aria-labelledby={`nav-${group.id}`}
        >
          <h2 id={`nav-${group.id}`} className={styles.groupLabel}>
            {m.nav.groups[group.id]}
          </h2>
          <ul className={styles.list}>
            {group.routes.map((route) => {
              const Icon = routeIcons[route];
              return (
                <li key={route}>
                  <button
                    type="button"
                    className={styles.item}
                    aria-current={route === current ? "page" : undefined}
                    onClick={() => onNavigate(route)}
                  >
                    <span className={styles.itemIcon}>
                      <Icon size={16} />
                    </span>
                    <span>{m.nav.items[route]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <div className={styles.footer}>
        <ThemeToggle />
      </div>
    </nav>
  );
}
