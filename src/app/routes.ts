import type { RouteId } from "../components/navigation/navigation";

export type { RouteId };

/**
 * Navigation is plain state, no router library: there are no URLs or deep
 * nested routes to manage in a desktop shell yet.
 */
export type NavGroupId = "workspace";

/** Sections listed in the sidebar, in order. */
export const navGroups: ReadonlyArray<{
  id: NavGroupId;
  routes: readonly RouteId[];
}> = [
  {
    id: "workspace",
    routes: ["dashboard", "marketplace", "plugins", "resources"],
  },
];

/** Sections pinned to the bottom of the sidebar. */
export const footerRoutes: readonly RouteId[] = ["settings"];

/**
 * Pages reached from inside another section. The sidebar marks the parent
 * as current and the breadcrumb leads back to it.
 */
export const childRoutes: Partial<Record<RouteId, RouteId>> = {
  quizGenerator: "plugins",
};

export const defaultRoute: RouteId = "dashboard";

/** The sidebar entry that should read as current for a route. */
export function navOwner(route: RouteId): RouteId {
  return childRoutes[route] ?? route;
}
