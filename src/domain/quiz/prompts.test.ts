import { describe, expect, it } from "vitest";
import { buildQuizMessages } from "./prompts";
import type { QuizInput } from "./input";

const baseInput: QuizInput = {
  subject: "History",
  topic: "World War II",
  educationLevel: "upper-secondary",
  grade: 9,
  questionCount: 3,
  questionTypes: ["multiple-choice", "true-false"],
  difficulty: "medium",
  outputLanguage: "en",
  learningObjectives: [],
};

describe("buildQuizMessages", () => {
  it("returns system + user messages", () => {
    const msgs = buildQuizMessages(baseInput);
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
  });

  it("includes exact question count in system prompt", () => {
    const msgs = buildQuizMessages({ ...baseInput, questionCount: 7 });
    expect(msgs[0].content).toContain("EXACTLY 7 questions");
  });

  it("includes requested question types in system prompt", () => {
    const msgs = buildQuizMessages(baseInput);
    expect(msgs[0].content).toContain("multiple-choice");
    expect(msgs[0].content).toContain("true-false");
  });

  it("includes domain field names (prompt, answer, sampleAnswer)", () => {
    const msgs = buildQuizMessages({
      ...baseInput,
      questionTypes: [
        "multiple-choice",
        "true-false",
        "short-answer",
        "essay",
      ],
    });
    const system = msgs[0].content;
    expect(system).toContain('"prompt"');
    expect(system).toContain('"answer"');
    expect(system).toContain('"sampleAnswer"');
    expect(system).toContain('"correctOption"');
  });

  it("includes topic and subject in user message", () => {
    const msgs = buildQuizMessages(baseInput);
    expect(msgs[1].content).toContain("World War II");
    expect(msgs[1].content).toContain("History");
  });

  it("includes learning objectives when provided", () => {
    const msgs = buildQuizMessages({
      ...baseInput,
      learningObjectives: ["Understand causes", "Identify key figures"],
    });
    expect(msgs[0].content).toContain("Understand causes");
    expect(msgs[0].content).toContain("Identify key figures");
  });

  it("omits objectives section when empty", () => {
    const msgs = buildQuizMessages(baseInput);
    expect(msgs[0].content).not.toContain("learning objectives");
  });

  it("includes output language", () => {
    const msgs = buildQuizMessages({
      ...baseInput,
      outputLanguage: "id",
    });
    expect(msgs[0].content).toContain("id");
  });
});
