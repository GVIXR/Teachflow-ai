import { isRecord } from "./core/validation";
import {
  educationLevels,
  outputLanguages,
  type EducationLevel,
  type OutputLanguage,
} from "./education";

/** Languages the interface itself is available in. */
export const uiLocales = ["en"] as const;
export type UiLocale = (typeof uiLocales)[number];

/** UI color theme preference. "system" follows the OS setting. */
export const themeModes = ["light", "dark", "system"] as const;
export type ThemeMode = (typeof themeModes)[number];

export interface UserPreferences {
  uiLocale: UiLocale;
  /** Pre-filled output language for new workflows. */
  defaultOutputLanguage: OutputLanguage;
  /** Pre-filled education level for new workflows, if the teacher set one. */
  defaultEducationLevel: EducationLevel | null;
  /** Provider used for new workflow runs; null until the teacher picks one. */
  activeProviderId: string | null;
  /** User's preferred color theme. "system" follows OS preference. */
  uiTheme: ThemeMode;
}

export const defaultPreferences: Readonly<UserPreferences> = {
  uiLocale: "en",
  defaultOutputLanguage: "en",
  defaultEducationLevel: null,
  activeProviderId: null,
  uiTheme: "system",
};

function pick<T extends string>(
  raw: unknown,
  options: readonly T[],
  fallback: T,
): T {
  return typeof raw === "string" && options.includes(raw as T)
    ? (raw as T)
    : fallback;
}

/**
 * Reads stored preferences. Stored data may come from an older version or be
 * damaged, so each invalid field falls back to its default instead of failing.
 */
export function parsePreferences(raw: unknown): UserPreferences {
  const data = isRecord(raw) ? raw : {};
  const level = data.defaultEducationLevel;
  const provider = data.activeProviderId;

  return {
    uiLocale: pick(data.uiLocale, uiLocales, defaultPreferences.uiLocale),
    defaultOutputLanguage: pick(
      data.defaultOutputLanguage,
      outputLanguages,
      defaultPreferences.defaultOutputLanguage,
    ),
    defaultEducationLevel:
      typeof level === "string" &&
      educationLevels.includes(level as EducationLevel)
        ? (level as EducationLevel)
        : null,
    activeProviderId:
      typeof provider === "string" && provider.trim() !== "" ? provider : null,
    uiTheme: pick(data.uiTheme, themeModes, "system"),
  };
}
