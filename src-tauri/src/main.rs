// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::process::ExitCode;

fn main() -> ExitCode {
    // `teachflow-ai --mcp`: the MCP server over stdio, with no window.
    if std::env::args_os().nth(1).is_some_and(|arg| arg == "--mcp") {
        return teachflow_ai_lib::mcp::serve_stdio();
    }
    teachflow_ai_lib::run();
    ExitCode::SUCCESS
}
