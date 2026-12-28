import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import type { UserPreferences } from "../../domain/preferences";
import type { ProviderConfig } from "../../domain/providers";
import { workflowReadiness } from "../../domain/routing";
import {
  toolCatalog,
  type AvailableTool,
  type ComingSoonTool,
} from "../../domain/tools";
import { format, useMessages } from "../../i18n";
import { useNavigate } from "../../lib/navigation";
import { listProviders } from "../../lib/providers";
import { loadPreferences } from "../../lib/storage";
import styles from "./ToolsPage.module.css";

interface Setup {
  prefs: UserPreferences;
  providers: ProviderConfig[];
}

export function ToolsPage() {
  const page = useMessages().pages.tools;
  // The catalog itself never waits: only the readiness line needs this.
  const [setup, setSetup] = useState<Setup | "loading" | "error">("loading");

  useEffect(() => {
    let active = true;
    Promise.all([loadPreferences(), listProviders()])
      .then(([prefs, providers]) => {
        if (!active) return;
        setSetup(
          prefs.ok && providers.ok
            ? { prefs: prefs.value, providers: providers.value }
            : "error",
        );
      })
      .catch(() => {
        if (active) setSetup("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const available = toolCatalog.filter((tool) => tool.status === "available");
  const comingSoon = toolCatalog.filter(
    (tool) => tool.status === "coming-soon",
  );

  return (
    <Page title={page.title} description={page.description}>
      <section aria-labelledby="tools-available">
        <h2 id="tools-available" className={styles.heading}>
          {page.availableHeading}
        </h2>
        <ul className={styles.list} role="list">
          {available.map((tool) => (
            <AvailableItem key={tool.id} tool={tool} setup={setup} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="tools-coming-soon" className={styles.section}>
        <h2 id="tools-coming-soon" className={styles.heading}>
          {page.comingSoonHeading}
        </h2>
        <ul className={styles.list} role="list">
          {comingSoon.map((tool) => (
            <ComingSoonItem key={tool.id} tool={tool} />
          ))}
        </ul>
      </section>
    </Page>
  );
}

function AvailableItem({
  tool,
  setup,
}: {
  tool: AvailableTool;
  setup: Setup | "loading" | "error";
}) {
  const page = useMessages().pages.tools;
  const navigate = useNavigate();
  const text = page.items[tool.id];
  const startersId = `tool-${tool.id}-starters`;

  return (
    <li className={styles.item}>
      <h3 className={styles.title}>{text.title}</h3>
      <p className={styles.body}>{text.description}</p>
      <Readiness tool={tool} setup={setup} />
      <div className={styles.actions}>
        <Button variant="primary" onClick={() => navigate(tool.route)}>
          {format(page.open, { name: text.title })}
        </Button>
      </div>
      {tool.starters.length > 0 && (
        <div className={styles.starters}>
          <p id={startersId} className={styles.startersLabel}>
            {page.startersLabel}
          </p>
          <ul
            className={styles.starterList}
            role="list"
            aria-labelledby={startersId}
          >
            {tool.starters.map((starter) => {
              const starterText = page.starters[starter.id];
              const hintId = `starter-${starter.id}-hint`;
              return (
                <li key={starter.id} className={styles.starter}>
                  <Button
                    size="sm"
                    aria-describedby={hintId}
                    onClick={() =>
                      navigate(tool.route, { quizPrefill: starter.prefill })
                    }
                  >
                    {starterText.title}
                  </Button>
                  <span id={hintId} className={styles.starterHint}>
                    {starterText.description}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </li>
  );
}

function Readiness({
  tool,
  setup,
}: {
  tool: AvailableTool;
  setup: Setup | "loading" | "error";
}) {
  const page = useMessages().pages.tools;
  const navigate = useNavigate();

  if (setup === "loading") {
    return (
      <p className={styles.readiness} role="status">
        {page.readiness.checking}
      </p>
    );
  }
  if (setup === "error") {
    return (
      <p className={styles.readiness} role="status">
        {page.readiness.unknown}
      </p>
    );
  }

  const { status, route } = workflowReadiness(
    tool.workflowId,
    setup.prefs,
    setup.providers,
  );
  if (status === "ready") {
    return (
      <p className={styles.readiness} role="status">
        <Badge variant="success">
          {format(page.readiness.ready, { name: route.primary!.label })}
        </Badge>
      </p>
    );
  }
  return (
    <div className={styles.readiness}>
      <span role="status">
        <Badge variant="warning">{page.readiness[status]}</Badge>
      </span>
      <Button
        size="sm"
        onClick={() =>
          navigate(status === "stale-config" ? "settings" : "aiProviders")
        }
      >
        {status === "stale-config" ? page.goToSettings : page.goToProviders}
      </Button>
    </div>
  );
}

function ComingSoonItem({ tool }: { tool: ComingSoonTool }) {
  const page = useMessages().pages.tools;
  const text = page.items[tool.id];
  const reasonId = `tool-${tool.id}-reason`;

  return (
    <li className={styles.item}>
      <h3 className={styles.title}>{text.title}</h3>
      <p className={styles.body}>{text.description}</p>
      <div className={styles.actions}>
        <Button disabled aria-describedby={reasonId}>
          {format(page.open, { name: text.title })}
        </Button>
        <span id={reasonId} className={styles.starterHint}>
          {page.comingSoonReason}
        </span>
      </div>
    </li>
  );
}
