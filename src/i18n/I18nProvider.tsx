import { useEffect, type ReactNode } from "react";
import { I18nContext, catalogs, type Locale } from "./catalogs";

/**
 * Provides the active locale's messages. `LocaleProvider` chooses the locale.
 */
export function I18nProvider({
  locale = "en",
  children,
}: {
  locale?: Locale;
  children: ReactNode;
}) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <I18nContext value={{ locale, messages: catalogs[locale] }}>
      {children}
    </I18nContext>
  );
}
