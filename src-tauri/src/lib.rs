mod agents;
mod ai;
mod commands;
pub mod db;
mod device;
pub mod error;
pub mod mcp;
mod net;
pub mod quiz;
mod runs;
mod time;

use tauri::Manager;

/// File name of the local database inside the app data directory.
const DATABASE_FILE: &str = "teachflow.sqlite3";
/// Tauri's `identifier`: the app data directory's name.
const APP_IDENTIFIER: &str = "com.teachflow.ai";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let database = db::Database::open(&dir.join(DATABASE_FILE))?;
            app.manage(database);
            app.manage(ai::http::HttpClient::new()?);
            app.manage(runs::RunRegistry::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_preferences,
            commands::save_preferences,
            commands::save_resource,
            commands::get_resource,
            commands::list_resources,
            commands::query_resources,
            commands::delete_resource,
            commands::save_provider,
            commands::get_provider,
            commands::list_providers,
            commands::delete_provider_config,
            commands::set_provider_credential,
            commands::delete_provider_credential,
            commands::execute_ai_request,
            commands::cancel_run,
            commands::test_provider_connection,
            commands::list_ollama_models,
            commands::list_agents,
            commands::save_agent_settings,
            commands::run_agent,
            commands::sign_in_agent,
            commands::get_mcp_launch_info,
            commands::get_device_info,
            commands::get_local_software,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
