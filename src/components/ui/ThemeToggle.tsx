import { useSyncExternalStore } from "react";
import { useTheme } from "../theme/ThemeProvider";
import { useMessages } from "../../i18n";
import type { ThemeMode } from "../../domain/preferences";
import { Icon, type IconName } from "./Icon";
import styles from "./ThemeToggle.module.css";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia
    ? window.matchMedia(DARK_QUERY).matches
    : false;
}

/** Whether the app is showing its dark theme right now. */
function useShowsDark(mode: ThemeMode): boolean {
  const systemDark = useSyncExternalStore(
    subscribe,
    systemPrefersDark,
    () => false,
  );
  return mode === "dark" || (mode === "system" && systemDark);
}

/** Top-bar button: flips between the light and dark theme. */
export function ThemeToggle() {
  const { mode, setMode } = useTheme();
  const m = useMessages();
  const dark = useShowsDark(mode);
  const label = dark ? m.nav.switchToLight : m.nav.switchToDark;

  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={() => setMode(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
    >
      <Icon name={dark ? "sun" : "moon"} size={18} />
    </button>
  );
}

const options: ReadonlyArray<{ mode: ThemeMode; icon: IconName }> = [
  { mode: "light", icon: "sun" },
  { mode: "dark", icon: "moon" },
  { mode: "system", icon: "monitor" },
];

/** Settings control: Light, Dark or System, as one segmented choice. */
export function ThemeSwitch({ labelledBy }: { labelledBy: string }) {
  const { mode, setMode } = useTheme();
  const m = useMessages();

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className={styles.segmented}
    >
      {options.map((option) => (
        <label key={option.mode} className={styles.segment}>
          <input
            type="radio"
            name="theme-mode"
            value={option.mode}
            checked={mode === option.mode}
            onChange={() => setMode(option.mode)}
            className="visually-hidden"
          />
          <Icon name={option.icon} size={16} />
          <span>{m.pages.settings.themeMode[option.mode]}</span>
        </label>
      ))}
    </div>
  );
}
