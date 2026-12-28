import { describe, expect, it } from "vitest";
import { catalogs, type Locale } from "./catalogs";
import { en, type Messages } from "./en";
import { id } from "./id";

function leafPaths(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) return [`${prefix}[]`];
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.keys(value).flatMap((key) =>
    leafPaths(
      (value as Record<string, unknown>)[key],
      prefix ? `${prefix}.${key}` : key,
    ),
  );
}

function entries(value: unknown, prefix = ""): Array<[string, string]> {
  if (Array.isArray(value)) return [[prefix, JSON.stringify(value)]];
  if (typeof value !== "object" || value === null)
    return [[prefix, String(value)]];
  return Object.entries(value).flatMap(([key, child]) =>
    entries(child, prefix ? `${prefix}.${key}` : key),
  );
}

function placeholders(value: string): string[] {
  return (value.match(/\{\w+\}/g) ?? []).sort();
}

const PR_46_TRANSLATION_EXCEPTIONS = [
  "pages.tools.title",
  "pages.tools.description",
  "pages.tools.emptyTitle",
  "pages.tools.emptyBody",
  "pages.dashboard.actions.openTools",
] as const;

const INTENTIONAL_IDENTICAL_TRANSLATIONS = [
  "app.name",
  "labels.outputLanguages.id",
  "labels.protocols.openai",
  "labels.protocols.anthropic",
  "labels.protocols.gemini",
  "labels.protocols.ollama",
  "labels.protocols.agy",
  "labels.protocols.claude-code",
  "labels.protocols.codex",
  "pages.resources.detail.model",
  "pages.aiProviders.fields.model",
  "pages.device.hardware.cpu",
  "pages.device.hardware.ram",
  "pages.device.hardware.gpu",
  "pages.device.hardware.vram",
  "pages.device.hardware.kernel",
  "pages.device.hardware.unknown",
  "pages.device.software.ollama",
  "pages.device.software.lmStudio",
  "pages.device.models.pullCommand",
] as const;

describe("i18n catalogs", () => {
  it("exports a catalog for every supported locale", () => {
    expect(Object.keys(catalogs).sort()).toEqual(["en", "id"]);
  });

  it("keeps the id key set identical to the English source", () => {
    expect(leafPaths(id).sort()).toEqual(leafPaths(en).sort());
  });

  it("exports id through the Messages type and Locale catalog map", () => {
    const messages: Messages = id;
    const locale: Locale = "id";
    expect(catalogs[locale]).toBe(messages);
  });

  it("requires every identical Indonesian leaf to be explicitly allowed", () => {
    const english = new Map(entries(en));
    const indonesian = new Map(entries(id));
    const allowed = new Set<string>([
      ...PR_46_TRANSLATION_EXCEPTIONS,
      ...INTENTIONAL_IDENTICAL_TRANSLATIONS,
    ]);
    const identical = [...english].flatMap(([path, value]) =>
      indonesian.get(path) === value &&
      !PR_46_TRANSLATION_EXCEPTIONS.includes(
        path as (typeof PR_46_TRANSLATION_EXCEPTIONS)[number],
      )
        ? [path]
        : [],
    );

    expect(identical.filter((path) => !allowed.has(path))).toEqual([]);
    expect(
      INTENTIONAL_IDENTICAL_TRANSLATIONS.filter(
        (path) => !identical.includes(path),
      ),
    ).toEqual([]);
  });

  it("preserves every placeholder name between en and id", () => {
    const english = new Map(entries(en));
    const indonesian = new Map(entries(id));
    expect(indonesian.size).toBe(english.size);

    for (const [path, value] of english) {
      expect(indonesian.has(path), `missing id key: ${path}`).toBe(true);
      expect(placeholders(indonesian.get(path)!), path).toEqual(
        placeholders(value),
      );
    }
  });
});
