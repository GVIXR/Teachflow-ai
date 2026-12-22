//! Schema versioning with SQLite's `user_version`. Each entry in `MIGRATIONS`
//! upgrades the schema by one version and runs in its own transaction.
//! Never edit a released migration: append a new one.
//!
//! The app and its MCP server (`teachflow-ai --mcp`) may open the same file at
//! the same time, so each step takes the write lock first (`BEGIN IMMEDIATE`)
//! and re-reads the version inside it: a step another process has already
//! applied is skipped instead of run twice.

use crate::error::{CommandError, ErrorCode};
use rusqlite::{Connection, TransactionBehavior};

const MIGRATIONS: &[&str] = &[
    // 1: preferences (single row) and generated resources.
    "CREATE TABLE preferences (
         id         INTEGER PRIMARY KEY CHECK (id = 1),
         data       TEXT    NOT NULL,
         updated_at INTEGER NOT NULL
     );
     CREATE TABLE resources (
         id         TEXT PRIMARY KEY,
         kind       TEXT NOT NULL,
         title      TEXT NOT NULL,
         subject    TEXT NOT NULL,
         language   TEXT NOT NULL,
         content    TEXT NOT NULL,
         metadata   TEXT NOT NULL,
         created_at TEXT NOT NULL,
         updated_at TEXT NOT NULL
     );
     CREATE INDEX resources_by_updated_at ON resources (updated_at DESC);",
    // 2: AI provider configurations (credentials are in OS keychain, not here).
    "CREATE TABLE providers (
         id         TEXT PRIMARY KEY,
         label      TEXT NOT NULL,
         kind       TEXT NOT NULL CHECK (kind IN ('cloud', 'local')),
         protocol   TEXT NOT NULL,
         base_url   TEXT NOT NULL,
         model      TEXT NOT NULL,
         credential TEXT NOT NULL DEFAULT 'none' CHECK (credential IN ('none', 'stored')),
         created_at TEXT NOT NULL,
         updated_at TEXT NOT NULL
     );",
    // 3: per-agent settings for the Codex and Antigravity (agy) CLIs. No
    // credentials: each CLI signs in through its own flow.
    "CREATE TABLE agent_settings (
         id          TEXT PRIMARY KEY CHECK (id IN ('codex', 'agy')),
         binary_path TEXT,
         model       TEXT,
         updated_at  TEXT NOT NULL
     );",
];

pub const LATEST_VERSION: i64 = MIGRATIONS.len() as i64;

pub fn schema_version(conn: &Connection) -> Result<i64, CommandError> {
    Ok(conn.pragma_query_value(None, "user_version", |row| row.get(0))?)
}

/// Brings the schema up to `LATEST_VERSION`. Refuses a database created by a
/// newer app version rather than risk damaging it.
pub fn migrate(conn: &mut Connection) -> Result<(), CommandError> {
    loop {
        // Cheap check without the write lock; the common case is "up to date".
        let version = schema_version(conn)?;
        check_supported(version)?;
        if version == LATEST_VERSION {
            return Ok(());
        }
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let version = schema_version(&tx)?;
        check_supported(version)?;
        if version == LATEST_VERSION {
            // Another process finished the upgrade while we waited.
            return Ok(());
        }
        tx.execute_batch(MIGRATIONS[version as usize])?;
        tx.pragma_update(None, "user_version", version + 1)?;
        tx.commit()?;
    }
}

fn check_supported(version: i64) -> Result<(), CommandError> {
    if (0..=LATEST_VERSION).contains(&version) {
        Ok(())
    } else {
        Err(CommandError::new(
            ErrorCode::StorageFailed,
            format!(
                "Database schema version {version} is newer than this app supports ({LATEST_VERSION})."
            ),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrates_a_fresh_database_to_the_latest_version() {
        let mut conn = Connection::open_in_memory().unwrap();
        assert_eq!(schema_version(&conn).unwrap(), 0);
        migrate(&mut conn).unwrap();
        assert_eq!(schema_version(&conn).unwrap(), LATEST_VERSION);

        let tables: Vec<String> = conn
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
            .unwrap()
            .query_map([], |row| row.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(
            tables,
            ["agent_settings", "preferences", "providers", "resources"]
        );
    }

    #[test]
    fn running_migrations_twice_changes_nothing() {
        let mut conn = Connection::open_in_memory().unwrap();
        migrate(&mut conn).unwrap();
        migrate(&mut conn).unwrap();
        assert_eq!(schema_version(&conn).unwrap(), LATEST_VERSION);
    }

    #[test]
    fn refuses_a_database_from_a_newer_app_version() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "user_version", LATEST_VERSION + 1)
            .unwrap();
        let error = migrate(&mut conn).unwrap_err();
        assert_eq!(error.code, ErrorCode::StorageFailed);
        assert!(error.message.contains("newer"));
    }

    #[test]
    fn a_failing_migration_leaves_the_version_unchanged() {
        let mut conn = Connection::open_in_memory().unwrap();
        // Simulate a conflicting object so migration 1 fails part-way.
        conn.execute_batch("CREATE TABLE resources (x INTEGER);")
            .unwrap();
        assert!(migrate(&mut conn).is_err());
        assert_eq!(schema_version(&conn).unwrap(), 0);
        let preferences_exists: i64 = conn
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE name = 'preferences'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(preferences_exists, 0, "partial migration must roll back");
    }

    #[test]
    fn upgrades_from_version_1_without_losing_data() {
        let mut conn = Connection::open_in_memory().unwrap();
        // Apply only migration 1.
        let tx = conn.transaction().unwrap();
        tx.execute_batch(MIGRATIONS[0]).unwrap();
        tx.pragma_update(None, "user_version", 1).unwrap();
        tx.commit().unwrap();
        // Insert data into the Phase 1–2 tables.
        conn.execute(
            "INSERT INTO preferences (id, data, updated_at) VALUES (1, '{\"uiLocale\":\"en\"}', 100)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO resources (id, kind, title, subject, language, content, metadata, created_at, updated_at)
             VALUES ('r1', 'quiz', 'Quiz', 'Math', 'en', '{}', '{}', '2026-01-01', '2026-01-01')",
            [],
        )
        .unwrap();
        // Upgrade to latest (migration 2).
        migrate(&mut conn).unwrap();
        assert_eq!(schema_version(&conn).unwrap(), LATEST_VERSION);
        // Existing data must survive.
        let pref: String = conn
            .query_row("SELECT data FROM preferences WHERE id = 1", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert!(pref.contains("uiLocale"));
        let res_count: i64 = conn
            .query_row("SELECT count(*) FROM resources", [], |r| r.get(0))
            .unwrap();
        assert_eq!(res_count, 1);
        // New table must exist.
        let providers_exists: i64 = conn
            .query_row(
                "SELECT count(*) FROM sqlite_master WHERE name = 'providers'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(providers_exists, 1);
    }

    #[test]
    fn upgrades_from_version_2_and_constrains_agent_ids() {
        let mut conn = Connection::open_in_memory().unwrap();
        for (index, sql) in MIGRATIONS.iter().take(2).enumerate() {
            let tx = conn.transaction().unwrap();
            tx.execute_batch(sql).unwrap();
            tx.pragma_update(None, "user_version", index as i64 + 1)
                .unwrap();
            tx.commit().unwrap();
        }
        conn.execute(
            "INSERT INTO providers (id, label, kind, protocol, base_url, model, created_at, updated_at)
             VALUES ('p1', 'P', 'local', 'ollama', 'http://localhost:11434', 'llama3', 't', 't')",
            [],
        )
        .unwrap();
        migrate(&mut conn).unwrap();
        assert_eq!(schema_version(&conn).unwrap(), LATEST_VERSION);
        let providers: i64 = conn
            .query_row("SELECT count(*) FROM providers", [], |r| r.get(0))
            .unwrap();
        assert_eq!(providers, 1);

        conn.execute(
            "INSERT INTO agent_settings (id, updated_at) VALUES ('codex', 't')",
            [],
        )
        .unwrap();
        assert!(
            conn.execute(
                "INSERT INTO agent_settings (id, updated_at) VALUES ('claude', 't')",
                [],
            )
            .is_err(),
            "only codex and agy are allowed"
        );
    }

    #[test]
    fn two_connections_migrating_at_once_both_succeed() {
        let dir = std::env::temp_dir().join(format!(
            "teachflow-migrate-race-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("race.sqlite3");
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(4));
        let threads: Vec<_> = (0..4)
            .map(|_| {
                let path = path.clone();
                let barrier = barrier.clone();
                std::thread::spawn(move || {
                    let mut conn = Connection::open(&path).unwrap();
                    conn.busy_timeout(std::time::Duration::from_secs(5))
                        .unwrap();
                    barrier.wait();
                    migrate(&mut conn)
                })
            })
            .collect();
        for thread in threads {
            thread.join().unwrap().unwrap();
        }
        let conn = Connection::open(&path).unwrap();
        assert_eq!(schema_version(&conn).unwrap(), LATEST_VERSION);
        drop(conn);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
