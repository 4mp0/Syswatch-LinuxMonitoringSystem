mod commands;
mod config;
mod database;
mod diagnostics;
mod errors;
mod models;
mod monitoring;
mod networking;
mod security;
mod services;

use std::sync::Arc;

use config::AppConfig;
use monitoring::{spawn_collector, Monitor};
use networking::NetworkMonitor;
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
    let network_monitor = Arc::new(NetworkMonitor::new());
    let state = AppState::new(
        config,
        logging_guard,
        Arc::clone(&monitor),
        Arc::clone(&network_monitor),
    );

    tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            commands::app::get_app_info,
            commands::app::get_health,
            commands::system::get_system_metrics,
            commands::system::get_metrics_history,
            commands::system::get_processes,
            commands::system::refresh_disks,
            commands::system::get_sensors,
            commands::network::get_network_metrics,
            commands::network::get_network_history,
            commands::diagnostics::ping_target,
            commands::diagnostics::dns_lookup,
            commands::diagnostics::tcp_test,
            commands::diagnostics::http_check,
            commands::diagnostics::tracepath_target,
            commands::security::list_connections,
            commands::security::list_listening_ports,
            commands::security::list_routing_table,
            commands::security::firewall_status,
            commands::terminal::execute_terminal_command,
            commands::terminal::is_opencode_running,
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
            networking::spawn_collector(app.handle().clone(), network_monitor);
            let db_dir = data_dir.clone();
            tauri::async_runtime::spawn(async move {
                if let Err(e) = database::init_database(&db_dir).await {
                    tracing::error!(error = ?e, "failed to initialize sqlite database in background");
                }
            });
            tracing::info!("SysWatch window setup complete");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running SysWatch");
}
