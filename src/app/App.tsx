import { useCallback, useMemo, useState, type ComponentType } from "react";
import { AppShell } from "../components/layout/AppShell";
import {
  NavigationProvider,
  type Location,
} from "../components/navigation/navigation";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { MarketplacePage } from "../features/marketplace/MarketplacePage";
import { PluginsPage } from "../features/marketplace/PluginsPage";
import { ResourcesPage } from "../features/resources/ResourcesPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { QuizGeneratorPage } from "../features/workflows/QuizGeneratorPage";
import { ThemeProvider } from "../components/theme/ThemeProvider";
import { LocaleProvider } from "../components/locale/LocaleProvider";
import { ErrorBoundary } from "./ErrorBoundary";
import { defaultRoute, type RouteId } from "./routes";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

const pages: Record<RouteId, ComponentType> = {
  dashboard: DashboardPage,
  marketplace: MarketplacePage,
  plugins: PluginsPage,
  resources: ResourcesPage,
  settings: SettingsPage,
  quizGenerator: QuizGeneratorPage,
};

export function App() {
  const [location, setLocation] = useState<Location>({ route: defaultRoute });
  // Bumped on every navigation so choosing the current page again (or a
  // different section of it) remounts it fresh.
  const [visit, setVisit] = useState(0);

  const navigate = useCallback((route: RouteId, section?: string) => {
    setLocation({ route, section });
    setVisit((n) => n + 1);
  }, []);

  const navigation = useMemo(
    () => ({ location, navigate }),
    [location, navigate],
  );
  const CurrentPage = pages[location.route];

  return (
    <ThemeProvider>
      <LocaleProvider>
        <NavigationProvider value={navigation}>
          <AppShell
            sidebar={
              <Sidebar
                current={location.route}
                onNavigate={(route) => navigate(route)}
              />
            }
            topbar={
              <TopBar
                current={location.route}
                onNavigate={(route) => navigate(route)}
              />
            }
          >
            <ErrorBoundary key={visit}>
              <CurrentPage />
            </ErrorBoundary>
          </AppShell>
        </NavigationProvider>
      </LocaleProvider>
    </ThemeProvider>
  );
}
