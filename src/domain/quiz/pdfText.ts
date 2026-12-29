/**
 * The PDF export uses the fonts built into every PDF reader, which only have
 * Western European characters. Any other one (√, ≤, π, Arabic) would come out
 * as a wrong character and spoil the rest of its line.
 */
const unsupported = /[^\n\t\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/u;

/** Swaps typographic spaces, hyphens and minus signs for plain ones. */
export function toPdfText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u2000-\u200A\u202F]/g, " ")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/\u2212/g, "–");
}

export function canShowInPdf(text: string): boolean {
  return !unsupported.test(toPdfText(text));
}
