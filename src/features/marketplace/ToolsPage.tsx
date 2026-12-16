import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { requiresCredential } from "../../domain/providers";
import { bundledToolCatalog, type PluginStatus } from "../../domain/tools";
import { format, useMessages } from "../../i18n";
import { useNavigate } from "../../lib/navigation";
import { listProviders } from "../../lib/providers";
import { loadPreferences } from "../../lib/storage";
import styles from "./ToolsPage.module.css";

type FilterValue = "all" | PluginStatus;

export function ToolsPage() {
  const m = useMessages();
  const page = m.pages.tools;
  const navigate = useNavigate();

  const [filter, setFilter] = useState<FilterValue>("all");
  const [activeProviderLabel, setActiveProviderLabel] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    Promise.all([listProviders(), loadPreferences()]).then(
      ([provResult, prefsResult]) => {
        if (!active) return;
        if (!provResult.ok || !prefsResult.ok) return;
        const activeId = prefsResult.value.activeProviderId;
        const provider = activeId
          ? provResult.value.find((p) => p.id === activeId)
          : undefined;
        if (
          provider &&
          (!requiresCredential(provider) || provider.credential === "stored")
        ) {
          setActiveProviderLabel(provider.label);
        }
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const installedCount = bundledToolCatalog.filter(
    (t) => t.status === "installed",
  ).length;
  const comingSoonCount = bundledToolCatalog.filter(
    (t) => t.status === "coming-soon",
  ).length;

  const visibleTools =
    filter === "all"
      ? bundledToolCatalog
      : bundledToolCatalog.filter((t) => t.status === filter);

  return (
    <Page title={page.title} description={page.description}>
      <div className={styles.toolbar}>
        <div
          className={styles.filterGroup}
          role="group"
          aria-label={page.filters.label}
        >
          <Button
            size="sm"
            variant={filter === "all" ? "primary" : "secondary"}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            {format(page.filters.all, {
              count: String(bundledToolCatalog.length),
            })}
          </Button>
          <Button
            size="sm"
            variant={filter === "installed" ? "primary" : "secondary"}
            aria-pressed={filter === "installed"}
            onClick={() => setFilter("installed")}
          >
            {format(page.filters.installed, {
              count: String(installedCount),
            })}
          </Button>
          <Button
            size="sm"
            variant={filter === "coming-soon" ? "primary" : "secondary"}
            aria-pressed={filter === "coming-soon"}
            onClick={() => setFilter("coming-soon")}
          >
            {format(page.filters.comingSoon, {
              count: String(comingSoonCount),
            })}
          </Button>
        </div>

        <p className={styles.providerStatus}>
          {activeProviderLabel
            ? format(page.providerReady, { name: activeProviderLabel })
            : page.providerMissing}
        </p>
      </div>

      <ul className={styles.grid}>
        {visibleTools.map((tool) => {
          const copy = page.catalog[tool.catalogKey];
          const isInstalled = tool.status === "installed";

          return (
            <li
              key={tool.id}
              className={[styles.card, isInstalled ? styles.cardInstalled : ""]
                .filter(Boolean)
                .join(" ")}
            >
              <div className={styles.cardTop}>
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>{copy.title}</h2>
                  <div className={styles.badgeRow}>
                    <Badge
                      variant={isInstalled ? "success" : "default"}
                      size="sm"
                    >
                      {isInstalled
                        ? page.badges.installed
                        : page.badges.comingSoon}
                    </Badge>
                    {tool.bundled && (
                      <Badge variant="active" size="sm">
                        {page.badges.bundled}
                      </Badge>
                    )}
                  </div>
                </div>
                <p className={styles.cardDescription}>{copy.description}</p>
              </div>

              <div className={styles.cardFooter}>
                <div className={styles.footerInfo}>
                  <span className={styles.cardCategory}>{copy.category}</span>
                  <span className={styles.footerNote}>
                    {isInstalled
                      ? activeProviderLabel
                        ? format(page.providerReady, {
                            name: activeProviderLabel,
                          })
                        : page.providerMissing
                      : page.badges.requiresBackend}
                  </span>
                </div>
                {isInstalled && tool.workflowId === "quiz-generator" && (
                  <div className={styles.footerActions}>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => navigate("quizGenerator")}
                    >
                      {page.openTool}
                    </Button>
                    {!activeProviderLabel && (
                      <Button size="sm" onClick={() => navigate("aiProviders")}>
                        {page.connectProvider}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
