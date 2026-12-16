use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};

use crate::db::providers::ProviderRecord;
use crate::error::{CommandError, ErrorCode};

use super::types::{AiResponse, ConnectionTestResult, Message, TokenUsage};

const COMPLETION_TIMEOUT_SECS: u64 = 90;
const TEST_TIMEOUT_SECS: u64 = 10;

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
    #[allow(dead_code)]
    finish_reason: Option<String>,
}

#[derive(Deserialize)]
struct ChoiceMessage {
    content: String,
}

#[derive(Deserialize)]
struct UsagePayload {
    prompt_tokens: u32,
    completion_tokens: u32,
}

// ── Error helpers ────────────────────────────────────────────────────────────

fn build_client(timeout: Duration) -> Result<Client, CommandError> {
    Client::builder().timeout(timeout).build().map_err(|_| {
        CommandError::new(
            ErrorCode::ProviderFailed,
            "Failed to initialize HTTP client.",
        )
    })
}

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
    provider: &ProviderRecord,
    credential: Option<&str>,
    messages: &[Message],
) -> Result<AiResponse, CommandError> {
    let client = build_client(Duration::from_secs(COMPLETION_TIMEOUT_SECS))?;

    let url = format!(
        "{}/chat/completions",
        provider.base_url.trim_end_matches('/')
    );

    let body = ChatRequest {
        model: &provider.model,
        messages,
        temperature: 0.7,
    };

    let mut request = client.post(&url).json(&body);
    if let Some(key) = credential {
        request = request.bearer_auth(key);
    }

    let response = request.send().await.map_err(map_transport_error)?;

    let status = response.status();
    if !status.is_success() {
        let _ = response.bytes().await;
        return Err(map_http_status(status));
    }

    let parsed: ChatResponse = response.json().await.map_err(|_| {
        CommandError::new(
            ErrorCode::InvalidOutput,
            "Provider returned a malformed response.",
        )
    })?;

    let content = parsed
        .choices
        .into_iter()
        .next()
        .map(|c| c.message.content)
        .ok_or_else(|| {
            CommandError::new(ErrorCode::InvalidOutput, "Provider returned no content.")
        })?;

    Ok(AiResponse {
        content,
        model: parsed.model,
        usage: parsed.usage.map(|u| TokenUsage {
            prompt_tokens: u.prompt_tokens,
            completion_tokens: u.completion_tokens,
        }),
    })
}

pub async fn test_connection(
    provider: &ProviderRecord,
    credential: Option<&str>,
) -> ConnectionTestResult {
    let start = Instant::now();

    let client = match build_client(Duration::from_secs(TEST_TIMEOUT_SECS)) {
        Ok(c) => c,
        Err(_) => {
            return ConnectionTestResult {
                ok: false,
                message: "Failed to build HTTP client.".into(),
                latency_ms: 0,
            };
        }
    };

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

    let mut request = client.post(&url).json(&body);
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
                    ok: true,
                    message: "Endpoint reachable (auth OK).".into(),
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
