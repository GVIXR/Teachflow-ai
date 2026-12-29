import { isRecord } from "./core/validation";
import {
  educationLevels,
  outputLanguages,
  type EducationLevel,
  type OutputLanguage,
} from "./education";
import type { WorkflowId } from "./workflow/definition";
import type { WorkflowRoute } from "./routing";

/** Languages the interface itself is available in. */
export const uiLocales = ["en", "id"] as const;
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
  /**
   * Per-workflow provider routing overrides.
   * Missing entries mean "use global activeProviderId".
   */
  workflowRouting: Partial<Record<WorkflowId, WorkflowRoute>>;
}

export const defaultPreferences: Readonly<UserPreferences> = {
  uiLocale: "en",
  defaultOutputLanguage: "en",
  defaultEducationLevel: null,
  activeProviderId: null,
  uiTheme: "system",
  workflowRouting: {},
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

function parseWorkflowRoute(raw: unknown): WorkflowRoute {
  if (!isRecord(raw)) return { providerId: null, fallbackProviderId: null };
  return {
    providerId:
      typeof raw.providerId === "string" && raw.providerId.trim()
        ? raw.providerId
        : null,
    fallbackProviderId:
      typeof raw.fallbackProviderId === "string" &&
      raw.fallbackProviderId.trim()
        ? raw.fallbackProviderId
        : null,
  };
}

const knownWorkflowIds: readonly WorkflowId[] = ["quiz-generator"];

function parseWorkflowRouting(
  raw: unknown,
): Partial<Record<WorkflowId, WorkflowRoute>> {
  if (!isRecord(raw)) return {};
  const result: Partial<Record<WorkflowId, WorkflowRoute>> = {};
  for (const id of knownWorkflowIds) {
    if (id in raw) {
      result[id] = parseWorkflowRoute(raw[id]);
    }
  }
  return result;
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
    workflowRouting: parseWorkflowRouting(data.workflowRouting),
  };
}
