//! Tauri commands: the frontend's only way to reach local storage. Each one
//! is registered in `lib.rs` and called through `callCommand()` in
//! `src/lib/ipc.ts`. Arguments arrive camelCase from JS.
//!
//! rusqlite is synchronous and the connection sits behind a mutex, so every
//! command runs its database work on Tauri's blocking thread pool: an async
//! runtime worker is never stuck waiting on SQLite or the lock, and the main
//! (UI) thread is never involved.

use crate::ai;
use crate::ai::types::{AiResponse, ConnectionTestResult, Message};
use crate::db::{
    self, Database,
    providers::{ProviderInput, ProviderRecord},
    resources::Resource,
    resources::ResourceSummary,
};
use crate::error::{CommandError, ErrorCode};
use keyring::Entry as KeyringEntry;
use serde_json::Value;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;

const KEYRING_SERVICE: &str = "com.teachflow.ai";

fn map_keyring_error(e: keyring::Error) -> CommandError {
    match e {
        keyring::Error::NoStorageAccess(_) => CommandError::new(
            ErrorCode::CredentialUnavailable,
            "Secure storage is not accessible. Ensure a keyring service (e.g. GNOME Keyring) is running.",
        ),
        _ => CommandError::new(
            ErrorCode::CredentialFailed,
            "Credential operation failed. The keyring may be locked.",
        ),
    }
}

/// Retrieves the cloud provider API key from the OS keyring.
/// Returns `CredentialFailed` if no key is stored or keyring access fails.
fn require_cloud_credential(
    provider: &db::providers::ProviderRecord,
    provider_id: &str,
) -> Result<String, CommandError> {
    if provider.credential != "stored" {
        return Err(CommandError::new(
            ErrorCode::CredentialFailed,
            "No API key stored for this provider. Add one in AI Provider settings.",
        ));
    }
    KeyringEntry::new(KEYRING_SERVICE, provider_id)
        .and_then(|e| e.get_password())
        .map_err(map_keyring_error)
}

async fn blocking<T: Send + 'static>(
    db: &State<'_, Database>,
    work: impl FnOnce(&Database) -> Result<T, CommandError> + Send + 'static,
) -> Result<T, CommandError> {
    let db = db.inner().clone();
    tauri::async_runtime::spawn_blocking(move || work(&db))
        .await
        .map_err(|error| {
            CommandError::new(
                ErrorCode::Unexpected,
                format!("Database task failed: {error}"),
            )
        })?
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn now_iso() -> String {
    let millis = now_ms();
    let secs = millis / 1000;
    let ms = millis % 1000;
    // Format as simplified ISO 8601 UTC (matches JS `new Date().toISOString()`).
    let days_since_epoch = secs / 86400;
    let time_of_day = secs % 86400;
    let hours = time_of_day / 3600;
    let minutes = (time_of_day % 3600) / 60;
    let seconds = time_of_day % 60;

    // Civil date from days since 1970-01-01 (algorithm from Howard Hinnant).
    let z = days_since_epoch + 719468;
    let era = z / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };

    format!("{y:04}-{m:02}-{d:02}T{hours:02}:{minutes:02}:{seconds:02}.{ms:03}Z")
}

#[tauri::command]
pub async fn get_preferences(db: State<'_, Database>) -> Result<Option<Value>, CommandError> {
    blocking(&db, db::preferences::load).await
}

#[tauri::command]
pub async fn save_preferences(
    db: State<'_, Database>,
    preferences: Value,
) -> Result<(), CommandError> {
    let now = now_ms();
    blocking(&db, move |db| db::preferences::save(db, &preferences, now)).await
}

#[tauri::command]
pub async fn save_resource(
    db: State<'_, Database>,
    resource: Resource,
) -> Result<(), CommandError> {
    blocking(&db, move |db| db::resources::save(db, &resource)).await
}

#[tauri::command]
pub async fn get_resource(
    db: State<'_, Database>,
    id: String,
) -> Result<Option<Resource>, CommandError> {
    blocking(&db, move |db| db::resources::get(db, &id)).await
}

#[tauri::command]
pub async fn list_resources(
    db: State<'_, Database>,
    limit: u32,
    offset: u32,
) -> Result<Vec<ResourceSummary>, CommandError> {
    blocking(&db, move |db| db::resources::list(db, limit, offset)).await
}

#[tauri::command]
pub async fn delete_resource(db: State<'_, Database>, id: String) -> Result<bool, CommandError> {
    blocking(&db, move |db| db::resources::delete(db, &id)).await
}

// --- Provider configuration commands ---

#[tauri::command]
pub async fn save_provider(
    db: State<'_, Database>,
    provider: ProviderInput,
) -> Result<(), CommandError> {
    let now = now_iso();
    blocking(&db, move |db| db::providers::save(db, &provider, &now)).await
}

#[tauri::command]
pub async fn get_provider(
    db: State<'_, Database>,
    id: String,
) -> Result<Option<ProviderRecord>, CommandError> {
    blocking(&db, move |db| db::providers::get(db, &id)).await
}

#[tauri::command]
pub async fn list_providers(db: State<'_, Database>) -> Result<Vec<ProviderRecord>, CommandError> {
    blocking(&db, db::providers::list).await
}

#[tauri::command]
pub async fn delete_provider_config(
    db: State<'_, Database>,
    id: String,
) -> Result<bool, CommandError> {
    let _ = KeyringEntry::new(KEYRING_SERVICE, &id).and_then(|e| e.delete_credential());

    blocking(&db, move |db| db::providers::delete(db, &id)).await
}

#[tauri::command]
pub async fn set_provider_credential(
    db: State<'_, Database>,
    id: String,
    api_key: String,
) -> Result<(), CommandError> {
    if api_key.trim().is_empty() || api_key.len() > 512 {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            "API key must be 1–512 characters.",
        ));
    }

    let provider = blocking(&db, {
        let id = id.clone();
        move |db| db::providers::get(db, &id)
    })
    .await?;

    let provider = provider
        .ok_or_else(|| CommandError::new(ErrorCode::ValidationFailed, "Provider not found."))?;

    if provider.kind != "cloud" {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            "Only cloud providers require API keys.",
        ));
    }

    // Read the existing key (best-effort) so we can restore it on rollback.
    // This covers the replace case: if the SQLite update fails after we
    // overwrite the key, we restore the previous value instead of deleting it.
    let previous_key: Option<String> = KeyringEntry::new(KEYRING_SERVICE, &id)
        .ok()
        .and_then(|e| e.get_password().ok());

    // 1. Write to OS keyring (lazy probe — surfaces CredentialUnavailable here if unavailable).
    KeyringEntry::new(KEYRING_SERVICE, &id)
        .and_then(|e| e.set_password(&api_key))
        .map_err(map_keyring_error)?;

    // 2. Update the status flag in SQLite.
    if let Err(e) = blocking(&db, {
        let id = id.clone();
        move |db| db::providers::set_credential(db, &id, "stored")
    })
    .await
    {
        // Compensating rollback: restore the previous keyring state.
        let _ = match previous_key {
            Some(prev) => KeyringEntry::new(KEYRING_SERVICE, &id)
                .and_then(|e| e.set_password(&prev))
                .map(|_| ()),
            None => KeyringEntry::new(KEYRING_SERVICE, &id).and_then(|e| e.delete_credential()),
        };
        return Err(e);
    }

    Ok(())
}

#[tauri::command]
pub async fn delete_provider_credential(
    db: State<'_, Database>,
    id: String,
) -> Result<(), CommandError> {
    match KeyringEntry::new(KEYRING_SERVICE, &id).and_then(|e| e.delete_credential()) {
        Ok(()) | Err(keyring::Error::NoEntry) => {}
        Err(e) => return Err(map_keyring_error(e)),
    }

    blocking(&db, move |db| {
        db::providers::set_credential(db, &id, "none")
    })
    .await?;

    Ok(())
}

#[tauri::command]
pub async fn execute_ai_request(
    db: State<'_, Database>,
    provider_id: String,
    messages: Vec<Message>,
) -> Result<AiResponse, CommandError> {
    let provider = blocking(&db, {
        let id = provider_id.clone();
        move |db| db::providers::get(db, &id)
    })
    .await?
    .ok_or_else(|| CommandError::new(ErrorCode::ValidationFailed, "Provider not found."))?;

    if messages.is_empty() {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            "Messages must not be empty.",
        ));
    }

    // Credential lookup is scoped per-protocol so local providers (ollama)
    // never trigger keyring access, even if incorrectly stored with kind="cloud".
    match provider.protocol.as_str() {
        "openai" | "openai-compatible" => {
            let credential = require_cloud_credential(&provider, &provider_id)?;
            ai::openai::execute_completion(&provider, Some(&credential), &messages).await
        }
        "anthropic" => {
            let credential = require_cloud_credential(&provider, &provider_id)?;
            ai::anthropic::execute_completion(&provider, Some(&credential), &messages).await
        }
        "ollama" => {
            // Local provider — no credential.
            ai::ollama::execute_completion(&provider, None, &messages).await
        }
        _ => Err(CommandError::new(
            ErrorCode::UnsupportedProtocol,
            "Protocol not supported. Use openai, openai-compatible, anthropic, or ollama.",
        )),
    }
}

#[tauri::command]
pub async fn test_provider_connection(
    db: State<'_, Database>,
    provider_id: String,
) -> Result<ConnectionTestResult, CommandError> {
    let provider = blocking(&db, {
        let id = provider_id.clone();
        move |db| db::providers::get(db, &id)
    })
    .await?
    .ok_or_else(|| CommandError::new(ErrorCode::ValidationFailed, "Provider not found."))?;

    let result = match provider.protocol.as_str() {
        "openai" | "openai-compatible" => {
            let credential: Option<String> =
                if provider.kind == "cloud" && provider.credential == "stored" {
                    KeyringEntry::new(KEYRING_SERVICE, &provider_id)
                        .and_then(|e| e.get_password())
                        .ok()
                } else {
                    None
                };
            ai::openai::test_connection(&provider, credential.as_deref()).await
        }
        "anthropic" => {
            let credential: Option<String> =
                if provider.kind == "cloud" && provider.credential == "stored" {
                    KeyringEntry::new(KEYRING_SERVICE, &provider_id)
                        .and_then(|e| e.get_password())
                        .ok()
                } else {
                    None
                };
            ai::anthropic::test_connection(&provider, credential.as_deref()).await
        }
        "ollama" => ai::ollama::test_connection(&provider, None).await,
        _ => ConnectionTestResult {
            ok: false,
            message: "Protocol not supported.".to_string(),
            latency_ms: 0,
        },
    };
    Ok(result)
}

#[tauri::command]
pub async fn list_ollama_models(
    base_url: String,
) -> Result<Vec<crate::ai::types::OllamaModelInfo>, CommandError> {
    use serde::Deserialize;

    let parsed = reqwest::Url::parse(&base_url)
        .map_err(|_| CommandError::new(ErrorCode::ValidationFailed, "Invalid Ollama base URL."))?;
    let host = parsed.host_str().unwrap_or("");
    // host_str() returns "::1" without brackets for IPv6 loopback.
    let is_loopback = matches!(host, "localhost" | "127.0.0.1" | "::1");
    if !is_loopback {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            "Ollama base URL must point to this computer (localhost / 127.0.0.1).",
        ));
    }

    #[derive(Deserialize)]
    struct TagsResponse {
        models: Vec<TagEntry>,
    }
    #[derive(Deserialize)]
    struct TagEntry {
        name: String,
    }

    let tags_url = format!("{}/api/tags", base_url.trim_end_matches('/'));
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| CommandError::new(ErrorCode::Unexpected, e.to_string()))?;

    let resp = match client.get(&tags_url).send().await {
        Ok(r) => r,
        Err(_) => return Ok(Vec::new()),
    };

    if !resp.status().is_success() {
        return Err(CommandError::new(
            ErrorCode::ProviderFailed,
            format!("Ollama returned HTTP {}.", resp.status().as_u16()),
        ));
    }

    let tags: TagsResponse = resp.json().await.map_err(|_| {
        CommandError::new(
            ErrorCode::InvalidOutput,
            "Could not parse Ollama model list.",
        )
    })?;

    Ok(tags
        .models
        .into_iter()
        .map(|e| crate::ai::types::OllamaModelInfo { name: e.name })
        .collect())
}

#[tauri::command]
pub async fn get_device_info() -> Result<
    (
        crate::device::info::HardwareInfo,
        Vec<crate::device::gpu::GpuInfo>,
    ),
    (),
> {
    let hardware = crate::device::info::collect();
    let gpus = crate::device::gpu::collect().await;
    Ok((hardware, gpus))
}

#[tauri::command]
pub async fn get_local_software() -> Result<crate::device::software::LocalSoftware, ()> {
    Ok(crate::device::software::detect().await)
}
