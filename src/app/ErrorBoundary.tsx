import {
  Component,
  type ContextType,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { Button } from "../components/ui/Button";
import { ErrorState } from "../components/ui/ErrorState";
import { I18nContext } from "../i18n/catalogs";

/**
 * Catches render errors in one page so the shell and navigation keep working.
 * Give it a `key` per page so navigating away resets it.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  static contextType = I18nContext;
  declare context: ContextType<typeof I18nContext>;

  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Development aid only; never log user content or secrets here.
    console.error(error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const m = this.context.messages.states;
    return (
      <ErrorState
        title={m.errorTitle}
        body={m.errorBody}
        details={error.message}
        detailsLabel={m.errorDetails}
        action={
          <Button variant="primary" onClick={() => window.location.reload()}>
            {m.reload}
          </Button>
        }
      />
    );
  }
}
