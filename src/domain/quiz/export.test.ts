import { describe, expect, it } from "vitest";
import { formatQuizMarkdown } from "./export";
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

describe("formatQuizMarkdown", () => {
  it("formats a quiz with answer keys when includeAnswers is true", () => {
    const md = formatQuizMarkdown(sampleQuiz, labels, true);
    expect(md).toContain("# Solar System Review");
    expect(md).toContain("B. Mercury [Correct]");
    expect(md).toContain("Explanation: Mercury orbits closest to the Sun.");
    expect(md).toContain("Answer: True");
    expect(md).toContain("Sample answer: The Moon.");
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
});
