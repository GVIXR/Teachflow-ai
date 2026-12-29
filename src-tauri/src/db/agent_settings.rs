//! Per-agent settings for the Codex and Antigravity (`agy`) CLIs: an optional
//! path to the program (when it isn't found automatically) and an optional
//! model override. Never credentials: each CLI signs in through its own flow
//! and TeachFlow never reads its token files.

use super::Database;
use crate::agents::AgentId;
use crate::error::{CommandError, ErrorCode};
use rusqlite::{OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use std::path::Path;

const MAX_PATH_LENGTH: usize = 1024;
const MAX_MODEL_LENGTH: usize = 120;

/// Stored settings for one agent.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentSettings {
    pub id: String,
    pub binary_path: Option<String>,
    pub model: Option<String>,
    pub updated_at: String,
}

/// What the frontend sends. Empty strings clear a setting.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AgentSettingsInput {
    pub id: String,
    #[serde(default)]
    pub binary_path: Option<String>,
    #[serde(default)]
    pub model: Option<String>,
}

fn invalid(message: impl Into<String>) -> CommandError {
    CommandError::new(ErrorCode::ValidationFailed, message)
}

fn parse_id(id: &str) -> Result<AgentId, CommandError> {
    AgentId::parse(id).ok_or_else(|| invalid("Unknown agent. Use codex or agy."))
}

/// `None` for an empty value; otherwise an absolute path (≤ 1024 characters)
/// to an existing executable file named after the agent: `codex`/`agy`, any
/// case, with no extension or `.exe`.
fn check_binary_path(id: AgentId, raw: Option<&str>) -> Result<Option<String>, CommandError> {
    let Some(value) = raw.map(str::trim).filter(|v| !v.is_empty()) else {
        return Ok(None);
    };
    if value.chars().count() > MAX_PATH_LENGTH || value.chars().any(char::is_control) {
        return Err(invalid("Program path is too long or not valid."));
    }
    let path = Path::new(value);
    if !path.is_absolute() {
        return Err(invalid("Program path must be absolute."));
    }
    if !names_agent(id, path) {
        return Err(invalid(format!(
            "Program path must point to a file named {}.",
            id.as_str()
        )));
    }
    if !crate::agents::is_executable_file(path) {
        return Err(invalid("Program path is not an executable file."));
    }
    Ok(Some(value.to_owned()))
}

/// A stored program path, if it still passes the checks made when it was
/// saved: the database is untrusted too, and the program may have moved.
pub fn usable_path(id: AgentId, stored: Option<&str>) -> Option<String> {
    check_binary_path(id, stored).ok().flatten()
}

fn names_agent(id: AgentId, path: &Path) -> bool {
    let stem_matches = path
        .file_stem()
        .and_then(|s| s.to_str())
        .is_some_and(|s| s.eq_ignore_ascii_case(id.as_str()));
    let extension_allowed = match path.extension() {
        None => true,
        Some(ext) => ext.eq_ignore_ascii_case("exe"),
    };
    stem_matches && extension_allowed
}

/// `None` for an empty value; otherwise 1–120 characters of
/// `A–Z a–z 0–9 . _ : / -`, starting with a letter or digit so it can never be
/// read as a command-line flag.
pub fn check_model(raw: Option<&str>) -> Result<Option<String>, CommandError> {
    let Some(value) = raw.map(str::trim).filter(|v| !v.is_empty()) else {
        return Ok(None);
    };
    let valid = value.len() <= MAX_MODEL_LENGTH
        && value.starts_with(|c: char| c.is_ascii_alphanumeric())
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | ':' | '/' | '-'));
    if valid {
        Ok(Some(value.to_owned()))
    } else {
        Err(invalid(
            "Model must be 1–120 characters of letters, digits, . _ : / or -, starting with a letter or digit.",
        ))
    }
}

/// Validated settings, ready to store. Checks the file system for the path.
pub fn validate(
    input: &AgentSettingsInput,
) -> Result<(AgentId, Option<String>, Option<String>), CommandError> {
    let id = parse_id(&input.id)?;
    let binary_path = check_binary_path(id, input.binary_path.as_deref())?;
    let model = check_model(input.model.as_deref())?;
    Ok((id, binary_path, model))
}

pub fn save(db: &Database, input: &AgentSettingsInput, now: &str) -> Result<(), CommandError> {
    let (id, binary_path, model) = validate(input)?;
    db.with(|conn| {
        conn.execute(
            "INSERT INTO agent_settings (id, binary_path, model, updated_at)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT (id) DO UPDATE SET
                 binary_path = excluded.binary_path,
                 model = excluded.model,
                 updated_at = excluded.updated_at",
            params![id.as_str(), binary_path, model, now],
        )?;
        Ok(())
    })
}

fn record(row: &Row<'_>) -> rusqlite::Result<AgentSettings> {
    Ok(AgentSettings {
        id: row.get(0)?,
        binary_path: row.get(1)?,
        model: row.get(2)?,
        updated_at: row.get(3)?,
    })
}

pub fn get(db: &Database, id: AgentId) -> Result<Option<AgentSettings>, CommandError> {
    db.with(|conn| {
        Ok(conn
            .query_row(
                "SELECT id, binary_path, model, updated_at FROM agent_settings WHERE id = ?1",
                params![id.as_str()],
                record,
            )
            .optional()?)
    })
}

pub fn list(db: &Database) -> Result<Vec<AgentSettings>, CommandError> {
    db.with(|conn| {
        let mut stmt = conn.prepare_cached(
            "SELECT id, binary_path, model, updated_at FROM agent_settings ORDER BY id",
        )?;
        let rows = stmt.query_map([], record)?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Database {
        Database::open_in_memory().unwrap()
    }

    fn input(id: &str, binary_path: Option<&str>, model: Option<&str>) -> AgentSettingsInput {
        AgentSettingsInput {
            id: id.into(),
            binary_path: binary_path.map(Into::into),
            model: model.map(Into::into),
        }
    }

    /// A temp dir holding an executable file with the given name.
    fn fake_program(name: &str) -> (std::path::PathBuf, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "teachflow-agent-settings-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join(name);
        std::fs::write(&file, "#!/bin/sh\n").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        (dir, file)
    }

    #[test]
    fn saves_and_loads_settings() {
        let db = db();
        let (dir, file) = fake_program("codex");
        let path = file.to_str().unwrap();
        save(&db, &input("codex", Some(path), Some("gpt-5.2")), "t1").unwrap();
        let stored = get(&db, AgentId::Codex).unwrap().unwrap();
        assert_eq!(stored.binary_path.as_deref(), Some(path));
        assert_eq!(stored.model.as_deref(), Some("gpt-5.2"));
        assert_eq!(get(&db, AgentId::Agy).unwrap(), None);

        // Empty values clear the settings.
        save(&db, &input("codex", Some("  "), Some("")), "t2").unwrap();
        let cleared = get(&db, AgentId::Codex).unwrap().unwrap();
        assert_eq!(cleared.binary_path, None);
        assert_eq!(cleared.model, None);
        assert_eq!(cleared.updated_at, "t2");
        assert_eq!(list(&db).unwrap().len(), 1);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_stored_path_is_checked_again_before_use() {
        let (dir, file) = fake_program("codex");
        let path = file.to_str().unwrap();
        assert_eq!(
            usable_path(AgentId::Codex, Some(path)).as_deref(),
            Some(path)
        );
        // Another agent's program, another program, or one that is gone.
        assert_eq!(usable_path(AgentId::Agy, Some(path)), None);
        assert_eq!(usable_path(AgentId::Codex, Some("/bin/sh")), None);
        std::fs::remove_dir_all(dir).unwrap();
        assert_eq!(usable_path(AgentId::Codex, Some(path)), None);
        assert_eq!(usable_path(AgentId::Codex, None), None);
    }

    #[test]
    fn accepts_exe_and_any_case() {
        for name in ["AGY", "agy.exe", "Agy.EXE"] {
            let (dir, file) = fake_program(name);
            assert!(
                check_binary_path(AgentId::Agy, file.to_str()).is_ok(),
                "{name}"
            );
            std::fs::remove_dir_all(dir).unwrap();
        }
    }

    #[test]
    fn rejects_unknown_agents() {
        let db = db();
        for id in ["claude", "", "CODEX"] {
            assert_eq!(
                save(&db, &input(id, None, None), "t").unwrap_err().code,
                ErrorCode::ValidationFailed,
                "{id}"
            );
        }
    }

    #[test]
    fn rejects_bad_program_paths() {
        let (dir, file) = fake_program("bash");
        let (dir2, cmd_shim) = fake_program("codex.cmd");
        let missing = dir.join("codex");
        let long = format!("/{}", "a".repeat(MAX_PATH_LENGTH));
        let cases = [
            "codex".to_string(),
            "./codex".to_string(),
            file.to_str().unwrap().to_string(),
            cmd_shim.to_str().unwrap().to_string(),
            missing.to_str().unwrap().to_string(),
            dir.to_str().unwrap().to_string(),
            long,
        ];
        for path in cases {
            assert_eq!(
                check_binary_path(AgentId::Codex, Some(&path))
                    .unwrap_err()
                    .code,
                ErrorCode::ValidationFailed,
                "{path}"
            );
        }
        std::fs::remove_dir_all(dir).unwrap();
        std::fs::remove_dir_all(dir2).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn rejects_a_file_that_is_not_executable() {
        use std::os::unix::fs::PermissionsExt;
        let (dir, file) = fake_program("codex");
        std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o644)).unwrap();
        assert!(check_binary_path(AgentId::Codex, file.to_str()).is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn validates_models() {
        for model in ["gpt-5.2", "gemini-3-pro", "o4-mini", "org/model:tag_1"] {
            assert_eq!(check_model(Some(model)).unwrap().as_deref(), Some(model));
        }
        assert_eq!(check_model(None).unwrap(), None);
        assert_eq!(check_model(Some("  ")).unwrap(), None);
        for model in [
            "--yolo",
            "-m",
            "has space",
            "semi;colon",
            "quote\"",
            "ü",
            &"a".repeat(121),
        ] {
            assert!(check_model(Some(model)).is_err(), "{model}");
        }
    }

    #[test]
    fn rejects_unknown_fields() {
        let raw = serde_json::json!({ "id": "codex", "apiKey": "sk-x" });
        assert!(serde_json::from_value::<AgentSettingsInput>(raw).is_err());
    }
}
