/**
 * School structure and output languages shared by all educational workflows.
 * Levels follow a 12-grade system (e.g. Indonesia: SD 1–6, SMP 7–9, SMA/SMK
 * 10–12).
 */
export const educationLevels = [
  "primary",
  "lower-secondary",
  "upper-secondary",
  "vocational",
] as const;
export type EducationLevel = (typeof educationLevels)[number];

export const gradeRanges: Readonly<
  Record<EducationLevel, { min: number; max: number }>
> = {
  primary: { min: 1, max: 6 },
  "lower-secondary": { min: 7, max: 9 },
  "upper-secondary": { min: 10, max: 12 },
  vocational: { min: 10, max: 12 },
};

/** Languages generated material can be written in (BCP 47 tags). */
export const outputLanguages = ["en", "id"] as const;
export type OutputLanguage = (typeof outputLanguages)[number];
