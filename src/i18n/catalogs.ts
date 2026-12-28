import { createContext, useContext } from "react";
import type { UiLocale } from "../domain/preferences";
import { en, type Messages } from "./en";
import { id } from "./id";

/** Supported UI locales: `UiLocale` is the single source of truth. */
export type Locale = UiLocale;

/** `Record<Locale, Messages>` fails compilation if a locale has no catalog. */
export const catalogs: Record<Locale, Messages> = { en, id };

export const I18nContext = createContext<{
  locale: Locale;
  messages: Messages;
}>({ locale: "en", messages: en });

/** The active locale's UI strings. */
export function useMessages(): Messages {
  return useContext(I18nContext).messages;
}
