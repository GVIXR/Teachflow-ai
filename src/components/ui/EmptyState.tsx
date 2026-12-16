import type { ReactNode } from "react";
import { StateMessage } from "./StateMessage";

export function EmptyState(props: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return <StateMessage {...props} />;
}
