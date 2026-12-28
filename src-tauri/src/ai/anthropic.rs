//! Anthropic Messages API adapter.
//!
//! Docs: <https://docs.anthropic.com/en/api/messages>
//!
//! Key differences from OpenAI:
//!   - Auth:  `x-api-key` header (not Bearer)
//!   - Extra: `anthropic-version: 2023-06-01` header required
//!   - Body:  system messages extracted to top-level `system` field
//!   - Body:  `max_tokens` is REQUIRED (no default)
//!   - Resp:  `content[0].text` (not `choices[0].message.content`)
//!   - Usage: `input_tokens` / `output_tokens` (not prompt/completion)

use crate::{
    ai::http::{self, HttpClient},
    ai::types::{AiResponse, ConnectionTestResult, Message, TokenUsage, truncated_output},
    db::providers::ProviderRecord,
    error::{CommandError, ErrorCode},
};
use serde::{Deserialize, Serialize};

const ANTHROPIC_VERSION: &str = "2023-06-01";
const DEFAULT_MAX_TOKENS: u32 = 4096;

// ── Request shapes ────────────────────────────────────────────

#[derive(Debug, Serialize)]
struct AnthropicRequest<'a> {
    model: &'a str,
    messages: Vec<AnthropicMessage<'a>>,
    max_tokens: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    system: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f32>,
}

#[derive(Debug, Serialize)]
struct AnthropicMessage<'a> {
    role: &'a str,
    content: &'a str,
}

// ── Response shapes ───────────────────────────────────────────

#[derive(Debug, Deserialize)]
struct AnthropicResponse {
    content: Vec<ContentBlock>,
    model: String,
    #[serde(default)]
    stop_reason: Option<String>,
    #[serde(default)]
    usage: Option<AnthropicUsage>,
}

#[derive(Debug, Deserialize)]
struct ContentBlock {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    text: String,
}

#[derive(Debug, Deserialize)]
struct AnthropicUsage {
    input_tokens: u32,
    output_tokens: u32,
}

// ── Error mapping ─────────────────────────────────────────────

fn map_transport_error(e: reqwest::Error) -> CommandError {
    if e.is_timeout() {
        CommandError::new(ErrorCode::ProviderFailed, "Request timed out.")
    } else if e.is_connect() {
        CommandError::new(
            ErrorCode::ProviderUnavailable,
            "Could not connect to Anthropic.",
        )
    } else {
        CommandError::new(ErrorCode::ProviderFailed, "Network error.")
    }
}

fn map_http_status(status: u16) -> CommandError {
    match status {
        401 | 403 => CommandError::new(
            ErrorCode::CredentialFailed,
            "Invalid or missing API key. Check your Anthropic API key.",
        ),
        429 => CommandError::new(
            ErrorCode::ProviderFailed,
            "Rate limit exceeded. Try again later.",
        ),
        500..=599 => CommandError::new(
            ErrorCode::ProviderFailed,
            format!("Anthropic server error ({status})."),
        ),
        s => CommandError::new(
            ErrorCode::ProviderFailed,
            format!("Unexpected response from provider (HTTP {s})."),
        ),
    }
}

// ── Request builder ───────────────────────────────────────────

/// Splits messages into (system_text, non_system_messages).
/// Multiple system messages are joined with two newlines.
fn split_system(messages: &[Message]) -> (Option<String>, Vec<&Message>) {
    let mut system_parts: Vec<&str> = Vec::new();
    let mut non_system: Vec<&Message> = Vec::new();
    for msg in messages {
        if msg.role == "system" {
            system_parts.push(&msg.content);
        } else {
            non_system.push(msg);
        }
    }
    let system = if system_parts.is_empty() {
        None
    } else {
        Some(system_parts.join("\n\n"))
    };
    (system, non_system)
}

fn completion_url(provider: &ProviderRecord) -> String {
    let base = provider.base_url.trim_end_matches('/');
    format!("{base}/v1/messages")
}

// ── Public API ────────────────────────────────────────────────

pub async fn execute_completion(
    http: &HttpClient,
    provider: &ProviderRecord,
    api_key: Option<&str>,
    messages: &[Message],
) -> Result<AiResponse, CommandError> {
    let key = api_key.ok_or_else(|| {
        CommandError::new(ErrorCode::CredentialUnavailable, "No API key configured.")
    })?;

    let (system, non_system) = split_system(messages);

    let anthropic_messages: Vec<AnthropicMessage<'_>> = non_system
        .iter()
        .map(|m| AnthropicMessage {
            role: &m.role,
            content: &m.content,
        })
        .collect();

    let body = AnthropicRequest {
        model: &provider.model,
        messages: anthropic_messages,
        max_tokens: DEFAULT_MAX_TOKENS,
        system,
        temperature: None,
    };

    let url = completion_url(provider);

    let resp = http
        .client()
        .post(&url)
        .timeout(http::completion_timeout(&provider.kind))
        .header("x-api-key", key)
        .header("anthropic-version", ANTHROPIC_VERSION)
        .json(&body)
        .send()
        .await
        .map_err(map_transport_error)?;

    let status = resp.status().as_u16();

    if !(200..=299).contains(&(status as i32)) {
        return Err(map_http_status(status));
    }

    let body = http::read_body(resp, map_transport_error).await?;
    let parsed: AnthropicResponse = serde_json::from_slice(&body).map_err(|_| {
        CommandError::new(
            ErrorCode::InvalidOutput,
            "Could not parse provider response.",
        )
    })?;

    let AnthropicResponse {
        content,
        model,
        stop_reason,
        usage,
    } = parsed;
    let content = response_text(content, stop_reason.as_deref())?;

    Ok(AiResponse {
        content,
        model,
        usage: usage.map(|u| TokenUsage {
            prompt_tokens: u.input_tokens,
            completion_tokens: u.output_tokens,
        }),
    })
}

/// The first text block. A response cut off at `max_tokens`, or one with no
/// text at all, is an error rather than an empty or partial answer.
fn response_text(
    blocks: Vec<ContentBlock>,
    stop_reason: Option<&str>,
) -> Result<String, CommandError> {
    if stop_reason == Some("max_tokens") {
        return Err(truncated_output());
    }
    blocks
        .into_iter()
        .find(|b| b.kind == "text")
        .map(|b| b.text)
        .ok_or_else(|| CommandError::new(ErrorCode::InvalidOutput, "Provider returned no text."))
}

pub async fn test_connection(
    http: &HttpClient,
    provider: &ProviderRecord,
    api_key: Option<&str>,
) -> ConnectionTestResult {
    let key = match api_key {
        Some(k) => k,
        None => {
            return ConnectionTestResult {
                ok: false,
                message: "No API key configured.".to_string(),
                latency_ms: 0,
            };
        }
    };

    let body = AnthropicRequest {
        model: &provider.model,
        messages: vec![AnthropicMessage {
            role: "user",
            content: "ping",
        }],
        max_tokens: 1,
        system: None,
        temperature: None,
    };

    let url = completion_url(provider);
    let start = std::time::Instant::now();

    let resp = match http
        .client()
        .post(&url)
        .timeout(http::TEST_TIMEOUT)
        .header("x-api-key", key)
        .header("anthropic-version", ANTHROPIC_VERSION)
        .json(&body)
        .send()
        .await
    {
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

    match status {
        200..=299 => ConnectionTestResult {
            ok: true,
            message: "Connected to Anthropic.".to_string(),
            latency_ms,
        },
        401 | 403 => ConnectionTestResult {
            ok: false,
            message: "Invalid API key.".to_string(),
            latency_ms,
        },
        429 => ConnectionTestResult {
            // Credentials are valid — rate limit is a quota issue, not an auth failure.
            ok: true,
            message: "Rate limit reached — but credentials are valid.".to_string(),
            latency_ms,
        },
        s => ConnectionTestResult {
            ok: false,
            message: format!("Anthropic returned HTTP {s}."),
            latency_ms,
        },
    }
}

// ── Unit tests ────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn msg(role: &str, content: &str) -> Message {
        Message {
            role: role.to_owned(),
            content: content.to_owned(),
        }
    }

    fn test_provider(base_url: &str, model: &str) -> ProviderRecord {
        ProviderRecord {
            id: "test".to_owned(),
            label: "Test".to_owned(),
            kind: "cloud".to_owned(),
            protocol: "anthropic".to_owned(),
            base_url: base_url.to_owned(),
            model: model.to_owned(),
            credential: "stored".to_owned(),
            created_at: "2026-01-01T00:00:00.000Z".to_owned(),
            updated_at: "2026-01-01T00:00:00.000Z".to_owned(),
        }
    }

    #[test]
    fn split_system_empty() {
        let msgs = vec![msg("user", "hello")];
        let (system, non_sys) = split_system(&msgs);
        assert!(system.is_none());
        assert_eq!(non_sys.len(), 1);
    }

    #[test]
    fn split_system_one_system_message() {
        let msgs = vec![msg("system", "You are a teacher."), msg("user", "hello")];
        let (system, non_sys) = split_system(&msgs);
        assert_eq!(system.as_deref(), Some("You are a teacher."));
        assert_eq!(non_sys.len(), 1);
        assert_eq!(non_sys[0].role, "user");
    }

    #[test]
    fn split_system_multiple_system_messages() {
        let msgs = vec![
            msg("system", "Part A."),
            msg("system", "Part B."),
            msg("user", "hello"),
        ];
        let (system, non_sys) = split_system(&msgs);
        assert_eq!(system.as_deref(), Some("Part A.\n\nPart B."));
        assert_eq!(non_sys.len(), 1);
    }

    #[test]
    fn split_system_no_system_messages() {
        let msgs = vec![msg("user", "hello"), msg("assistant", "hi")];
        let (system, non_sys) = split_system(&msgs);
        assert!(system.is_none());
        assert_eq!(non_sys.len(), 2);
    }

    #[test]
    fn completion_url_no_trailing_slash() {
        let provider = test_provider("https://api.anthropic.com", "claude-3-haiku-20240307");
        assert_eq!(
            completion_url(&provider),
            "https://api.anthropic.com/v1/messages"
        );
    }

    #[test]
    fn completion_url_with_trailing_slash() {
        let provider = test_provider("https://api.anthropic.com/", "claude-3-haiku-20240307");
        assert_eq!(
            completion_url(&provider),
            "https://api.anthropic.com/v1/messages"
        );
    }

    #[test]
    fn anthropic_request_serializes_max_tokens() {
        let req = AnthropicRequest {
            model: "claude-3-haiku-20240307",
            messages: vec![],
            max_tokens: DEFAULT_MAX_TOKENS,
            system: None,
            temperature: None,
        };
        let j = serde_json::to_value(&req).unwrap();
        assert_eq!(j["max_tokens"], DEFAULT_MAX_TOKENS);
        assert!(
            j.get("system").is_none(),
            "system should be omitted when None"
        );
        assert!(
            j.get("temperature").is_none(),
            "temperature should be omitted when None"
        );
    }

    #[test]
    fn anthropic_request_serializes_system_when_present() {
        let req = AnthropicRequest {
            model: "claude-3-haiku-20240307",
            messages: vec![],
            max_tokens: DEFAULT_MAX_TOKENS,
            system: Some("Be concise.".to_string()),
            temperature: None,
        };
        let j = serde_json::to_value(&req).unwrap();
        assert_eq!(j["system"], "Be concise.");
    }

    #[test]
    fn anthropic_response_parses_text_block() {
        let raw = r#"{
            "content": [{"type":"text","text":"Hello teacher!"}],
            "model": "claude-3-haiku-20240307",
            "usage": {"input_tokens": 10, "output_tokens": 3}
        }"#;
        let parsed: AnthropicResponse = serde_json::from_str(raw).unwrap();
        let text_block = parsed.content.iter().find(|b| b.kind == "text").unwrap();
        assert_eq!(text_block.text, "Hello teacher!");
        let usage = parsed.usage.unwrap();
        assert_eq!(usage.input_tokens, 10);
        assert_eq!(usage.output_tokens, 3);
    }

    #[test]
    fn token_usage_maps_correctly() {
        let usage = AnthropicUsage {
            input_tokens: 15,
            output_tokens: 42,
        };
        let mapped = TokenUsage {
            prompt_tokens: usage.input_tokens,
            completion_tokens: usage.output_tokens,
        };
        assert_eq!(mapped.prompt_tokens, 15);
        assert_eq!(mapped.completion_tokens, 42);
    }

    #[test]
    fn stopping_at_max_tokens_is_truncation() {
        let raw = r#"{
            "content": [{"type":"text","text":"{\"title\":"}],
            "model": "m",
            "stop_reason": "max_tokens"
        }"#;
        let parsed: AnthropicResponse = serde_json::from_str(raw).unwrap();
        let error = response_text(parsed.content, parsed.stop_reason.as_deref()).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidOutput);
        assert_eq!(error.message, "Provider output was truncated.");
    }

    #[test]
    fn a_response_without_a_text_block_is_invalid() {
        let raw = r#"{"content": [{"type":"tool_use"}], "model": "m", "stop_reason": "end_turn"}"#;
        let parsed: AnthropicResponse = serde_json::from_str(raw).unwrap();
        let error = response_text(parsed.content, parsed.stop_reason.as_deref()).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidOutput);
    }

    #[test]
    fn returns_the_first_text_block() {
        let raw = r#"{"content": [{"type":"thinking"},{"type":"text","text":"ok"}], "model": "m", "stop_reason": "end_turn"}"#;
        let parsed: AnthropicResponse = serde_json::from_str(raw).unwrap();
        assert_eq!(
            response_text(parsed.content, parsed.stop_reason.as_deref()).unwrap(),
            "ok"
        );
    }
}
