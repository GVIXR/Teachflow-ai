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
