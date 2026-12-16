import type { ReactNode } from "react";
import styles from "./AppShell.module.css";

/** Two-column frame: navigation on the left, the active page on the right. */
export function AppShell({
  sidebar,
  children,
}: {
  sidebar: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      {sidebar}
      <main className={styles.main}>{children}</main>
    </div>
  );
}
