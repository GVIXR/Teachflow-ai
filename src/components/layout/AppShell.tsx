import { useEffect, useState, type ReactNode } from "react";
import { useMessages } from "../../i18n";
import { CloseIcon, MenuIcon } from "../ui/Icons";
import styles from "./AppShell.module.css";

/** Responsive two-column frame: navigation sidebar on desktop, collapsible drawer on narrow viewports. */
export function AppShell({
  sidebar,
  children,
}: {
  sidebar: ReactNode;
  children: ReactNode;
}) {
  const m = useMessages();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  return (
    <div className={styles.shell}>
      <a href="#main-content" className={styles.skipLink}>
        {m.nav.skipToContent}
      </a>

      <header className={styles.mobileBar}>
        <span className={styles.mobileBrand}>{m.app.name}</span>
        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={navOpen}
          aria-controls="app-sidebar-drawer"
          aria-label={navOpen ? m.nav.closeMenu : m.nav.openMenu}
          onClick={() => setNavOpen((open) => !open)}
        >
          {navOpen ? <CloseIcon size={18} /> : <MenuIcon size={18} />}
        </button>
      </header>

      {navOpen && (
        <div
          className={styles.backdrop}
          aria-hidden="true"
          onClick={() => setNavOpen(false)}
        />
      )}

      <div
        id="app-sidebar-drawer"
        className={[styles.sidebarSlot, navOpen ? styles.sidebarSlotOpen : ""]
          .filter(Boolean)
          .join(" ")}
        onClick={(e) => {
          if (
            navOpen &&
            e.target instanceof Element &&
            e.target.closest("button")
          ) {
            setNavOpen(false);
          }
        }}
      >
        {sidebar}
      </div>

      <main id="main-content" tabIndex={-1} className={styles.main}>
        {children}
      </main>
    </div>
  );
}
