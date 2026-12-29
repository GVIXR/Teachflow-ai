import { describe, expect, it } from "vitest";
import { canShowInPdf, toPdfText } from "./pdfText";

describe("canShowInPdf", () => {
  it("accepts everyday text, accents and simple maths", () => {
    expect(canShowInPdf("“Berapa 2×3 ÷ 5² ± ½?” – café, 30°, €5…\n")).toBe(
      true,
    );
  });

  it.each(["√16", "x ≤ 5", "π ≈ 3,14", "الدرس", "漢字", "😀"])(
    "refuses %s, which would print as other characters",
    (text) => expect(canShowInPdf(text)).toBe(false),
  );

  it("accepts typographic spaces, hyphens and minus signs as plain ones", () => {
    const text = "10\u202Fkm\u200B, sehari\u2011hari, \u22125";
    expect(canShowInPdf(text)).toBe(true);
    expect(toPdfText(text)).toBe("10 km, sehari-hari, –5");
  });
});
