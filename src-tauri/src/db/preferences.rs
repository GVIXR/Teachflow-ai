//! Preferences repository: one JSON document in a single-row table.
//!
//! Rust checks the envelope (a JSON object of bounded size and depth, with
//! no credential-looking key or value anywhere in it); the
//! frontend's `parsePreferences` validates each field and falls back to
//! defaults, so a newer or damaged document never blocks the app.

use super::Database;
use crate::error::{CommandError, ErrorCode};
use rusqlite::{OptionalExtension, params};
use serde_json::Value;

const MAX_BYTES: usize = 16 * 1024;

/// Deepest nesting accepted; preferences are shallow, so anything deeper is
/// rejected rather than walked.
const MAX_DEPTH: usize = 16;

/// Key fragments that mark a credential, compared after lowercasing and
/// removing everything but letters and digits (`API_KEY`, `api-key` and
/// `apiKey` all become `apikey`).
const SECRET_KEY_FRAGMENTS: &[&str] = &[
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

/// Normalized keys that are credentials on their own or as a suffix
/// (`token`, `accessToken`), without catching `maxTokens` or `tokenLimit`.
const SECRET_KEY_SUFFIXES: &[&str] = &["token", "auth"];

/// Value prefixes of well-known API keys and auth headers.
const SECRET_VALUE_PREFIXES: &[&str] = &["sk-", "sk_", "aiza", "bearer ", "basic ", "ghp_", "xox"];

fn normalize(key: &str) -> String {
    key.chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

fn is_secret_key(key: &str) -> bool {
    let key = normalize(key);
    SECRET_KEY_FRAGMENTS.iter().any(|f| key.contains(f))
        || SECRET_KEY_SUFFIXES.iter().any(|s| key.ends_with(s))
}

fn looks_like_secret_value(value: &str) -> bool {
    let value = value.trim_start().to_ascii_lowercase();
    SECRET_VALUE_PREFIXES.iter().any(|p| value.starts_with(p))
}

/// Walks the whole document (objects and arrays at any depth) and returns the
/// JSON path of the first credential-looking key or value. The value itself
/// is never put in the error.
fn find_secret(value: &Value, path: &str, depth: usize) -> Result<(), CommandError> {
    let reject = |path: &str| {
        Err(CommandError::new(
            ErrorCode::ValidationFailed,
            format!(
                "Preferences must not contain credentials (at {path}); they belong in OS secure storage."
            ),
        ))
    };
    if depth > MAX_DEPTH {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            format!("Preferences are nested deeper than {MAX_DEPTH} levels."),
        ));
    }
    match value {
        Value::Object(map) => {
            for (key, child) in map {
                let child_path = format!("{path}.{key}");
                if is_secret_key(key) {
                    return reject(&child_path);
                }
                find_secret(child, &child_path, depth + 1)?;
            }
            Ok(())
        }
        Value::Array(items) => items
            .iter()
            .enumerate()
            .try_for_each(|(i, item)| find_secret(item, &format!("{path}[{i}]"), depth + 1)),
        Value::String(text) if looks_like_secret_value(text) => reject(path),
        _ => Ok(()),
    }
}

pub fn load(db: &Database) -> Result<Option<Value>, CommandError> {
    db.with(|conn| {
        let data: Option<String> = conn
            .query_row("SELECT data FROM preferences WHERE id = 1", [], |row| {
                row.get(0)
            })
            .optional()?;
        match data {
            // A damaged row is reported as missing so defaults apply.
            Some(text) => Ok(serde_json::from_str::<Value>(&text)
                .ok()
                .filter(Value::is_object)),
            None => Ok(None),
        }
    })
}

pub fn save(db: &Database, preferences: &Value, now_ms: i64) -> Result<(), CommandError> {
    preferences.as_object().ok_or_else(|| {
        CommandError::new(
            ErrorCode::ValidationFailed,
            "Preferences must be an object.",
        )
    })?;
    find_secret(preferences, "$", 0)?;
    let text = serde_json::to_string(preferences)?;
    if text.len() > MAX_BYTES {
        return Err(CommandError::new(
            ErrorCode::ValidationFailed,
            format!("Preferences exceed {MAX_BYTES} bytes."),
        ));
    }
    db.with(|conn| {
        conn.execute(
            "INSERT INTO preferences (id, data, updated_at) VALUES (1, ?1, ?2)
             ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
            params![text, now_ms],
        )?;
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn db() -> Database {
        Database::open_in_memory().unwrap()
    }

    #[test]
    fn returns_none_before_anything_is_saved() {
        assert_eq!(load(&db()).unwrap(), None);
    }

    #[test]
    fn saves_and_overwrites_the_single_document() {
        let db = db();
        save(&db, &json!({ "uiLocale": "en" }), 1).unwrap();
        save(
            &db,
            &json!({ "uiLocale": "en", "defaultOutputLanguage": "id" }),
            2,
        )
        .unwrap();
        assert_eq!(
            load(&db).unwrap(),
            Some(json!({ "uiLocale": "en", "defaultOutputLanguage": "id" }))
        );
        let rows: i64 = db
            .with(|c| Ok(c.query_row("SELECT count(*) FROM preferences", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(rows, 1);
    }

    #[test]
    fn rejects_non_objects_oversized_data_and_credentials() {
        let db = db();
        let code = |value: Value| save(&db, &value, 1).unwrap_err().code;
        assert_eq!(code(json!("text")), ErrorCode::ValidationFailed);
        assert_eq!(
            code(json!({ "apiKey": "sk-secret" })),
            ErrorCode::ValidationFailed
        );
        assert_eq!(
            code(json!({ "x": "a".repeat(MAX_BYTES) })),
            ErrorCode::ValidationFailed
        );
        assert_eq!(load(&db).unwrap(), None);
    }

    #[test]
    fn rejects_credentials_at_any_depth_and_in_any_spelling() {
        let db = db();
        let rejected = [
            json!({ "apiKey": "x" }),
            json!({ "API_KEY": "x" }),
            json!({ "api-key": "x" }),
            json!({ "providers": { "openai": { "apiKey": "x" } } }),
            json!({ "providers": [{ "id": "p1" }, { "credentials": { "user": "u" } }] }),
            json!({ "a": [[{ "accessToken": "x" }]] }),
            json!({ "token": "x" }),
            json!({ "refresh_token": "x" }),
            json!({ "clientSecret": "x" }),
            json!({ "Password": "x" }),
            json!({ "privateKey": "x" }),
            json!({ "headers": { "Authorization": "x" } }),
            json!({ "auth": "x" }),
            json!({ "githubPersonalAccessToken": "x" }),
            // Secret-looking values under innocent keys.
            json!({ "note": "sk-proj-abc123" }),
            json!({ "deep": { "list": ["ok", "Bearer abc"] } }),
            json!({ "google": "AIzaSyExample" }),
        ];
        for value in rejected {
            let error = save(&db, &value, 1).unwrap_err();
            assert_eq!(error.code, ErrorCode::ValidationFailed, "{value}");
            assert!(
                !error.message.contains("sk-proj-abc123"),
                "secret leaked into message"
            );
        }
        assert_eq!(load(&db).unwrap(), None, "nothing may be written");
    }

    #[test]
    fn allows_ordinary_preferences_that_mention_tokens_or_keys() {
        let db = db();
        let value = json!({
            "uiLocale": "en",
            "maxTokens": 2048,
            "tokenLimit": 10,
            "keyboardShortcuts": true,
            "sessionTimeoutMinutes": 30,
            "legacyCompat": false,
            "author": "Bu Sari",
            "activeProviderId": "p1",
            "recentTopics": ["Photosynthesis", "Skeleton key history"],
        });
        save(&db, &value, 1).unwrap();
        assert_eq!(load(&db).unwrap(), Some(value));
    }

    #[test]
    fn rejects_excessive_nesting() {
        let db = db();
        let mut value = json!("leaf");
        for _ in 0..=MAX_DEPTH {
            value = json!({ "n": value });
        }
        assert_eq!(
            save(&db, &value, 1).unwrap_err().code,
            ErrorCode::ValidationFailed
        );
    }

    #[test]
    fn treats_a_damaged_row_as_missing() {
        let db = db();
        db.with(|c| {
            c.execute(
                "INSERT INTO preferences (id, data, updated_at) VALUES (1, '{not json', 0)",
                [],
            )?;
            Ok(())
        })
        .unwrap();
        assert_eq!(load(&db).unwrap(), None);
    }
}
