import { useTheme } from "../theme/ThemeProvider";
import { useMessages } from "../../i18n";
import styles from "./ThemeToggle.module.css";
import type { ThemeMode } from "../../domain/preferences";
import { MonitorIcon, MoonIcon, SunIcon } from "./Icons";

const CYCLE: ThemeMode[] = ["system", "light", "dark"];

export function ThemeToggle() {
  const { mode, setMode } = useTheme();
  const m = useMessages();

  const handleClick = () => {
    const next = CYCLE[(CYCLE.indexOf(mode) + 1) % CYCLE.length];
    setMode(next);
  };

  const label = m.pages.settings.themeMode[mode];

  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={handleClick}
      aria-label={`${m.pages.settings.themeLabel}: ${label}`}
      title={`${m.pages.settings.themeLabel}: ${label}`}
    >
      <span className={styles.icon} aria-hidden="true">
        {mode === "light" ? (
          <SunIcon size={16} />
        ) : mode === "dark" ? (
          <MoonIcon size={16} />
        ) : (
          <MonitorIcon size={16} />
        )}
      </span>
      <span className={styles.label}>
        {m.pages.settings.themeLabel}: {label}
      </span>
    </button>
  );
}
