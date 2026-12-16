import { appError, type AppError } from "../domain/core/errors";
import { err, ok, type Result } from "../domain/core/result";
import {
  validateProviderConfig,
  type ProviderConfig,
} from "../domain/providers";
import { callCommand } from "./ipc";

/**
 * Provider configuration persistence, backed by SQLite in Rust. Credentials
 * are never part of this layer; they are managed separately in OS secure
 * storage. Everything read back is re-validated: stored data is untrusted.
 */

export async function saveProvider(
  config: ProviderConfig,
): Promise<Result<void, AppError>> {
  return callCommand<void>("save_provider", {
    provider: {
      id: config.id,
      label: config.label,
      kind: config.kind,
      protocol: config.protocol,
      baseUrl: config.baseUrl,
      model: config.model,
    },
  });
}

export async function getProvider(
  id: string,
): Promise<Result<ProviderConfig | null, AppError>> {
  const result = await callCommand<unknown>("get_provider", { id });
  if (!result.ok) return result;
  if (result.value === null) return ok(null);
  const validated = validateProviderConfig(result.value);
  return validated.ok
    ? validated
    : err(appError("storage_failed", "Stored provider config is invalid."));
}

export async function listProviders(): Promise<
  Result<ProviderConfig[], AppError>
> {
  const result = await callCommand<unknown>("list_providers");
  if (!result.ok) return result;
  if (!Array.isArray(result.value)) {
    return err(appError("storage_failed", "Provider list is not an array."));
  }
  const configs: ProviderConfig[] = [];
  for (const item of result.value) {
    const validated = validateProviderConfig(item);
    if (!validated.ok) {
      return err(
        appError("storage_failed", "Stored provider config is invalid."),
      );
    }
    configs.push(validated.value);
  }
  return ok(configs);
}

export async function deleteProvider(
  id: string,
): Promise<Result<boolean, AppError>> {
  return callCommand<boolean>("delete_provider_config", { id });
}

export async function setProviderCredential(
  id: string,
  apiKey: string,
): Promise<Result<void, AppError>> {
  return callCommand<void>("set_provider_credential", { id, apiKey });
}

export async function deleteProviderCredential(
  id: string,
): Promise<Result<void, AppError>> {
  return callCommand<void>("delete_provider_credential", { id });
}
