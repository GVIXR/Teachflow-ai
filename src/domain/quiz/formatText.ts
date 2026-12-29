import type { Quiz } from "./output";
import type { QuestionType } from "./input";

export interface QuizTextLabels {
  question: string;
  of: string;
  answerKeyHeading: string;
  /** Blanks for name and date on a student copy. */
  studentLine: string;
  answerLabel: string;
  answerTrue: string;
  answerFalse: string;
  sampleAnswerLabel: string;
  guidanceLabel: string;
  explanationLabel: string;
  questionTypes: Record<QuestionType, string>;
}

/**
 * Formats a quiz into clean plain text suitable for copying, printing, or
 * downloading as a `.txt` file. When `includeAnswers` is false, all answer
 * keys, sample answers, explanations, and guidance are omitted (student copy).
 */
export function formatQuizText(
  quiz: Quiz,
  options: {
    includeAnswers: boolean;
    labels: QuizTextLabels;
  },
): string {
  const { includeAnswers, labels } = options;
  const lines: string[] = [];

  lines.push(quiz.title);
  lines.push("=".repeat(Math.min(Math.max(quiz.title.length, 12), 72)));
  if (includeAnswers) {
    lines.push(labels.answerKeyHeading);
  }
  lines.push("");

  const total = quiz.questions.length;
  quiz.questions.forEach((q, idx) => {
    const num = idx + 1;
    lines.push(
      `${labels.question} ${num} ${labels.of} ${total} (${labels.questionTypes[q.type]})`,
    );
    lines.push(q.prompt);

    if (q.type === "multiple-choice") {
      q.options.forEach((opt, oi) => {
        const letter = String.fromCharCode(65 + oi);
        const marker = includeAnswers && oi === q.correctOption ? " *" : "";
        lines.push(`  ${letter}. ${opt}${marker}`);
      });
      if (includeAnswers) {
        const correctLetter = String.fromCharCode(65 + q.correctOption);
        lines.push(`${labels.answerLabel} ${correctLetter}`);
        if (q.explanation) {
          lines.push(`${labels.explanationLabel} ${q.explanation}`);
        }
      }
    } else if (q.type === "true-false") {
      if (includeAnswers) {
        lines.push(
          `${labels.answerLabel} ${q.answer ? labels.answerTrue : labels.answerFalse}`,
        );
        if (q.explanation) {
          lines.push(`${labels.explanationLabel} ${q.explanation}`);
        }
      }
    } else if (q.type === "short-answer") {
      if (includeAnswers) {
        lines.push(`${labels.sampleAnswerLabel} ${q.sampleAnswer}`);
      }
    } else if (q.type === "essay") {
      if (includeAnswers && q.guidance) {
        lines.push(`${labels.guidanceLabel} ${q.guidance}`);
      }
    }

    lines.push("");
  });

  return lines.join("\n").trimEnd() + "\n";
}

/** Builds a safe lowercase filename ending in `.txt`. */
export function quizTextFilename(
  title: string,
  includeAnswers: boolean,
): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const base = slug || "quiz";
  return `${base}${includeAnswers ? "-answer-key" : "-student"}.txt`;
}
