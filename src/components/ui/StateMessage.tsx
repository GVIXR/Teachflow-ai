import type { ReactNode } from "react";
import styles from "./StateMessage.module.css";

type StateMessageProps = {
  title: string;
  body?: string;
  /** Optional call to action, e.g. a Button. */
  action?: ReactNode;
  /** Extra content below the body, e.g. error details. */
  children?: ReactNode;
  /** `quiet` is for transient states such as loading: no panel. */
  tone?: "neutral" | "danger" | "quiet";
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
        tone === "neutral" ? styles.state : `${styles.state} ${styles[tone]}`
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
