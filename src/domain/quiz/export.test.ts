import { describe, expect, it } from "vitest";
import {
  formatQuizCsv,
  formatQuizHtml,
  formatQuizMarkdown,
  safeQuizFilename,
  type QuizExportLabels,
} from "./export";
import type { Quiz } from "./output";

const sampleQuiz: Quiz = {
  title: "Solar System Review",
  questions: [
    {
      type: "multiple-choice",
      prompt: "Which planet is closest to the Sun?",
      options: ["Venus", "Mercury", "Mars"],
      correctOption: 1,
      explanation: "Mercury orbits closest to the Sun.",
    },
    {
      type: "true-false",
      prompt: "Saturn has rings.",
      answer: true,
    },
    {
      type: "short-answer",
      prompt: "Name Earth's natural satellite.",
      sampleAnswer: "The Moon.",
    },
    {
      type: "essay",
      prompt: "Explain why seasons occur on Earth.",
      guidance: "Mention axial tilt and revolution around the Sun.",
    },
  ],
};

const labels = {
  answerTrue: "True",
  answerFalse: "False",
  answerLabel: "Answer:",
  sampleAnswerLabel: "Sample answer:",
  guidanceLabel: "Guidance:",
  explanationLabel: "Explanation:",
};

const exportLabels: QuizExportLabels = {
  ...labels,
  correctMarker: "Correct",
  questionTypes: {
    "multiple-choice": "Multiple Choice",
    "true-false": "True/False",
    "short-answer": "Short Answer",
    essay: "Essay",
  },
  columns: {
    question: "Question",
    type: "Type",
    options: "Options",
    answer: "Answer",
    explanation: "Explanation",
    sampleAnswer: "Sample answer",
    guidance: "Guidance",
  },
};

describe("formatQuizMarkdown", () => {
  it("formats a quiz with answer keys when includeAnswers is true", () => {
    const md = formatQuizMarkdown(sampleQuiz, labels, true);
    expect(md).toContain("# Solar System Review");
    expect(md).toContain("B. Mercury [Correct]");
    expect(md).toContain("Explanation: Mercury orbits closest to the Sun\\.");
    expect(md).toContain("Answer: True");
    expect(md).toContain("Sample answer: The Moon\\.");
    expect(md).toContain("Guidance: Mention axial tilt");
  });

  it("omits answer markers and keys when includeAnswers is false", () => {
    const md = formatQuizMarkdown(sampleQuiz, labels, false);
    expect(md).toContain("B. Mercury");
    expect(md).not.toContain("[Correct]");
    expect(md).not.toContain("Answer:");
    expect(md).not.toContain("Sample answer:");
    expect(md).not.toContain("Guidance:");
  });

  it("escapes Markdown-sensitive user text and flattens injected line breaks", () => {
    const unsafe: Quiz = {
      title: "*Review*",
      questions: [
        {
          type: "multiple-choice",
          prompt: "[open](https://bad.example)\n# injected heading",
          options: ["<script>alert(1)</script>", "safe"],
          correctOption: 0,
        },
      ],
    };
    const markdown = formatQuizMarkdown(unsafe, labels);

    expect(markdown).toContain("\\*Review\\*");
    expect(markdown).toContain(
      "\\[open\\]\\(https://bad\\.example\\) \\# injected heading",
    );
    expect(markdown).not.toContain("\n# injected heading");
  });
});

describe("formatQuizHtml", () => {
  it("escapes user content and can omit answer material", () => {
    const unsafe: Quiz = {
      title: "<script>alert('x')</script>",
      questions: [
        {
          type: "multiple-choice",
          prompt: "<img src=x onerror=alert(1)>",
          options: ["<b>unsafe</b>", "safe"],
          correctOption: 0,
          explanation: "<script>explain</script>",
        },
      ],
    };

    const withAnswers = formatQuizHtml(unsafe, exportLabels, true);
    expect(withAnswers).toContain(
      "&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;",
    );
    expect(withAnswers).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(withAnswers).not.toContain("<script>");

    const withoutAnswers = formatQuizHtml(unsafe, exportLabels, false);
    expect(withoutAnswers).toContain("&lt;b&gt;unsafe&lt;/b&gt;");
    expect(withoutAnswers).not.toContain("<strong>(Correct)</strong>");
    expect(withoutAnswers).not.toContain("explain");
  });

  it("renders every question type in a self-contained HTML document", () => {
    const html = formatQuizHtml(sampleQuiz, exportLabels, true, "id");
    expect(html).toContain('<html lang="id">');
    expect(html).toContain("<style>");
    expect(html).toContain("Mercury orbits closest to the Sun.");
    expect(html).toContain("Answer:");
    expect(html).toContain("Sample answer:");
    expect(html).toContain("Guidance:");
  });
});

describe("formatQuizCsv", () => {
  it("quotes cells and prefixes spreadsheet formulas", () => {
    const unsafe: Quiz = {
      title: "Formula check",
      questions: [
        {
          type: "multiple-choice",
          prompt: '=HYPERLINK("https://bad.example")',
          options: ["+CMD|' /C calc'!A0", "safe"],
          correctOption: 0,
        },
        {
          type: "short-answer",
          prompt: "A question",
          sampleAnswer: "@SUM(1,2)",
        },
      ],
    };
    const csv = formatQuizCsv(unsafe, exportLabels);

    expect(csv).toContain('"\'=HYPERLINK(""https://bad.example"")"');
    expect(csv).toContain("\"'+CMD");
    expect(csv).toContain("'@SUM(1,2)");
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("omits answer fields when answer key export is disabled", () => {
    const csv = formatQuizCsv(sampleQuiz, exportLabels, false);
    expect(csv).toContain('"Which planet is closest to the Sun?"');
    expect(csv).not.toContain("Mercury orbits closest to the Sun.");
    expect(csv).not.toContain("The Moon.");
  });
});

describe("safeQuizFilename", () => {
  it("creates a dated, path-safe filename from untrusted titles", () => {
    expect(
      safeQuizFilename(
        "Álgebra: ../Review?",
        "html",
        new Date("2025-04-03T09:00:00Z"),
      ),
    ).toBe("quiz-algebra-review-2025-04-03.html");
    expect(safeQuizFilename("***", "csv", new Date("invalid"))).toBe(
      "quiz-untitled-undated.csv",
    );
  });
});
