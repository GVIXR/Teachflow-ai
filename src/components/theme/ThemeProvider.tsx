import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { type ThemeMode } from "../../domain/preferences";
import { loadPreferences, savePreferences } from "../../lib/storage";

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

const LS_KEY = "teachflow:theme";

const ThemeContext = createContext<ThemeContextValue>({
  mode: "system",
  setMode: () => {},
});

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/** Reads the stored theme from localStorage synchronously. */
function readStoredMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(LS_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    // localStorage not available
  }
  return "system";
}

/** Applies data-theme attribute to <html> for CSS token switching. */
function applyTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  if (mode === "system") {
    root.removeAttribute("data-theme");
  } else {
    root.setAttribute("data-theme", mode);
  }
}

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [mode, setModeState] = useState<ThemeMode>(readStoredMode);
  // Track whether the user has manually changed the theme after mount,
  // so the initial SQLite sync does not overwrite a newer user choice.
  const userChangedRef = useRef(false);

  useEffect(() => {
    applyTheme(mode);
  }, [mode]);

  useEffect(() => {
    loadPreferences().then((result) => {
      // Skip if the user already changed the theme while the read was in flight.
      if (!result.ok || userChangedRef.current) return;
      const stored = result.value.uiTheme;
      if (stored && stored !== mode) {
        setModeState(stored);
        try {
          localStorage.setItem(LS_KEY, stored);
        } catch {
          /* ignore */
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    userChangedRef.current = true;
    setModeState(next);
    try {
      localStorage.setItem(LS_KEY, next);
    } catch {
      /* ignore */
    }
    loadPreferences().then((result) => {
      if (!result.ok) return;
      savePreferences({ ...result.value, uiTheme: next });
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ mode, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}
