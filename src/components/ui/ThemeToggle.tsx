import { useTheme } from "../theme/ThemeProvider";
import { useMessages } from "../../i18n";
import styles from "./ThemeToggle.module.css";
import type { ThemeMode } from "../../domain/preferences";

const CYCLE: ThemeMode[] = ["system", "light", "dark"];

export function ThemeToggle() {
  const { mode, setMode } = useTheme();
  const m = useMessages();

  const handleClick = () => {
    const next = CYCLE[(CYCLE.indexOf(mode) + 1) % CYCLE.length];
    setMode(next);
  };

  const icon = mode === "light" ? "☀︎" : mode === "dark" ? "☽" : "⊙";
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
        {icon}
      </span>
      <span className={styles.label}>{label}</span>
    </button>
  );
}
