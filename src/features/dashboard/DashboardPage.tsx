import { useEffect, useState } from "react";
import { Page } from "../../components/layout/Page";
import { useNavigation } from "../../components/navigation/navigation";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { IconTile } from "../../components/ui/IconTile";
import { format, useMessages } from "../../i18n";
import { agentProducts } from "../../domain/agents";
import type { ResourceSummary } from "../../domain/resources";
import { listAgents } from "../../lib/agents";
import { listProviders } from "../../lib/providers";
import { listResources, loadPreferences } from "../../lib/storage";
import { plannedPlugins, readyPlugins } from "../marketplace/catalog";
import { formatShortDate, resourceKindTile } from "../resources/kinds";
import type { QuizRunner } from "../workflows/quizExecutor";
import { resolveQuizRunners } from "../workflows/quizRunners";
import styles from "./DashboardPage.module.css";

type RunnerState =
  | { status: "loading" }
  | { status: "ready"; runner: QuizRunner }
  | { status: "none" }
  | { status: "error" };

type RecentState =
  | { status: "loading" }
  | { status: "ready"; items: ResourceSummary[] }
  | { status: "error" };

const RECENT_COUNT = 4;

export function DashboardPage() {
  const m = useMessages();
  const page = m.pages.dashboard;
  const { navigate } = useNavigation();

  const [runner, setRunner] = useState<RunnerState>({ status: "loading" });
  const [recent, setRecent] = useState<RecentState>({ status: "loading" });
  const [runnerRetry, setRunnerRetry] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([loadPreferences(), listProviders(), listAgents()]).then(
      ([prefs, providers, agents]) => {
        if (!active) return;
        if (!prefs.ok || !providers.ok) {
          setRunner({ status: "error" });
          return;
        }
        const setup = resolveQuizRunners(
          prefs.value,
          providers.value,
          agents.ok ? agents.value : null,
        );
        setRunner(
          setup.status === "ready"
            ? { status: "ready", runner: setup.runners[0] }
            : { status: "none" },
        );
      },
    );

    return () => {
      active = false;
    };
  }, [runnerRetry]);

  useEffect(() => {
    let active = true;

    listResources({ limit: RECENT_COUNT, offset: 0 }).then((result) => {
      if (!active) return;
      setRecent(
        result.ok
          ? { status: "ready", items: result.value }
          : { status: "error" },
      );
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <Page title={page.title} description={page.description}>
      <section className={styles.start} aria-labelledby="start-title">
        <div className={styles.startMain}>
          <h2 id="start-title" className={styles.startTitle}>
            {page.start.title}
          </h2>
          <p className={styles.startBody}>{page.start.body}</p>
          <div className={styles.startActions}>
            <Button variant="primary" onClick={() => navigate("quizGenerator")}>
              <Icon name="plus" size={18} />
              {page.start.newQuiz}
            </Button>
            <Button onClick={() => navigate("marketplace")}>
              {page.start.browse}
            </Button>
          </div>
        </div>
        <RunnerPanel
          state={runner}
          onRetry={() => {
            setRunner({ status: "loading" });
            setRunnerRetry((n) => n + 1);
          }}
        />
      </section>

      <div className={styles.panels}>
        <section className={styles.panel} aria-labelledby="recent-title">
          <header className={styles.panelHead}>
            <h2 id="recent-title" className={styles.panelTitle}>
              <Icon name="folder" size={18} className={styles.panelIcon} />
              {page.recent.title}
            </h2>
            <button
              type="button"
              className={styles.headLink}
              onClick={() => navigate("resources")}
            >
              {page.recent.viewAll}
              <Icon name="arrowRight" size={16} />
            </button>
          </header>
          <RecentList
            state={recent}
            onOpen={(id) => navigate("resources", id)}
          />
        </section>

        <section className={styles.panel} aria-labelledby="plugins-title">
          <header className={styles.panelHead}>
            <h2 id="plugins-title" className={styles.panelTitle}>
              <Icon name="box" size={18} className={styles.panelIcon} />
              {page.yourPlugins.title}
            </h2>
            <button
              type="button"
              className={styles.headLink}
              onClick={() => navigate("plugins")}
            >
              {page.yourPlugins.viewAll}
              <Icon name="arrowRight" size={16} />
            </button>
          </header>
          <ul className={styles.rows}>
            {readyPlugins.map((plugin) => {
              const text = m.plugins.items[plugin.id];
              const route = plugin.route;
              return (
                <li key={plugin.id}>
                  <button
                    type="button"
                    className={styles.row}
                    aria-label={format(m.plugins.openNamed, {
                      name: text.name,
                    })}
                    onClick={() => route && navigate(route)}
                  >
                    <IconTile icon={plugin.icon} tone={plugin.tone} size="sm" />
                    <span className={styles.rowText}>
                      <span className={styles.rowTitle}>{text.name}</span>
                      <span className={styles.rowMeta}>
                        {m.plugins.categories[plugin.category]}
                      </span>
                    </span>
                    <span className={styles.rowAction}>
                      {m.plugins.open}
                      <Icon name="chevronRight" size={16} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {plannedPlugins.length > 0 && (
            <p className={styles.panelNote}>
              {format(page.yourPlugins.planned, {
                count: plannedPlugins.length,
              })}{" "}
              <button
                type="button"
                className={styles.inlineLink}
                onClick={() => navigate("marketplace")}
              >
                {page.yourPlugins.plannedLink}
              </button>
            </p>
          )}
        </section>
      </div>
    </Page>
  );
}

function RunnerPanel({
  state,
  onRetry,
}: {
  state: RunnerState;
  onRetry: () => void;
}) {
  const m = useMessages();
  const t = m.pages.dashboard.runner;
  const { navigate } = useNavigation();

  return (
    <aside className={styles.runner} aria-labelledby="runner-title">
      <h3 id="runner-title" className={styles.runnerLabel}>
        {t.title}
      </h3>
      {state.status === "loading" && (
        <p className={styles.runnerHint} role="status">
          {t.loading}
        </p>
      )}

      {state.status === "error" && (
        <>
          <p className={styles.panelError} role="alert">
            {t.loadError}
          </p>
          <div className={styles.runnerActions}>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {t.retry}
            </Button>
          </div>
        </>
      )}

      {state.status === "none" && (
        <>
          <p className={styles.runnerName}>{t.none}</p>
          <p className={styles.runnerHint}>{t.noneHint}</p>
          <div className={styles.runnerActions}>
            <Button
              variant="soft"
              size="sm"
              onClick={() => navigate("settings", "ai")}
            >
              {t.setUp}
            </Button>
          </div>
        </>
      )}

      {state.status === "ready" && <RunnerDetails runner={state.runner} />}
    </aside>
  );
}

function RunnerDetails({ runner }: { runner: QuizRunner }) {
  const m = useMessages();
  const t = m.pages.dashboard.runner;
  const { navigate } = useNavigation();
  const { summary } = runner;

  const vendor =
    runner.type === "agent" ? agentProducts[runner.agentId].vendor : null;
  const local = runner.type === "provider" && summary.kind === "local";
  const privacy = vendor
    ? format(t.agent, { vendor })
    : local
      ? t.local
      : format(t.cloud, { name: summary.label });

  return (
    <>
      <div className={styles.runnerIdentity}>
        <IconTile
          icon={vendor ? "terminal" : local ? "laptop" : "cloud"}
          tone={local ? "green" : "blue"}
          size="sm"
        />
        <div className={styles.runnerText}>
          <p className={styles.runnerName}>{summary.label}</p>
          <p className={styles.runnerMeta}>
            {summary.model && <code>{summary.model}</code>}
            <span className={local ? styles.kindLocal : styles.kindCloud}>
              {m.labels.providerKinds[local ? "local" : "cloud"]}
            </span>
          </p>
        </div>
      </div>
      <p className={styles.runnerHint}>{privacy}</p>
      <div className={styles.runnerActions}>
        <button
          type="button"
          className={styles.inlineLink}
          onClick={() => navigate("settings", "ai")}
        >
          {t.change}
        </button>
      </div>
    </>
  );
}

function RecentList({
  state,
  onOpen,
}: {
  state: RecentState;
  onOpen: (id: string) => void;
}) {
  const m = useMessages();
  const t = m.pages.dashboard.recent;

  if (state.status === "loading") {
    return (
      <p className={styles.panelNote} role="status">
        {m.states.loading}
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <p className={styles.panelError} role="alert">
        {t.loadError}
      </p>
    );
  }
  if (state.items.length === 0) {
    return <p className={styles.panelNote}>{t.empty}</p>;
  }

  return (
    <ul className={styles.rows}>
      {state.items.map((item) => {
        const tile = resourceKindTile[item.kind];
        return (
          <li key={item.id}>
            <button
              type="button"
              className={styles.row}
              onClick={() => onOpen(item.id)}
            >
              <IconTile icon={tile.icon} tone={tile.tone} size="sm" />
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>{item.title}</span>
                <span className={styles.rowMeta}>
                  {m.labels.resourceKinds[item.kind]} · {item.subject}
                </span>
              </span>
              <span className={styles.rowDate}>
                {formatShortDate(item.updatedAt)}
              </span>
              <Icon name="chevronRight" size={16} className={styles.chevron} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
