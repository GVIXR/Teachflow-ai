import { createContext, useContext } from "react";
import type { Messages } from "../../i18n";

/**
 * Every place the app can show. Deriving the ids from the nav labels
 * guarantees each one has a label (for the sidebar or the breadcrumb).
 */
export type RouteId = keyof Messages["nav"]["items"];

export interface Location {
  route: RouteId;
  /**
   * Optional place inside the page: a Settings tab, or the id of the
   * resource to open. Pages validate it; an unknown value is ignored.
   */
  section?: string;
}

export interface Navigation {
  location: Location;
  navigate: (route: RouteId, section?: string) => void;
}

const NavigationContext = createContext<Navigation>({
  location: { route: "dashboard" },
  navigate: () => {},
});

export const NavigationProvider = NavigationContext.Provider;

/** Current location and a way to move, for pages that link elsewhere. */
export function useNavigation(): Navigation {
  return useContext(NavigationContext);
}
