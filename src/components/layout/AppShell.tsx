import type { ReactNode } from "react";
import styles from "./AppShell.module.css";

/**
 * Frame: navigation on the left; a top bar over the active page on the
 * right. Only the page scrolls.
 */
export function AppShell({
  sidebar,
  topbar,
  children,
}: {
  sidebar: ReactNode;
  topbar: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      {sidebar}
      <div className={styles.column}>
        {topbar}
        <main className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
