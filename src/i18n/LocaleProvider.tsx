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
  saveError: AppError | null;
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: async () => false,
  saveError: null,
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>("en");
  const [saveError, setSaveError] = useState<AppError | null>(null);

  useEffect(() => {
    let active = true;
    void loadPreferences().then((result) => {
      if (!active || !result.ok) return;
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
      setSaveError(latest.error);
      return false;
    }

    const nextPreferences = { ...latest.value, uiLocale: next };
    setLocaleState(next);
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
    <LocaleContext.Provider value={{ locale, setLocale, saveError }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
