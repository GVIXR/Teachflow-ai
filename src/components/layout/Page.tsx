import { useEffect, useRef, type ReactNode } from "react";
import styles from "./Page.module.css";

/**
 * Standard page frame. The heading takes focus when the page mounts so
 * keyboard and screen-reader users land on the new content after navigating.
 */
export function Page({
  title,
  description,
  aside,
  children,
}: {
  title: string;
  description?: string;
  /** Small status or action shown level with the heading, e.g. a count. */
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
            {title}
          </h1>
          {description && <p className={styles.description}>{description}</p>}
        </div>
        {aside && <div className={styles.aside}>{aside}</div>}
      </header>
      {children}
    </div>
  );
}
