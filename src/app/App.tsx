import { useCallback, useMemo, useState, type ComponentType } from "react";
import { AppShell } from "../components/layout/AppShell";
import { AiProvidersPage } from "../features/ai-providers/AiProvidersPage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { DevicePage } from "../features/device-intelligence/DevicePage";
import { ToolsPage } from "../features/marketplace/ToolsPage";
import { ResourcesPage } from "../features/resources/ResourcesPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { QuizGeneratorPage } from "../features/workflows/QuizGeneratorPage";
import { ThemeProvider } from "../components/theme/ThemeProvider";
import { I18nProvider, LocaleProvider, useLocale } from "../i18n";
import {
  NavigationProvider,
  type AppRouteId,
  type NavigationIntent,
} from "../lib/navigation";
import { ErrorBoundary } from "./ErrorBoundary";
import { defaultRoute, type RouteId } from "./routes";
import { Sidebar } from "./Sidebar";

const pages: Record<RouteId, ComponentType> = {
  dashboard: DashboardPage,
  tools: ToolsPage,
  resources: ResourcesPage,
  aiProviders: AiProvidersPage,
  device: DevicePage,
  settings: SettingsPage,
  quizGenerator: QuizGeneratorPage,
};

function AppContent() {
  const { locale } = useLocale();
  const [route, setRoute] = useState<RouteId>(defaultRoute);
  const [intent, setIntent] = useState<NavigationIntent | null>(null);
  const CurrentPage = pages[route];

  const navigate = useCallback(
    (nextRoute: AppRouteId, nextIntent?: NavigationIntent) => {
      setIntent(nextIntent ?? null);
      setRoute(nextRoute);
    },
    [],
  );

  const clearIntent = useCallback(() => {
    setIntent(null);
  }, []);

  const navigationValue = useMemo(
    () => ({ navigate, intent, clearIntent }),
    [navigate, intent, clearIntent],
  );

  return (
    <I18nProvider locale={locale}>
      <NavigationProvider value={navigationValue}>
        <AppShell sidebar={<Sidebar current={route} onNavigate={navigate} />}>
          <ErrorBoundary key={route}>
            <CurrentPage />
          </ErrorBoundary>
        </AppShell>
      </NavigationProvider>
    </I18nProvider>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <LocaleProvider>
        <AppContent />
      </LocaleProvider>
    </ThemeProvider>
  );
}
