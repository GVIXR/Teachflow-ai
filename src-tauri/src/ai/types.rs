use crate::error::{CommandError, ErrorCode};
use serde::{Deserialize, Serialize};

/// The model stopped at its output limit: the text is cut off mid-way.
pub fn truncated_output() -> CommandError {
    CommandError::new(ErrorCode::InvalidOutput, "Provider output was truncated.")
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Message {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenUsage {
    pub prompt_tokens: u32,
    pub completion_tokens: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct AiResponse {
    pub content: String,
    pub model: String,
    pub usage: Option<TokenUsage>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionTestResult {
    pub ok: bool,
    pub outcome: ConnectionOutcome,
    pub latency_ms: u64,
}

/// What a connection test found. The frontend has the text for each one, in
/// the interface language.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase", tag = "code")]
pub enum ConnectionOutcome {
    Connected,
    RateLimited,
    MissingKey,
    BadKey,
    BadRequest,
    HttpError { status: u16 },
    ModelMissing,
    BadModelList,
    TimedOut,
    Unreachable,
    NetworkError,
    Unsupported,
}

impl ConnectionOutcome {
    pub fn from_transport(error: &reqwest::Error) -> Self {
        if error.is_timeout() {
            Self::TimedOut
        } else if error.is_connect() {
            Self::Unreachable
        } else {
            Self::NetworkError
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OllamaModelInfo {
    pub name: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The frontend looks its texts up by these names.
    #[test]
    fn connection_results_have_the_shape_the_frontend_reads() {
        let result = |outcome| {
            serde_json::to_value(ConnectionTestResult {
                ok: false,
                outcome,
                latency_ms: 7,
            })
            .unwrap()
        };
        assert_eq!(
            result(ConnectionOutcome::HttpError { status: 503 }),
            serde_json::json!({
                "ok": false,
                "outcome": { "code": "httpError", "status": 503 },
                "latencyMs": 7,
            })
        );
        assert_eq!(
            result(ConnectionOutcome::BadModelList)["outcome"]["code"],
            "badModelList"
        );
    }
}
