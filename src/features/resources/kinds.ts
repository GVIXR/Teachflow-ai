import type { IconName } from "../../components/ui/Icon";
import type { Tone } from "../../components/ui/IconTile";
import { formatDate, type Locale } from "../../i18n";
import type { ResourceKind } from "../../domain/resources";

/** Each kind of resource wears the tile of the plugin that makes it. */
export const resourceKindTile: Record<
  ResourceKind,
  { icon: IconName; tone: Tone }
> = {
  quiz: { icon: "clipboardCheck", tone: "green" },
};

export function formatShortDate(iso: string, locale: Locale): string {
  return formatDate(iso, locale, { day: "numeric", month: "short" });
}
