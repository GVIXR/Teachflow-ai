import type { ReactNode } from "react";
import { StateMessage } from "./StateMessage";
import styles from "./StateMessage.module.css";

export function ErrorState({
  title,
  body,
  action,
  details,
  detailsLabel,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
  /** Technical message, collapsed by default. Must not contain secrets. */
  details?: string;
  detailsLabel?: string;
}) {
  return (
    <StateMessage
      title={title}
      body={body}
      action={action}
      tone="danger"
      role="alert"
    >
      {details && (
        <details className={styles.details}>
          <summary>{detailsLabel}</summary>
          <pre>{details}</pre>
        </details>
      )}
    </StateMessage>
  );
}
