import type { RouteId } from "../../components/navigation/navigation";
import type { IconName } from "../../components/ui/Icon";
import type { Tone } from "../../components/ui/IconTile";
import type { Messages } from "../../i18n";

export type PluginId = keyof Messages["plugins"]["items"];
export type PluginCategory = keyof Messages["plugins"]["categories"];

export interface PluginEntry {
  id: PluginId;
  category: PluginCategory;
  icon: IconName;
  tone: Tone;
  /** Where "Open" leads; planned plugins have nowhere to go yet. */
  route: RouteId | null;
}

/**
 * Every plugin TeachFlow offers or has planned. Only plugins with a route
 * can be opened; the rest are shown as planned, with no install action and
 * no ratings, because neither exists yet.
 */
export const pluginCatalog: readonly PluginEntry[] = [
  {
    id: "quiz-generator",
    category: "assessment",
    icon: "clipboardCheck",
    tone: "green",
    route: "quizGenerator",
  },
  {
    id: "lesson-planner",
    category: "planning",
    icon: "bookOpen",
    tone: "violet",
    route: null,
  },
  {
    id: "worksheet-maker",
    category: "worksheets",
    icon: "fileText",
    tone: "amber",
    route: null,
  },
  {
    id: "rubric-generator",
    category: "assessment",
    icon: "table",
    tone: "ochre",
    route: null,
  },
  {
    id: "essay-grader",
    category: "assessment",
    icon: "penLine",
    tone: "rose",
    route: null,
  },
];

export const readyPlugins = pluginCatalog.filter((p) => p.route !== null);
export const plannedPlugins = pluginCatalog.filter((p) => p.route === null);
