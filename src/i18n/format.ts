import type { UiLocale } from "../domain/preferences";

export type FormatValues = Record<string, string | number>;

export type PluralForms = Record<string, string>;

/**
 * Fill `{name}` placeholders. Unknown placeholders are left as-is so a
 * missing value is visible in the UI instead of silently disappearing.
 */
export function format(template: string, values: FormatValues = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key)
      ? String(values[key])
      : match,
  );
}

/**
 * Locale-aware date formatting. Invalid dates return an empty string; an
 * unsupported locale falls back to English rather than the webview locale.
 */
export function formatDate(
  value: Date | number | string,
  locale: UiLocale,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return new Intl.DateTimeFormat("en", options).format(date);
  }
}

/**
 * Locale-aware number formatting. Non-finite values return an empty string;
 * an unsupported locale falls back to English.
 */
export function formatNumber(
  value: number,
  locale: UiLocale,
  options: Intl.NumberFormatOptions = {},
): string {
  if (!Number.isFinite(value)) return "";
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return new Intl.NumberFormat("en", options).format(value);
  }
}

/**
 * Locale-aware plural selection. Missing forms fall back to `other`; an
 * unsupported locale falls back to English plural rules.
 */
export function formatPlural(
  count: number,
  locale: UiLocale,
  forms: PluralForms,
): string {
  const fallback = forms.other ?? String(count);
  if (!Number.isInteger(count)) return fallback;
  const resolve = (form: string | undefined): string =>
    (form ?? fallback).replace(/\{count\}/g, String(count));
  try {
    const category = new Intl.PluralRules(locale).select(count);
    return resolve(forms[category] ?? forms.one);
  } catch {
    const category = new Intl.PluralRules("en").select(count);
    return resolve(forms[category] ?? forms.one);
  }
}
