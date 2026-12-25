import type { AiMessage } from "../ai-types";
import type { QuizInput } from "./input";

export function buildQuizMessages(input: QuizInput): AiMessage[] {
  return [
    { role: "system", content: buildSystemPrompt(input) },
    { role: "user", content: buildUserPrompt(input) },
  ];
}

/** The same request as one prompt, for agent apps (no chat roles). */
export function buildQuizPrompt(input: QuizInput): string {
  return buildQuizMessages(input)
    .map((message) => message.content)
    .join("\n\n");
}

function buildSystemPrompt(input: QuizInput): string {
  const examples = input.questionTypes
    .map((t) => questionSchema[t])
    .join(",\n    ");

  const difficultyGuide: Record<string, string> = {
    easy: "Use straightforward, recall-level questions.",
    medium: "Mix recall and application questions.",
    hard: "Favour analysis and evaluation questions.",
    mixed: "Vary difficulty: easy, medium, and hard questions.",
  };

  const objectives =
    input.learningObjectives.length > 0
      ? `\nAssess these learning objectives:\n${input.learningObjectives.map((o) => `- ${o}`).join("\n")}`
      : "";

  return `You are an educational quiz generator.

Output ONLY a valid JSON object — no markdown, no code fences, no explanation.

Required JSON structure:
{
  "title": "A descriptive quiz title",
  "questions": [
    ${examples}
  ]
}

Rules:
- Output raw JSON only.
- Generate EXACTLY ${input.questionCount} questions.
- Use ONLY these question types: ${input.questionTypes.join(", ")}.
- ${difficultyGuide[input.difficulty]}
- Education level: ${input.educationLevel}, Grade: ${input.grade}.
- For multiple-choice: provide 4 options (strings), correctOption as 0-indexed integer, optional explanation.
- For true-false: answer must be boolean true or false, optional explanation.
- For short-answer: provide a sampleAnswer string.
- For essay: provide an optional guidance string.
- Write in ${input.outputLanguage}.${objectives}`;
}

function buildUserPrompt(input: QuizInput): string {
  return `Subject: ${input.subject}\nTopic: ${input.topic}\nGenerate ${input.questionCount} question${input.questionCount > 1 ? "s" : ""}.`;
}

const questionSchema: Record<string, string> = {
  "multiple-choice": `{"type":"multiple-choice","prompt":"Question text?","options":["Option A","Option B","Option C","Option D"],"correctOption":0,"explanation":"Optional explanation."}`,
  "true-false": `{"type":"true-false","prompt":"True or false statement?","answer":true,"explanation":"Optional explanation."}`,
  "short-answer": `{"type":"short-answer","prompt":"Question?","sampleAnswer":"Expected answer."}`,
  essay: `{"type":"essay","prompt":"Essay prompt?","guidance":"Optional marking guidance."}`,
};
