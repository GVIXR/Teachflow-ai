import { describe, expect, it } from "vitest";
import { formatQuizText, quizTextFilename } from "./formatText";
import type { Quiz } from "./output";

const sampleQuiz: Quiz = {
  title: "Photosynthesis Basics",
  questions: [
    {
      type: "multiple-choice",
      prompt: "Which gas do plants absorb during photosynthesis?",
      options: ["Oxygen", "Carbon dioxide", "Nitrogen", "Helium"],
      correctOption: 1,
      explanation: "Plants take in CO2 through stomata.",
    },
    {
      type: "true-false",
      prompt: "Chlorophyll is green.",
      answer: true,
      explanation: "It reflects green wavelengths.",
    },
    {
      type: "short-answer",
      prompt: "Where does photosynthesis happen?",
      sampleAnswer: "In the chloroplasts.",
    },
    {
      type: "essay",
      prompt: "Explain why sunlight is essential for plants.",
      guidance: "Mention light reactions and glucose production.",
    },
  ],
};

const labels = {
  question: "Question",
  of: "of",
  answerKeyHeading: "Teacher copy — Answer key included",
  studentLine: "Name: ____ Date: ____",
  answerLabel: "Answer:",
  answerTrue: "True",
  answerFalse: "False",
  sampleAnswerLabel: "Sample answer:",
  guidanceLabel: "Guidance:",
  explanationLabel: "Explanation:",
  questionTypes: {
    "multiple-choice": "Multiple Choice",
    "true-false": "True/False",
    "short-answer": "Short Answer",
    essay: "Essay",
  },
};

describe("formatQuizText", () => {
  it("omits answers and guidance for student copies", () => {
    const out = formatQuizText(sampleQuiz, { includeAnswers: false, labels });
    expect(out).toContain("Photosynthesis Basics");
    expect(out).toContain("B. Carbon dioxide");
    expect(out).not.toContain("B. Carbon dioxide *");
    expect(out).not.toContain("Teacher copy");
    expect(out).not.toContain("Answer: B");
    expect(out).not.toContain("stomata");
    expect(out).not.toContain("In the chloroplasts.");
    expect(out).not.toContain("light reactions");
  });

  it("includes answers, explanations, sample answers, and guidance for answer keys", () => {
    const out = formatQuizText(sampleQuiz, { includeAnswers: true, labels });
    expect(out).toContain("Teacher copy — Answer key included");
    expect(out).toContain("B. Carbon dioxide *");
    expect(out).toContain("Answer: B");
    expect(out).toContain("Explanation: Plants take in CO2 through stomata.");
    expect(out).toContain("Answer: True");
    expect(out).toContain("Sample answer: In the chloroplasts.");
    expect(out).toContain(
      "Guidance: Mention light reactions and glucose production.",
    );
  });
});

describe("quizTextFilename", () => {
  it("builds safe filenames for student and answer key exports", () => {
    expect(quizTextFilename("Photosynthesis Basics!", false)).toBe(
      "photosynthesis-basics-student.txt",
    );
    expect(quizTextFilename("Photosynthesis Basics!", true)).toBe(
      "photosynthesis-basics-answer-key.txt",
    );
  });
});
