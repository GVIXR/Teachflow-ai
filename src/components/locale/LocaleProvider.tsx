import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { defaultPreferences, type UiLocale } from "../../domain/preferences";
import type { AppError } from "../../domain/core/errors";
import { I18nProvider } from "../../i18n";
import { loadPreferences, savePreferences } from "../../lib/storage";

interface LocaleSetting {
  locale: UiLocale;
  /** Switches the whole interface now, and back if it can't be saved. */
  setLocale: (locale: UiLocale) => void;
  saving: boolean;
  error: AppError | null;
}

const LocaleSettingContext = createContext<LocaleSetting>({
  locale: defaultPreferences.uiLocale,
  setLocale: () => {},
  saving: false,
  error: null,
});

/** For the language setting. To show text or dates, use the i18n hooks. */
export function useLocaleSetting(): LocaleSetting {
  return useContext(LocaleSettingContext);
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>(
    defaultPreferences.uiLocale,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  // A choice made while the stored one still loads must not be overwritten.
  const chosen = useRef(false);

  useEffect(() => {
    let active = true;
    loadPreferences().then((result) => {
      if (active && result.ok && !chosen.current) {
        setLocaleState(result.value.uiLocale);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setLocale = useCallback(
    async (next: UiLocale) => {
      chosen.current = true;
      setLocaleState(next);
      setSaving(true);
      setError(null);
      // Only the language: everything else may have changed since the start.
      const fresh = await loadPreferences();
      const result = fresh.ok
        ? await savePreferences({ ...fresh.value, uiLocale: next })
        : fresh;
      if (!result.ok) {
        setLocaleState(locale);
        setError(result.error);
      }
      setSaving(false);
    },
    [locale],
  );

  return (
    <LocaleSettingContext value={{ locale, setLocale, saving, error }}>
      <I18nProvider locale={locale}>{children}</I18nProvider>
    </LocaleSettingContext>
  );
}
