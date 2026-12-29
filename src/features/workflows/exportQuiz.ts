import type { QuizTextLabels } from "../../domain/quiz/formatText";
import type { Quiz } from "../../domain/quiz/output";
import { toPdfText } from "../../domain/quiz/pdfText";

function safeBaseName(title: string, includeAnswers: boolean): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "quiz"}${includeAnswers ? "-answer-key" : "-student"}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Generates and downloads a formatted PDF quiz document using `jspdf`
 * (lazy-loaded so it stays out of the initial bundle).
 */
export async function exportQuizPdf(
  quiz: Quiz,
  options: { includeAnswers: boolean; labels: QuizTextLabels },
): Promise<void> {
  const { includeAnswers, labels } = options;
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const writeLines = (
    text: string,
    opts: {
      size?: number;
      style?: "normal" | "bold" | "italic";
      indent?: number;
      gap?: number;
      color?: [number, number, number];
    } = {},
  ) => {
    const size = opts.size ?? 10.5;
    const indent = opts.indent ?? 0;
    const lineHeight = size * 1.4;
    doc.setFont("helvetica", opts.style ?? "normal");
    doc.setFontSize(size);
    const [r, g, b] = opts.color ?? [33, 27, 53];
    doc.setTextColor(r, g, b);
    const wrapped = doc.splitTextToSize(
      toPdfText(text),
      maxWidth - indent,
    ) as string[];
    for (const line of wrapped) {
      ensureSpace(lineHeight);
      doc.text(line, margin + indent, y);
      y += lineHeight;
    }
    if (opts.gap) y += opts.gap;
  };

  // Document title
  writeLines(quiz.title, { size: 18, style: "bold", gap: 4 });
  if (includeAnswers) {
    writeLines(labels.answerKeyHeading, {
      size: 10,
      style: "bold",
      color: [97, 70, 196],
      gap: 10,
    });
  } else {
    writeLines(labels.studentLine, {
      size: 10,
      color: [94, 87, 111],
      gap: 12,
    });
  }

  doc.setDrawColor(200, 198, 214);
  doc.setLineWidth(0.75);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  const total = quiz.questions.length;
  quiz.questions.forEach((q, idx) => {
    ensureSpace(44);
    writeLines(
      `${labels.question} ${idx + 1} ${labels.of} ${total}  -  ${labels.questionTypes[q.type]}`,
      { size: 9, style: "bold", color: [94, 87, 111], gap: 2 },
    );
    writeLines(q.prompt, { size: 11, style: "bold", gap: 4 });

    if (q.type === "multiple-choice") {
      q.options.forEach((opt, oi) => {
        const letter = String.fromCharCode(65 + oi);
        const isCorrect = includeAnswers && oi === q.correctOption;
        writeLines(`${isCorrect ? "[x]" : "[ ]"} ${letter}. ${opt}`, {
          size: 10.5,
          style: isCorrect ? "bold" : "normal",
          indent: 14,
          color: isCorrect ? [97, 70, 196] : [33, 27, 53],
          gap: 2,
        });
      });
      if (includeAnswers) {
        const correctLetter = String.fromCharCode(65 + q.correctOption);
        writeLines(`${labels.answerLabel} ${correctLetter}`, {
          size: 9.5,
          style: "bold",
          indent: 14,
          color: [31, 122, 92],
          gap: 2,
        });
        if (q.explanation) {
          writeLines(`${labels.explanationLabel} ${q.explanation}`, {
            size: 9.5,
            style: "italic",
            indent: 14,
            color: [94, 87, 111],
          });
        }
      }
    } else if (q.type === "true-false") {
      if (includeAnswers) {
        writeLines(
          `${labels.answerLabel} ${q.answer ? labels.answerTrue : labels.answerFalse}`,
          { size: 10, style: "bold", indent: 14, color: [31, 122, 92], gap: 2 },
        );
        if (q.explanation) {
          writeLines(`${labels.explanationLabel} ${q.explanation}`, {
            size: 9.5,
            style: "italic",
            indent: 14,
            color: [94, 87, 111],
          });
        }
      } else {
        writeLines(`[ ] ${labels.answerTrue}      [ ] ${labels.answerFalse}`, {
          size: 10.5,
          indent: 14,
        });
      }
    } else if (q.type === "short-answer") {
      if (includeAnswers) {
        writeLines(`${labels.sampleAnswerLabel} ${q.sampleAnswer}`, {
          size: 10,
          indent: 14,
          color: [31, 122, 92],
        });
      } else {
        y += 8;
        ensureSpace(28);
        doc.setDrawColor(180, 178, 196);
        doc.line(margin + 14, y, pageWidth - margin, y);
        y += 18;
        doc.line(margin + 14, y, pageWidth - margin, y);
        y += 8;
      }
    } else if (q.type === "essay") {
      if (includeAnswers && q.guidance) {
        writeLines(`${labels.guidanceLabel} ${q.guidance}`, {
          size: 10,
          style: "italic",
          indent: 14,
          color: [94, 87, 111],
        });
      } else if (!includeAnswers) {
        for (let line = 0; line < 4; line++) {
          y += 16;
          ensureSpace(18);
          doc.setDrawColor(200, 198, 214);
          doc.line(margin + 14, y, pageWidth - margin, y);
        }
        y += 6;
      }
    }

    y += 12;
  });

  const filename = `${safeBaseName(quiz.title, includeAnswers)}.pdf`;
  doc.save(filename);
}

/**
 * Generates and downloads a formatted Word `.docx` quiz document using `docx`
 * (lazy-loaded so it stays out of the initial bundle).
 */
export async function exportQuizDocx(
  quiz: Quiz,
  options: { includeAnswers: boolean; labels: QuizTextLabels },
): Promise<void> {
  const { includeAnswers, labels } = options;
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    TextRun,
  } = await import("docx");

  const children: InstanceType<typeof Paragraph>[] = [
    new Paragraph({
      text: quiz.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    }),
    includeAnswers
      ? new Paragraph({
          children: [
            new TextRun({
              text: labels.answerKeyHeading,
              bold: true,
              color: "6146C4",
            }),
          ],
          spacing: { after: 200 },
          border: {
            bottom: {
              color: "C9C6D6",
              space: 6,
              style: BorderStyle.SINGLE,
              size: 6,
            },
          },
        })
      : new Paragraph({
          children: [
            new TextRun({
              text: labels.studentLine,
              color: "5E576F",
            }),
          ],
          spacing: { after: 200 },
          border: {
            bottom: {
              color: "C9C6D6",
              space: 6,
              style: BorderStyle.SINGLE,
              size: 6,
            },
          },
        }),
  ];

  const total = quiz.questions.length;
  quiz.questions.forEach((q, idx) => {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `${labels.question} ${idx + 1} ${labels.of} ${total}  ·  ${labels.questionTypes[q.type]}`,
            bold: true,
            size: 18,
            color: "5E576F",
          }),
        ],
        spacing: { before: 220, after: 40 },
      }),
      new Paragraph({
        children: [new TextRun({ text: q.prompt, bold: true, size: 22 })],
        spacing: { after: 80 },
      }),
    );

    if (q.type === "multiple-choice") {
      q.options.forEach((opt, oi) => {
        const letter = String.fromCharCode(65 + oi);
        const isCorrect = includeAnswers && oi === q.correctOption;
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: `${isCorrect ? "✓ " : ""}${letter}. ${opt}`,
                bold: isCorrect,
                color: isCorrect ? "6146C4" : "211B35",
              }),
            ],
          }),
        );
      });
      if (includeAnswers) {
        const correctLetter = String.fromCharCode(65 + q.correctOption);
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { before: 40, after: 20 },
            children: [
              new TextRun({
                text: `${labels.answerLabel} ${correctLetter}`,
                bold: true,
                color: "1F7A5C",
              }),
            ],
          }),
        );
        if (q.explanation) {
          children.push(
            new Paragraph({
              indent: { left: 360 },
              spacing: { after: 60 },
              children: [
                new TextRun({
                  text: `${labels.explanationLabel} ${q.explanation}`,
                  italics: true,
                  color: "5E576F",
                }),
              ],
            }),
          );
        }
      }
    } else if (q.type === "true-false") {
      if (includeAnswers) {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: `${labels.answerLabel} ${q.answer ? labels.answerTrue : labels.answerFalse}`,
                bold: true,
                color: "1F7A5C",
              }),
            ],
          }),
        );
        if (q.explanation) {
          children.push(
            new Paragraph({
              indent: { left: 360 },
              spacing: { after: 60 },
              children: [
                new TextRun({
                  text: `${labels.explanationLabel} ${q.explanation}`,
                  italics: true,
                  color: "5E576F",
                }),
              ],
            }),
          );
        }
      } else {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            text: `○ ${labels.answerTrue}      ○ ${labels.answerFalse}`,
            spacing: { after: 60 },
          }),
        );
      }
    } else if (q.type === "short-answer") {
      if (includeAnswers) {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `${labels.sampleAnswerLabel} ${q.sampleAnswer}`,
                color: "1F7A5C",
              }),
            ],
          }),
        );
      } else {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            text: "________________________________________________________________",
            spacing: { before: 120, after: 120 },
          }),
        );
      }
    } else if (q.type === "essay") {
      if (includeAnswers && q.guidance) {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `${labels.guidanceLabel} ${q.guidance}`,
                italics: true,
                color: "5E576F",
              }),
            ],
          }),
        );
      } else if (!includeAnswers) {
        for (let i = 0; i < 4; i++) {
          children.push(
            new Paragraph({
              indent: { left: 360 },
              text: "________________________________________________________________",
              spacing: { before: 100, after: 100 },
              alignment: AlignmentType.LEFT,
            }),
          );
        }
      }
    }
  });

  const document = new Document({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(document);
  triggerDownload(blob, `${safeBaseName(quiz.title, includeAnswers)}.docx`);
}
