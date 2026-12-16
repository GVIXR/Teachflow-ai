import { Page } from "../../components/layout/Page";
import { useMessages } from "../../i18n";
import styles from "./DashboardPage.module.css";

const stepOrder = ["connect", "pickTool", "review"] as const;

export function DashboardPage() {
  const m = useMessages().pages.dashboard;

  return (
    <Page title={m.title} description={m.description}>
      <section aria-labelledby="getting-started">
        <h2 id="getting-started" className={styles.heading}>
          {m.gettingStarted}
        </h2>
        <ol className={styles.steps}>
          {stepOrder.map((key) => (
            <li key={key} className={styles.step}>
              <h3 className={styles.stepTitle}>{m.steps[key].title}</h3>
              <p className={styles.stepBody}>{m.steps[key].body}</p>
              <p className={styles.status}>{m.notAvailable}</p>
            </li>
          ))}
        </ol>
      </section>
    </Page>
  );
}
