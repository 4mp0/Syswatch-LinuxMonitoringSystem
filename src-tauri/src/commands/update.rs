use crate::services::update::{check_github_update, UpdateInfo};

#[tauri::command(async)]
pub async fn check_for_updates() -> UpdateInfo {
    check_github_update().await.unwrap_or(UpdateInfo {
        current_version: env!("CARGO_PKG_VERSION").to_string(),
        latest_version: env!("CARGO_PKG_VERSION").to_string(),
        update_available: false,
        release_url: "https://github.com/4mp0/LinuxMonitoringSystem/releases".to_string(),
    })
}
