import { err, ok, type Result } from "./result";

/**
 * Field errors carry a code plus parameters, not a sentence: the UI turns them
 * into localized messages.
 */
export type FieldErrorCode =
  | "required"
  | "too_long"
  | "not_integer"
  | "out_of_range"
  | "invalid_option"
  | "duplicate"
  | "invalid_format"
  | "not_allowed";

export interface FieldError {
  field: string;
  code: FieldErrorCode;
  params?: Readonly<Record<string, string | number>>;
}

export type Validation<T> = Result<T, FieldError[]>;

/**
 * Collects field errors while reading untrusted input. Each reader returns the
 * cleaned value, or `undefined` after recording an error.
 */
export class FieldReader {
  readonly errors: FieldError[] = [];

  fail(
    field: string,
    code: FieldErrorCode,
    params?: FieldError["params"],
  ): undefined {
    this.errors.push(params ? { field, code, params } : { field, code });
    return undefined;
  }

  /** Trimmed, non-empty string no longer than `max`. */
  text(raw: unknown, field: string, max: number): string | undefined {
    if (typeof raw !== "string" || raw.trim() === "") {
      return this.fail(field, "required");
    }
    const value = raw.trim();
    if (value.length > max) return this.fail(field, "too_long", { max });
    return value;
  }

  /** Like `text`, but empty or missing input yields `undefined` without error. */
  optionalText(raw: unknown, field: string, max: number): string | undefined {
    if (raw === undefined || raw === null) return undefined;
    if (typeof raw === "string" && raw.trim() === "") return undefined;
    return this.text(raw, field, max);
  }

  integer(
    raw: unknown,
    field: string,
    min: number,
    max: number,
  ): number | undefined {
    if (raw === undefined || raw === null || raw === "") {
      return this.fail(field, "required");
    }
    if (typeof raw !== "number" || !Number.isInteger(raw)) {
      return this.fail(field, "not_integer");
    }
    if (raw < min || raw > max) {
      return this.fail(field, "out_of_range", { min, max });
    }
    return raw;
  }

  oneOf<T extends string>(
    raw: unknown,
    field: string,
    options: readonly T[],
  ): T | undefined {
    if (raw === undefined || raw === null || raw === "") {
      return this.fail(field, "required");
    }
    if (typeof raw !== "string" || !options.includes(raw as T)) {
      return this.fail(field, "invalid_option");
    }
    return raw as T;
  }

  /** Non-empty list of distinct options. */
  someOf<T extends string>(
    raw: unknown,
    field: string,
    options: readonly T[],
  ): T[] | undefined {
    if (!Array.isArray(raw) || raw.length === 0) {
      return this.fail(field, "required");
    }
    if (raw.some((item) => !options.includes(item as T))) {
      return this.fail(field, "invalid_option");
    }
    if (new Set(raw).size !== raw.length) return this.fail(field, "duplicate");
    return raw as T[];
  }

  /**
   * Optional list of short texts. Missing input yields `[]`; blank entries are
   * dropped; each entry is trimmed.
   */
  optionalTextList(
    raw: unknown,
    field: string,
    maxItems: number,
    maxLength: number,
  ): string[] | undefined {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw) || raw.some((item) => typeof item !== "string")) {
      return this.fail(field, "invalid_format");
    }
    const items = (raw as string[])
      .map((item) => item.trim())
      .filter((item) => item !== "");
    if (items.length > maxItems) {
      return this.fail(field, "out_of_range", { min: 0, max: maxItems });
    }
    const tooLong = items.findIndex((item) => item.length > maxLength);
    if (tooLong !== -1) {
      return this.fail(field, "too_long", { max: maxLength, index: tooLong });
    }
    return items;
  }

  /** Returns `value` if no error was recorded, else all errors. */
  finish<T>(build: () => T): Validation<T> {
    return this.errors.length > 0 ? err(this.errors) : ok(build());
  }
}

export function isRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}
