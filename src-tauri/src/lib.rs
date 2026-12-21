mod commands;
mod config;
mod errors;
mod models;
mod monitoring;
mod services;

use std::sync::Arc;

use config::AppConfig;
use monitoring::{spawn_collector, Monitor};
use services::{logging, state::AppState};

/// Starts the SysWatch desktop application.
pub fn run() {
    let config = AppConfig::load();
    let logging_guard = logging::init(&config);
    let data_dir = config.data_dir.clone();

    tracing::info!(
        version = env!("CARGO_PKG_VERSION"),
        tauri_version = tauri::VERSION,
        log_dir = ?config.log_dir,
        data_dir = ?data_dir,
        "starting SysWatch backend"
    );

    let monitor = Arc::new(Monitor::new());
    let state = AppState::new(config, logging_guard, Arc::clone(&monitor));

    tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            commands::app::get_app_info,
            commands::app::get_health,
            commands::system::get_system_metrics,
            commands::system::get_metrics_history,
            commands::system::get_processes,
            commands::system::refresh_disks,
        ])
        .setup(move |app| {
            // Create the data directory now; Milestone 6 stores the SQLite
            // database here. A failure is non-fatal at this stage.
            if let Err(error) = std::fs::create_dir_all(&data_dir) {
                tracing::warn!(
                    error = ?error,
                    path = ?data_dir,
                    "could not create application data directory"
                );
            }
            spawn_collector(app.handle().clone(), monitor);
            tracing::info!("SysWatch window setup complete");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running SysWatch");
}
