export type FormatValues = Record<string, string | number>;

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

/** A date in the interface language. An invalid date is returned unchanged. */
export function formatDate(
  iso: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, options).format(date);
}

/** A number in the interface language, e.g. 1,000 or 1.000. */
export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}
