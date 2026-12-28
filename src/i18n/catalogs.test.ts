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
