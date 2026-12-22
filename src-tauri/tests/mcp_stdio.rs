//! Starts the real `teachflow-ai --mcp` binary with a temp data folder and
//! talks to it with raw MCP (JSON-RPC) lines over stdio, as an agent app
//! would.

use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::time::Duration;

fn temp_dir() -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "teachflow-mcp-it-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn quiz_arguments(question_count: usize) -> Value {
    let questions: Vec<Value> = (0..question_count)
        .map(|i| {
            json!({
                "type": "true-false",
                "prompt": format!("Statement {}", i + 1),
                "answer": i % 2 == 0,
                "explanation": null
            })
        })
        .collect();
    json!({
        "input": {
            "subject": "Science",
            "topic": "Photosynthesis",
            "educationLevel": "lower-secondary",
            "grade": 8,
            "questionCount": 2,
            "questionTypes": ["true-false"],
            "difficulty": "easy",
            "outputLanguage": "en"
        },
        "quiz": { "title": "Plants and light", "questions": questions }
    })
}

/// Starts `teachflow-ai --mcp` on `data_dir`, sends `messages` one by one
/// (waiting for each request's answer) and returns the answers by id once the
/// server has exited cleanly after stdin closed.
fn exchange(data_dir: &Path, messages: &[Value]) -> HashMap<i64, Value> {
    let mut child = Command::new(env!("CARGO_BIN_EXE_teachflow-ai"))
        .arg("--mcp")
        .env("TEACHFLOW_DATA_DIR", data_dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .expect("start teachflow-ai --mcp");

    // Read answers on a thread so a hung server fails the test instead of
    // blocking it forever. Every stdout line must be a JSON-RPC message.
    let stdout = child.stdout.take().unwrap();
    let (sender, receiver) = mpsc::channel::<Value>();
    std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines() {
            let Ok(line) = line else { break };
            let message: Value = serde_json::from_str(&line)
                .unwrap_or_else(|_| panic!("stdout carried a non-JSON line: {line}"));
            if sender.send(message).is_err() {
                break;
            }
        }
    });

    let mut stdin = child.stdin.take().unwrap();
    let mut responses = HashMap::new();
    for message in messages {
        writeln!(stdin, "{message}").unwrap();
        stdin.flush().unwrap();
        if let Some(id) = message.get("id").and_then(Value::as_i64) {
            loop {
                let response = receiver
                    .recv_timeout(Duration::from_secs(30))
                    .expect("no answer from the MCP server");
                if let Some(got) = response.get("id").and_then(Value::as_i64) {
                    responses.insert(got, response);
                    if got == id {
                        break;
                    }
                }
            }
        }
    }
    drop(stdin);
    let status = child.wait().unwrap();
    assert!(status.success(), "server exited with {status}");
    responses
}

fn origin_label(data_dir: &Path, id: &str) -> Value {
    let db = teachflow_ai_lib::db::Database::open(&data_dir.join("teachflow.sqlite3")).unwrap();
    let resource = teachflow_ai_lib::db::resources::get(&db, id)
        .unwrap()
        .expect("the resource is in the app's database");
    resource.metadata["origin"]["provider"]["label"].clone()
}

#[test]
fn an_mcp_client_can_save_and_list_a_quiz() {
    let data_dir = temp_dir();
    let responses = exchange(
        &data_dir,
        &[
            json!({
                "jsonrpc": "2.0", "id": 1, "method": "initialize",
                "params": {
                    "protocolVersion": "2025-06-18",
                    "capabilities": {},
                    "clientInfo": { "name": "integration-test", "version": "1.0" }
                }
            }),
            json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }),
            json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/list" }),
            json!({
                "jsonrpc": "2.0", "id": 3, "method": "tools/call",
                "params": { "name": "save_quiz", "arguments": quiz_arguments(2) }
            }),
            json!({
                "jsonrpc": "2.0", "id": 4, "method": "tools/call",
                "params": { "name": "save_quiz", "arguments": quiz_arguments(1) }
            }),
            json!({
                "jsonrpc": "2.0", "id": 5, "method": "tools/call",
                "params": { "name": "list_resources", "arguments": {} }
            }),
        ],
    );

    let init = &responses[&1]["result"];
    assert_eq!(init["serverInfo"]["name"], "teachflow");
    assert!(init["instructions"].as_str().unwrap().contains("private"));
    assert!(init["capabilities"]["tools"].is_object());

    let tools: Vec<&str> = responses[&2]["result"]["tools"]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t["name"].as_str().unwrap())
        .collect();
    assert_eq!(tools, ["save_quiz", "list_resources", "get_resource"]);

    let saved = &responses[&3]["result"];
    assert_eq!(saved["isError"], false, "{saved}");
    let id = saved["structuredContent"]["id"]
        .as_str()
        .unwrap()
        .to_owned();
    assert_eq!(saved["structuredContent"]["title"], "Plants and light");

    let rejected = &responses[&4]["result"];
    assert_eq!(rejected["isError"], true);
    assert!(
        rejected["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("Expected 2 questions, got 1.")
    );

    let listed = responses[&5]["result"]["structuredContent"]["resources"]
        .as_array()
        .unwrap();
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0]["id"], id.as_str());

    // The app's database now holds it, with the MCP client as its origin.
    assert_eq!(origin_label(&data_dir, &id), "integration-test");
    std::fs::remove_dir_all(&data_dir).unwrap();
}

/// Protocol 2026-07-28 has no `initialize`: each request carries the
/// protocol version and client info in `_meta` (current Claude Code does this).
#[test]
fn a_client_without_a_handshake_is_named_from_request_meta() {
    let data_dir = temp_dir();
    let meta = json!({
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { "name": "stateless-test", "version": "1.0" },
        "io.modelcontextprotocol/clientCapabilities": {}
    });
    let responses = exchange(
        &data_dir,
        &[json!({
            "jsonrpc": "2.0", "id": 1, "method": "tools/call",
            "params": { "name": "save_quiz", "arguments": quiz_arguments(2), "_meta": meta }
        })],
    );
    let saved = &responses[&1]["result"];
    assert_eq!(saved["isError"], false, "{}", responses[&1]);
    let id = saved["structuredContent"]["id"].as_str().unwrap();
    assert_eq!(origin_label(&data_dir, id), "stateless-test");
    std::fs::remove_dir_all(&data_dir).unwrap();
}
