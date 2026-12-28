import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { AppError } from "../domain/core/errors";
import type { UiLocale, UserPreferences } from "../domain/preferences";
import { loadPreferences, savePreferences } from "../lib/storage";

type LocaleContextValue = {
  locale: UiLocale;
  /**
   * Optimistically switches the UI, persists the full preferences, and rolls
   * back both the UI and returned false if persistence fails.
   */
  setLocale: (
    locale: UiLocale,
    preferences: UserPreferences,
  ) => Promise<boolean>;
  error: AppError | null;
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: async () => false,
  error: null,
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>("en");
  const [error, setError] = useState<AppError | null>(null);

  useEffect(() => {
    let active = true;
    void loadPreferences().then((result) => {
      if (!active) return;
      if (result.ok) setLocaleState(result.value.uiLocale);
      else setError(result.error);
    });
    return () => {
      active = false;
    };
  }, []);

  const setLocale = async (
    next: UiLocale,
    preferences: UserPreferences,
  ): Promise<boolean> => {
    const previous = locale;
    setLocaleState(next);
    setError(null);
    const result = await savePreferences(preferences);
    if (result.ok) return true;
    setLocaleState(previous);
    setError(result.error);
    return false;
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale, error }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
