//! OpenAI Chat Completions adapter, also used for OpenAI-compatible servers
//! (cloud ones, and local ones such as LM Studio).

use serde::{Deserialize, Serialize};
use std::time::Instant;

use crate::db::providers::ProviderRecord;
use crate::error::{CommandError, ErrorCode};

use super::http::{self, HttpClient};
use super::types::{AiResponse, ConnectionTestResult, Message, TokenUsage, truncated_output};

// ── Request shapes ───────────────────────────────────────────────────────────

#[derive(Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    messages: &'a [Message],
    temperature: f32,
}

// ── Response shapes ──────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct ChatResponse {
    choices: Vec<Choice>,
    model: String,
    usage: Option<UsagePayload>,
}

#[derive(Deserialize)]
struct Choice {
    message: ChoiceMessage,
    #[serde(default)]
    finish_reason: Option<String>,
}

#[derive(Deserialize)]
struct ChoiceMessage {
    /// `null` when the model refused or only called tools.
    #[serde(default)]
    content: Option<String>,
}

#[derive(Deserialize)]
struct UsagePayload {
    prompt_tokens: u32,
    completion_tokens: u32,
}

// ── Error helpers ────────────────────────────────────────────────────────────

fn map_transport_error(e: reqwest::Error) -> CommandError {
    if e.is_timeout() {
        CommandError::new(ErrorCode::ProviderFailed, "Request timed out.")
    } else if e.is_connect() {
        CommandError::new(
            ErrorCode::ProviderUnavailable,
            "Could not connect to provider. Check the base URL in provider settings.",
        )
    } else {
        CommandError::new(ErrorCode::ProviderFailed, "Network error.")
    }
}

fn map_http_status(status: reqwest::StatusCode) -> CommandError {
    match status.as_u16() {
        401 | 403 => CommandError::new(
            ErrorCode::CredentialFailed,
            "Authentication failed. Check your API key in AI Provider settings.",
        ),
        404 => CommandError::new(
            ErrorCode::ValidationFailed,
            "Model or endpoint not found. Check the base URL and model name.",
        ),
        429 => CommandError::new(
            ErrorCode::ProviderFailed,
            "Rate limit reached. Try again in a moment.",
        ),
        500..=599 => CommandError::new(
            ErrorCode::ProviderFailed,
            "Provider service error. Try again later.",
        ),
        _ => CommandError::new(
            ErrorCode::ProviderFailed,
            "Unexpected response from provider.",
        ),
    }
}

// ── Public entry points ──────────────────────────────────────────────────────

pub async fn execute_completion(
    http: &HttpClient,
    provider: &ProviderRecord,
    credential: Option<&str>,
    messages: &[Message],
) -> Result<AiResponse, CommandError> {
    let url = format!(
        "{}/chat/completions",
        provider.base_url.trim_end_matches('/')
    );

    let body = ChatRequest {
        model: &provider.model,
        messages,
        temperature: 0.7,
    };

    let mut request = http
        .client()
        .post(&url)
        .timeout(http::completion_timeout(&provider.kind))
        .json(&body);
    if let Some(key) = credential {
        request = request.bearer_auth(key);
    }

    let response = request.send().await.map_err(map_transport_error)?;

    let status = response.status();
    if !status.is_success() {
        return Err(map_http_status(status));
    }

    let body = http::read_body(response, map_transport_error).await?;
    let parsed: ChatResponse = serde_json::from_slice(&body).map_err(|_| {
        CommandError::new(
            ErrorCode::InvalidOutput,
            "Provider returned a malformed response.",
        )
    })?;

    let ChatResponse {
        choices,
        model,
        usage,
    } = parsed;
    let content = completion_content(choices)?;

    Ok(AiResponse {
        content,
        model,
        usage: usage.map(|u| TokenUsage {
            prompt_tokens: u.prompt_tokens,
            completion_tokens: u.completion_tokens,
        }),
    })
}

/// The first choice's text. A truncated or empty answer is an error: a cut-off
/// quiz is not valid JSON and must not reach the parser as if it were whole.
fn completion_content(choices: Vec<Choice>) -> Result<String, CommandError> {
    let choice = choices.into_iter().next().ok_or_else(|| {
        CommandError::new(ErrorCode::InvalidOutput, "Provider returned no content.")
    })?;
    if choice.finish_reason.as_deref() == Some("length") {
        return Err(truncated_output());
    }
    choice
        .message
        .content
        .ok_or_else(|| CommandError::new(ErrorCode::InvalidOutput, "Provider returned no content."))
}

pub async fn test_connection(
    http: &HttpClient,
    provider: &ProviderRecord,
    credential: Option<&str>,
) -> ConnectionTestResult {
    let start = Instant::now();

    let url = format!(
        "{}/chat/completions",
        provider.base_url.trim_end_matches('/')
    );

    #[derive(Serialize)]
    struct TestRequest<'a> {
        model: &'a str,
        messages: [Message; 1],
        max_tokens: u32,
    }

    let body = TestRequest {
        model: &provider.model,
        messages: [Message {
            role: "user".into(),
            content: "hi".into(),
        }],
        max_tokens: 1,
    };

    let mut request = http
        .client()
        .post(&url)
        .timeout(http::TEST_TIMEOUT)
        .json(&body);
    if let Some(key) = credential {
        request = request.bearer_auth(key);
    }

    let latency_ms = || start.elapsed().as_millis() as u64;

    match request.send().await {
        Ok(resp) => {
            let ms = latency_ms();
            match resp.status().as_u16() {
                200..=299 => ConnectionTestResult {
                    ok: true,
                    message: "Connected successfully.".into(),
                    latency_ms: ms,
                },
                400 => ConnectionTestResult {
                    ok: false,
                    message: "Provider rejected the request (HTTP 400). Check the model name."
                        .into(),
                    latency_ms: ms,
                },
                401 | 403 => ConnectionTestResult {
                    ok: false,
                    message: "Authentication failed. Check your API key.".into(),
                    latency_ms: ms,
                },
                429 => ConnectionTestResult {
                    ok: false,
                    message: "Rate limit reached. Try again.".into(),
                    latency_ms: ms,
                },
                s => ConnectionTestResult {
                    ok: false,
                    message: format!("Provider returned HTTP {s}."),
                    latency_ms: ms,
                },
            }
        }
        Err(e) => {
            let msg = if e.is_timeout() {
                "Connection timed out."
            } else if e.is_connect() {
                "Could not connect to provider."
            } else {
                "Network error."
            };
            ConnectionTestResult {
                ok: false,
                message: msg.into(),
                latency_ms: latency_ms(),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(raw: &str) -> Result<String, CommandError> {
        let parsed: ChatResponse = serde_json::from_str(raw).unwrap();
        completion_content(parsed.choices)
    }

    #[test]
    fn returns_the_first_choice() {
        let raw =
            r#"{"model":"m","choices":[{"message":{"content":"{}"},"finish_reason":"stop"}]}"#;
        assert_eq!(parse(raw).unwrap(), "{}");
    }

    #[test]
    fn truncated_output_is_invalid() {
        let raw = r#"{"model":"m","choices":[{"message":{"content":"{\"title\":"},"finish_reason":"length"}]}"#;
        let error = parse(raw).unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidOutput);
        assert_eq!(error.message, "Provider output was truncated.");
    }

    #[test]
    fn missing_or_null_content_is_invalid() {
        for raw in [
            r#"{"model":"m","choices":[{"message":{"content":null},"finish_reason":"stop"}]}"#,
            r#"{"model":"m","choices":[{"message":{},"finish_reason":"stop"}]}"#,
            r#"{"model":"m","choices":[]}"#,
        ] {
            assert_eq!(
                parse(raw).unwrap_err().code,
                ErrorCode::InvalidOutput,
                "{raw}"
            );
        }
    }
}
