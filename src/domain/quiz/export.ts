import type { Quiz, QuizQuestion } from "./output";

export interface QuizMarkdownLabels {
  answerTrue: string;
  answerFalse: string;
  answerLabel: string;
  sampleAnswerLabel: string;
  guidanceLabel: string;
  explanationLabel: string;
  correctMarker?: string;
}

export function formatQuizMarkdown(
  quiz: Quiz,
  labels: QuizMarkdownLabels,
  includeAnswers = true,
): string {
  const lines: string[] = [`# ${escapeMarkdown(quiz.title)}`, ""];

  quiz.questions.forEach((question, index) => {
    lines.push(`${index + 1}. ${escapeMarkdown(question.prompt)}`);

    switch (question.type) {
      case "multiple-choice": {
        question.options.forEach((opt, optIndex) => {
          const letter = String.fromCharCode(65 + optIndex);
          const marker =
            includeAnswers && optIndex === question.correctOption
              ? ` [${labels.correctMarker ?? "Correct"}]`
              : "";
          lines.push(`   - ${letter}. ${escapeMarkdown(opt)}${marker}`);
        });
        if (includeAnswers && question.explanation) {
          lines.push(
            `   - ${labels.explanationLabel} ${escapeMarkdown(question.explanation)}`,
          );
        }
        break;
      }
      case "true-false": {
        if (includeAnswers) {
          const ans = question.answer ? labels.answerTrue : labels.answerFalse;
          const extra = question.explanation
            ? ` — ${escapeMarkdown(question.explanation)}`
            : "";
          lines.push(`   - ${labels.answerLabel} ${ans}${extra}`);
        }
        break;
      }
      case "short-answer": {
        if (includeAnswers) {
          lines.push(
            `   - ${labels.sampleAnswerLabel} ${escapeMarkdown(question.sampleAnswer)}`,
          );
        }
        break;
      }
      case "essay": {
        if (includeAnswers && question.guidance) {
          lines.push(
            `   - ${labels.guidanceLabel} ${escapeMarkdown(question.guidance)}`,
          );
        }
        break;
      }
    }

    lines.push("");
  });

  return lines.join("\n").trimEnd() + "\n";
}

export interface QuizExportLabels extends QuizMarkdownLabels {
  questionTypes: Record<QuizQuestion["type"], string>;
  columns: {
    question: string;
    type: string;
    options: string;
    answer: string;
    explanation: string;
    sampleAnswer: string;
    guidance: string;
  };
}

function escapeMarkdown(value: string): string {
  const special = "\\`*_{}[]()#+.!|>~-";
  return value
    .replace(/\r\n|\r|\n/g, " ")
    .split("")
    .map((character) =>
      special.includes(character) ? `\\${character}` : character,
    )
    .join("");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlText(value: string): string {
  return escapeHtml(value).replace(/\r\n|\r|\n/g, "<br>");
}

function questionAnswer(
  question: QuizQuestion,
  labels: QuizMarkdownLabels,
): string {
  switch (question.type) {
    case "multiple-choice":
      return `${String.fromCharCode(65 + question.correctOption)}. ${question.options[question.correctOption]}`;
    case "true-false":
      return question.answer ? labels.answerTrue : labels.answerFalse;
    case "short-answer":
      return question.sampleAnswer;
    case "essay":
      return question.guidance ?? "";
  }
}

export function formatQuizHtml(
  quiz: Quiz,
  labels: QuizExportLabels,
  includeAnswers = true,
  locale = "en",
): string {
  const questions = quiz.questions
    .map((question, index) => {
      const answer = includeAnswers ? questionAnswer(question, labels) : "";
      const details: string[] = [];

      if (question.type === "multiple-choice") {
        const options = question.options
          .map((option, optionIndex) => {
            const correct =
              includeAnswers && optionIndex === question.correctOption;
            const marker = correct
              ? ` <strong>(${htmlText(labels.correctMarker ?? "Correct")})</strong>`
              : "";
            return `<li>${htmlText(option)}${marker}</li>`;
          })
          .join("");
        details.push(`<ul>${options}</ul>`);
        if (includeAnswers && question.explanation) {
          details.push(
            `<p><strong>${htmlText(labels.explanationLabel)}</strong> ${htmlText(question.explanation)}</p>`,
          );
        }
      } else if (includeAnswers && question.type === "true-false") {
        details.push(
          `<p><strong>${htmlText(labels.answerLabel)}</strong> ${htmlText(answer)}</p>`,
        );
        if (question.explanation) {
          details.push(
            `<p><strong>${htmlText(labels.explanationLabel)}</strong> ${htmlText(question.explanation)}</p>`,
          );
        }
      } else if (includeAnswers && question.type === "short-answer") {
        details.push(
          `<p><strong>${htmlText(labels.sampleAnswerLabel)}</strong> ${htmlText(question.sampleAnswer)}</p>`,
        );
      } else if (
        includeAnswers &&
        question.type === "essay" &&
        question.guidance
      ) {
        details.push(
          `<p><strong>${htmlText(labels.guidanceLabel)}</strong> ${htmlText(question.guidance)}</p>`,
        );
      }

      return `<article><h2>${index + 1}. ${htmlText(question.prompt)}</h2><p><em>${htmlText(labels.questionTypes[question.type])}</em></p>${details.join("")}</article>`;
    })
    .join("\n");

  return `<!doctype html>\n<html lang="${escapeHtml(locale)}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${htmlText(quiz.title)}</title>\n<style>body{font:16px/1.5 system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem;color:#17202a}article{break-inside:avoid;margin:1.5rem 0}li{margin:.25rem 0}</style>\n</head>\n<body>\n<h1>${htmlText(quiz.title)}</h1>\n${questions}\n</body>\n</html>\n`;
}

function csvCell(value: string): string {
  const safe = /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatQuizCsv(
  quiz: Quiz,
  labels: QuizExportLabels,
  includeAnswers = true,
): string {
  const columns = labels.columns;
  const rows = [
    [
      columns.question,
      columns.type,
      columns.options,
      columns.answer,
      columns.explanation,
      columns.sampleAnswer,
      columns.guidance,
    ],
    ...quiz.questions.map((question) => {
      const options =
        question.type === "multiple-choice" ? question.options.join(" | ") : "";
      const answer = includeAnswers ? questionAnswer(question, labels) : "";
      const explanation =
        includeAnswers &&
        (question.type === "multiple-choice" || question.type === "true-false")
          ? (question.explanation ?? "")
          : "";
      const sampleAnswer =
        includeAnswers && question.type === "short-answer"
          ? question.sampleAnswer
          : "";
      const guidance =
        includeAnswers && question.type === "essay"
          ? (question.guidance ?? "")
          : "";
      return [
        question.prompt,
        labels.questionTypes[question.type],
        options,
        answer,
        explanation,
        sampleAnswer,
        guidance,
      ];
    }),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export type QuizExportFormat = "md" | "html" | "csv";

export function safeQuizFilename(
  title: string,
  format: QuizExportFormat,
  date = new Date(),
): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
    .replace(/-+$/g, "");
  const datePart = Number.isNaN(date.getTime())
    ? "undated"
    : date.toISOString().slice(0, 10);
  return `quiz-${slug || "untitled"}-${datePart}.${format}`;
}
