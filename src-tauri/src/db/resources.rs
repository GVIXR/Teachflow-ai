//! Generated resources repository.
//!
//! `content` and `metadata` are stored as JSON documents whose shape the
//! frontend domain owns (and re-validates on load: storage is untrusted too).
//! Rust checks the envelope and copies a few metadata fields into columns
//! for listing and sorting.

use super::Database;
use crate::error::{CommandError, ErrorCode};
use rusqlite::{OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// Kinds the app can create; mirrors `ResourceContent` in `src/domain/resources.ts`.
pub const KINDS: &[&str] = &["quiz"];
const MAX_ID_LENGTH: usize = 64;
pub const MAX_TITLE_LENGTH: usize = 300;
const MAX_FIELD_LENGTH: usize = 200;
const MAX_DOCUMENT_BYTES: usize = 1024 * 1024;
pub const MAX_PAGE_SIZE: u32 = 200;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Resource {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub content: Value,
    pub metadata: Value,
}

/// What the resource list needs, without loading whole documents.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceSummary {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub subject: String,
    pub language: String,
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
            "Resource id must be 1–64 characters of A–Z, a–z, 0–9, - or _.",
        ))
    }
}

fn metadata_text<'a>(metadata: &'a Map<String, Value>, key: &str) -> Result<&'a str, CommandError> {
    match metadata.get(key).and_then(Value::as_str) {
        Some(text) if !text.trim().is_empty() && text.chars().count() <= MAX_FIELD_LENGTH => {
            Ok(text)
        }
        _ => Err(invalid(format!(
            "Resource metadata.{key} is missing or too long."
        ))),
    }
}

/// Validated column values for a resource about to be written.
struct Columns<'a> {
    subject: &'a str,
    language: &'a str,
    created_at: &'a str,
    updated_at: &'a str,
    content: String,
    metadata: String,
}

fn validate(resource: &Resource) -> Result<Columns<'_>, CommandError> {
    check_id(&resource.id)?;
    if !KINDS.contains(&resource.kind.as_str()) {
        return Err(invalid(format!(
            "Unknown resource kind \"{}\".",
            resource.kind
        )));
    }
    let title_length = resource.title.trim().chars().count();
    if title_length == 0 || title_length > MAX_TITLE_LENGTH {
        return Err(invalid("Resource title is missing or too long."));
    }
    if !resource.content.is_object() {
        return Err(invalid("Resource content must be an object."));
    }
    let metadata = resource
        .metadata
        .as_object()
        .ok_or_else(|| invalid("Resource metadata must be an object."))?;

    let content = serde_json::to_string(&resource.content)?;
    let metadata_json = serde_json::to_string(&resource.metadata)?;
    if content.len() + metadata_json.len() > MAX_DOCUMENT_BYTES {
        return Err(invalid(format!(
            "Resource exceeds {MAX_DOCUMENT_BYTES} bytes."
        )));
    }
    Ok(Columns {
        subject: metadata_text(metadata, "subject")?,
        language: metadata_text(metadata, "language")?,
        created_at: metadata_text(metadata, "createdAt")?,
        updated_at: metadata_text(metadata, "updatedAt")?,
        content,
        metadata: metadata_json,
    })
}

/// Inserts a resource, or replaces it if the id exists. The original creation
/// time and kind are kept on replace.
pub fn save(db: &Database, resource: &Resource) -> Result<(), CommandError> {
    let row = validate(resource)?;
    db.with(|conn| {
        let tx = conn.transaction()?;
        let existing_kind: Option<String> = tx
            .query_row(
                "SELECT kind FROM resources WHERE id = ?1",
                params![resource.id],
                |r| r.get(0),
            )
            .optional()?;
        if existing_kind.is_some_and(|kind| kind != resource.kind) {
            return Err(invalid("A resource cannot change its kind."));
        }
        tx.execute(
            "INSERT INTO resources
                 (id, kind, title, subject, language, content, metadata, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT (id) DO UPDATE SET
                 title = excluded.title,
                 subject = excluded.subject,
                 language = excluded.language,
                 content = excluded.content,
                 metadata = excluded.metadata,
                 updated_at = excluded.updated_at",
            params![
                resource.id,
                resource.kind,
                resource.title.trim(),
                row.subject,
                row.language,
                row.content,
                row.metadata,
                row.created_at,
                row.updated_at,
            ],
        )?;
        tx.commit()?;
        Ok(())
    })
}

/// Inserts a new resource; never replaces one. Returns `false` (and writes
/// nothing) if the id is taken. Used by the MCP server, which must never
/// overwrite the teacher's work.
pub fn create(db: &Database, resource: &Resource) -> Result<bool, CommandError> {
    let row = validate(resource)?;
    db.with(|conn| {
        Ok(conn.execute(
            "INSERT INTO resources
                 (id, kind, title, subject, language, content, metadata, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT (id) DO NOTHING",
            params![
                resource.id,
                resource.kind,
                resource.title.trim(),
                row.subject,
                row.language,
                row.content,
                row.metadata,
                row.created_at,
                row.updated_at,
            ],
        )? == 1)
    })
}

pub fn get(db: &Database, id: &str) -> Result<Option<Resource>, CommandError> {
    check_id(id)?;
    let stored = db.with(|conn| {
        Ok(conn
            .query_row(
                "SELECT id, kind, title, content, metadata FROM resources WHERE id = ?1",
                params![id],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, String>(3)?,
                        r.get::<_, String>(4)?,
                    ))
                },
            )
            .optional()?)
    })?;
    stored
        .map(|(id, kind, title, content, metadata)| {
            Ok(Resource {
                id,
                kind,
                title,
                content: serde_json::from_str(&content)?,
                metadata: serde_json::from_str(&metadata)?,
            })
        })
        .transpose()
}

fn summary(row: &Row<'_>) -> rusqlite::Result<ResourceSummary> {
    Ok(ResourceSummary {
        id: row.get(0)?,
        kind: row.get(1)?,
        title: row.get(2)?,
        subject: row.get(3)?,
        language: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
    })
}

/// Most recently updated first. `limit` is clamped to 1..=MAX_PAGE_SIZE.
pub fn list(db: &Database, limit: u32, offset: u32) -> Result<Vec<ResourceSummary>, CommandError> {
    let limit = limit.clamp(1, MAX_PAGE_SIZE);
    db.with(|conn| {
        let mut statement = conn.prepare_cached(
            "SELECT id, kind, title, subject, language, created_at, updated_at
             FROM resources ORDER BY updated_at DESC, id LIMIT ?1 OFFSET ?2",
        )?;
        let rows = statement.query_map(params![limit, offset], summary)?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    })
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ResourceSort {
    #[default]
    UpdatedDesc,
    UpdatedAsc,
    CreatedDesc,
    CreatedAsc,
    TitleAsc,
    TitleDesc,
}

impl ResourceSort {
    /// A fixed ORDER BY clause: nothing from the caller reaches the SQL text.
    /// Ending with `id` keeps pages stable when values tie.
    fn order_by(self) -> &'static str {
        match self {
            Self::UpdatedDesc => "updated_at DESC, id",
            Self::UpdatedAsc => "updated_at ASC, id",
            Self::CreatedDesc => "created_at DESC, id",
            Self::CreatedAsc => "created_at ASC, id",
            Self::TitleAsc => "title COLLATE NOCASE ASC, id",
            Self::TitleDesc => "title COLLATE NOCASE DESC, id",
        }
    }
}

/// Filters over the listing columns. Other metadata (topic, grade, tags) stays
/// JSON-only and can't be filtered yet.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ResourceQuery {
    /// Text to find in the title or subject. Blank means no filter.
    #[serde(default)]
    pub search: Option<String>,
    #[serde(default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub sort: ResourceSort,
    pub limit: u32,
    pub offset: u32,
}

/// One page, with the number of matches across all pages.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourcePage {
    pub items: Vec<ResourceSummary>,
    pub total: u32,
}

/// Turns user text into a LIKE pattern where `%` and `_` are ordinary characters.
fn like_pattern(text: &str) -> String {
    let mut pattern = String::from("%");
    for c in text.chars() {
        if matches!(c, '%' | '_' | '\\') {
            pattern.push('\\');
        }
        pattern.push(c);
    }
    pattern.push('%');
    pattern
}

/// Searches the whole library. `limit` is clamped to 1..=MAX_PAGE_SIZE; an
/// offset past the end gives no items but still the real total. Matching
/// ignores case for ASCII letters only (SQLite's `LIKE`).
pub fn query(db: &Database, query: &ResourceQuery) -> Result<ResourcePage, CommandError> {
    let search = query
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    for text in [search, query.language.as_deref()].into_iter().flatten() {
        if text.chars().count() > MAX_FIELD_LENGTH {
            return Err(invalid(format!(
                "Resource filters must be at most {MAX_FIELD_LENGTH} characters."
            )));
        }
    }
    if let Some(kind) = query.kind.as_deref()
        && !KINDS.contains(&kind)
    {
        return Err(invalid(format!("Unknown resource kind \"{kind}\".")));
    }

    const FILTER: &str = "(?1 IS NULL OR title LIKE ?1 ESCAPE '\\' OR subject LIKE ?1 ESCAPE '\\')
         AND (?2 IS NULL OR kind = ?2)
         AND (?3 IS NULL OR language = ?3)";
    let pattern = search.map(like_pattern);
    let limit = query.limit.clamp(1, MAX_PAGE_SIZE);

    db.with(|conn| {
        // One read transaction, so the total always belongs to these items.
        let tx = conn.transaction()?;
        let total = tx.query_row(
            &format!("SELECT COUNT(*) FROM resources WHERE {FILTER}"),
            params![pattern, query.kind, query.language],
            |r| r.get(0),
        )?;
        let items = {
            let mut statement = tx.prepare_cached(&format!(
                "SELECT id, kind, title, subject, language, created_at, updated_at
                 FROM resources WHERE {FILTER} ORDER BY {} LIMIT ?4 OFFSET ?5",
                query.sort.order_by()
            ))?;
            let rows = statement.query_map(
                params![pattern, query.kind, query.language, limit, query.offset],
                summary,
            )?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        Ok(ResourcePage { items, total })
    })
}

/// Returns whether a resource was deleted.
pub fn delete(db: &Database, id: &str) -> Result<bool, CommandError> {
    check_id(id)?;
    db.with(|conn| Ok(conn.execute("DELETE FROM resources WHERE id = ?1", params![id])? > 0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn db() -> Database {
        Database::open_in_memory().unwrap()
    }

    fn quiz(id: &str, title: &str, updated_at: &str) -> Resource {
        Resource {
            id: id.into(),
            kind: "quiz".into(),
            title: title.into(),
            content: json!({ "title": title, "questions": [] }),
            metadata: json!({
                "createdAt": "2026-01-01T00:00:00.000Z",
                "updatedAt": updated_at,
                "language": "id",
                "subject": "Science",
                "topic": "Photosynthesis",
            }),
        }
    }

    #[test]
    fn saves_and_loads_a_resource_unchanged() {
        let db = db();
        let resource = quiz("r1", "Fotosintesis", "2026-01-01T00:00:00.000Z");
        save(&db, &resource).unwrap();
        assert_eq!(get(&db, "r1").unwrap(), Some(resource));
        assert_eq!(get(&db, "missing").unwrap(), None);
    }

    #[test]
    fn replacing_keeps_the_creation_time() {
        let db = db();
        save(&db, &quiz("r1", "Old", "2026-01-01T00:00:00.000Z")).unwrap();
        let mut newer = quiz("r1", "New", "2026-02-01T00:00:00.000Z");
        newer.metadata["createdAt"] = json!("2030-01-01T00:00:00.000Z");
        save(&db, &newer).unwrap();

        let listed = list(&db, 10, 0).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].title, "New");
        assert_eq!(listed[0].created_at, "2026-01-01T00:00:00.000Z");
        assert_eq!(listed[0].updated_at, "2026-02-01T00:00:00.000Z");
    }

    #[test]
    fn refuses_to_change_a_resource_kind() {
        let db = db();
        save(&db, &quiz("r1", "Quiz", "2026-01-01T00:00:00.000Z")).unwrap();
        // Pretend a future kind exists by writing one directly.
        db.with(|c| {
            Ok(c.execute(
                "UPDATE resources SET kind = 'worksheet' WHERE id = 'r1'",
                [],
            )?)
        })
        .unwrap();
        let error = save(&db, &quiz("r1", "Quiz", "2026-01-02T00:00:00.000Z")).unwrap_err();
        assert_eq!(error.code, ErrorCode::ValidationFailed);
    }

    #[test]
    fn lists_newest_first_with_paging() {
        let db = db();
        save(&db, &quiz("a", "A", "2026-01-01T00:00:00.000Z")).unwrap();
        save(&db, &quiz("b", "B", "2026-03-01T00:00:00.000Z")).unwrap();
        save(&db, &quiz("c", "C", "2026-02-01T00:00:00.000Z")).unwrap();

        let ids = |items: Vec<ResourceSummary>| items.into_iter().map(|s| s.id).collect::<Vec<_>>();
        assert_eq!(ids(list(&db, 10, 0).unwrap()), ["b", "c", "a"]);
        assert_eq!(ids(list(&db, 2, 1).unwrap()), ["c", "a"]);
        assert_eq!(
            ids(list(&db, 0, 0).unwrap()),
            ["b"],
            "limit is clamped to at least 1"
        );
    }

    fn library() -> Database {
        let db = db();
        let rows = [
            ("a", "Photosynthesis", "Science", "en", "2026-01-01"),
            ("b", "algebra basics", "Math", "en", "2026-03-01"),
            ("c", "Fotosintesis", "Science", "id", "2026-02-01"),
            ("d", "Growth 100%", "Math", "id", "2026-02-01"),
        ];
        for (id, title, subject, language, day) in rows {
            let mut resource = quiz(id, title, &format!("{day}T00:00:00.000Z"));
            resource.metadata["subject"] = json!(subject);
            resource.metadata["language"] = json!(language);
            save(&db, &resource).unwrap();
        }
        db
    }

    fn page_of(limit: u32, offset: u32) -> ResourceQuery {
        ResourceQuery {
            limit,
            offset,
            ..Default::default()
        }
    }

    fn found(db: &Database, q: &ResourceQuery) -> (Vec<String>, u32) {
        let page = query(db, q).unwrap();
        (page.items.into_iter().map(|s| s.id).collect(), page.total)
    }

    #[test]
    fn query_filters_and_combines() {
        let db = library();
        let search = |text: &str| ResourceQuery {
            search: Some(text.into()),
            ..page_of(10, 0)
        };
        let ids = |q: &ResourceQuery| found(&db, q).0;

        assert_eq!(ids(&page_of(10, 0)), ["b", "c", "d", "a"]);
        assert_eq!(ids(&search("ALGEBRA")), ["b"], "title, any case");
        assert_eq!(ids(&search(" science ")), ["c", "a"], "subject, trimmed");
        assert_eq!(ids(&search("   ")).len(), 4, "blank is no filter");
        assert_eq!(ids(&search("%")), ["d"], "wildcards are plain text");
        assert!(ids(&search("_")).is_empty());
        assert!(ids(&search("x' OR 1=1 --")).is_empty());

        let both = ResourceQuery {
            language: Some("id".into()),
            kind: Some("quiz".into()),
            ..search("science")
        };
        assert_eq!(found(&db, &both), (vec!["c".to_string()], 1));
    }

    #[test]
    fn query_sorts_with_stable_ties() {
        let db = library();
        let sorted = |sort| {
            let q = ResourceQuery {
                sort,
                ..page_of(10, 0)
            };
            found(&db, &q).0
        };
        assert_eq!(sorted(ResourceSort::UpdatedDesc), ["b", "c", "d", "a"]);
        assert_eq!(sorted(ResourceSort::UpdatedAsc), ["a", "c", "d", "b"]);
        // Every row was created at the same time: only the id decides.
        assert_eq!(sorted(ResourceSort::CreatedDesc), ["a", "b", "c", "d"]);
        assert_eq!(sorted(ResourceSort::CreatedAsc), ["a", "b", "c", "d"]);
        assert_eq!(sorted(ResourceSort::TitleAsc), ["b", "c", "d", "a"]);
        assert_eq!(sorted(ResourceSort::TitleDesc), ["a", "d", "c", "b"]);
    }

    #[test]
    fn query_pages_with_a_total_across_pages() {
        let db = library();
        let ids = |list: &[&str]| list.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(found(&db, &page_of(3, 0)), (ids(&["b", "c", "d"]), 4));
        assert_eq!(found(&db, &page_of(3, 3)), (ids(&["a"]), 4));
        assert_eq!(found(&db, &page_of(3, 99)), (vec![], 4), "past the end");
        assert_eq!(found(&db, &page_of(0, 0)), (ids(&["b"]), 4), "clamped");
        assert_eq!(found(&db, &page_of(u32::MAX, 0)).0.len(), 4);
        assert_eq!(found(&self::db(), &page_of(10, 0)), (vec![], 0));
    }

    #[test]
    fn query_rejects_malformed_input() {
        let db = library();
        let too_long = Some("a".repeat(MAX_FIELD_LENGTH + 1));
        let bad = [
            ResourceQuery {
                search: too_long.clone(),
                ..page_of(10, 0)
            },
            ResourceQuery {
                language: too_long,
                ..page_of(10, 0)
            },
            ResourceQuery {
                kind: Some("script".into()),
                ..page_of(10, 0)
            },
        ];
        for q in bad {
            assert_eq!(
                query(&db, &q).unwrap_err().code,
                ErrorCode::ValidationFailed
            );
        }

        let parse = |v: Value| serde_json::from_value::<ResourceQuery>(v);
        assert!(parse(json!({ "limit": 1, "offset": 0, "sort": "title-asc" })).is_ok());
        assert!(parse(json!({ "limit": 1, "offset": 0, "sort": "id; DROP" })).is_err());
        assert!(parse(json!({ "limit": 1, "offset": 0, "grade": 7 })).is_err());
        assert!(parse(json!({ "limit": -1, "offset": 0 })).is_err());
    }

    #[test]
    fn create_never_replaces_an_existing_resource() {
        let db = db();
        let original = quiz("r1", "Original", "2026-01-01T00:00:00.000Z");
        assert!(create(&db, &original).unwrap());
        assert!(!create(&db, &quiz("r1", "Other", "2026-02-01T00:00:00.000Z")).unwrap());
        assert_eq!(get(&db, "r1").unwrap(), Some(original));
        let invalid = Resource {
            id: "../x".into(),
            ..quiz("r2", "Q", "2026-01-01T00:00:00.000Z")
        };
        assert!(create(&db, &invalid).is_err());
    }

    #[test]
    fn deletes_by_id() {
        let db = db();
        save(&db, &quiz("r1", "Quiz", "2026-01-01T00:00:00.000Z")).unwrap();
        assert!(delete(&db, "r1").unwrap());
        assert!(!delete(&db, "r1").unwrap());
        assert_eq!(get(&db, "r1").unwrap(), None);
    }

    #[test]
    fn rejects_invalid_resources_without_writing() {
        let db = db();
        let base = quiz("r1", "Quiz", "2026-01-01T00:00:00.000Z");
        let cases = [
            Resource {
                id: "".into(),
                ..base.clone()
            },
            Resource {
                id: "../etc".into(),
                ..base.clone()
            },
            Resource {
                kind: "script".into(),
                ..base.clone()
            },
            Resource {
                title: "  ".into(),
                ..base.clone()
            },
            Resource {
                content: json!("text"),
                ..base.clone()
            },
            Resource {
                metadata: json!([]),
                ..base.clone()
            },
            Resource {
                metadata: json!({ "subject": "S" }),
                ..base.clone()
            },
            Resource {
                content: json!({ "x": "a".repeat(MAX_DOCUMENT_BYTES) }),
                ..base.clone()
            },
        ];
        for resource in cases {
            assert_eq!(
                save(&db, &resource).unwrap_err().code,
                ErrorCode::ValidationFailed
            );
        }
        assert!(list(&db, 10, 0).unwrap().is_empty());
    }

    #[test]
    fn treats_text_as_data_not_sql() {
        let db = db();
        let hostile = "x'); DROP TABLE resources; --";
        save(&db, &quiz("r1", hostile, "2026-01-01T00:00:00.000Z")).unwrap();
        assert_eq!(list(&db, 10, 0).unwrap()[0].title, hostile);
    }

    #[test]
    fn reports_damaged_stored_json() {
        let db = db();
        save(&db, &quiz("r1", "Quiz", "2026-01-01T00:00:00.000Z")).unwrap();
        db.with(|c| {
            Ok(c.execute(
                "UPDATE resources SET content = '{broken' WHERE id = 'r1'",
                [],
            )?)
        })
        .unwrap();
        assert_eq!(get(&db, "r1").unwrap_err().code, ErrorCode::StorageFailed);
    }
}
