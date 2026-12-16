import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";
import { defaultRoute, navGroups } from "./routes";

describe("navigation", () => {
  const allRoutes = Object.keys(en.nav.items).sort();
  const listed = navGroups.flatMap((group) => group.routes);

  it("lists every section exactly once", () => {
    expect([...listed].sort()).toEqual(allRoutes);
  });

  it("has a default section that is in the navigation", () => {
    expect(listed).toContain(defaultRoute);
  });

  it("uses every nav group", () => {
    expect(navGroups.map((group) => group.id).sort()).toEqual(
      Object.keys(en.nav.groups).sort(),
    );
  });
});
