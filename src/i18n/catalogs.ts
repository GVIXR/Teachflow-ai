import { createContext, useContext } from "react";
import type { UiLocale } from "../domain/preferences";
import { en, type Messages } from "./en";
import { id } from "./id";

/** Supported UI locales: add one to `uiLocales` in the domain, then its catalog here. */
export type Locale = UiLocale;

export const catalogs: Record<Locale, Messages> = { en, id };

export const I18nContext = createContext<{
  locale: Locale;
  messages: Messages;
}>({ locale: "en", messages: en });

/** The active locale's UI strings. */
export function useMessages(): Messages {
  return useContext(I18nContext).messages;
}

/** The active locale, for formatting dates and numbers. */
export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}
