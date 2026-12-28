import type { FieldError } from "../domain/core/validation";
import type { Messages } from "./en";
import { format } from "./format";

export function formatFieldError(
  error: FieldError,
  validation: Messages["validation"],
): string {
  const params = error.params;
  switch (error.code) {
    case "required":
      return validation.required;
    case "too_long": {
      const max = params?.max;
      const index = params?.index;
      if (typeof index === "number" && max !== undefined) {
        return format(validation.tooLongItem, {
          index: String(index + 1),
          max: String(max),
        });
      }
      return max !== undefined
        ? format(validation.tooLong, { max: String(max) })
        : validation.invalidFormat;
    }
    case "not_integer":
      return validation.notInteger;
    case "out_of_range": {
      const min = params?.min;
      const max = params?.max;
      if (min === 0 && max !== undefined) {
        return format(validation.tooManyItems, { max: String(max) });
      }
      if (min !== undefined && max !== undefined) {
        return format(validation.outOfRange, {
          min: String(min),
          max: String(max),
        });
      }
      return validation.invalidFormat;
    }
    case "invalid_option":
      return validation.invalidOption;
    case "duplicate":
      return validation.duplicate;
    case "invalid_format":
      return validation.invalidFormat;
    case "not_allowed": {
      if (params?.reason === "https_required") {
        return validation.httpsRequired;
      }
      if (params?.reason === "loopback_required") {
        return validation.loopbackRequired;
      }
      return validation.notAllowed;
    }
  }
}
