import { appError, type AppError } from "../domain/core/errors";
import { err, ok, type Result } from "../domain/core/result";
import { parsePreferences, type UserPreferences } from "../domain/preferences";
import {
  parseResource,
  parseResourceSummary,
  type Resource,
  type ResourcePage,
  type ResourceQuery,
  type ResourceSummary,
} from "../domain/resources";
import { isRecord } from "../domain/core/validation";
import { callCommand } from "./ipc";

/**
 * Local storage, backed by SQLite in Rust (`src-tauri/src/db`). Everything
 * read back is re-validated: stored data is untrusted like any other input.
 * Never pass credentials here; they belong in OS secure storage.
 */

export async function loadPreferences(): Promise<
  Result<UserPreferences, AppError>
> {
  const result = await callCommand<unknown>("get_preferences");
  return result.ok ? ok(parsePreferences(result.value ?? undefined)) : result;
}

export function savePreferences(
  preferences: UserPreferences,
): Promise<Result<void, AppError>> {
  return callCommand<void>("save_preferences", { preferences });
}

export function saveResource(
  resource: Resource,
): Promise<Result<void, AppError>> {
  return callCommand<void>("save_resource", { resource });
}

/** `null` when no resource has this id. */
export async function getResource(
  id: string,
): Promise<Result<Resource | null, AppError>> {
  const result = await callCommand<unknown>("get_resource", { id });
  if (!result.ok) return result;
  if (result.value === null) return ok(null);
  const parsed = parseResource(result.value);
  return parsed.ok ? parsed : err(appError("storage_failed", parsed.error));
}

/** Most recently updated first. */
export async function listResources(
  page: { limit: number; offset: number } = { limit: 50, offset: 0 },
): Promise<Result<ResourceSummary[], AppError>> {
  const result = await callCommand<unknown>("list_resources", page);
  return result.ok ? parseSummaries(result.value) : result;
}

/** Searches, filters and sorts the whole library, one page at a time. */
export async function queryResources(
  query: ResourceQuery,
): Promise<Result<ResourcePage, AppError>> {
  const result = await callCommand<unknown>("query_resources", { query });
  if (!result.ok) return result;
  const page = result.value;
  if (
    !isRecord(page) ||
    typeof page.total !== "number" ||
    !Number.isInteger(page.total) ||
    page.total < 0
  ) {
    return err(appError("storage_failed", "Resource page is malformed."));
  }
  const items = parseSummaries(page.items);
  return items.ok ? ok({ items: items.value, total: page.total }) : items;
}

function parseSummaries(raw: unknown): Result<ResourceSummary[], AppError> {
  if (!Array.isArray(raw)) {
    return err(appError("storage_failed", "Resource list is not an array."));
  }
  const summaries: ResourceSummary[] = [];
  for (const item of raw) {
    const parsed = parseResourceSummary(item);
    if (!parsed.ok) return err(appError("storage_failed", parsed.error));
    summaries.push(parsed.value);
  }
  return ok(summaries);
}

/** `true` if a resource was deleted, `false` if it did not exist. */
export function deleteResource(id: string): Promise<Result<boolean, AppError>> {
  return callCommand<boolean>("delete_resource", { id });
}
