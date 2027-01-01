use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use sqlx::{Pool, Sqlite};

use crate::config::AppConfig;
use crate::guardian::Guardian;
use crate::models::AppSettings;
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
    guardian: Arc<Guardian>,
    database: Mutex<Option<Pool<Sqlite>>>,
    analytics_settings: RwLock<AppSettings>,
    /// Owns the tracing file writer and its reload handle.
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

        // `config` is consumed here; runtime analytics preferences are held
        // separately and loaded from SQLite during the Tauri setup hook.
        let log_directory = logging_guard
            .file_logging_enabled()
            .then(|| config.log_dir.clone());

        Self {
            started_at,
            started_at_unix,
            log_directory,
            monitor,
            network_monitor,
            guardian: Arc::new(Guardian::new()),
            database: Mutex::new(None),
            analytics_settings: RwLock::new(AppSettings::default()),
            _logging_guard: Mutex::new(Some(logging_guard)),
        }
    }

    /// Set the initialized SQLite pool for persistence commands.
    pub fn set_database(&self, pool: Pool<Sqlite>) -> Result<(), &'static str> {
        let mut database = self.database.lock().map_err(|_| "database lock poisoned")?;
        *database = Some(pool);
        Ok(())
    }

    /// Clone the initialized SQLite pool, if database initialization succeeded.
    pub fn database(&self) -> Result<Pool<Sqlite>, &'static str> {
        self.database
            .lock()
            .map_err(|_| "database lock poisoned")?
            .clone()
            .ok_or("database is not initialized")
    }

    /// Current validated analytics settings used by live collectors.
    pub fn analytics_settings(&self) -> Result<AppSettings, &'static str> {
        self.analytics_settings
            .read()
            .map(|settings| settings.clone())
            .map_err(|_| "analytics settings lock poisoned")
    }

    /// Applies validated preferences to live collectors and the active logger.
    pub fn set_analytics_settings(&self, settings: AppSettings) -> Result<(), String> {
        if !settings.is_valid() {
            return Err("settings values are outside supported ranges".into());
        }

        let logging_guard = self
            ._logging_guard
            .lock()
            .map_err(|_| "logging guard lock poisoned".to_string())?;
        let logging_guard = logging_guard
            .as_ref()
            .ok_or_else(|| "logging guard is unavailable".to_string())?;
        logging_guard.set_log_level(&settings.log_level)?;

        let mut current = self
            .analytics_settings
            .write()
            .map_err(|_| "analytics settings lock poisoned".to_string())?;
        *current = settings;
        Ok(())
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

    /// Shared RAM guardian settings and latest status.
    pub fn guardian(&self) -> Arc<Guardian> {
        Arc::clone(&self.guardian)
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
