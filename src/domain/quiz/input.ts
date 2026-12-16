import { FieldReader, isRecord, type Validation } from "../core/validation";
import {
  educationLevels,
  gradeRanges,
  outputLanguages,
  type EducationLevel,
  type OutputLanguage,
} from "../education";

export const questionTypes = [
  "multiple-choice",
  "true-false",
  "short-answer",
  "essay",
] as const;
export type QuestionType = (typeof questionTypes)[number];

export const difficulties = ["easy", "medium", "hard", "mixed"] as const;
export type Difficulty = (typeof difficulties)[number];

export const quizLimits = {
  subjectMaxLength: 80,
  topicMaxLength: 200,
  minQuestions: 1,
  maxQuestions: 50,
  maxLearningObjectives: 5,
  learningObjectiveMaxLength: 200,
} as const;

/** Validated request for the Quiz Generator. */
export interface QuizInput {
  subject: string;
  topic: string;
  educationLevel: EducationLevel;
  /** School grade 1–12; must fall inside the education level's range. */
  grade: number;
  questionCount: number;
  questionTypes: QuestionType[];
  difficulty: Difficulty;
  outputLanguage: OutputLanguage;
  /** Optional goals the quiz should assess; empty when not given. */
  learningObjectives: string[];
}

export function validateQuizInput(raw: unknown): Validation<QuizInput> {
  const data = isRecord(raw) ? raw : {};
  const r = new FieldReader();

  const subject = r.text(data.subject, "subject", quizLimits.subjectMaxLength);
  const topic = r.text(data.topic, "topic", quizLimits.topicMaxLength);
  const educationLevel = r.oneOf(
    data.educationLevel,
    "educationLevel",
    educationLevels,
  );
  const range = educationLevel
    ? gradeRanges[educationLevel]
    : { min: 1, max: 12 };
  const grade = r.integer(data.grade, "grade", range.min, range.max);
  const questionCount = r.integer(
    data.questionCount,
    "questionCount",
    quizLimits.minQuestions,
    quizLimits.maxQuestions,
  );
  const types = r.someOf(data.questionTypes, "questionTypes", questionTypes);
  const difficulty = r.oneOf(data.difficulty, "difficulty", difficulties);
  const outputLanguage = r.oneOf(
    data.outputLanguage,
    "outputLanguage",
    outputLanguages,
  );
  const learningObjectives = r.optionalTextList(
    data.learningObjectives,
    "learningObjectives",
    quizLimits.maxLearningObjectives,
    quizLimits.learningObjectiveMaxLength,
  );

  return r.finish(() => ({
    subject: subject!,
    topic: topic!,
    educationLevel: educationLevel!,
    grade: grade!,
    questionCount: questionCount!,
    questionTypes: types!,
    difficulty: difficulty!,
    outputLanguage: outputLanguage!,
    learningObjectives: learningObjectives!,
  }));
}
