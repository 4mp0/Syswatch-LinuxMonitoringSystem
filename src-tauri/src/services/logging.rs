use std::path::Path;

use tracing_appender::non_blocking::{NonBlocking, WorkerGuard};
use tracing_subscriber::filter::EnvFilter;
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::reload;
use tracing_subscriber::util::SubscriberInitExt;
use tracing_subscriber::Registry;

use crate::config::AppConfig;
use crate::services::system_info::stdout_is_terminal;

/// Number of daily log files kept on disk; older files are pruned on rotation.
const MAX_LOG_FILES: usize = 14;

/// Keeps the non-blocking file writer alive for the lifetime of the process.
#[derive(Debug)]
pub struct LoggingGuard {
    _worker: Option<WorkerGuard>,
    file_logging_enabled: bool,
    filter: Option<reload::Handle<EnvFilter, Registry>>,
}

impl LoggingGuard {
    /// Whether rolling log files are being written.
    pub fn file_logging_enabled(&self) -> bool {
        self.file_logging_enabled
    }

    /// Dynamically changes the active tracing filter when this process owns the
    /// installed subscriber.
    pub fn set_log_level(&self, level: &str) -> Result<(), String> {
        let filter = EnvFilter::try_new(level).map_err(|error| error.to_string())?;
        self.filter
            .as_ref()
            .ok_or_else(|| "the application tracing subscriber is not active".to_string())?
            .reload(filter)
            .map_err(|error| error.to_string())
    }
}

/// Initialises structured logging.
///
/// * `RUST_LOG` (or `SYSWATCH_LOG` when `RUST_LOG` is unset) controls the
///   filter directive.
/// * Events are always written to stdout and additionally to a daily rolling
///   file under `config.log_dir` when that directory is writable.
/// * Failure to create the log file is reported on stderr and never prevents
///   the application from starting.
pub fn init(config: &AppConfig) -> LoggingGuard {
    let filter = EnvFilter::try_from_default_env()
        .or_else(|_| EnvFilter::try_new(&config.log_level))
        .unwrap_or_else(|_| EnvFilter::new("info"));

    let stdout_layer = tracing_subscriber::fmt::layer()
        .with_target(true)
        .with_ansi(stdout_is_terminal());

    // The file layer's subscriber type is inferred from the layered stack, so the
    // concrete (non-boxed) layer is constructed inside each branch.
    let (filter_layer, filter_handle) = reload::Layer::new(filter);
    let (result, worker) = match create_file_writer(&config.log_dir) {
        Ok((writer, guard)) => {
            let result = tracing_subscriber::registry()
                .with(filter_layer)
                .with(stdout_layer)
                .with(
                    tracing_subscriber::fmt::layer()
                        .with_target(true)
                        .with_ansi(false)
                        .with_writer(writer),
                )
                .try_init();
            (result, Some(guard))
        }
        Err(error) => {
            eprintln!("SysWatch: file logging disabled ({error})");
            let result = tracing_subscriber::registry()
                .with(filter_layer)
                .with(stdout_layer)
                .try_init();
            (result, None)
        }
    };

    // File logging only counts as enabled when both the writer was created and
    // the subscriber that owns its layer was installed successfully.
    let subscriber_installed = result.is_ok();
    let file_logging_enabled = subscriber_installed && worker.is_some();
    if let Err(error) = result {
        eprintln!("SysWatch: tracing subscriber already initialised ({error})");
    }

    LoggingGuard {
        _worker: worker,
        file_logging_enabled,
        filter: subscriber_installed.then_some(filter_handle),
    }
}

fn create_file_writer(log_dir: &Path) -> Result<(NonBlocking, WorkerGuard), String> {
    create_private_dir(log_dir)
        .map_err(|error| format!("cannot create {}: {error}", log_dir.display()))?;

    let appender = tracing_appender::rolling::Builder::new()
        .rotation(tracing_appender::rolling::Rotation::DAILY)
        .filename_prefix("syswatch")
        .filename_suffix("log")
        .max_log_files(MAX_LOG_FILES)
        .build(log_dir)
        .map_err(|error| format!("cannot open rolling log in {}: {error}", log_dir.display()))?;

    Ok(tracing_appender::non_blocking(appender))
}

/// Creates the log directory readable only by the current user.
///
/// Logs contain the hostname, kernel version and local paths, so the directory
/// is created with mode 0700 on Unix to keep other local users out.
fn create_private_dir(log_dir: &Path) -> std::io::Result<()> {
    if log_dir.is_dir() {
        return Ok(());
    }

    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder.create(log_dir)
}

#[cfg(test)]
mod tests {
    use std::io::{self, Write};
    use std::sync::{Arc, Mutex};

    use super::*;

    #[derive(Clone)]
    struct TestWriter(Arc<Mutex<Vec<u8>>>);

    impl Write for TestWriter {
        fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
            self.0
                .lock()
                .expect("test output lock")
                .extend_from_slice(bytes);
            Ok(bytes.len())
        }

        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }

    #[test]
    fn reload_handle_changes_active_filter_without_rebuilding_subscriber() {
        let output = Arc::new(Mutex::new(Vec::new()));
        let (filter_layer, filter_handle) = reload::Layer::new(EnvFilter::new("info"));
        let writer_output = Arc::clone(&output);
        let subscriber = tracing_subscriber::registry().with(filter_layer).with(
            tracing_subscriber::fmt::layer()
                .with_ansi(false)
                .with_writer(move || TestWriter(Arc::clone(&writer_output))),
        );

        tracing::subscriber::with_default(subscriber, || {
            tracing::debug!(target: "syswatch_reload_test", "hidden before reload");
            filter_handle
                .reload(EnvFilter::try_new("debug").expect("valid filter"))
                .expect("reloads the active filter");
            tracing::debug!(target: "syswatch_reload_test", "visible after reload");
        });

        let contents = String::from_utf8(output.lock().expect("test output lock").clone())
            .expect("writer captured UTF-8 logs");
        assert!(!contents.contains("hidden before reload"), "{contents}");
        assert!(contents.contains("visible after reload"), "{contents}");
    }

    #[test]
    fn file_layer_writes_structured_events() {
        let dir = std::env::temp_dir().join(format!("syswatch-log-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);

        let (writer, guard) = create_file_writer(&dir).expect("creates rolling file writer");
        let layer = tracing_subscriber::fmt::layer()
            .with_target(true)
            .with_ansi(false)
            .with_writer(writer);
        let subscriber = tracing_subscriber::registry().with(layer);

        tracing::subscriber::with_default(subscriber, || {
            tracing::info!(target: "syswatch_test", answer = 42, "hello from test");
        });
        // Dropping the guard flushes pending non-blocking writes.
        drop(guard);

        let entries: Vec<_> = std::fs::read_dir(&dir)
            .expect("log directory exists")
            .filter_map(|entry| entry.ok())
            .collect();
        assert!(!entries.is_empty(), "expected a rolling log file");

        let contents: String = entries
            .iter()
            .map(|entry| std::fs::read_to_string(entry.path()).expect("log file is readable"))
            .collect();

        assert!(
            contents.contains("hello from test"),
            "log contents: {contents}"
        );
        assert!(contents.contains("answer=42"), "log contents: {contents}");
        assert!(
            contents.contains("syswatch_test"),
            "log contents: {contents}"
        );

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn creates_log_directory_with_owner_only_permissions() {
        let dir = std::env::temp_dir()
            .join(format!("syswatch-log-perm-test-{}", std::process::id()))
            .join("logs");
        let _ = std::fs::remove_dir_all(dir.parent().unwrap());

        let (_writer, guard) = create_file_writer(&dir).expect("creates private log directory");
        drop(guard);

        let mode = {
            use std::os::unix::fs::PermissionsExt;
            std::fs::metadata(&dir)
                .expect("log directory exists")
                .permissions()
                .mode()
                & 0o777
        };
        assert_eq!(
            mode, 0o700,
            "log directory must not be readable by other users"
        );

        let _ = std::fs::remove_dir_all(dir.parent().unwrap());
    }

    #[test]
    fn fails_cleanly_when_log_directory_cannot_be_created() {
        let file =
            std::env::temp_dir().join(format!("syswatch-log-file-not-dir-{}", std::process::id()));
        std::fs::write(&file, b"not a directory").expect("creates blocker file");

        // Using a regular file as the log directory must return an error
        // instead of panicking, so the app can fall back to stdout logging.
        let result = create_file_writer(&file);
        assert!(result.is_err());

        let _ = std::fs::remove_file(&file);
    }
}
