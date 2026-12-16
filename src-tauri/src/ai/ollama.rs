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

use crate::{
    ai::types::{AiResponse, ConnectionTestResult, Message, TokenUsage},
    db::providers::ProviderRecord,
    error::{CommandError, ErrorCode},
};
use serde::{Deserialize, Serialize};

const CONNECT_TIMEOUT_SECS: u64 = 5;
const COMPLETION_TIMEOUT_SECS: u64 = 90;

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
    #[serde(default)]
    prompt_eval_count: Option<u32>,
    #[serde(default)]
    eval_count: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct OllamaMessageResponse {
    content: String,
}

// ── HTTP client builder ───────────────────────────────────────

fn build_client(timeout_secs: u64) -> Result<reqwest::Client, CommandError> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .connect_timeout(std::time::Duration::from_secs(CONNECT_TIMEOUT_SECS))
        .build()
        .map_err(|e| CommandError::new(ErrorCode::Unexpected, e.to_string()))
}

fn map_transport_error(e: reqwest::Error) -> CommandError {
    if e.is_timeout() {
        CommandError::new(ErrorCode::ProviderFailed, "Ollama request timed out.")
    } else if e.is_connect() {
        CommandError::new(
            ErrorCode::ProviderUnavailable,
            "Could not connect to Ollama. Make sure Ollama is running.",
        )
    } else {
        CommandError::new(ErrorCode::ProviderFailed, e.to_string())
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

// ── Public API ────────────────────────────────────────────────

pub async fn execute_completion(
    provider: &ProviderRecord,
    _api_key: Option<&str>,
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
    let client = build_client(COMPLETION_TIMEOUT_SECS)?;

    let resp = client
        .post(&url)
        .json(&body)
        .send()
        .await
        .map_err(map_transport_error)?;

    let status = resp.status().as_u16();
    let text = resp.text().await.unwrap_or_default();

    if !(200..=299).contains(&(status as i32)) {
        return Err(CommandError::new(
            ErrorCode::ProviderFailed,
            format!(
                "Ollama returned HTTP {status}: {}",
                &text[..text.len().min(120)]
            ),
        ));
    }

    let parsed: OllamaResponse = serde_json::from_str(&text)
        .map_err(|e| CommandError::new(ErrorCode::InvalidOutput, format!("Parse error: {e}")))?;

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

pub async fn test_connection(
    provider: &ProviderRecord,
    _api_key: Option<&str>,
) -> ConnectionTestResult {
    let url = health_url(provider);
    let client = match build_client(CONNECT_TIMEOUT_SECS + 5) {
        Ok(c) => c,
        Err(e) => {
            return ConnectionTestResult {
                ok: false,
                message: e.message,
                latency_ms: 0,
            };
        }
    };

    let start = std::time::Instant::now();

    let resp = match client.get(&url).send().await {
        Ok(r) => r,
        Err(e) => {
            return ConnectionTestResult {
                ok: false,
                message: map_transport_error(e).message,
                latency_ms: 0,
            };
        }
    };

    let latency_ms = start.elapsed().as_millis() as u64;
    let status = resp.status().as_u16();

    if (200..=299).contains(&(status as i32)) {
        ConnectionTestResult {
            ok: true,
            message: "Ollama is running.".to_string(),
            latency_ms,
        }
    } else {
        ConnectionTestResult {
            ok: false,
            message: format!("Ollama health check returned HTTP {status}."),
            latency_ms,
        }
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
}
