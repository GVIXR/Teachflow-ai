import type { Quiz } from "./output";

export interface QuizMarkdownLabels {
  answerTrue: string;
  answerFalse: string;
  answerLabel: string;
  sampleAnswerLabel: string;
  guidanceLabel: string;
  explanationLabel: string;
}

export function formatQuizMarkdown(
  quiz: Quiz,
  labels: QuizMarkdownLabels,
  includeAnswers = true,
): string {
  const lines: string[] = [`# ${quiz.title}`, ""];

  quiz.questions.forEach((question, index) => {
    lines.push(`${index + 1}. ${question.prompt}`);

    switch (question.type) {
      case "multiple-choice": {
        question.options.forEach((opt, optIndex) => {
          const letter = String.fromCharCode(65 + optIndex);
          const marker =
            includeAnswers && optIndex === question.correctOption
              ? " [Correct]"
              : "";
          lines.push(`   - ${letter}. ${opt}${marker}`);
        });
        if (includeAnswers && question.explanation) {
          lines.push(`   - ${labels.explanationLabel} ${question.explanation}`);
        }
        break;
      }
      case "true-false": {
        if (includeAnswers) {
          const ans = question.answer ? labels.answerTrue : labels.answerFalse;
          const extra = question.explanation
            ? ` — ${question.explanation}`
            : "";
          lines.push(`   - ${labels.answerLabel} ${ans}${extra}`);
        }
        break;
      }
      case "short-answer": {
        if (includeAnswers) {
          lines.push(
            `   - ${labels.sampleAnswerLabel} ${question.sampleAnswer}`,
          );
        }
        break;
      }
      case "essay": {
        if (includeAnswers && question.guidance) {
          lines.push(`   - ${labels.guidanceLabel} ${question.guidance}`);
        }
        break;
      }
    }

    lines.push("");
  });

  return lines.join("\n").trimEnd() + "\n";
}
