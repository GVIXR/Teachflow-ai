import type { QuizPrefill } from "./quiz/prefill";
import type { WorkflowId } from "./workflow/definition";

/**
 * The tools Discover Tools shows. A fixed list that ships with the app: nothing
 * is downloaded. Titles and descriptions are UI text, keyed by these ids in
 * `pages.tools` of the i18n catalogs.
 */
export const toolIds = [
  "quiz-generator",
  "lesson-planner",
  "rubric-generator",
  "worksheet-maker",
  "essay-grader",
] as const;
export type ToolId = (typeof toolIds)[number];

export const quizStarterIds = [
  "quick-check",
  "mixed-practice",
  "essay",
] as const;
export type QuizStarterId = (typeof quizStarterIds)[number];

/** A ready-made set of settings. It fills in the form and never runs it. */
export interface QuizStarter {
  id: QuizStarterId;
  prefill: QuizPrefill;
}

export interface AvailableTool {
  id: ToolId;
  status: "available";
  /** Page that opens the tool. */
  route: "quizGenerator";
  /** The workflow it runs, which decides what it needs to be ready. */
  workflowId: WorkflowId;
  starters: readonly QuizStarter[];
}

/** Has no route or workflow on purpose, so there is nothing to open or run. */
export interface ComingSoonTool {
  id: ToolId;
  status: "coming-soon";
}

export type Tool = AvailableTool | ComingSoonTool;

export const toolCatalog: readonly Tool[] = [
  {
    id: "quiz-generator",
    status: "available",
    route: "quizGenerator",
    workflowId: "quiz-generator",
    starters: [
      {
        id: "quick-check",
        prefill: {
          questionCount: 5,
          questionTypes: ["multiple-choice"],
          difficulty: "easy",
        },
      },
      {
        id: "mixed-practice",
        prefill: {
          questionCount: 15,
          questionTypes: ["multiple-choice", "true-false", "short-answer"],
          difficulty: "mixed",
        },
      },
      {
        id: "essay",
        prefill: {
          questionCount: 3,
          questionTypes: ["essay"],
          difficulty: "medium",
        },
      },
    ],
  },
  { id: "lesson-planner", status: "coming-soon" },
  { id: "rubric-generator", status: "coming-soon" },
  { id: "worksheet-maker", status: "coming-soon" },
  { id: "essay-grader", status: "coming-soon" },
];
