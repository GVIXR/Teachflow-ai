import type { FieldError } from "../domain/core/validation";
import type { Messages } from "./en";
import { format } from "./format";

/** Turns a structured domain validation error into a localized user message. */
export function formatFieldError(
  error: FieldError,
  messages: Messages,
): string {
  const v = messages.validation;
  const params = error.params ?? {};

  switch (error.code) {
    case "required":
      return v.required;
    case "too_long":
      if (typeof params.max === "number") {
        return format(v.tooLong, { max: params.max });
      }
      return v.tooLongGeneric;
    case "not_integer":
      return v.notInteger;
    case "out_of_range":
      if (typeof params.min === "number" && typeof params.max === "number") {
        return format(v.outOfRange, { min: params.min, max: params.max });
      }
      if (typeof params.max === "number") {
        return format(v.outOfRangeMax, { max: params.max });
      }
      return v.outOfRangeGeneric;
    case "invalid_option":
      return v.invalidOption;
    case "duplicate":
      return v.duplicate;
    case "invalid_format":
      return v.invalidFormat;
    case "not_allowed":
      if (params.reason === "https_required") return v.httpsRequired;
      if (params.reason === "loopback_required") return v.loopbackRequired;
      return v.notAllowed;
  }
}
