import { createContext, useContext } from "react";
import type { ProviderKind, ProviderProtocol } from "../domain/providers";
import type { QuizPrefill } from "../domain/quiz/prefill";
import type { Messages } from "../i18n";

export type AppRouteId = keyof Messages["nav"]["items"];

export interface NavigationIntent {
  resourceId?: string;
  /** Settings to fill in on the Quiz Generator form; never submits it. */
  quizPrefill?: QuizPrefill;
  addProviderPreset?: {
    protocol: ProviderProtocol;
    label: string;
    baseUrl: string;
    kind: ProviderKind;
    model?: string;
  };
}

export interface NavigationState {
  navigate: (route: AppRouteId, intent?: NavigationIntent) => void;
  intent: NavigationIntent | null;
  clearIntent: () => void;
}

const NavigationContext = createContext<NavigationState>({
  navigate: () => {},
  intent: null,
  clearIntent: () => {},
});

export const NavigationProvider = NavigationContext.Provider;

export function useNavigate(): NavigationState["navigate"] {
  return useContext(NavigationContext).navigate;
}

export function useNavigationIntent(): {
  intent: NavigationIntent | null;
  clearIntent: () => void;
} {
  const { intent, clearIntent } = useContext(NavigationContext);
  return { intent, clearIntent };
}
