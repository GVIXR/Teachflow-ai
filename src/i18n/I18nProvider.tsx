import { useEffect, type ReactNode } from "react";
import { I18nContext, catalogs, type Locale } from "./catalogs";

/**
 * Provides the active locale's messages. Only English exists today; adding a
 * language means adding a catalog in `catalogs.ts` and a way to choose it.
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
