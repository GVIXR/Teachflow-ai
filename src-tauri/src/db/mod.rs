//! Local SQLite storage. Only Rust touches the database: the frontend calls the
//! typed commands in `crate::commands`, never SQL. All queries use bound
//! parameters. Credentials (API keys) are never stored here.

pub mod agent_settings;
mod migrations;
pub mod preferences;
pub mod providers;
pub mod resources;

pub use migrations::{LATEST_VERSION, migrate, schema_version};

use crate::error::{CommandError, ErrorCode};
use rusqlite::Connection;
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};

/// One SQLite connection shared by all commands. Cloning is cheap (a shared
/// handle), so a command can move a clone into a blocking task. Access is
/// serialized by the mutex: fine for a single-user app whose statements take
/// milliseconds. Never call these methods on an async runtime thread; use
/// `spawn_blocking` (see `crate::commands`).
#[derive(Clone)]
pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

impl Database {
    /// Opens (creating if needed) the database file and applies migrations.
    pub fn open(path: &Path) -> Result<Self, CommandError> {
        let conn = Connection::open(path)?;
        // Before anything that takes a lock: the app and the MCP server may
        // open the file at the same moment.
        conn.busy_timeout(std::time::Duration::from_secs(5))?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        Self::init(conn)
    }

    pub fn open_in_memory() -> Result<Self, CommandError> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(mut conn: Connection) -> Result<Self, CommandError> {
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.busy_timeout(std::time::Duration::from_secs(5))?;
        migrate(&mut conn)?;
        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    /// Runs `f` with exclusive access to the connection.
    pub fn with<T>(
        &self,
        f: impl FnOnce(&mut Connection) -> Result<T, CommandError>,
    ) -> Result<T, CommandError> {
        f(&mut self.lock())
    }

    fn lock(&self) -> MutexGuard<'_, Connection> {
        // A panic while holding the lock can't leave SQLite half-written
        // (statements are atomic), so continuing with the connection is safe.
        self.conn
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

impl From<rusqlite::Error> for CommandError {
    fn from(error: rusqlite::Error) -> Self {
        CommandError::new(ErrorCode::StorageFailed, error.to_string())
    }
}

impl From<serde_json::Error> for CommandError {
    fn from(error: serde_json::Error) -> Self {
        CommandError::new(
            ErrorCode::StorageFailed,
            format!("Stored data is not valid JSON: {error}"),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn data_survives_reopening_the_file() {
        let dir = std::env::temp_dir().join(format!("teachflow-db-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("test.sqlite3");
        {
            let db = Database::open(&path).unwrap();
            preferences::save(&db, &json!({ "uiLocale": "en" }), 1).unwrap();
        }
        let reopened = Database::open(&path).unwrap();
        assert_eq!(
            preferences::load(&reopened).unwrap(),
            Some(json!({ "uiLocale": "en" }))
        );
        assert_eq!(
            reopened.with(|c| schema_version(c)).unwrap(),
            LATEST_VERSION
        );
        drop(reopened);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn concurrent_writers_are_serialized_without_losing_data() {
        let db = Database::open_in_memory().unwrap();
        let threads: Vec<_> = (0..8)
            .map(|t| {
                let db = db.clone();
                std::thread::spawn(move || {
                    for i in 0..25 {
                        let resource = resources::Resource {
                            id: format!("t{t}-{i}"),
                            kind: "quiz".into(),
                            title: "Quiz".into(),
                            content: json!({ "title": "Quiz", "questions": [] }),
                            metadata: json!({
                                "createdAt": "2026-01-01T00:00:00.000Z",
                                "updatedAt": format!("2026-01-01T00:00:{:02}.000Z", i),
                                "language": "en",
                                "subject": "Math",
                            }),
                        };
                        resources::save(&db, &resource).unwrap();
                        preferences::save(&db, &json!({ "n": i }), i).unwrap();
                    }
                })
            })
            .collect();
        for thread in threads {
            thread.join().unwrap();
        }
        let count: i64 = db
            .with(|c| Ok(c.query_row("SELECT count(*) FROM resources", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(count, 200);
    }
}
