import { describe, expect, it } from "vitest";
import { format } from "./format";

describe("format", () => {
  it("returns templates without placeholders unchanged", () => {
    expect(format("Settings")).toBe("Settings");
  });

  it("fills named placeholders", () => {
    expect(
      format("{count} questions for {grade}", { count: 10, grade: "Grade 7" }),
    ).toBe("10 questions for Grade 7");
  });

  it("fills a placeholder used more than once", () => {
    expect(format("{a} and {a}", { a: "x" })).toBe("x and x");
  });

  it("keeps unknown placeholders visible", () => {
    expect(format("Hello, {name}", {})).toBe("Hello, {name}");
  });

  it("does not resolve inherited object properties", () => {
    expect(format("{toString}", {})).toBe("{toString}");
  });

  it("does not interpret replacement patterns in values", () => {
    expect(format("{v}", { v: "$&$1" })).toBe("$&$1");
  });
});

import { formatDate, formatNumber, formatPlural } from "./format";
import type { UiLocale } from "../domain/preferences";

const iso = "2024-03-05T12:00:00.000Z";

describe("locale-aware formatting", () => {
  it("formats dates with the UI locale, not the webview locale", () => {
    const expectedId = new Intl.DateTimeFormat("id", {
      dateStyle: "medium",
    }).format(new Date(iso));
    const expectedEn = new Intl.DateTimeFormat("en", {
      dateStyle: "medium",
    }).format(new Date(iso));

    expect(formatDate(iso, "id")).toBe(expectedId);
    expect(formatDate(iso, "en")).toBe(expectedEn);
    expect(formatDate(iso, "id")).not.toBe(formatDate(iso, "en"));
  });

  it("formats numbers with the UI locale", () => {
    const expectedId = new Intl.NumberFormat("id").format(1234.5);
    const expectedEn = new Intl.NumberFormat("en").format(1234.5);

    expect(formatNumber(1234.5, "id")).toBe(expectedId);
    expect(formatNumber(1234.5, "en")).toBe(expectedEn);
    expect(formatNumber(1234.5, "id")).not.toBe(formatNumber(1234.5, "en"));
  });

  it("selects plural forms by locale", () => {
    const forms = {
      one: "1 soal",
      many: "1 soal",
      other: "{count} soal",
    };
    expect(formatPlural(1, "id", forms)).toBe("1 soal");
    expect(formatPlural(2, "id", forms)).toBe("2 soal");
    expect(
      formatPlural(1, "en", { one: "1 item", other: "{count} items" }),
    ).toBe("1 item");
    expect(
      formatPlural(2, "en", { one: "1 item", other: "{count} items" }),
    ).toBe("2 items");
  });

  it("returns an empty string for invalid dates and numbers", () => {
    expect(formatDate("not-a-date", "id")).toBe("");
    expect(formatNumber(Number.NaN, "id")).toBe("");
  });

  it("falls back to English for unsupported locales", () => {
    const isoDate = new Date(iso);
    expect(formatDate(iso, "not-a-locale" as UiLocale)).toBe(
      new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(isoDate),
    );
    expect(formatNumber(1234.5, "not-a-locale" as UiLocale)).toBe(
      new Intl.NumberFormat("en").format(1234.5),
    );
  });
});
