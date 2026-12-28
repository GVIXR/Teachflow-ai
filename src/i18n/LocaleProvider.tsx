import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { AppError } from "../domain/core/errors";
import type { UiLocale } from "../domain/preferences";
import { loadPreferences, savePreferences } from "../lib/storage";

type LocaleContextValue = {
  locale: UiLocale;
  /** Persist only the locale on top of the latest stored preferences. */
  setLocale: (locale: UiLocale) => Promise<boolean>;
  loadError: AppError | null;
  saveError: AppError | null;
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: async () => false,
  loadError: null,
  saveError: null,
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>("en");
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [saveError, setSaveError] = useState<AppError | null>(null);

  useEffect(() => {
    let active = true;
    void loadPreferences().then((result) => {
      if (!active) return;
      if (!result.ok) {
        setLoadError(result.error);
        return;
      }
      setLoadError(null);
      setLocaleState(result.value.uiLocale);
    });
    return () => {
      active = false;
    };
  }, []);

  const setLocale = async (next: UiLocale): Promise<boolean> => {
    const previous = locale;
    const latest = await loadPreferences();
    if (!latest.ok) {
      setSaveError(null);
      setLoadError(latest.error);
      return false;
    }

    const nextPreferences = { ...latest.value, uiLocale: next };
    setLocaleState(next);
    setLoadError(null);
    setSaveError(null);
    const result = await savePreferences(nextPreferences);
    if (result.ok) {
      return true;
    }
    setLocaleState(previous);
    setSaveError(result.error);
    return false;
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale, loadError, saveError }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
