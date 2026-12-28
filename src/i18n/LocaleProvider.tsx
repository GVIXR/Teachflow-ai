import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { AppError } from "../domain/core/errors";
import type { UiLocale, UserPreferences } from "../domain/preferences";
import { defaultPreferences } from "../domain/preferences";
import { loadPreferences, savePreferences } from "../lib/storage";

type LocaleContextValue = {
  locale: UiLocale;
  /** Persist only the locale on top of the last saved preferences snapshot. */
  setLocale: (locale: UiLocale) => Promise<boolean>;
  /** Keep the provider's snapshot in sync after Settings saves all fields. */
  rememberPreferences: (preferences: UserPreferences) => void;
  saveError: AppError | null;
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: async () => false,
  rememberPreferences: () => {},
  saveError: null,
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>("en");
  const [savedPreferences, setSavedPreferences] =
    useState<UserPreferences>(defaultPreferences);
  const [saveError, setSaveError] = useState<AppError | null>(null);

  useEffect(() => {
    let active = true;
    void loadPreferences().then((result) => {
      if (!active || !result.ok) return;
      setSavedPreferences(result.value);
      setLocaleState(result.value.uiLocale);
    });
    return () => {
      active = false;
    };
  }, []);

  const rememberPreferences = (preferences: UserPreferences) => {
    setSavedPreferences(preferences);
  };

  const setLocale = async (next: UiLocale): Promise<boolean> => {
    const previous = locale;
    const nextPreferences = { ...savedPreferences, uiLocale: next };
    setLocaleState(next);
    setSaveError(null);
    const result = await savePreferences(nextPreferences);
    if (result.ok) {
      setSavedPreferences(nextPreferences);
      return true;
    }
    setLocaleState(previous);
    setSaveError(result.error);
    return false;
  };

  return (
    <LocaleContext.Provider
      value={{ locale, setLocale, rememberPreferences, saveError }}
    >
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
