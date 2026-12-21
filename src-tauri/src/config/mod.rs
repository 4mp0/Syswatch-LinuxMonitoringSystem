use std::path::PathBuf;

/// Human-readable application name shared across backend metadata.
pub const APP_NAME: &str = "SysWatch";

/// Directory name used under the XDG base directories.
const APP_DIR_NAME: &str = "syswatch";

/// Runtime configuration for the foundation build.
///
/// Persisted user settings arrive with Milestone 6 (SQLite `settings` table);
/// until then configuration comes from XDG defaults and environment variables.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppConfig {
    /// Filter directive for `tracing` (for example `info` or `syswatch_lib=debug`).
    pub log_level: String,
    /// Directory receiving rolling structured log files.
    pub log_dir: PathBuf,
    /// Directory reserved for application data (the SQLite database in Milestone 6).
    pub data_dir: PathBuf,
}

impl AppConfig {
    /// Loads configuration from the process environment.
    pub fn load() -> Self {
        let log_level = std::env::var("SYSWATCH_LOG")
            .ok()
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| "info".to_string());

        Self::resolve(
            log_level,
            std::env::var_os("XDG_STATE_HOME").map(PathBuf::from),
            std::env::var_os("XDG_DATA_HOME").map(PathBuf::from),
            std::env::var_os("HOME").map(PathBuf::from),
            std::env::temp_dir(),
        )
    }

    /// Builds the configuration from explicit XDG inputs so path resolution is testable.
    ///
    /// Relative XDG values are ignored as required by the XDG base directory
    /// specification; resolution then falls back to `$HOME` and finally to
    /// `fallback_root` (the system temporary directory in production).
    pub fn resolve(
        log_level: String,
        state_home: Option<PathBuf>,
        data_home: Option<PathBuf>,
        home: Option<PathBuf>,
        fallback_root: PathBuf,
    ) -> Self {
        let base = |xdg: Option<PathBuf>, home_subdir: &str| -> PathBuf {
            if let Some(dir) = xdg.filter(|path| path.is_absolute()) {
                dir.join(APP_DIR_NAME)
            } else if let Some(home) = home.as_ref().filter(|path| path.is_absolute()) {
                home.join(home_subdir).join(APP_DIR_NAME)
            } else {
                fallback_root.join(APP_DIR_NAME)
            }
        };

        let log_dir = base(state_home, ".local/state").join("logs");
        let data_dir = base(data_home, ".local/share");

        Self {
            log_level,
            log_dir,
            data_dir,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uses_xdg_directories_when_absolute() {
        let config = AppConfig::resolve(
            "debug".into(),
            Some(PathBuf::from("/tmp/state")),
            Some(PathBuf::from("/tmp/data")),
            Some(PathBuf::from("/home/tester")),
            PathBuf::from("/tmp/fallback"),
        );

        assert_eq!(config.log_dir, PathBuf::from("/tmp/state/syswatch/logs"));
        assert_eq!(config.data_dir, PathBuf::from("/tmp/data/syswatch"));
        assert_eq!(config.log_level, "debug");
    }

    #[test]
    fn falls_back_to_home_when_xdg_is_missing_or_relative() {
        let config = AppConfig::resolve(
            "info".into(),
            Some(PathBuf::from("relative/state")),
            None,
            Some(PathBuf::from("/home/tester")),
            PathBuf::from("/tmp/fallback"),
        );

        assert_eq!(
            config.log_dir,
            PathBuf::from("/home/tester/.local/state/syswatch/logs")
        );
        assert_eq!(
            config.data_dir,
            PathBuf::from("/home/tester/.local/share/syswatch")
        );
    }

    #[test]
    fn falls_back_to_temp_directory_without_home() {
        let config = AppConfig::resolve(
            "info".into(),
            None,
            None,
            None,
            PathBuf::from("/tmp/fallback"),
        );

        assert_eq!(config.log_dir, PathBuf::from("/tmp/fallback/syswatch/logs"));
        assert_eq!(config.data_dir, PathBuf::from("/tmp/fallback/syswatch"));
    }
}
