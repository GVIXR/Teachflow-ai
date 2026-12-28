import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";
import {
  childRoutes,
  defaultRoute,
  footerRoutes,
  navGroups,
  navOwner,
} from "./routes";

describe("navigation", () => {
  const allRoutes = Object.keys(en.nav.items).sort();
  const listed = [
    ...navGroups.flatMap((group) => group.routes),
    ...footerRoutes,
  ];
  const children = Object.keys(childRoutes);

  it("reaches every page exactly once, from the sidebar or a parent", () => {
    expect([...listed, ...children].sort()).toEqual(allRoutes);
  });

  it("gives every child page a parent that is in the sidebar", () => {
    for (const parent of Object.values(childRoutes)) {
      expect(listed).toContain(parent);
    }
  });

  it("has a default section that is in the sidebar", () => {
    expect(listed).toContain(defaultRoute);
  });

  it("labels every nav group", () => {
    expect(navGroups.map((group) => group.id).sort()).toEqual(
      Object.keys(en.nav.groups).sort(),
    );
  });

  it("marks the parent as current for a child page", () => {
    expect(navOwner("quizGenerator")).toBe("plugins");
    expect(navOwner("resources")).toBe("resources");
  });
});
