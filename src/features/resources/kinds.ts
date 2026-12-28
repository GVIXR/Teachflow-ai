import type { IconName } from "../../components/ui/Icon";
import type { Tone } from "../../components/ui/IconTile";
import type { ResourceKind } from "../../domain/resources";

/** Each kind of resource wears the tile of the plugin that makes it. */
export const resourceKindTile: Record<
  ResourceKind,
  { icon: IconName; tone: Tone }
> = {
  quiz: { icon: "clipboardCheck", tone: "green" },
};

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
