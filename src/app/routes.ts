import type { Messages } from "../i18n";

/**
 * Top-level sections. Deriving the ids from the nav labels guarantees every
 * section has a label. Navigation is plain state, no router library: there
 * are no URLs or nested routes to manage in a desktop shell yet.
 */
export type RouteId = keyof Messages["nav"]["items"];

export type NavGroupId = keyof Messages["nav"]["groups"];

export const navGroups: ReadonlyArray<{
  id: NavGroupId;
  routes: readonly RouteId[];
}> = [
  {
    id: "workspace",
    routes: ["dashboard", "tools", "quizGenerator", "resources"],
  },
  { id: "setup", routes: ["aiProviders", "device", "settings"] },
];

export const defaultRoute: RouteId = "dashboard";
