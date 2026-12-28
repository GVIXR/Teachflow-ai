import { describe, expect, it } from "vitest";
import { en } from "./en";
import { formatFieldError } from "./fieldErrors";

describe("formatFieldError", () => {
  it("formats required and numeric bounds into readable English", () => {
    expect(
      formatFieldError({ field: "topic", code: "required" }, en.validation),
    ).toBe("This field is required.");
    expect(
      formatFieldError(
        {
          field: "questionCount",
          code: "out_of_range",
          params: { min: 1, max: 50 },
        },
        en.validation,
      ),
    ).toBe("Enter a value between 1 and 50.");
    expect(
      formatFieldError({ field: "grade", code: "not_integer" }, en.validation),
    ).toBe("Please enter a whole number.");
  });

  it("formats text length and item limit errors", () => {
    expect(
      formatFieldError(
        { field: "subject", code: "too_long", params: { max: 80 } },
        en.validation,
      ),
    ).toBe("Must be 80 characters or fewer.");
    expect(
      formatFieldError(
        {
          field: "learningObjectives",
          code: "out_of_range",
          params: { min: 0, max: 5 },
        },
        en.validation,
      ),
    ).toBe("Enter at most 5 items.");
    expect(
      formatFieldError(
        {
          field: "learningObjectives",
          code: "too_long",
          params: { max: 200, index: 1 },
        },
        en.validation,
      ),
    ).toBe("Item 2 must be 200 characters or fewer.");
  });

  it("formats URL policy reasons clearly", () => {
    expect(
      formatFieldError(
        {
          field: "baseUrl",
          code: "not_allowed",
          params: { reason: "https_required" },
        },
        en.validation,
      ),
    ).toBe("Cloud provider URLs must start with https://.");
    expect(
      formatFieldError(
        {
          field: "baseUrl",
          code: "not_allowed",
          params: { reason: "loopback_required" },
        },
        en.validation,
      ),
    ).toBe(
      "Local provider URLs must point to this computer (localhost or 127.0.0.1).",
    );
  });
});
