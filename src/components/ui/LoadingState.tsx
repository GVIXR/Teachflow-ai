import { useMessages } from "../../i18n";
import { StateMessage } from "./StateMessage";

export function LoadingState({ label }: { label?: string }) {
  const m = useMessages();
  return (
    <StateMessage
      title={label ?? m.states.loading}
      role="status"
      tone="quiet"
    />
  );
}
