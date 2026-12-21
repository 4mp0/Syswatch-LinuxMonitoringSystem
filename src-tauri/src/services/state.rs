use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use crate::config::AppConfig;
use crate::monitoring::Monitor;
use crate::networking::NetworkMonitor;
use crate::services::logging::LoggingGuard;

/// Shared application state managed by Tauri and injected into commands.
pub struct AppState {
    started_at: Instant,
    started_at_unix: u64,
    log_directory: Option<PathBuf>,
    monitor: Arc<Monitor>,
    network_monitor: Arc<NetworkMonitor>,
    /// Owns the tracing file writer; never read after construction.
    _logging_guard: Mutex<Option<LoggingGuard>>,
}

impl AppState {
    pub fn new(
        config: AppConfig,
        logging_guard: LoggingGuard,
        monitor: Arc<Monitor>,
        network_monitor: Arc<NetworkMonitor>,
    ) -> Self {
        let started_at = Instant::now();
        let started_at_unix = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_secs())
            .unwrap_or(0);

        // `config` is consumed here; runtime settings persistence arrives with
        // Milestone 6 and will be held in this state when needed.
        let log_directory = logging_guard
            .file_logging_enabled()
            .then(|| config.log_dir.clone());

        Self {
            started_at,
            started_at_unix,
            log_directory,
            monitor,
            network_monitor,
            _logging_guard: Mutex::new(Some(logging_guard)),
        }
    }

    /// Whole seconds elapsed since the backend started.
    pub fn backend_uptime_seconds(&self) -> u64 {
        self.started_at.elapsed().as_secs()
    }

    /// Unix timestamp in seconds when the backend started.
    pub fn started_at_unix(&self) -> u64 {
        self.started_at_unix
    }

    /// Directory receiving rolling log files, if file logging is active.
    pub fn log_directory(&self) -> Option<&Path> {
        self.log_directory.as_deref()
    }

    /// Shared system monitoring state and collectors.
    pub fn monitor(&self) -> &Monitor {
        &self.monitor
    }

    /// Shared network monitoring state and collector.
    pub fn network_monitor(&self) -> &NetworkMonitor {
        &self.network_monitor
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::logging;

    #[test]
    fn exposes_startup_metadata() {
        let fallback =
            std::env::temp_dir().join(format!("syswatch-state-test-{}", std::process::id()));
        let config = AppConfig::resolve("info".into(), None, None, None, fallback.clone());
        let expected_log_dir = config.log_dir.clone();

        let guard = logging::init(&config);
        let state = AppState::new(
            config,
            guard,
            Arc::new(Monitor::new()),
            Arc::new(NetworkMonitor::new()),
        );

        assert!(state.started_at_unix() > 0);
        let first = state.backend_uptime_seconds();
        let second = state.backend_uptime_seconds();
        assert!(second >= first, "backend uptime must be monotonic");
        assert_eq!(state.log_directory(), Some(expected_log_dir.as_path()));

        let _ = std::fs::remove_dir_all(&fallback);
    }
}
