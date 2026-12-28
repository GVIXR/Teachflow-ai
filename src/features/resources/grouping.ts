import type { ResourceSummary } from "../../domain/resources";

export type DateGroup = "today" | "yesterday" | "week" | "month" | "older";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar days between `date` and `now`, in local time (0 = today). */
function daysAgo(date: Date, now: Date): number {
  const start = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(now) - start(date)) / DAY_MS);
}

export function dateGroup(iso: string, now: Date): DateGroup {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "older";
  const days = daysAgo(date, now);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return "week";
  if (days < 30) return "month";
  return "older";
}

/**
 * Splits resources into date groups by last change, keeping the order they
 * came in (newest first) and dropping empty groups.
 */
export function groupByDate(
  items: readonly ResourceSummary[],
  now: Date,
): Array<{ group: DateGroup; items: ResourceSummary[] }> {
  const order: DateGroup[] = ["today", "yesterday", "week", "month", "older"];
  const buckets = new Map<DateGroup, ResourceSummary[]>();
  for (const item of items) {
    const group = dateGroup(item.updatedAt, now);
    const bucket = buckets.get(group);
    if (bucket) bucket.push(item);
    else buckets.set(group, [item]);
  }
  return order
    .filter((group) => buckets.has(group))
    .map((group) => ({ group, items: buckets.get(group)! }));
}
