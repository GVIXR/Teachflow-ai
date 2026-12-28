// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { I18nProvider } from "../../i18n";
import { defaultPreferences } from "../../domain/preferences";
import { loadPreferences, listResources } from "../../lib/storage";
import { listProviders } from "../../lib/providers";
import { DashboardPage } from "./DashboardPage";

vi.mock("../../lib/storage", () => ({
  loadPreferences: vi.fn(),
  listResources: vi.fn(),
}));
vi.mock("../../lib/providers", () => ({
  listProviders: vi.fn(),
}));

const mockLoad = vi.mocked(loadPreferences);
const mockResources = vi.mocked(listResources);
const mockProviders = vi.mocked(listProviders);

const recentResource = {
  id: "r1",
  kind: "quiz" as const,
  title: "Fractions basics",
  subject: "Math",
  language: "en" as const,
  createdAt: "2024-03-05T12:00:00.000Z",
  updatedAt: "2024-03-05T12:00:00.000Z",
};

describe("DashboardPage responsive layout", () => {
  beforeEach(() => {
    mockLoad.mockReset();
    mockResources.mockReset();
    mockProviders.mockReset();
    mockLoad.mockResolvedValue({
      ok: true,
      value: { ...defaultPreferences, activeProviderId: null },
    });
    mockProviders.mockResolvedValue({ ok: true, value: [] });
    mockResources.mockResolvedValue({ ok: true, value: [recentResource] });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the dashboard at 960px and narrow widths", async () => {
    for (const width of [960, 360]) {
      window.innerWidth = width;
      render(
        <I18nProvider>
          <DashboardPage />
        </I18nProvider>,
      );

      await screen.findByText("Dashboard");
      expect(screen.getByText("Fractions basics")).toBeTruthy();
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      cleanup();
    }
  });
});
