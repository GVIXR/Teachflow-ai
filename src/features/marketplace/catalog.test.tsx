// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationProvider } from "../../components/navigation/navigation";
import { I18nProvider } from "../../i18n";
import { catalogs } from "../../i18n/catalogs";
import { MarketplacePage } from "./MarketplacePage";
import { PluginsPage } from "./PluginsPage";
import { plannedPlugins, pluginCatalog, readyPlugins } from "./catalog";

const navigate = vi.fn();
const show = (page: ReactElement) =>
  render(
    <I18nProvider>
      <NavigationProvider
        value={{ location: { route: "marketplace" }, navigate }}
      >
        {page}
      </NavigationProvider>
    </I18nProvider>,
  );
const nameOf = (id: (typeof pluginCatalog)[number]["id"]) =>
  catalogs.en.plugins.items[id].name;

beforeEach(() => {
  cleanup();
  navigate.mockReset();
});

describe("plugin catalog", () => {
  it("lists every named plugin exactly once", () => {
    expect(pluginCatalog.map((p) => p.id).sort()).toEqual(
      Object.keys(catalogs.en.plugins.items).sort(),
    );
  });

  it("shows planned plugins without a way to open them", () => {
    show(<MarketplacePage />);
    expect(plannedPlugins.length).toBeGreaterThan(0);
    for (const { id } of plannedPlugins) {
      const card = screen.getByRole("article", { name: nameOf(id) });
      expect(card.textContent).toContain("Not available yet");
      expect(card.querySelector("button, a")).toBeNull();
    }
  });

  it("opens a ready plugin and nothing else", () => {
    show(<PluginsPage />);
    expect(screen.getAllByRole("article")).toHaveLength(readyPlugins.length);
    fireEvent.click(
      screen.getByRole("button", { name: "Open Quiz Generator" }),
    );
    expect(navigate).toHaveBeenCalledExactlyOnceWith("quizGenerator");
  });
});
