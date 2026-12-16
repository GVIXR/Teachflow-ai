import type { WorkflowId } from "./workflow/definition";

export type PluginStatus = "installed" | "coming-soon";

export interface ToolPlugin {
  id: string;
  workflowId?: WorkflowId;
  status: PluginStatus;
  bundled: boolean;
  /** Localization key under `pages.tools.catalog`. */
  catalogKey:
    "quizGenerator" | "essayFromPdf" | "lessonBrainstorm" | "presentationMaker";
}

export const bundledToolCatalog: readonly ToolPlugin[] = [
  {
    id: "quiz-generator",
    workflowId: "quiz-generator",
    status: "installed",
    bundled: true,
    catalogKey: "quizGenerator",
  },
  {
    id: "essay-from-pdf",
    status: "coming-soon",
    bundled: false,
    catalogKey: "essayFromPdf",
  },
  {
    id: "lesson-brainstorm",
    status: "coming-soon",
    bundled: false,
    catalogKey: "lessonBrainstorm",
  },
  {
    id: "presentation-maker",
    status: "coming-soon",
    bundled: false,
    catalogKey: "presentationMaker",
  },
];
