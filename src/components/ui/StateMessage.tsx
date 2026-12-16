import type { ReactNode } from "react";
import styles from "./StateMessage.module.css";

type StateMessageProps = {
  title: string;
  body?: string;
  /** Optional call to action, e.g. a Button. */
  action?: ReactNode;
  /** Extra content below the body, e.g. error details. */
  children?: ReactNode;
  tone?: "neutral" | "danger";
  /** `alert` announces errors to screen readers immediately. */
  role?: "status" | "alert";
};

/** Shared layout for empty, loading and error states. */
export function StateMessage({
  title,
  body,
  action,
  children,
  tone = "neutral",
  role,
}: StateMessageProps) {
  return (
    <div
      className={
        tone === "danger" ? `${styles.state} ${styles.danger}` : styles.state
      }
      role={role}
    >
      <h2 className={styles.title}>{title}</h2>
      {body && <p className={styles.body}>{body}</p>}
      {children}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
