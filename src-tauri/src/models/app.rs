use serde::Serialize;

/// Host and application details returned by the `get_app_info` command.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub tauri_version: String,
    pub hostname: String,
    pub os_name: String,
    pub kernel_version: String,
    pub architecture: String,
    pub uptime_seconds: u64,
    pub backend_started_at_unix: u64,
    pub log_directory: Option<String>,
}

/// Coarse backend health classification.
///
/// All three levels are part of the IPC contract consumed by the frontend.
/// The Milestone 1 backend only reports `Ok`; later milestones construct
/// `Degraded` and `Unhealthy` when subsystems fail.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
#[allow(dead_code)]
pub enum HealthLevel {
    Ok,
    Degraded,
    Unhealthy,
}

/// Result of the `get_health` command.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthStatus {
    pub status: HealthLevel,
    pub backend_uptime_seconds: u64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_info_uses_camel_case_field_names() {
        let info = AppInfo {
            name: "SysWatch".into(),
            version: "0.1.0".into(),
            tauri_version: "2.13.1".into(),
            hostname: "workstation".into(),
            os_name: "Arch Linux".into(),
            kernel_version: "6.18.0-arch".into(),
            architecture: "x86_64".into(),
            uptime_seconds: 42,
            backend_started_at_unix: 1_700_000_000,
            log_directory: None,
        };

        let value = serde_json::to_value(&info).expect("serialises");

        assert_eq!(value["tauriVersion"], "2.13.1");
        assert_eq!(value["osName"], "Arch Linux");
        assert_eq!(value["kernelVersion"], "6.18.0-arch");
        assert_eq!(value["uptimeSeconds"], 42);
        assert_eq!(value["backendStartedAtUnix"], 1_700_000_000u64);
        assert!(value["logDirectory"].is_null());
    }

    #[test]
    fn health_status_serializes_lowercase_level() {
        let health = HealthStatus {
            status: HealthLevel::Ok,
            backend_uptime_seconds: 7,
        };

        let value = serde_json::to_value(&health).expect("serialises");

        assert_eq!(value["status"], "ok");
        assert_eq!(value["backendUptimeSeconds"], 7);
    }
}
