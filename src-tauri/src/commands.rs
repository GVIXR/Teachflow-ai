//! Tauri commands: the frontend's only way to reach local storage. Each one
//! is registered in `lib.rs` and called through `callCommand()` in
//! `src/lib/ipc.ts`. Arguments arrive camelCase from JS.
//!
//! rusqlite is synchronous and the connection sits behind a mutex, so every
//! command runs its database work on Tauri's blocking thread pool: an async
//! runtime worker is never stuck waiting on SQLite or the lock, and the main
//! (UI) thread is never involved.

use crate::agents::{self, AgentId, AgentStatus};
use crate::ai;
use crate::ai::http::{self, HttpClient};
use crate::ai::types::{AiResponse, ConnectionTestResult, Message};
use crate::db::{
    self, Database,
    providers::{ProviderInput, ProviderRecord},
    resources::{Resource, ResourcePage, ResourceQuery, ResourceSummary},
};
use crate::error::{CommandError, ErrorCode};
use crate::runs::{self, RunRegistry};
use crate::time::{now_iso, now_ms};
use keyring::Entry as KeyringEntry;
use serde_json::Value;
use tauri::State;

const KEYRING_SERVICE: &str = "com.teachflow.ai";

fn map_keyring_error(e: keyring::Error) -> CommandError {
    match e {
        keyring::Error::NoStorageAccess(_) => CommandError::new(
            ErrorCode::CredentialUnavailable,
            "Secure storage is not accessible. Ensure a keyring service (e.g. GNOME Keyring) is running.",
        ),
        keyring::Error::NoDefaultStore => CommandError::new(
            ErrorCode::CredentialUnavailable,
            "No secure storage found. On Linux, install and start GNOME Keyring or KWallet.",
        ),
        keyring::Error::NoEntry => CommandError::new(
            ErrorCode::CredentialFailed,
            "The API key is missing from secure storage. Add it again in AI Provider settings.",
        ),
        _ => CommandError::new(
            ErrorCode::CredentialFailed,
            "Credential operation failed. The keyring may be locked.",
        ),
    }
}

/// Removes a provider's key from the OS keyring. Having none is a success.
fn delete_stored_key(provider_id: &str) -> Result<(), CommandError> {
    match KeyringEntry::new(KEYRING_SERVICE, provider_id).and_then(|e| e.delete_credential()) {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(map_keyring_error(e)),
    }
}

/// Whether a provider needs an API key. Only cloud providers do; local servers
/// (Ollama, LM Studio and other OpenAI-compatible ones on this computer) never
/// touch the keyring. Ollama is local-only, whatever its stored kind says.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CredentialPolicy {
    NotNeeded,
    Required,
}

fn credential_policy(provider: &ProviderRecord) -> CredentialPolicy {
    if provider.kind == "cloud" && provider.protocol != "ollama" {
        CredentialPolicy::Required
    } else {
        CredentialPolicy::NotNeeded
    }
}

/// The key a request must carry, or `None` when the provider needs none.
fn credential_for(
    provider: &ProviderRecord,
    provider_id: &str,
) -> Result<Option<String>, CommandError> {
    match credential_policy(provider) {
        CredentialPolicy::NotNeeded => Ok(None),
        CredentialPolicy::Required => require_cloud_credential(provider, provider_id).map(Some),
    }
}

/// Most messages one request may carry.
const MAX_MESSAGES: usize = 200;
/// Most text all messages of one request may carry together, in bytes.
const MAX_MESSAGES_BYTES: usize = 1024 * 1024;

/// Checks the shape of a chat request before anything is sent anywhere.
fn validate_messages(messages: &[Message]) -> Result<(), CommandError> {
    if messages.is_empty() || messages.len() > MAX_MESSAGES {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            format!("A request must have 1–{MAX_MESSAGES} messages."),
        ));
    }
    if messages
        .iter()
        .any(|m| !matches!(m.role.as_str(), "system" | "user" | "assistant"))
    {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            "Message roles must be system, user or assistant.",
        ));
    }
    let total: usize = messages.iter().map(|m| m.content.len()).sum();
    if total > MAX_MESSAGES_BYTES {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            format!("Messages exceed {MAX_MESSAGES_BYTES} bytes in total."),
        ));
    }
    Ok(())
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

/// Searches, filters and sorts the whole library, one page at a time.
#[tauri::command]
pub async fn query_resources(
    db: State<'_, Database>,
    query: ResourceQuery,
) -> Result<ResourcePage, CommandError> {
    blocking(&db, move |db| db::resources::query(db, &query)).await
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
    blocking(&db, move |db| {
        // A stored key belongs to the destination it was entered for. Remove it
        // before the provider points elsewhere, so it can't be sent there.
        db::providers::validate(&provider)?;
        if let Some(existing) = db::providers::get(db, &provider.id)?
            && existing.credential == "stored"
            && db::providers::destination_changed(&existing, &provider)
        {
            delete_stored_key(&provider.id)?;
        }
        db::providers::save(db, &provider, &now)
    })
    .await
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
    blocking(&db, move |db| {
        // Only providers with a stored key need the keyring: a local provider
        // must stay deletable on a system without one.
        if let Some(existing) = db::providers::get(db, &id)?
            && existing.credential == "stored"
        {
            delete_stored_key(&id)?;
        }
        db::providers::delete(db, &id)
    })
    .await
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
    delete_stored_key(&id)?;

    blocking(&db, move |db| {
        db::providers::set_credential(db, &id, "none")
    })
    .await?;

    Ok(())
}

/// Sends a chat request to a configured provider. With a `run_id`, the
/// request can be stopped with `cancel_run`; without one it runs to the end.
#[tauri::command]
pub async fn execute_ai_request(
    db: State<'_, Database>,
    http: State<'_, HttpClient>,
    runs: State<'_, RunRegistry>,
    provider_id: String,
    messages: Vec<Message>,
    run_id: Option<String>,
) -> Result<AiResponse, CommandError> {
    validate_messages(&messages)?;
    if let Some(run_id) = &run_id {
        runs::check_run_id(run_id)?;
    }

    let provider = blocking(&db, {
        let id = provider_id.clone();
        move |db| db::providers::get(db, &id)
    })
    .await?
    .ok_or_else(|| CommandError::new(ErrorCode::ValidationFailed, "Provider not found."))?;

    let request = complete(http.inner().clone(), provider, provider_id, messages);
    match run_id {
        Some(run_id) => runs.run_cancellable(&run_id, request).await,
        None => request.await,
    }
}

async fn complete(
    http: HttpClient,
    provider: ProviderRecord,
    provider_id: String,
    messages: Vec<Message>,
) -> Result<AiResponse, CommandError> {
    match provider.protocol.as_str() {
        "openai" | "openai-compatible" => {
            let credential = credential_for(&provider, &provider_id)?;
            ai::openai::execute_completion(&http, &provider, credential.as_deref(), &messages).await
        }
        "anthropic" => {
            let credential = credential_for(&provider, &provider_id)?;
            ai::anthropic::execute_completion(&http, &provider, credential.as_deref(), &messages)
                .await
        }
        "ollama" => ai::ollama::execute_completion(&http, &provider, &messages).await,
        _ => Err(CommandError::new(
            ErrorCode::UnsupportedProtocol,
            "Protocol not supported. Use openai, openai-compatible, anthropic, or ollama.",
        )),
    }
}

/// Stops a run started with a `run_id`. Returns whether one was in progress;
/// the stopped run itself then fails with `cancelled`.
#[tauri::command]
pub fn cancel_run(runs: State<'_, RunRegistry>, run_id: String) -> Result<bool, CommandError> {
    runs::check_run_id(&run_id)?;
    Ok(runs.cancel(&run_id))
}

#[tauri::command]
pub async fn test_provider_connection(
    db: State<'_, Database>,
    http: State<'_, HttpClient>,
    provider_id: String,
) -> Result<ConnectionTestResult, CommandError> {
    let provider = blocking(&db, {
        let id = provider_id.clone();
        move |db| db::providers::get(db, &id)
    })
    .await?
    .ok_or_else(|| CommandError::new(ErrorCode::ValidationFailed, "Provider not found."))?;

    // Having no key yet is not an error here: the test itself reports the 401.
    // A keyring that can't be read is, or the key would look wrong instead.
    let stored_key = || -> Result<Option<String>, CommandError> {
        if credential_policy(&provider) == CredentialPolicy::Required
            && provider.credential == "stored"
        {
            require_cloud_credential(&provider, &provider_id).map(Some)
        } else {
            Ok(None)
        }
    };

    let http = http.inner();
    let result = match provider.protocol.as_str() {
        "openai" | "openai-compatible" => {
            let credential = stored_key()?;
            ai::openai::test_connection(http, &provider, credential.as_deref()).await
        }
        "anthropic" => {
            let credential = stored_key()?;
            ai::anthropic::test_connection(http, &provider, credential.as_deref()).await
        }
        "ollama" => ai::ollama::test_connection(http, &provider).await,
        _ => ConnectionTestResult {
            ok: false,
            outcome: ai::types::ConnectionOutcome::Unsupported,
            latency_ms: 0,
        },
    };
    Ok(result)
}

#[tauri::command]
pub async fn list_ollama_models(
    http: State<'_, HttpClient>,
    base_url: String,
) -> Result<Vec<crate::ai::types::OllamaModelInfo>, CommandError> {
    if !crate::net::is_loopback_url(&base_url) {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            "Ollama base URL must point to this computer (localhost, 127.0.0.1 or [::1]).",
        ));
    }

    let resp = match http
        .client()
        .get(ai::ollama::tags_url(&base_url))
        .timeout(http::TEST_TIMEOUT)
        .send()
        .await
    {
        Ok(r) => r,
        Err(_) => return Ok(Vec::new()),
    };

    if !resp.status().is_success() {
        return Err(CommandError::new(
            ErrorCode::ProviderFailed,
            format!("Ollama returned HTTP {}.", resp.status().as_u16()),
        ));
    }

    let body = http::read_body(resp, ai::ollama::map_transport_error).await?;
    let tags: ai::ollama::TagsResponse = serde_json::from_slice(&body).map_err(|_| {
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

// --- Agent CLIs (Codex, agy) ---

/// Each agent's detection result, version, sign-in status and settings.
#[tauri::command]
pub async fn list_agents(db: State<'_, Database>) -> Result<Vec<AgentStatus>, CommandError> {
    let settings = blocking(&db, db::agent_settings::list).await?;
    let setting_for = |id: AgentId| settings.iter().find(|s| s.id == id.as_str()).cloned();
    let (codex, agy) = tokio::join!(
        agents::status(AgentId::Codex, setting_for(AgentId::Codex)),
        agents::status(AgentId::Agy, setting_for(AgentId::Agy)),
    );
    Ok(vec![codex, agy])
}

/// Saves an agent's program path and model overrides (empty clears them).
#[tauri::command]
pub async fn save_agent_settings(
    db: State<'_, Database>,
    settings: db::agent_settings::AgentSettingsInput,
) -> Result<(), CommandError> {
    let now = now_iso();
    blocking(&db, move |db| db::agent_settings::save(db, &settings, &now)).await
}

/// The program to start for an agent, or why there is none.
async fn find_agent_program(
    agent: AgentId,
    path_override: Option<String>,
) -> Result<std::path::PathBuf, CommandError> {
    let found = tokio::task::spawn_blocking(move || {
        let path_override = db::agent_settings::usable_path(agent, path_override.as_deref());
        agents::discover(agent, path_override.as_deref().map(std::path::Path::new))
    })
    .await
    .unwrap_or_default();
    found.path.ok_or_else(|| {
        let message = if found.unsupported.is_some() {
            format!(
                "{} was found only as an npm .cmd shim, which TeachFlow can't run. Set the path to the program itself.",
                agent.name()
            )
        } else {
            format!("{} is not installed.", agent.name())
        };
        CommandError::new(ErrorCode::ProviderUnavailable, message)
    })
}

/// Signs in to an agent app with its own command, which opens the browser.
/// `cancel_run(runId)` stops waiting. TeachFlow never sees the credentials.
#[tauri::command]
pub async fn sign_in_agent(
    db: State<'_, Database>,
    runs: State<'_, RunRegistry>,
    id: String,
    run_id: String,
) -> Result<(), CommandError> {
    let agent = AgentId::parse(&id)
        .ok_or_else(|| CommandError::new(ErrorCode::ValidationFailed, "Unknown agent."))?;
    runs::check_run_id(&run_id)?;
    let settings = blocking(&db, move |db| db::agent_settings::get(db, agent)).await?;
    let program = find_agent_program(agent, settings.and_then(|s| s.binary_path)).await?;
    runs.run_cancellable(&run_id, async move {
        agents::login::sign_in(agent, &program).await
    })
    .await
}

/// Runs Codex or agy headless on `prompt` and returns its checked JSON
/// answer. `cancel_run(runId)` stops it. `model` overrides the saved model
/// for this run; without either, the agent's own default is used.
#[tauri::command]
pub async fn run_agent(
    db: State<'_, Database>,
    runs: State<'_, RunRegistry>,
    id: String,
    run_id: String,
    prompt: String,
    schema_id: String,
    model: Option<String>,
) -> Result<AiResponse, CommandError> {
    let agent = AgentId::parse(&id)
        .ok_or_else(|| CommandError::new(ErrorCode::ValidationFailed, "Unknown agent."))?;
    runs::check_run_id(&run_id)?;
    let schema = agents::run::OutputSchema::parse(&schema_id)?;
    agents::run::check_prompt(agent, &prompt)?;
    let requested_model = db::agent_settings::check_model(model.as_deref())?;

    let settings = blocking(&db, move |db| db::agent_settings::get(db, agent)).await?;
    let path_override = settings.as_ref().and_then(|s| s.binary_path.clone());
    // Stored values become program arguments: check them again on the way out.
    let model = match requested_model {
        Some(model) => Some(model),
        None => db::agent_settings::check_model(settings.and_then(|s| s.model).as_deref())?,
    };

    let program = find_agent_program(agent, path_override).await?;

    let run = agents::run::AgentRun {
        agent,
        program,
        run_id: run_id.clone(),
        prompt,
        schema,
        model,
        timeout: agents::run::AGENT_TIMEOUT,
    };
    runs.run_cancellable(&run_id, agents::run::run_agent(run))
        .await
}

/// How an agent app starts TeachFlow's MCP server.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct McpLaunchInfo {
    pub command: String,
    pub args: Vec<String>,
}

/// The command and arguments to put in an agent app's MCP config: this
/// program (the AppImage itself, not its temporary mount, when run as one)
/// with `--mcp`.
#[tauri::command]
pub fn get_mcp_launch_info() -> Result<McpLaunchInfo, CommandError> {
    let command = std::env::var_os("APPIMAGE")
        .map(std::path::PathBuf::from)
        .filter(|path| path.is_absolute())
        .map(Ok)
        .unwrap_or_else(std::env::current_exe)
        .map_err(|_| {
            CommandError::new(
                ErrorCode::Unexpected,
                "Could not find TeachFlow's own program file.",
            )
        })?;
    Ok(McpLaunchInfo {
        command: command.to_string_lossy().into_owned(),
        args: vec!["--mcp".into()],
    })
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keyring_errors_say_what_is_wrong() {
        let no_store = map_keyring_error(keyring::Error::NoDefaultStore);
        assert_eq!(no_store.code, ErrorCode::CredentialUnavailable);
        assert!(no_store.message.contains("GNOME Keyring"));

        let no_entry = map_keyring_error(keyring::Error::NoEntry);
        assert_eq!(no_entry.code, ErrorCode::CredentialFailed);
        assert!(no_entry.message.contains("missing"));
    }

    fn record(kind: &str, protocol: &str) -> ProviderRecord {
        ProviderRecord {
            id: "p1".into(),
            label: "P".into(),
            kind: kind.into(),
            protocol: protocol.into(),
            base_url: "http://localhost:1234/v1".into(),
            model: "m".into(),
            credential: "none".into(),
            created_at: "2026-01-01T00:00:00.000Z".into(),
            updated_at: "2026-01-01T00:00:00.000Z".into(),
        }
    }

    #[test]
    fn local_openai_compatible_needs_no_key() {
        let provider = record("local", "openai-compatible");
        assert_eq!(credential_policy(&provider), CredentialPolicy::NotNeeded);
        // And asking for its credential never touches the keyring.
        assert_eq!(credential_for(&provider, "p1").unwrap(), None);
    }

    #[test]
    fn cloud_providers_need_a_key() {
        for protocol in ["openai", "anthropic", "gemini", "openai-compatible"] {
            assert_eq!(
                credential_policy(&record("cloud", protocol)),
                CredentialPolicy::Required,
                "{protocol}"
            );
        }
        // No key stored: fails before any keyring lookup.
        let error = credential_for(&record("cloud", "openai"), "p1").unwrap_err();
        assert_eq!(error.code, ErrorCode::CredentialFailed);
    }

    #[test]
    fn ollama_never_needs_a_key() {
        assert_eq!(
            credential_policy(&record("local", "ollama")),
            CredentialPolicy::NotNeeded
        );
        assert_eq!(
            credential_policy(&record("cloud", "ollama")),
            CredentialPolicy::NotNeeded
        );
    }

    fn message(role: &str, content: &str) -> Message {
        Message {
            role: role.into(),
            content: content.into(),
        }
    }

    #[test]
    fn accepts_ordinary_conversations() {
        let messages = [
            message("system", "s"),
            message("user", "u"),
            message("assistant", "a"),
        ];
        assert!(validate_messages(&messages).is_ok());
        assert!(validate_messages(&vec![message("user", "x"); MAX_MESSAGES]).is_ok());
    }

    #[test]
    fn rejects_empty_and_oversized_conversations() {
        assert!(validate_messages(&[]).is_err());
        assert!(validate_messages(&vec![message("user", "x"); MAX_MESSAGES + 1]).is_err());
        let half = "x".repeat(MAX_MESSAGES_BYTES / 2);
        assert!(validate_messages(&[message("user", &half), message("user", &half)]).is_ok());
        let error = validate_messages(&[
            message("user", &half),
            message("user", &half),
            message("user", "x"),
        ])
        .unwrap_err();
        assert_eq!(error.code, ErrorCode::ValidationFailed);
    }

    #[test]
    fn rejects_unknown_roles() {
        for role in ["tool", "developer", "", "User"] {
            let error = validate_messages(&[message(role, "x")]).unwrap_err();
            assert_eq!(error.code, ErrorCode::ValidationFailed, "{role:?}");
        }
    }
}
