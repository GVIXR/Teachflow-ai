import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { LoadingState } from "../../components/ui/LoadingState";
import {
  requiresCredential,
  type ProviderConfig,
} from "../../domain/providers";
import type { ResourceSummary } from "../../domain/resources";
import { bundledToolCatalog } from "../../domain/tools";
import { format, useMessages } from "../../i18n";
import { useNavigate } from "../../lib/navigation";
import { listProviders } from "../../lib/providers";
import { loadPreferences, listResources } from "../../lib/storage";
import styles from "./DashboardPage.module.css";

interface DashboardStatus {
  providers: ProviderConfig[];
  activeProvider: ProviderConfig | null;
  activeReady: boolean;
  recentResources: ResourceSummary[];
  hasError: boolean;
}

export function DashboardPage() {
  const m = useMessages();
  const page = m.pages.dashboard;
  const labels = m.labels;
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<DashboardStatus>({
    providers: [],
    activeProvider: null,
    activeReady: false,
    recentResources: [],
    hasError: false,
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      listProviders(),
      loadPreferences(),
      listResources({ limit: 5, offset: 0 }),
    ]).then(([provResult, prefsResult, resResult]) => {
      if (!active) return;
      const providers = provResult.ok ? provResult.value : [];
      const activeId = prefsResult.ok
        ? prefsResult.value.activeProviderId
        : null;
      const activeProvider =
        activeId !== null
          ? (providers.find((p) => p.id === activeId) ?? null)
          : null;
      const activeReady =
        activeProvider !== null &&
        (!requiresCredential(activeProvider) ||
          activeProvider.credential === "stored");
      const recentResources = resResult.ok ? resResult.value : [];
      const hasError = !provResult.ok || !prefsResult.ok || !resResult.ok;

      setStatus({
        providers,
        activeProvider,
        activeReady,
        recentResources,
        hasError,
      });
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const installedCount = bundledToolCatalog.filter(
    (t) => t.status === "installed",
  ).length;

  const connectStatus = () => {
    if (status.activeReady && status.activeProvider) {
      return {
        variant: "success" as const,
        text: format(page.steps.connect.ready, {
          name: status.activeProvider.label,
        }),
      };
    }
    if (status.providers.length > 0) {
      return {
        variant: "warning" as const,
        text: format(page.steps.connect.needsSetup, {
          count: String(status.providers.length),
        }),
      };
    }
    return {
      variant: "default" as const,
      text: page.steps.connect.empty,
    };
  };

  const reviewStatus = () => {
    if (status.recentResources.length > 0) {
      return {
        variant: "success" as const,
        text: format(page.steps.review.hasItems, {
          count: String(status.recentResources.length),
        }),
      };
    }
    return {
      variant: "default" as const,
      text: page.steps.review.empty,
    };
  };

  if (loading) {
    return (
      <Page title={page.title} description={page.description}>
        <LoadingState />
      </Page>
    );
  }

  const connect = connectStatus();
  const review = reviewStatus();

  return (
    <Page title={page.title} description={page.description}>
      {status.hasError && (
        <p className={styles.notice} role="status">
          {page.statusUnavailable}
        </p>
      )}

      <section aria-labelledby="getting-started">
        <h2 id="getting-started" className={styles.heading}>
          {page.gettingStarted}
        </h2>
        <ol className={styles.steps}>
          <li className={styles.step}>
            <div className={styles.stepContent}>
              <h3 className={styles.stepTitle}>{page.steps.connect.title}</h3>
              <p className={styles.stepBody}>{page.steps.connect.body}</p>
              <div className={styles.statusRow}>
                <Badge variant={connect.variant}>{connect.text}</Badge>
                <Button
                  size="sm"
                  variant={status.activeReady ? "secondary" : "primary"}
                  onClick={() => navigate("aiProviders")}
                >
                  {page.actions.openProviders}
                </Button>
              </div>
            </div>
          </li>

          <li className={styles.step}>
            <div className={styles.stepContent}>
              <h3 className={styles.stepTitle}>{page.steps.pickTool.title}</h3>
              <p className={styles.stepBody}>{page.steps.pickTool.body}</p>
              <div className={styles.statusRow}>
                <Badge variant="success">
                  {format(page.steps.pickTool.ready, {
                    count: String(installedCount),
                  })}
                </Badge>
                <Button
                  size="sm"
                  variant={status.activeReady ? "primary" : "secondary"}
                  onClick={() => navigate("quizGenerator")}
                >
                  {page.actions.openQuizGenerator}
                </Button>
                <Button size="sm" onClick={() => navigate("tools")}>
                  {page.actions.browseTools}
                </Button>
              </div>
            </div>
          </li>

          <li className={styles.step}>
            <div className={styles.stepContent}>
              <h3 className={styles.stepTitle}>{page.steps.review.title}</h3>
              <p className={styles.stepBody}>{page.steps.review.body}</p>
              <div className={styles.statusRow}>
                <Badge variant={review.variant}>{review.text}</Badge>
                <Button size="sm" onClick={() => navigate("resources")}>
                  {page.actions.openResources}
                </Button>
              </div>
            </div>
          </li>
        </ol>
      </section>

      {status.recentResources.length > 0 && (
        <section
          aria-labelledby="recent-resources"
          className={styles.recentSection}
        >
          <h2 id="recent-resources" className={styles.heading}>
            {page.recentResources}
          </h2>
          <ul className={styles.recentList}>
            {status.recentResources.map((item) => (
              <li key={item.id} className={styles.recentItem}>
                <button
                  type="button"
                  className={styles.recentButton}
                  onClick={() => navigate("resources", { resourceId: item.id })}
                >
                  <span className={styles.recentTitle}>{item.title}</span>
                  <span className={styles.recentMeta}>
                    <Badge variant="muted" size="sm">
                      {labels.resourceKinds[item.kind]}
                    </Badge>
                    <span>{item.subject}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className={styles.recentHint}>{page.openResourceHint}</p>
        </section>
      )}
    </Page>
  );
}
