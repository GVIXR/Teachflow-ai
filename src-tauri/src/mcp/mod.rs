//! TeachFlow's MCP server. `teachflow-ai --mcp` speaks the Model Context
//! Protocol over stdio, with no window and no Tauri, so agent apps the
//! teacher already uses (Claude Desktop, Claude Code, the Codex app,
//! Antigravity) can save quizzes to My Resources and read them back.
//!
//! It opens the same SQLite file as the app. Everything an MCP client sends
//! is untrusted: quizzes go through the same checks as the app's own
//! (`crate::quiz::validate`), and a save never replaces an existing resource.
//! Nothing but protocol messages is written to stdout.

use crate::db::{self, Database, resources::Resource};
use crate::quiz::validate::{self, QuizInput};
use rmcp::model::{
    CallToolRequestParams, CallToolResponse, CallToolResult, ContentBlock, Implementation,
    InitializeResult, ListToolsResult, PaginatedRequestParams, ServerCapabilities, ServerConfig,
    Tool, ToolAnnotations,
};
use rmcp::service::RequestContext;
use rmcp::{ErrorData as McpError, RoleServer, ServerHandler, ServiceExt};
use serde_json::{Map, Value, json};
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

const INSTRUCTIONS: &str = "TeachFlow AI is a desktop workspace where a teacher keeps the \
teaching material they make (My Resources). Use save_quiz to store a quiz you made for the \
teacher: send the request (input) and the quiz. The quiz must match the schema exactly and have \
exactly input.questionCount questions of the listed input.questionTypes; TeachFlow checks both \
and tells you what to fix. Use list_resources and get_resource to read saved material. \
Resources are the teacher's private data: use them only for what the teacher asks, and never \
send them anywhere else without the teacher's say-so.";

const DEFAULT_CLIENT_LABEL: &str = "MCP client";
const MAX_CLIENT_LABEL: usize = 60;
const DEFAULT_PAGE: i64 = 20;
const MAX_PAGE: i64 = 50;

/// The database file the app uses: `<data dir>/com.teachflow.ai/teachflow.sqlite3`
/// (Tauri's app data dir). Debug builds honour `TEACHFLOW_DATA_DIR`, so tests
/// can use a temp folder.
pub fn database_path() -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    if let Some(dir) = std::env::var_os("TEACHFLOW_DATA_DIR") {
        return Some(PathBuf::from(dir).join(crate::DATABASE_FILE));
    }
    Some(
        dirs::data_dir()?
            .join(crate::APP_IDENTIFIER)
            .join(crate::DATABASE_FILE),
    )
}

/// Runs the server until the client closes stdin. Returns the exit code.
pub fn serve_stdio() -> std::process::ExitCode {
    use std::process::ExitCode;
    // Messages here go to stderr, which MCP clients show in their logs.
    let Some(path) = database_path() else {
        eprintln!("teachflow --mcp: cannot find the app data folder.");
        return ExitCode::FAILURE;
    };
    if let Some(dir) = path.parent()
        && std::fs::create_dir_all(dir).is_err()
    {
        eprintln!("teachflow --mcp: cannot create the app data folder.");
        return ExitCode::FAILURE;
    }
    let database = match Database::open(&path) {
        Ok(database) => database,
        Err(error) => {
            eprintln!(
                "teachflow --mcp: cannot open the database: {}",
                error.message
            );
            return ExitCode::FAILURE;
        }
    };
    let runtime = match tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(_) => {
            eprintln!("teachflow --mcp: cannot start.");
            return ExitCode::FAILURE;
        }
    };
    runtime.block_on(async {
        let server = TeachFlowMcp { db: database };
        match server.serve(rmcp::transport::stdio()).await {
            Ok(running) => {
                let _ = running.waiting().await;
                ExitCode::SUCCESS
            }
            Err(_) => {
                eprintln!("teachflow --mcp: the client did not complete the MCP handshake.");
                ExitCode::FAILURE
            }
        }
    })
}

#[derive(Clone)]
pub struct TeachFlowMcp {
    db: Database,
}

fn object(value: Value) -> Arc<Map<String, Value>> {
    match value {
        Value::Object(map) => Arc::new(map),
        _ => Arc::new(Map::new()),
    }
}

fn quiz_input_schema() -> Value {
    json!({
        "type": "object",
        "description": "The quiz request, as in TeachFlow's Quiz Generator form.",
        "properties": {
            "subject": { "type": "string", "maxLength": validate::SUBJECT_MAX_LENGTH },
            "topic": { "type": "string", "maxLength": validate::TOPIC_MAX_LENGTH },
            "educationLevel": {
                "type": "string",
                "enum": validate::EDUCATION_LEVELS,
                "description": "primary = grades 1-6, lower-secondary = 7-9, upper-secondary and vocational = 10-12."
            },
            "grade": { "type": "integer", "minimum": 1, "maximum": 12 },
            "questionCount": {
                "type": "integer",
                "minimum": validate::MIN_QUESTIONS,
                "maximum": validate::MAX_QUESTIONS
            },
            "questionTypes": {
                "type": "array",
                "items": { "type": "string", "enum": validate::QUESTION_TYPES },
                "minItems": 1,
                "uniqueItems": true
            },
            "difficulty": { "type": "string", "enum": validate::DIFFICULTIES },
            "outputLanguage": {
                "type": "string",
                "enum": validate::OUTPUT_LANGUAGES,
                "description": "Language the quiz is written in (en = English, id = Indonesian)."
            },
            "learningObjectives": {
                "type": "array",
                "items": { "type": "string", "maxLength": validate::LEARNING_OBJECTIVE_MAX_LENGTH },
                "maxItems": validate::MAX_LEARNING_OBJECTIVES
            }
        },
        "required": [
            "subject", "topic", "educationLevel", "grade", "questionCount",
            "questionTypes", "difficulty", "outputLanguage"
        ]
    })
}

pub fn tools() -> Vec<Tool> {
    let quiz_schema: Value =
        serde_json::from_str(crate::agents::run::OutputSchema::Quiz.json()).unwrap_or(json!({}));
    let save_quiz = Tool::new(
        "save_quiz",
        "Save a quiz to the teacher's My Resources in TeachFlow. Send the request (input) and \
         the quiz; both are checked and any problem is reported so you can fix it and retry. \
         Returns the new resource's id and title.",
        object(json!({
            "type": "object",
            "properties": { "input": quiz_input_schema(), "quiz": quiz_schema },
            "required": ["input", "quiz"]
        })),
    )
    .with_title("Save quiz")
    .with_annotations(
        ToolAnnotations::with_title("Save quiz")
            .read_only(false)
            .destructive(false)
            .idempotent(false)
            .open_world(false),
    );
    let list_resources = Tool::new(
        "list_resources",
        "List the teacher's saved resources, most recently changed first: id, kind, title, \
         subject, language and dates.",
        object(json!({
            "type": "object",
            "properties": {
                "limit": { "type": "integer", "minimum": 1, "maximum": MAX_PAGE, "default": DEFAULT_PAGE },
                "offset": { "type": "integer", "minimum": 0, "default": 0 }
            }
        })),
    )
    .with_title("List resources")
    .with_annotations(
        ToolAnnotations::with_title("List resources")
            .read_only(true)
            .open_world(false),
    );
    let get_resource = Tool::new(
        "get_resource",
        "Read one saved resource (for example a quiz) by its id.",
        object(json!({
            "type": "object",
            "properties": { "id": { "type": "string", "maxLength": 64 } },
            "required": ["id"]
        })),
    )
    .with_title("Get resource")
    .with_annotations(
        ToolAnnotations::with_title("Get resource")
            .read_only(true)
            .open_world(false),
    );
    vec![save_quiz, list_resources, get_resource]
}

/// The client's self-reported name, cleaned, for the resource's origin.
pub(crate) fn client_label(name: Option<&str>) -> String {
    let cleaned: String = name
        .unwrap_or("")
        .chars()
        .filter(|c| !c.is_control())
        .collect::<String>()
        .trim()
        .chars()
        .take(MAX_CLIENT_LABEL)
        .collect();
    let cleaned = cleaned.trim().to_owned();
    if cleaned.is_empty() {
        DEFAULT_CLIENT_LABEL.to_owned()
    } else {
        cleaned
    }
}

/// `mcp-<unix-ms>-<counter>`.
fn next_id() -> String {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    format!(
        "mcp-{}-{}",
        crate::time::now_ms(),
        COUNTER.fetch_add(1, Ordering::Relaxed)
    )
}

/// Builds the resource like `createQuizResource` in `src/domain/resources.ts`.
fn quiz_resource(id: &str, now: &str, input: &QuizInput, quiz: Value, client: &str) -> Resource {
    let title = quiz["title"].as_str().unwrap_or_default().to_owned();
    Resource {
        id: id.to_owned(),
        kind: "quiz".into(),
        title,
        content: quiz,
        metadata: json!({
            "createdAt": now,
            "updatedAt": now,
            "language": input.output_language,
            "subject": input.subject,
            "topic": input.topic,
            "educationLevel": input.education_level,
            "grade": input.grade,
            "tags": [],
            "origin": {
                "workflowId": "quiz-generator",
                "workflowVersion": 1,
                "executionId": format!("mcp-{id}"),
                "provider": {
                    "providerId": "mcp",
                    "label": client,
                    "kind": "cloud",
                    "model": "unknown"
                }
            }
        }),
    }
}

/// `save_quiz`: checks the request and quiz, then stores a new resource.
pub(crate) fn save_quiz(
    db: &Database,
    args: &Map<String, Value>,
    client: &str,
    now: &str,
) -> Result<Value, String> {
    let input = validate::validate_quiz_input(args.get("input").unwrap_or(&Value::Null)).map_err(
        |errors| {
            format!(
                "The quiz request (input) is not valid:\n{}",
                validate::describe(&errors)
            )
        },
    )?;
    let quiz = validate::validate_quiz(args.get("quiz").unwrap_or(&Value::Null), Some(&input))
        .map_err(|problem| format!("The quiz is not valid: {problem}"))?;
    for _ in 0..8 {
        let id = next_id();
        let resource = quiz_resource(&id, now, &input, quiz.clone(), client);
        match db::resources::create(db, &resource) {
            Ok(true) => return Ok(json!({ "id": id, "title": resource.title })),
            Ok(false) => continue,
            Err(error) => return Err(format!("The quiz could not be saved: {}", error.message)),
        }
    }
    Err("The quiz could not be saved: no free resource id.".into())
}

/// An optional whole number within `min..=max`.
fn page_number(
    args: &Map<String, Value>,
    key: &str,
    default: i64,
    min: i64,
    max: i64,
) -> Result<i64, String> {
    match args.get(key) {
        None | Some(Value::Null) => Ok(default),
        Some(value) => value
            .as_i64()
            .filter(|n| (min..=max).contains(n))
            .ok_or_else(|| format!("{key} must be a whole number from {min} to {max}.")),
    }
}

/// `list_resources`: summaries, newest first.
pub(crate) fn list_resources(db: &Database, args: &Map<String, Value>) -> Result<Value, String> {
    let limit = page_number(args, "limit", DEFAULT_PAGE, 1, MAX_PAGE)?;
    let offset = page_number(args, "offset", 0, 0, i64::from(u32::MAX))?;
    let resources = db::resources::list(db, limit as u32, offset as u32)
        .map_err(|error| format!("Could not read resources: {}", error.message))?;
    Ok(json!({ "resources": resources }))
}

/// `get_resource`: one resource by id.
pub(crate) fn get_resource(db: &Database, args: &Map<String, Value>) -> Result<Value, String> {
    let Some(id) = args.get("id").and_then(Value::as_str) else {
        return Err("id is required.".into());
    };
    match db::resources::get(db, id) {
        Ok(Some(resource)) => Ok(json!({ "resource": resource })),
        Ok(None) => Err("No resource has this id. Use list_resources to find one.".into()),
        Err(error) => Err(error.message),
    }
}

impl ServerHandler for TeachFlowMcp {
    fn get_info(&self) -> ServerConfig {
        InitializeResult::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(
                Implementation::new("teachflow", env!("CARGO_PKG_VERSION"))
                    .with_title("TeachFlow AI"),
            )
            .with_instructions(INSTRUCTIONS)
    }

    async fn list_tools(
        &self,
        _request: Option<PaginatedRequestParams>,
        _context: RequestContext<RoleServer>,
    ) -> Result<ListToolsResult, McpError> {
        Ok(ListToolsResult::with_all_items(tools()))
    }

    async fn call_tool(
        &self,
        request: CallToolRequestParams,
        context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, McpError> {
        let args = request.arguments.unwrap_or_default();
        let name = request.name.to_string();
        if !matches!(
            name.as_str(),
            "save_quiz" | "list_resources" | "get_resource"
        ) {
            return Err(McpError::invalid_params("Unknown tool.", None));
        }
        // Clients on protocol 2026-07-28 send their name with every request
        // (`_meta`); older ones sent it once, in `initialize`.
        let request_client = context.meta.client_info().map(|info| info.name);
        let session_client = context
            .peer
            .peer_info()
            .map(|info| info.client_info.name.clone());
        let client = client_label(request_client.or(session_client).as_deref());
        let db = self.db.clone();
        // SQLite is synchronous: keep it off the async thread.
        let outcome = tokio::task::spawn_blocking(move || match name.as_str() {
            "save_quiz" => save_quiz(&db, &args, &client, &crate::time::now_iso()),
            "list_resources" => list_resources(&db, &args),
            _ => get_resource(&db, &args),
        })
        .await
        .unwrap_or_else(|_| Err("The tool stopped unexpectedly.".into()));
        Ok(match outcome {
            Ok(value) => CallToolResult::structured(value),
            Err(message) => CallToolResult::error(vec![ContentBlock::text(message)]),
        }
        .into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Database {
        Database::open_in_memory().unwrap()
    }

    fn args(value: Value) -> Map<String, Value> {
        value.as_object().unwrap().clone()
    }

    fn request() -> Value {
        json!({
            "subject": "Science",
            "topic": "Photosynthesis",
            "educationLevel": "lower-secondary",
            "grade": 7,
            "questionCount": 2,
            "questionTypes": ["multiple-choice", "true-false"],
            "difficulty": "medium",
            "outputLanguage": "en"
        })
    }

    fn quiz() -> Value {
        json!({
            "title": " Photosynthesis ",
            "questions": [
                {
                    "type": "multiple-choice",
                    "prompt": "Which gas do plants take in?",
                    "options": ["Oxygen", "Carbon dioxide"],
                    "correctOption": 1,
                    "explanation": null
                },
                { "type": "true-false", "prompt": "Plants make oxygen.", "answer": true, "explanation": null }
            ]
        })
    }

    #[test]
    fn saves_a_quiz_as_a_resource_the_app_can_read() {
        let db = db();
        let saved = save_quiz(
            &db,
            &args(json!({ "input": request(), "quiz": quiz() })),
            "Claude Code",
            "2026-12-22T10:00:00.000Z",
        )
        .unwrap();
        let id = saved["id"].as_str().unwrap();
        assert!(id.starts_with("mcp-"));
        assert_eq!(saved["title"], "Photosynthesis");

        let resource = db::resources::get(&db, id).unwrap().unwrap();
        assert_eq!(resource.kind, "quiz");
        assert_eq!(resource.title, "Photosynthesis");
        // Cleaned: null explanations dropped, title trimmed.
        assert!(
            resource.content["questions"][0]
                .get("explanation")
                .is_none()
        );
        let meta = &resource.metadata;
        assert_eq!(meta["createdAt"], "2026-12-22T10:00:00.000Z");
        assert_eq!(meta["language"], "en");
        assert_eq!(meta["educationLevel"], "lower-secondary");
        assert_eq!(meta["grade"], 7);
        assert_eq!(meta["tags"], json!([]));
        assert_eq!(
            meta["origin"],
            json!({
                "workflowId": "quiz-generator",
                "workflowVersion": 1,
                "executionId": format!("mcp-{id}"),
                "provider": {
                    "providerId": "mcp",
                    "label": "Claude Code",
                    "kind": "cloud",
                    "model": "unknown"
                }
            })
        );
    }

    /// The resource `save_quiz` builds is pinned by a fixture that the
    /// frontend's `parseResource` must accept (src/domain/mcp-resource.test.ts),
    /// so My Resources can list and open it.
    #[test]
    fn the_saved_resource_matches_the_frontend_fixture() {
        let input = validate::validate_quiz_input(&request()).unwrap();
        let quiz = validate::validate_quiz(&quiz(), Some(&input)).unwrap();
        let resource = quiz_resource(
            "mcp-1766397600000-0",
            "2026-12-22T10:00:00.000Z",
            &input,
            quiz,
            "Claude Code",
        );
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures/mcp/quiz-resource.json");
        let fixture: Value = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        assert_eq!(serde_json::to_value(&resource).unwrap(), fixture);
    }

    #[test]
    fn explains_what_is_wrong_with_a_request_or_quiz() {
        let db = db();
        let bad_input = save_quiz(
            &db,
            &args(json!({ "input": { "subject": "Science" }, "quiz": quiz() })),
            "x",
            "t",
        )
        .unwrap_err();
        assert!(bad_input.contains("topic: is required."), "{bad_input}");

        let mut short = quiz();
        short["questions"].as_array_mut().unwrap().pop();
        let wrong_count = save_quiz(
            &db,
            &args(json!({ "input": request(), "quiz": short })),
            "x",
            "t",
        )
        .unwrap_err();
        assert!(
            wrong_count.contains("Expected 2 questions, got 1."),
            "{wrong_count}"
        );

        assert!(save_quiz(&db, &args(json!({})), "x", "t").is_err());
        assert!(db::resources::list(&db, 10, 0).unwrap().is_empty());
    }

    #[test]
    fn lists_and_reads_resources() {
        let db = db();
        for _ in 0..3 {
            save_quiz(
                &db,
                &args(json!({ "input": request(), "quiz": quiz() })),
                "x",
                "2026-12-22T10:00:00.000Z",
            )
            .unwrap();
        }
        let listed = list_resources(&db, &args(json!({}))).unwrap();
        let items = listed["resources"].as_array().unwrap();
        assert_eq!(items.len(), 3);
        let page = list_resources(&db, &args(json!({ "limit": 2, "offset": 2 }))).unwrap();
        assert_eq!(page["resources"].as_array().unwrap().len(), 1);

        let id = items[0]["id"].as_str().unwrap();
        let got = get_resource(&db, &args(json!({ "id": id }))).unwrap();
        assert_eq!(got["resource"]["id"], id);
        assert!(get_resource(&db, &args(json!({ "id": "missing" }))).is_err());
        assert!(get_resource(&db, &args(json!({ "id": "../etc" }))).is_err());
        assert!(get_resource(&db, &args(json!({}))).is_err());
    }

    #[test]
    fn rejects_bad_paging() {
        let db = db();
        for bad in [
            json!({ "limit": 0 }),
            json!({ "limit": 51 }),
            json!({ "limit": "5" }),
            json!({ "offset": -1 }),
        ] {
            assert!(list_resources(&db, &args(bad.clone())).is_err(), "{bad}");
        }
    }

    #[test]
    fn cleans_client_names() {
        assert_eq!(client_label(Some("claude-ai")), "claude-ai");
        assert_eq!(client_label(Some("  \u{1b}[31mEvil\n ")), "[31mEvil");
        assert_eq!(client_label(Some("   ")), DEFAULT_CLIENT_LABEL);
        assert_eq!(client_label(None), DEFAULT_CLIENT_LABEL);
        assert_eq!(client_label(Some(&"x".repeat(100))).chars().count(), 60);
    }

    #[test]
    fn lists_three_tools_with_hints() {
        let tools = tools();
        let names: Vec<&str> = tools.iter().map(|t| t.name.as_ref()).collect();
        assert_eq!(names, ["save_quiz", "list_resources", "get_resource"]);
        let read_only: Vec<bool> = tools
            .iter()
            .map(|t| {
                t.annotations
                    .as_ref()
                    .and_then(|a| a.read_only_hint)
                    .unwrap_or(false)
            })
            .collect();
        assert_eq!(read_only, [false, true, true]);
        let save_schema = tools[0].schema_as_json_value();
        assert_eq!(
            save_schema["properties"]["quiz"]["additionalProperties"],
            false
        );
    }

    /// Tauri puts the app's data in `<data dir>/<identifier>`; the MCP server
    /// must open the same file.
    #[test]
    fn the_data_folder_matches_the_app() {
        let config: Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        assert_eq!(config["identifier"], crate::APP_IDENTIFIER);
        let path = database_path().unwrap();
        assert!(path.ends_with("teachflow.sqlite3"));
    }
}
