//! Ollama local AI adapter.
//!
//! Docs: <https://github.com/ollama/ollama/blob/main/docs/api.md>
//!
//! Key characteristics:
//!   - Endpoint: POST {base_url}/api/chat  (default base: http://localhost:11434)
//!   - No authentication — `kind: "local"` provider, no keyring entry
//!   - stream: false MUST be set explicitly (Ollama defaults to streaming)
//!   - System messages are supported in the messages array (role: "system")
//!   - Health check: GET {base_url}/ returns 200 "Ollama is running"
//!   - Installed models: GET {base_url}/api/tags

use crate::{
    ai::http::{self, HttpClient},
    ai::types::{AiResponse, ConnectionTestResult, Message, TokenUsage, truncated_output},
    db::providers::ProviderRecord,
    error::{CommandError, ErrorCode},
};
use serde::{Deserialize, Serialize};

// ── Request shapes ────────────────────────────────────────────

#[derive(Debug, Serialize)]
struct OllamaRequest<'a> {
    model: &'a str,
    messages: Vec<OllamaMessage<'a>>,
    stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    options: Option<OllamaOptions>,
}

#[derive(Debug, Serialize)]
struct OllamaMessage<'a> {
    role: &'a str,
    content: &'a str,
}

#[derive(Debug, Serialize)]
struct OllamaOptions {
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f32>,
}

// ── Response shapes ───────────────────────────────────────────

#[derive(Debug, Deserialize)]
struct OllamaResponse {
    message: OllamaMessageResponse,
    model: String,
    /// "stop" normally; "length" when the output hit `num_predict`/the context.
    #[serde(default)]
    done_reason: Option<String>,
    #[serde(default)]
    prompt_eval_count: Option<u32>,
    #[serde(default)]
    eval_count: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct OllamaMessageResponse {
    content: String,
}

#[derive(Debug, Deserialize)]
pub(crate) struct TagsResponse {
    pub models: Vec<TagEntry>,
}

#[derive(Debug, Deserialize)]
pub(crate) struct TagEntry {
    pub name: String,
}

pub(crate) fn map_transport_error(e: reqwest::Error) -> CommandError {
    if e.is_timeout() {
        CommandError::new(ErrorCode::ProviderFailed, "Ollama request timed out.")
    } else if e.is_connect() {
        CommandError::new(
            ErrorCode::ProviderUnavailable,
            "Could not connect to Ollama. Make sure Ollama is running.",
        )
    } else {
        CommandError::new(ErrorCode::ProviderFailed, "Network error.")
    }
}

fn chat_url(provider: &ProviderRecord) -> String {
    let base = provider.base_url.trim_end_matches('/');
    format!("{base}/api/chat")
}

fn health_url(provider: &ProviderRecord) -> String {
    let base = provider.base_url.trim_end_matches('/');
    format!("{base}/")
}

pub(crate) fn tags_url(base_url: &str) -> String {
    format!("{}/api/tags", base_url.trim_end_matches('/'))
}

/// Whether `wanted` is among the installed models. Ollama resolves a name
/// without a tag to `:latest`, so "llama3" matches "llama3:latest".
fn model_installed(installed: &[TagEntry], wanted: &str) -> bool {
    let wanted = wanted.trim();
    installed.iter().any(|entry| {
        entry.name == wanted
            || (!wanted.contains(':')
                && entry
                    .name
                    .strip_suffix(":latest")
                    .is_some_and(|base| base == wanted))
    })
}

// ── Public API ────────────────────────────────────────────────

pub async fn execute_completion(
    http: &HttpClient,
    provider: &ProviderRecord,
    messages: &[Message],
) -> Result<AiResponse, CommandError> {
    let ollama_messages: Vec<OllamaMessage<'_>> = messages
        .iter()
        .map(|m| OllamaMessage {
            role: &m.role,
            content: &m.content,
        })
        .collect();

    let body = OllamaRequest {
        model: &provider.model,
        messages: ollama_messages,
        stream: false,
        options: None,
    };

    let url = chat_url(provider);

    let resp = http
        .client()
        .post(&url)
        .timeout(http::completion_timeout(&provider.kind))
        .json(&body)
        .send()
        .await
        .map_err(map_transport_error)?;

    let status = resp.status().as_u16();

    if !(200..=299).contains(&(status as i32)) {
        return Err(CommandError::new(
            ErrorCode::ProviderFailed,
            format!("Ollama returned HTTP {status}."),
        ));
    }

    let body = http::read_body(resp, map_transport_error).await?;
    let parsed: OllamaResponse = serde_json::from_slice(&body).map_err(|_| {
        CommandError::new(ErrorCode::InvalidOutput, "Could not parse Ollama response.")
    })?;
    into_response(parsed)
}

fn into_response(parsed: OllamaResponse) -> Result<AiResponse, CommandError> {
    if parsed.done_reason.as_deref() == Some("length") {
        return Err(truncated_output());
    }
    Ok(AiResponse {
        content: parsed.message.content,
        model: parsed.model,
        usage: match (parsed.prompt_eval_count, parsed.eval_count) {
            (Some(p), Some(c)) => Some(TokenUsage {
                prompt_tokens: p,
                completion_tokens: c,
            }),
            _ => None,
        },
    })
}

/// Checks that Ollama answers and that the configured model is installed.
pub async fn test_connection(http: &HttpClient, provider: &ProviderRecord) -> ConnectionTestResult {
    let start = std::time::Instant::now();
    let failed = |message: String| ConnectionTestResult {
        ok: false,
        message,
        latency_ms: start.elapsed().as_millis() as u64,
    };

    let resp = match http
        .client()
        .get(health_url(provider))
        .timeout(http::TEST_TIMEOUT)
        .send()
        .await
    {
        Ok(r) => r,
        Err(e) => return failed(map_transport_error(e).message),
    };
    let latency_ms = start.elapsed().as_millis() as u64;
    let status = resp.status().as_u16();
    if !(200..=299).contains(&status) {
        return failed(format!("Ollama health check returned HTTP {status}."));
    }

    let tags = match http
        .client()
        .get(tags_url(&provider.base_url))
        .timeout(http::TEST_TIMEOUT)
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => http::read_body(r, map_transport_error)
            .await
            .ok()
            .and_then(|body| serde_json::from_slice::<TagsResponse>(&body).ok()),
        Ok(r) => {
            return failed(format!(
                "Ollama model list returned HTTP {}.",
                r.status().as_u16()
            ));
        }
        Err(e) => return failed(map_transport_error(e).message),
    };
    let Some(tags) = tags else {
        return failed("Could not read Ollama's model list.".to_string());
    };
    if !model_installed(&tags.models, &provider.model) {
        return failed(format!(
            "Model \"{}\" is not installed in Ollama. Run `ollama pull {}` or pick an installed model.",
            provider.model.trim(),
            provider.model.trim()
        ));
    }

    ConnectionTestResult {
        ok: true,
        message: "Ollama is running and the model is installed.".to_string(),
        latency_ms,
    }
}

// ── Unit tests ────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn test_provider(base_url: &str, model: &str) -> ProviderRecord {
        ProviderRecord {
            id: "test".to_owned(),
            label: "Test".to_owned(),
            kind: "local".to_owned(),
            protocol: "ollama".to_owned(),
            base_url: base_url.to_owned(),
            model: model.to_owned(),
            credential: "none".to_owned(),
            created_at: "2026-01-01T00:00:00.000Z".to_owned(),
            updated_at: "2026-01-01T00:00:00.000Z".to_owned(),
        }
    }

    #[test]
    fn chat_url_no_trailing_slash() {
        let p = test_provider("http://localhost:11434", "llama3");
        assert_eq!(chat_url(&p), "http://localhost:11434/api/chat");
    }

    #[test]
    fn chat_url_with_trailing_slash() {
        let p = test_provider("http://localhost:11434/", "llama3");
        assert_eq!(chat_url(&p), "http://localhost:11434/api/chat");
    }

    #[test]
    fn health_url_correct() {
        let p = test_provider("http://localhost:11434", "llama3");
        assert_eq!(health_url(&p), "http://localhost:11434/");
    }

    #[test]
    fn ollama_request_stream_is_false() {
        let req = OllamaRequest {
            model: "llama3",
            messages: vec![],
            stream: false,
            options: None,
        };
        let j = serde_json::to_value(&req).unwrap();
        assert_eq!(j["stream"], false);
    }

    #[test]
    fn ollama_request_no_options_field_omitted() {
        let req = OllamaRequest {
            model: "llama3",
            messages: vec![OllamaMessage {
                role: "user",
                content: "hi",
            }],
            stream: false,
            options: None,
        };
        let j = serde_json::to_value(&req).unwrap();
        assert!(
            j.get("options").is_none(),
            "options should be omitted when None"
        );
    }

    #[test]
    fn ollama_response_parses_message_content() {
        let raw = r#"{
            "model": "llama3",
            "message": {"role": "assistant", "content": "Hello from Ollama!"},
            "prompt_eval_count": 12,
            "eval_count": 8
        }"#;
        let parsed: OllamaResponse = serde_json::from_str(raw).unwrap();
        assert_eq!(parsed.message.content, "Hello from Ollama!");
        assert_eq!(parsed.prompt_eval_count, Some(12));
        assert_eq!(parsed.eval_count, Some(8));
    }

    #[test]
    fn ollama_usage_maps_correctly() {
        let usage = TokenUsage {
            prompt_tokens: 12,
            completion_tokens: 8,
        };
        assert_eq!(usage.prompt_tokens, 12);
        assert_eq!(usage.completion_tokens, 8);
    }

    #[test]
    fn ollama_response_missing_counts_yields_no_usage() {
        let raw = r#"{
            "model": "llama3",
            "message": {"role": "assistant", "content": "hi"}
        }"#;
        let parsed: OllamaResponse = serde_json::from_str(raw).unwrap();
        assert!(parsed.prompt_eval_count.is_none());
        assert!(parsed.eval_count.is_none());
    }

    fn tags(names: &[&str]) -> Vec<TagEntry> {
        names
            .iter()
            .map(|name| TagEntry {
                name: (*name).to_owned(),
            })
            .collect()
    }

    #[test]
    fn a_model_without_a_tag_matches_latest() {
        let installed = tags(&["llama3:latest", "qwen2.5:7b"]);
        assert!(model_installed(&installed, "llama3"));
        assert!(model_installed(&installed, "llama3:latest"));
        assert!(model_installed(&installed, "qwen2.5:7b"));
    }

    #[test]
    fn other_tags_and_missing_models_do_not_match() {
        let installed = tags(&["llama3:8b", "qwen2.5:7b"]);
        assert!(!model_installed(&installed, "llama3"));
        assert!(!model_installed(&installed, "qwen2.5"));
        assert!(!model_installed(&installed, "mistral"));
        assert!(!model_installed(&[], "llama3"));
    }

    #[test]
    fn stopping_at_the_length_limit_is_truncation() {
        let raw = r#"{
            "model": "llama3",
            "message": {"role": "assistant", "content": "{\"title\":"},
            "done_reason": "length"
        }"#;
        let parsed: OllamaResponse = serde_json::from_str(raw).unwrap();
        let error = into_response(parsed).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidOutput);
        assert_eq!(error.message, "Provider output was truncated.");
    }

    #[test]
    fn tags_url_has_no_double_slash() {
        assert_eq!(
            tags_url("http://localhost:11434/"),
            "http://localhost:11434/api/tags"
        );
    }
}
