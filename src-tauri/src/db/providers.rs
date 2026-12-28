//! AI provider configuration repository.
//!
//! Provider configs are stored without credentials. API keys live in OS secure
//! storage (Phase 3B); the `credential` column only records whether one is
//! stored (`"none"` or `"stored"`), and is managed by credential commands, not
//! by `save`. The frontend re-validates on load (storage is untrusted).

use super::Database;
use crate::error::{CommandError, ErrorCode};
use rusqlite::{OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};

const MAX_ID_LENGTH: usize = 64;
const MAX_LABEL_LENGTH: usize = 60;
const MAX_MODEL_LENGTH: usize = 120;
const MAX_URL_LENGTH: usize = 300;

const PROTOCOLS: &[&str] = &[
    "openai",
    "anthropic",
    "gemini",
    "openai-compatible",
    "ollama",
];

const KINDS: &[&str] = &["cloud", "local"];

/// Which kinds each protocol supports; indices match `PROTOCOLS`.
const PROTOCOL_KINDS: &[&[&str]] = &[
    &["cloud"],          // openai
    &["cloud"],          // anthropic
    &["cloud"],          // gemini
    &["cloud", "local"], // openai-compatible
    &["local"],          // ollama
];

/// Secret-detection fragments, matching `preferences.rs` logic.
const SECRET_FRAGMENTS: &[&str] = &[
    "apikey",
    "secret",
    "password",
    "passwd",
    "passphrase",
    "credential",
    "privatekey",
    "accesskey",
    "authorization",
    "bearer",
    "cookie",
];
const SECRET_SUFFIXES: &[&str] = &["token", "auth"];
const SECRET_VALUE_PREFIXES: &[&str] = &["sk-", "sk_", "aiza", "bearer ", "basic ", "ghp_", "xox"];

/// What the frontend sends when creating or updating a provider. Unknown fields
/// (including any credential field) are rejected, not silently dropped.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProviderInput {
    pub id: String,
    pub label: String,
    pub kind: String,
    pub protocol: String,
    pub base_url: String,
    pub model: String,
}

/// Full provider record returned to the frontend.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderRecord {
    pub id: String,
    pub label: String,
    pub kind: String,
    pub protocol: String,
    pub base_url: String,
    pub model: String,
    pub credential: String,
    pub created_at: String,
    pub updated_at: String,
}

fn invalid(message: impl Into<String>) -> CommandError {
    CommandError::new(ErrorCode::ValidationFailed, message)
}

fn check_id(id: &str) -> Result<(), CommandError> {
    let valid = !id.is_empty()
        && id.len() <= MAX_ID_LENGTH
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if valid {
        Ok(())
    } else {
        Err(invalid(
            "Provider id must be 1\u{2013}64 characters of A\u{2013}Z, a\u{2013}z, 0\u{2013}9, - or _.",
        ))
    }
}

fn check_bounded(value: &str, field: &str, max: usize) -> Result<(), CommandError> {
    let trimmed = value.trim();
    if trimmed.is_empty() || trimmed.chars().count() > max {
        Err(invalid(format!(
            "Provider {field} is missing or exceeds {max} characters.",
        )))
    } else {
        Ok(())
    }
}

fn normalize_key(key: &str) -> String {
    key.chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

fn looks_like_secret_key(key: &str) -> bool {
    let norm = normalize_key(key);
    SECRET_FRAGMENTS.iter().any(|f| norm.contains(f))
        || SECRET_SUFFIXES.iter().any(|s| norm.ends_with(s))
}

fn looks_like_secret_value(value: &str) -> bool {
    let lower = value.trim_start().to_ascii_lowercase();
    SECRET_VALUE_PREFIXES.iter().any(|p| lower.starts_with(p))
}

fn reject_secrets(input: &ProviderInput) -> Result<(), CommandError> {
    let fields: &[(&str, &str)] = &[
        ("label", &input.label),
        ("model", &input.model),
        ("baseUrl", &input.base_url),
    ];
    for (name, value) in fields {
        if looks_like_secret_key(name) || looks_like_secret_value(value) {
            return Err(invalid(
                "Provider configuration must not contain credentials.",
            ));
        }
    }
    Ok(())
}

/// Parsed authority from a URL: host (including brackets for IPv6), optional port.
struct Authority<'a> {
    host: &'a str,
    port: Option<u16>,
}

/// Parses the authority section (after `://`, before the first `/` or end).
/// Returns `None` on any structural problem: empty host, malformed IPv6,
/// non-numeric or out-of-range port, embedded whitespace, etc.
fn parse_authority(authority: &str) -> Option<Authority<'_>> {
    if authority.is_empty() {
        return None;
    }
    // Reject any whitespace or control characters in the authority.
    if authority
        .chars()
        .any(|c| c.is_ascii_whitespace() || c.is_control())
    {
        return None;
    }

    let (host, port) = if authority.starts_with('[') {
        // IPv6 bracket notation: [addr]:port or [addr]
        let close = authority.find(']')?;
        let bracket_host = &authority[..=close];
        let inner = &authority[1..close];
        if inner.is_empty() {
            return None;
        }
        // Validate inner content as a proper IPv6 address using the standard library.
        // This correctly rejects [not::ipv6], [::::], [::xyz], and other invalid forms,
        // and accepts [::1], [2001:db8::1], [::ffff:192.168.1.1], etc.
        if inner.parse::<std::net::Ipv6Addr>().is_err() {
            return None;
        }
        // After the closing bracket: nothing, or :port.
        let after = &authority[close + 1..];
        let port = if after.is_empty() {
            None
        } else {
            let port_str = after.strip_prefix(':')?;
            Some(parse_port(port_str)?)
        };
        (bracket_host, port)
    } else {
        // Regular host or IPv4: host:port or host
        if let Some(colon) = authority.rfind(':') {
            let host = &authority[..colon];
            let port_str = &authority[colon + 1..];
            if host.is_empty() {
                return None;
            }
            if port_str.is_empty() {
                // Trailing colon with no port (e.g. "host:") — reject.
                return None;
            }
            (host, Some(parse_port(port_str)?))
        } else {
            if authority.is_empty() {
                return None;
            }
            (authority, None)
        }
    };

    // Host must not be empty and must contain only valid hostname chars.
    let raw_host = host
        .strip_prefix('[')
        .and_then(|h| h.strip_suffix(']'))
        .unwrap_or(host);
    if raw_host.is_empty() {
        return None;
    }
    if !raw_host
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.' || c == ':')
    {
        return None;
    }

    Some(Authority { host, port })
}

fn parse_port(s: &str) -> Option<u16> {
    if s.is_empty() || s.len() > 5 {
        return None;
    }
    if !s.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    s.parse::<u16>().ok()
}

fn validate_url(url_str: &str, kind: &str) -> Result<(), CommandError> {
    let url = url_str.trim();

    // Reject whitespace inside the URL (after outer trim).
    if url.chars().any(|c| c.is_ascii_whitespace()) {
        return Err(invalid("Provider base URL is not valid."));
    }

    let (scheme, rest) = url
        .split_once("://")
        .ok_or_else(|| invalid("Provider base URL is not valid."))?;
    if scheme != "https" && scheme != "http" {
        return Err(invalid("Provider base URL must use http or https."));
    }
    if rest.is_empty() {
        return Err(invalid("Provider base URL is not valid."));
    }

    // Base URLs are scheme://host:port/path only. Query strings and fragments
    // are never needed and could smuggle percent-encoded credentials.
    if url.contains('?') || url.contains('#') {
        return Err(invalid(
            "Provider base URL must not contain query parameters or fragments.",
        ));
    }

    // Split authority from path: authority is everything before the first `/`.
    let authority_str = rest.split('/').next().unwrap_or(rest);

    // Reject embedded credentials (userinfo before @).
    if authority_str.contains('@') {
        return Err(invalid(
            "Provider base URL must not contain embedded credentials.",
        ));
    }

    // Parse and validate authority (host + optional port).
    let authority =
        parse_authority(authority_str).ok_or_else(|| invalid("Provider base URL is not valid."))?;

    if kind == "cloud" && scheme != "https" {
        return Err(invalid("Cloud provider base URL must use https."));
    }
    if kind == "local" && !crate::net::is_loopback_host(authority.host) {
        return Err(invalid("Local provider base URL must point to localhost."));
    }

    // Suppress unused field warning — port is validated by parse_authority.
    let _ = authority.port;

    Ok(())
}

pub fn validate(input: &ProviderInput) -> Result<(), CommandError> {
    check_id(&input.id)?;
    check_bounded(&input.label, "label", MAX_LABEL_LENGTH)?;
    check_bounded(&input.model, "model", MAX_MODEL_LENGTH)?;

    if !KINDS.contains(&input.kind.as_str()) {
        return Err(invalid(format!(
            "Unknown provider kind \"{}\".",
            input.kind
        )));
    }
    let proto_index = PROTOCOLS
        .iter()
        .position(|&p| p == input.protocol)
        .ok_or_else(|| invalid(format!("Unknown provider protocol \"{}\".", input.protocol)))?;

    if !PROTOCOL_KINDS[proto_index].contains(&input.kind.as_str()) {
        return Err(invalid(format!(
            "Protocol \"{}\" does not support kind \"{}\".",
            input.protocol, input.kind
        )));
    }

    check_bounded(&input.base_url, "baseUrl", MAX_URL_LENGTH)?;
    validate_url(input.base_url.trim(), &input.kind)?;
    reject_secrets(input)?;
    Ok(())
}

fn normalized_url(base_url: &str) -> &str {
    base_url.trim().trim_end_matches('/')
}

/// Whether saving `input` would send requests somewhere other than where the
/// existing provider's API key was meant for.
pub fn destination_changed(existing: &ProviderRecord, input: &ProviderInput) -> bool {
    existing.kind != input.kind
        || existing.protocol != input.protocol
        || existing.base_url != normalized_url(&input.base_url)
}

/// Inserts a new provider or updates an existing one. On update `created_at` is
/// preserved, and so is `credential` unless the destination changed: then it is
/// reset to `none` and the caller must remove the key from the keyring.
pub fn save(db: &Database, input: &ProviderInput, now: &str) -> Result<(), CommandError> {
    validate(input)?;
    let base_url = normalized_url(&input.base_url);
    db.with(|conn| {
        conn.execute(
            "INSERT INTO providers
                 (id, label, kind, protocol, base_url, model, credential, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'none', ?7, ?7)
             ON CONFLICT (id) DO UPDATE SET
                 credential = CASE
                     WHEN kind = excluded.kind
                         AND protocol = excluded.protocol
                         AND base_url = excluded.base_url
                     THEN credential ELSE 'none' END,
                 label = excluded.label,
                 kind = excluded.kind,
                 protocol = excluded.protocol,
                 base_url = excluded.base_url,
                 model = excluded.model,
                 updated_at = excluded.updated_at",
            params![
                input.id,
                input.label.trim(),
                input.kind,
                input.protocol,
                base_url,
                input.model.trim(),
                now,
            ],
        )?;
        Ok(())
    })
}

fn record(row: &Row<'_>) -> rusqlite::Result<ProviderRecord> {
    Ok(ProviderRecord {
        id: row.get(0)?,
        label: row.get(1)?,
        kind: row.get(2)?,
        protocol: row.get(3)?,
        base_url: row.get(4)?,
        model: row.get(5)?,
        credential: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

pub fn get(db: &Database, id: &str) -> Result<Option<ProviderRecord>, CommandError> {
    check_id(id)?;
    db.with(|conn| {
        Ok(conn
            .query_row(
                "SELECT id, label, kind, protocol, base_url, model, credential, created_at, updated_at
                 FROM providers WHERE id = ?1",
                params![id],
                record,
            )
            .optional()?)
    })
}

/// All providers, most recently updated first.
pub fn list(db: &Database) -> Result<Vec<ProviderRecord>, CommandError> {
    db.with(|conn| {
        let mut stmt = conn.prepare_cached(
            "SELECT id, label, kind, protocol, base_url, model, credential, created_at, updated_at
             FROM providers ORDER BY updated_at DESC, id",
        )?;
        let rows = stmt.query_map([], record)?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    })
}

/// Returns whether a provider was deleted.
pub fn delete(db: &Database, id: &str) -> Result<bool, CommandError> {
    check_id(id)?;
    db.with(|conn| Ok(conn.execute("DELETE FROM providers WHERE id = ?1", params![id])? > 0))
}

/// Updates the credential status for a provider. Used by credential commands
/// (Phase 3B), not by the frontend directly.
pub fn set_credential(db: &Database, id: &str, status: &str) -> Result<bool, CommandError> {
    check_id(id)?;
    if status != "none" && status != "stored" {
        return Err(invalid("Credential status must be \"none\" or \"stored\"."));
    }
    db.with(|conn| {
        Ok(conn.execute(
            "UPDATE providers SET credential = ?1 WHERE id = ?2",
            params![status, id],
        )? > 0)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Database {
        Database::open_in_memory().unwrap()
    }

    fn cloud_provider(id: &str) -> ProviderInput {
        ProviderInput {
            id: id.into(),
            label: "My OpenAI".into(),
            kind: "cloud".into(),
            protocol: "openai".into(),
            base_url: "https://api.openai.com/v1".into(),
            model: "gpt-4o".into(),
        }
    }

    fn local_provider(id: &str) -> ProviderInput {
        ProviderInput {
            id: id.into(),
            label: "Local Ollama".into(),
            kind: "local".into(),
            protocol: "ollama".into(),
            base_url: "http://localhost:11434".into(),
            model: "llama3".into(),
        }
    }

    fn now() -> &'static str {
        "2026-12-09T12:00:00.000Z"
    }

    #[test]
    fn saves_and_loads_a_provider() {
        let db = db();
        save(&db, &cloud_provider("p1"), now()).unwrap();
        let loaded = get(&db, "p1").unwrap().unwrap();
        assert_eq!(loaded.id, "p1");
        assert_eq!(loaded.label, "My OpenAI");
        assert_eq!(loaded.kind, "cloud");
        assert_eq!(loaded.protocol, "openai");
        assert_eq!(loaded.base_url, "https://api.openai.com/v1");
        assert_eq!(loaded.model, "gpt-4o");
        assert_eq!(loaded.credential, "none");
        assert_eq!(loaded.created_at, now());
        assert_eq!(loaded.updated_at, now());
    }

    #[test]
    fn get_returns_none_for_missing_id() {
        let db = db();
        assert_eq!(get(&db, "missing").unwrap(), None);
    }

    #[test]
    fn update_preserves_credential_and_created_at() {
        let db = db();
        save(&db, &cloud_provider("p1"), "2026-01-01T00:00:00.000Z").unwrap();
        set_credential(&db, "p1", "stored").unwrap();

        let mut updated = cloud_provider("p1");
        updated.label = "Renamed".into();
        save(&db, &updated, "2026-06-01T00:00:00.000Z").unwrap();

        let loaded = get(&db, "p1").unwrap().unwrap();
        assert_eq!(loaded.label, "Renamed");
        assert_eq!(loaded.credential, "stored", "credential must be preserved");
        assert_eq!(
            loaded.created_at, "2026-01-01T00:00:00.000Z",
            "created_at must be preserved"
        );
        assert_eq!(loaded.updated_at, "2026-06-01T00:00:00.000Z");
    }

    #[test]
    fn changing_the_destination_drops_the_credential() {
        let changes: [fn(&mut ProviderInput); 3] = [
            |p| p.base_url = "https://other.example.com/v1".into(),
            |p| p.protocol = "openai-compatible".into(),
            |p| {
                p.kind = "local".into();
                p.protocol = "openai-compatible".into();
                p.base_url = "http://localhost:1234/v1".into();
            },
        ];
        for change in changes {
            let db = db();
            save(&db, &cloud_provider("p1"), now()).unwrap();
            set_credential(&db, "p1", "stored").unwrap();

            let mut updated = cloud_provider("p1");
            change(&mut updated);
            let existing = get(&db, "p1").unwrap().unwrap();
            assert!(destination_changed(&existing, &updated));
            save(&db, &updated, now()).unwrap();
            assert_eq!(get(&db, "p1").unwrap().unwrap().credential, "none");
        }
    }

    #[test]
    fn a_trailing_slash_is_not_a_new_destination() {
        let db = db();
        save(&db, &cloud_provider("p1"), now()).unwrap();
        set_credential(&db, "p1", "stored").unwrap();

        let mut updated = cloud_provider("p1");
        updated.base_url.push('/');
        updated.model = "gpt-4o-mini".into();
        let existing = get(&db, "p1").unwrap().unwrap();
        assert!(!destination_changed(&existing, &updated));
        save(&db, &updated, now()).unwrap();
        assert_eq!(get(&db, "p1").unwrap().unwrap().credential, "stored");
    }

    #[test]
    fn lists_newest_first() {
        let db = db();
        save(&db, &cloud_provider("a"), "2026-01-01T00:00:00.000Z").unwrap();
        save(&db, &local_provider("b"), "2026-03-01T00:00:00.000Z").unwrap();
        save(&db, &cloud_provider("c"), "2026-02-01T00:00:00.000Z").unwrap();

        let ids: Vec<String> = list(&db).unwrap().into_iter().map(|p| p.id).collect();
        assert_eq!(ids, ["b", "c", "a"]);
    }

    #[test]
    fn deletes_by_id() {
        let db = db();
        save(&db, &cloud_provider("p1"), now()).unwrap();
        assert!(delete(&db, "p1").unwrap());
        assert!(!delete(&db, "p1").unwrap());
        assert_eq!(get(&db, "p1").unwrap(), None);
    }

    #[test]
    fn rejects_empty_and_oversized_id() {
        let db = db();
        let mut input = cloud_provider("p1");
        input.id = "".into();
        assert_eq!(
            save(&db, &input, now()).unwrap_err().code,
            ErrorCode::ValidationFailed
        );

        input.id = "x".repeat(MAX_ID_LENGTH + 1);
        assert_eq!(
            save(&db, &input, now()).unwrap_err().code,
            ErrorCode::ValidationFailed
        );
    }

    #[test]
    fn rejects_invalid_id_characters() {
        let db = db();
        for id in ["../etc", "a b", "a/b", "a@b"] {
            let mut input = cloud_provider("p1");
            input.id = id.into();
            assert_eq!(
                save(&db, &input, now()).unwrap_err().code,
                ErrorCode::ValidationFailed,
                "id={id}"
            );
        }
    }

    #[test]
    fn rejects_empty_label_and_model() {
        let db = db();
        let mut input = cloud_provider("p1");
        input.label = "   ".into();
        assert_eq!(
            save(&db, &input, now()).unwrap_err().code,
            ErrorCode::ValidationFailed
        );

        input.label = "OK".into();
        input.model = "".into();
        assert_eq!(
            save(&db, &input, now()).unwrap_err().code,
            ErrorCode::ValidationFailed
        );
    }

    #[test]
    fn rejects_unknown_kind_and_protocol() {
        let db = db();
        let mut input = cloud_provider("p1");
        input.kind = "hybrid".into();
        assert_eq!(
            save(&db, &input, now()).unwrap_err().code,
            ErrorCode::ValidationFailed
        );

        input.kind = "cloud".into();
        input.protocol = "palm".into();
        assert_eq!(
            save(&db, &input, now()).unwrap_err().code,
            ErrorCode::ValidationFailed
        );
    }

    #[test]
    fn rejects_incompatible_kind_and_protocol() {
        let db = db();
        let cases = [
            ("local", "openai"),
            ("local", "anthropic"),
            ("local", "gemini"),
            ("cloud", "ollama"),
        ];
        for (kind, protocol) in cases {
            let mut input = cloud_provider("p1");
            input.kind = kind.into();
            input.protocol = protocol.into();
            if kind == "local" {
                input.base_url = "http://localhost:8080".into();
            }
            assert_eq!(
                save(&db, &input, now()).unwrap_err().code,
                ErrorCode::ValidationFailed,
                "{kind}/{protocol}"
            );
        }
    }

    #[test]
    fn rejects_invalid_urls() {
        let db = db();
        let cases = [
            ("cloud", "not-a-url"),
            ("cloud", "ftp://example.com"),
            ("cloud", "http://example.com"),
            ("cloud", "https://user:pass@api.openai.com"),
            ("local", "https://api.openai.com"),
            ("local", "http://remote.server.com:11434"),
        ];
        for (kind, url) in cases {
            let mut input = if kind == "cloud" {
                cloud_provider("p1")
            } else {
                local_provider("p1")
            };
            input.base_url = url.into();
            assert_eq!(
                save(&db, &input, now()).unwrap_err().code,
                ErrorCode::ValidationFailed,
                "kind={kind} url={url}"
            );
        }
    }

    #[test]
    fn accepts_valid_urls() {
        let db = db();
        save(&db, &cloud_provider("p1"), now()).unwrap();

        let mut local = local_provider("p2");
        local.base_url = "http://127.0.0.1:11434".into();
        save(&db, &local, now()).unwrap();

        let mut ipv6 = local_provider("p3");
        ipv6.base_url = "http://[::1]:11434".into();
        save(&db, &ipv6, now()).unwrap();

        assert_eq!(list(&db).unwrap().len(), 3);
    }

    #[test]
    fn rejects_secret_looking_values() {
        let db = db();
        let cases = [
            ("sk-proj-abc123", "model", "baseUrl"),
            ("Bearer token123", "model", "baseUrl"),
            ("normal", "sk-secret-model", "baseUrl"),
        ];
        for (label_or_model, model, _) in cases {
            let mut input = cloud_provider("p1");
            input.label = label_or_model.into();
            input.model = model.into();
            assert_eq!(
                save(&db, &input, now()).unwrap_err().code,
                ErrorCode::ValidationFailed,
                "label={label_or_model} model={model}"
            );
        }
    }

    #[test]
    fn rejects_query_strings_and_fragments_in_base_url() {
        let db = db();
        let cases = [
            "https://api.example.com?apiKey=sk-secret",
            "https://api.example.com?key=value",
            "https://api.example.com?%61%70%69Key=val",
            "https://api.example.com#fragment",
            "https://api.example.com/v1?token=abc#f",
        ];
        for url in cases {
            let mut input = cloud_provider("p1");
            input.base_url = url.into();
            assert_eq!(
                save(&db, &input, now()).unwrap_err().code,
                ErrorCode::ValidationFailed,
                "url={url}"
            );
        }
    }

    #[test]
    fn strips_trailing_slashes_from_url() {
        let db = db();
        let mut input = cloud_provider("p1");
        input.base_url = "https://api.openai.com/v1///".into();
        save(&db, &input, now()).unwrap();
        let loaded = get(&db, "p1").unwrap().unwrap();
        assert_eq!(loaded.base_url, "https://api.openai.com/v1");
    }

    #[test]
    fn set_credential_updates_status() {
        let db = db();
        save(&db, &cloud_provider("p1"), now()).unwrap();
        assert!(set_credential(&db, "p1", "stored").unwrap());
        assert_eq!(get(&db, "p1").unwrap().unwrap().credential, "stored");

        assert!(set_credential(&db, "p1", "none").unwrap());
        assert_eq!(get(&db, "p1").unwrap().unwrap().credential, "none");
    }

    #[test]
    fn set_credential_returns_false_for_missing_provider() {
        let db = db();
        assert!(!set_credential(&db, "missing", "stored").unwrap());
    }

    #[test]
    fn set_credential_rejects_invalid_status() {
        let db = db();
        save(&db, &cloud_provider("p1"), now()).unwrap();
        assert_eq!(
            set_credential(&db, "p1", "yes").unwrap_err().code,
            ErrorCode::ValidationFailed
        );
    }

    #[test]
    fn saves_local_provider_without_credential() {
        let db = db();
        save(&db, &local_provider("ollama1"), now()).unwrap();
        let loaded = get(&db, "ollama1").unwrap().unwrap();
        assert_eq!(loaded.kind, "local");
        assert_eq!(loaded.protocol, "ollama");
        assert_eq!(loaded.credential, "none");
    }

    #[test]
    fn allows_openai_compatible_as_both_cloud_and_local() {
        let db = db();
        let cloud = ProviderInput {
            id: "oai-cloud".into(),
            label: "Cloud Compatible".into(),
            kind: "cloud".into(),
            protocol: "openai-compatible".into(),
            base_url: "https://compatible.example.com/v1".into(),
            model: "model-x".into(),
        };
        save(&db, &cloud, now()).unwrap();

        let local = ProviderInput {
            id: "lm-studio".into(),
            label: "LM Studio".into(),
            kind: "local".into(),
            protocol: "openai-compatible".into(),
            base_url: "http://localhost:1234/v1".into(),
            model: "local-model".into(),
        };
        save(&db, &local, now()).unwrap();
        assert_eq!(list(&db).unwrap().len(), 2);
    }

    #[test]
    fn rejects_unknown_fields_in_provider_input() {
        let valid = r#"{"id":"p1","label":"Test","kind":"cloud","protocol":"openai","baseUrl":"https://api.openai.com/v1","model":"gpt-4"}"#;
        assert!(serde_json::from_str::<ProviderInput>(valid).is_ok());

        let with_api_key = r#"{"id":"p1","label":"Test","kind":"cloud","protocol":"openai","baseUrl":"https://api.openai.com/v1","model":"gpt-4","apiKey":"sk-secret"}"#;
        assert!(serde_json::from_str::<ProviderInput>(with_api_key).is_err());

        let with_credential = r#"{"id":"p1","label":"Test","kind":"cloud","protocol":"openai","baseUrl":"https://api.openai.com/v1","model":"gpt-4","credential":"stored"}"#;
        assert!(serde_json::from_str::<ProviderInput>(with_credential).is_err());

        let with_secret = r#"{"id":"p1","label":"Test","kind":"cloud","protocol":"openai","baseUrl":"https://api.openai.com/v1","model":"gpt-4","secret":"abc"}"#;
        assert!(serde_json::from_str::<ProviderInput>(with_secret).is_err());
    }

    #[test]
    fn treats_text_as_data_not_sql() {
        let db = db();
        let mut input = cloud_provider("p1");
        input.label = "x'); DROP TABLE providers; --".into();
        save(&db, &input, now()).unwrap();
        assert_eq!(
            get(&db, "p1").unwrap().unwrap().label,
            "x'); DROP TABLE providers; --"
        );
    }

    #[test]
    fn parse_authority_accepts_valid() {
        let a = parse_authority("example.com").unwrap();
        assert_eq!(a.host, "example.com");
        assert_eq!(a.port, None);

        let a = parse_authority("example.com:8080").unwrap();
        assert_eq!(a.host, "example.com");
        assert_eq!(a.port, Some(8080));

        let a = parse_authority("127.0.0.1").unwrap();
        assert_eq!(a.host, "127.0.0.1");
        assert_eq!(a.port, None);

        let a = parse_authority("127.0.0.1:11434").unwrap();
        assert_eq!(a.host, "127.0.0.1");
        assert_eq!(a.port, Some(11434));

        let a = parse_authority("[::1]").unwrap();
        assert_eq!(a.host, "[::1]");
        assert_eq!(a.port, None);

        let a = parse_authority("[::1]:8080").unwrap();
        assert_eq!(a.host, "[::1]");
        assert_eq!(a.port, Some(8080));

        let a = parse_authority("[2001:db8::1]:443").unwrap();
        assert_eq!(a.host, "[2001:db8::1]");
        assert_eq!(a.port, Some(443));

        let a = parse_authority("[cafe::1]").unwrap();
        assert_eq!(a.host, "[cafe::1]");
        assert_eq!(a.port, None);

        let a = parse_authority("[::ffff:192.168.1.1]").unwrap();
        assert_eq!(a.host, "[::ffff:192.168.1.1]");
        assert_eq!(a.port, None);

        let a = parse_authority("[DEAD:BEEF::1]").unwrap();
        assert_eq!(a.host, "[DEAD:BEEF::1]");
        assert_eq!(a.port, None);

        let a = parse_authority("host:65535").unwrap();
        assert_eq!(a.port, Some(65535));
    }

    #[test]
    fn parse_authority_rejects_invalid() {
        assert!(parse_authority("").is_none());
        // Malformed IPv6: non-hex letters
        assert!(parse_authority("[not::ipv6]").is_none());
        assert!(parse_authority("[::xyz]").is_none());
        assert!(parse_authority("[google::1]").is_none());
        // Too many consecutive colons — invalid IPv6 structure
        assert!(parse_authority("[::::]").is_none());
        // Bare alphanumeric without colon — not IPv6
        assert!(parse_authority("[abc]").is_none());
        // Empty brackets
        assert!(parse_authority("[]").is_none());
        // Junk after closing bracket
        assert!(parse_authority("[::1]junk").is_none());
        // IPv6 with invalid port
        assert!(parse_authority("[::1]:99999").is_none()); // port > 65535
        assert!(parse_authority("[::1]:abc").is_none()); // non-numeric port
        // Trailing colon (empty port)
        assert!(parse_authority("host:").is_none());
        // Empty host before colon
        assert!(parse_authority(":8080").is_none());
        // Port out of u16 range
        assert!(parse_authority("host:65536").is_none());
        // Non-numeric port
        assert!(parse_authority("host:abc").is_none());
        // Port > 5 digits
        assert!(parse_authority("host:123456").is_none());
        // Whitespace
        assert!(parse_authority("host name").is_none());
        assert!(parse_authority("host :80").is_none());
        // Control characters
        assert!(parse_authority("host\x00name").is_none());
    }

    #[test]
    fn parse_port_valid_and_invalid() {
        assert_eq!(parse_port("80"), Some(80));
        assert_eq!(parse_port("443"), Some(443));
        assert_eq!(parse_port("1"), Some(1));
        assert_eq!(parse_port("65535"), Some(65535));
        assert_eq!(parse_port("0"), Some(0));
        assert_eq!(parse_port(""), None);
        assert_eq!(parse_port("abc"), None);
        assert_eq!(parse_port("65536"), None);
        assert_eq!(parse_port("123456"), None);
        assert_eq!(parse_port("-1"), None);
        assert_eq!(parse_port("12 34"), None);
    }

    #[test]
    fn rejects_malformed_ipv6_in_url() {
        let db = db();
        let cases: &[(&str, &str)] = &[
            ("local", "http://[not::ipv6]:11434"),
            ("local", "http://[::xyz]:11434"),
            ("local", "http://[::::]:11434"),
            ("cloud", "https://[not::valid]/v1"),
        ];
        for (kind, url) in cases {
            let mut input = if *kind == "cloud" {
                cloud_provider("ipv6-test")
            } else {
                local_provider("ipv6-test")
            };
            input.base_url = (*url).into();
            assert_eq!(
                save(&db, &input, now()).unwrap_err().code,
                ErrorCode::ValidationFailed,
                "kind={kind} url={url}"
            );
        }
    }
}
