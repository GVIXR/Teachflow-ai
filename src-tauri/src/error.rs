//! Error returned by every Tauri command. Serializes to
//! `{ "code": "<snake_case>", "message": "..." }`, which the frontend maps to
//! its `AppError` in `src/lib/ipc.ts`. Codes must stay in sync with
//! `ErrorCode` in `src/domain/core/errors.ts`.
//!
//! `message` is developer-facing English. Never put secrets (API keys) or
//! user content in it.

use serde::Serialize;
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    ValidationFailed,
    ProviderUnavailable,
    ProviderFailed,
    InvalidOutput,
    Cancelled,
    StorageFailed,
    CredentialUnavailable,
    CredentialFailed,
    Unexpected,
    UnsupportedProtocol,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CommandError {
    pub code: ErrorCode,
    pub message: String,
}

impl CommandError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

impl fmt::Display for CommandError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:?}: {}", self.code, self.message)
    }
}

impl std::error::Error for CommandError {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_to_the_frontend_contract() {
        let error = CommandError::new(ErrorCode::ProviderUnavailable, "No provider configured.");
        let json = serde_json::to_value(&error).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "code": "provider_unavailable",
                "message": "No provider configured."
            })
        );
    }

    #[test]
    fn every_code_uses_snake_case() {
        let codes = [
            (ErrorCode::ValidationFailed, "validation_failed"),
            (ErrorCode::ProviderUnavailable, "provider_unavailable"),
            (ErrorCode::ProviderFailed, "provider_failed"),
            (ErrorCode::InvalidOutput, "invalid_output"),
            (ErrorCode::Cancelled, "cancelled"),
            (ErrorCode::StorageFailed, "storage_failed"),
            (ErrorCode::CredentialUnavailable, "credential_unavailable"),
            (ErrorCode::CredentialFailed, "credential_failed"),
            (ErrorCode::Unexpected, "unexpected"),
            (ErrorCode::UnsupportedProtocol, "unsupported_protocol"),
        ];
        for (code, expected) in codes {
            assert_eq!(serde_json::to_value(code).unwrap(), expected);
        }
    }
}
