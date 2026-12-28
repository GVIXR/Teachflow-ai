import { describe, expect, it } from "vitest";
import { en } from "./en";
import { id } from "./id";

function leaves(value: unknown, prefix = ""): Array<[string, string]> {
  if (Array.isArray(value)) return [[prefix, JSON.stringify(value)]];
  if (typeof value !== "object" || value === null)
    return [[prefix, String(value)]];
  return Object.entries(value).flatMap(([key, child]) =>
    leaves(child, prefix ? `${prefix}.${key}` : key),
  );
}

const english = new Map(leaves(en));
const indonesian = new Map(leaves(id));

describe("catalog copy regressions", () => {
  it("removes the stale Only English availability copy", () => {
    const enCopy = en.pages.settings.fields.uiLocale.description;
    const idCopy = id.pages.settings.fields.uiLocale.description;

    expect(enCopy).not.toMatch(/only english/i);
    expect(idCopy).not.toMatch(/only english/i);
    expect(enCopy).toMatch(/language/i);
    expect(idCopy).toMatch(/bahasa/i);
  });

  it("keeps EN and ID locale copy distinct and non-empty", () => {
    const enCopy = en.pages.settings.fields.uiLocale.description;
    const idCopy = id.pages.settings.fields.uiLocale.description;

    expect(enCopy.length).toBeGreaterThan(0);
    expect(idCopy.length).toBeGreaterThan(0);
    expect(enCopy).not.toBe(idCopy);
  });

  it("does not contain hardcoded Indonesian batas in either catalog", () => {
    for (const [path, value] of english) {
      expect(value).not.toContain("(batas)");
      expect(path).not.toContain("(batas)");
    }
    for (const [path, value] of indonesian) {
      expect(value).not.toContain("(batas)");
      expect(path).not.toContain("(batas)");
    }
  });

  it("does not contain stale English availability copy in ID", () => {
    for (const [path, value] of indonesian) {
      expect(value).not.toMatch(/only english/i);
      expect(path).not.toMatch(/only english/i);
    }
  });
});
