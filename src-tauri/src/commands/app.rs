use tauri::State;

use crate::config::APP_NAME;
use crate::errors::AppResult;
use crate::models::{AppInfo, HealthLevel, HealthStatus};
use crate::services::state::AppState;
use crate::services::system_info;

/// Returns application, host and backend details for the Overview and About views.
///
/// Reads `/proc` and `/etc/os-release`, so it runs off the main thread.
#[tauri::command(async)]
pub fn get_app_info(state: State<'_, AppState>) -> AppResult<AppInfo> {
    let info = AppInfo {
        name: APP_NAME.to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        tauri_version: tauri::VERSION.to_string(),
        hostname: system_info::hostname(),
        os_name: system_info::operating_system(),
        kernel_version: system_info::kernel_version(),
        architecture: std::env::consts::ARCH.to_string(),
        uptime_seconds: system_info::uptime_seconds()?,
        backend_started_at_unix: state.started_at_unix(),
        log_directory: state.log_directory().map(|path| path.display().to_string()),
    };

    // `?` (Debug) escapes control characters in free-form strings so a newline
    // in a hostname cannot forge extra log records.
    tracing::debug!(
        hostname = ?info.hostname,
        kernel = ?info.kernel_version,
        "served app info"
    );

    Ok(info)
}

/// Lightweight liveness check used by the frontend status indicator.
#[tauri::command]
pub fn get_health(state: State<'_, AppState>) -> HealthStatus {
    HealthStatus {
        status: HealthLevel::Ok,
        backend_uptime_seconds: state.backend_uptime_seconds(),
    }
}
