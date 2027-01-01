mod commands;
mod config;
mod database;
mod diagnostics;
mod errors;
mod guardian;
mod models;
mod monitoring;
mod networking;
mod security;
mod services;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WindowEvent};

use std::sync::Arc;

use config::AppConfig;
use models::{AppSettings, GuardianSettings};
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
            commands::update::check_for_updates,
            commands::analytics::get_alerts,
            commands::analytics::get_analytics_history,
            commands::analytics::acknowledge_alert_command,
            commands::analytics::get_analytics_settings,
            commands::analytics::save_analytics_settings,
            commands::guardian::get_guardian_status,
            commands::guardian::get_guardian_settings,
            commands::guardian::save_guardian_settings,
            commands::guardian::preview_guardian_voice,
            commands::guardian::stop_guardian_culprit,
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
            // Initialize the local database before the window/collectors can issue
            // analytics IPC calls, avoiding a first-launch race with page loading.
            match tauri::async_runtime::block_on(database::init_database(&data_dir)) {
                Ok(pool) => {
                    if let Err(error) = app.state::<AppState>().set_database(pool.clone()) {
                        tracing::error!(error, "failed to install SQLite pool in app state");
                    } else {
                        match tauri::async_runtime::block_on(database::get_setting(
                            &pool,
                            "analytics.settings",
                        )) {
                            Ok(Some(value)) => match AppSettings::try_from_saved_json(&value) {
                                Some(settings) => {
                                    if let Err(error) =
                                        app.state::<AppState>().set_analytics_settings(settings)
                                    {
                                        tracing::warn!(
                                            error,
                                            "failed to apply saved analytics settings"
                                        );
                                    }
                                }
                                None => tracing::warn!(
                                    "saved analytics settings are invalid; using defaults"
                                ),
                            },
                            Ok(None) => {}
                            Err(error) => tracing::warn!(
                                error = ?error,
                                "failed to load saved analytics settings; using defaults"
                            ),
                        }
                        match tauri::async_runtime::block_on(database::get_setting(
                            &pool,
                            "guardian.settings",
                        )) {
                            Ok(Some(value)) => {
                                match GuardianSettings::try_from_saved_json(&value) {
                                    Some(settings) => {
                                        if let Err(error) = app
                                            .state::<AppState>()
                                            .guardian()
                                            .set_settings(settings)
                                        {
                                            tracing::warn!(
                                                error = %error,
                                                "failed to apply saved RAM guardian settings"
                                            );
                                        }
                                    }
                                    None => tracing::warn!(
                                        "saved RAM guardian settings are invalid; using defaults"
                                    ),
                                }
                            }
                            Ok(None) => {}
                            Err(error) => tracing::warn!(
                                error = ?error,
                                "failed to load saved RAM guardian settings; using defaults"
                            ),
                        }
                    }
                }
                Err(error) => {
                    tracing::error!(error = ?error, "failed to initialize SQLite database");
                }
            }
            guardian::spawn_guardian(app.handle().clone(), Arc::clone(&monitor));
            spawn_collector(app.handle().clone(), monitor);
            networking::spawn_collector(app.handle().clone(), network_monitor);
            configure_tray(app);
            tracing::info!("SysWatch window setup complete");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running SysWatch");
}

fn configure_tray(app: &mut tauri::App) {
    let show_item = match MenuItem::with_id(app, "show", "Show SysWatch", true, None::<&str>) {
        Ok(item) => item,
        Err(error) => {
            tracing::warn!(error = %error, "failed to create tray show menu item; keeping app open");
            return;
        }
    };
    let quit_item = match MenuItem::with_id(app, "quit", "Quit SysWatch", true, None::<&str>) {
        Ok(item) => item,
        Err(error) => {
            tracing::warn!(error = %error, "failed to create tray quit menu item; keeping app open");
            return;
        }
    };
    let menu = match Menu::with_items(app, &[&show_item, &quit_item]) {
        Ok(menu) => menu,
        Err(error) => {
            tracing::warn!(error = %error, "failed to create tray menu; keeping app open");
            return;
        }
    };
    let mut builder = TrayIconBuilder::with_id("syswatch-tray")
        .menu(&menu)
        .tooltip("SysWatch — Linux system monitor")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "quit" => {
                tracing::info!("quitting SysWatch from tray menu");
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    match builder.build(app) {
        Ok(_) => {
            tracing::info!("system tray initialized");
            if let Some(window) = app.get_webview_window("main") {
                let window_for_event = window.clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = window_for_event.hide();
                    }
                });
            }
        }
        Err(error) => {
            tracing::warn!(
                error = %error,
                "failed to create system tray; closing the window will exit normally"
            );
        }
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}
